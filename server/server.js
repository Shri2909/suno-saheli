// Suno Saheli — zero-dependency Node server.
// Serves the PWA, a tiny sync API, live updates (SSE), a demo clock and an optional Sarvam proxy.
// Starts with NO keys and NO .env file.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Store } from "./db.js";
import * as sarvam from "./sarvam.js";
import { Auth, COOKIE, SESSION_MS, authorizeRecord, scopeSnapshot, canSeeRecord } from "./auth.js";
import { KINDS } from "./db.js";
const RANK = { GREEN: 0, YELLOW: 1, RED: 2 };
/** The level a case now has in this batch: the higher of the old and the new (a level is never lowered). */
const RANKED = (a, b) => ((RANK[a] ?? -1) >= (RANK[b] ?? -1) ? a : b);

const VERSION = "1.0.0";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0"; // must bind all interfaces inside Docker
const started = Date.now();

const store = new Store();
// V4 Phase 1: SS_SECURE=1 turns on PIN login, pairing and scoped data. Default OFF so the pinned legacy suites run unchanged
// (making secure the default is a later, separate step). Nothing here is a security guarantee: it has had no independent review.
const SECURE = process.env.SS_SECURE === "1";
const auth = SECURE ? new Auth(store.dir) : null;

// C-01: Round 2 ships exactly two screens (one narrow use case). Everything else is Round 3.
const PAGES = { "/": "index.html", "/asha": "asha.html", "/safety": "safety.html" };   // /safety: the Safety Bench (V4 Phase 2.5); /dashboard stays 404 (pinned smoke S3)

// C-06: gate-safe import; a broken seed must never stop the server from starting.
const seedMod = await import("../public/js/shared/seed.js")
  .catch((e) => (console.warn("[seed] import failed:", e.message), null));

/** Newest Rekha-style message clip per ASHA (drives the "Do Awaazein" family step). */
function ashaMessages() {
  const clips = Object.values(store.state.clips);
  return Object.fromEntries((seedMod?.ASHAS ?? []).map((a) => [a.id,
    clips.filter((c) => c.scope === "asha_message" && c.ashaId === a.id).sort((x, y) => y.at - x.at)[0]?.id ?? null]));
}

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav",
  ".webm": "audio/webm", ".ogg": "audio/ogg", ".mp4": "audio/mp4", ".txt": "text/plain; charset=utf-8",
};

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; media-src 'self' blob: data:; connect-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-src 'self'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "microphone=(self)",
};

function send(res, code, body, headers = {}) {
  res.writeHead(code, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}
function sendJson(res, code, obj) {
  send(res, code, JSON.stringify(obj), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
}

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, over = false;
    req.on("data", (c) => {
      if (over) return; // keep draining so the 413 reply reaches the client
      size += c.length;
      if (size > max) {
        over = true; chunks.length = 0;
        reject(Object.assign(new Error("payload too large"), { code: 413 }));
        setTimeout(() => req.destroy(), 2000).unref(); // the 413 reply goes out first; an endless upload is then cut
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => { if (!over) resolve(Buffer.concat(chunks)); });
    req.on("error", reject);
  });
}

function serveStatic(res, urlPath) {
  const rel = PAGES[urlPath] || urlPath.replace(/^\/+/, "");
  const file = path.resolve(PUBLIC, rel);
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, "forbidden"); // traversal guard
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, "Not found", { "Content-Type": "text/plain; charset=utf-8" });
    const ext = path.extname(file).toLowerCase();
    const isHtml = ext === ".html";
    const extra = urlPath === "/sw.js" ? { "Service-Worker-Allowed": "/" } : {};
    res.writeHead(200, {
      ...SECURITY_HEADERS, ...extra,
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": isHtml || urlPath === "/sw.js" ? "no-cache" : "public, max-age=300",
      "Content-Length": st.size,
    });
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- Server-Sent Events (live mother -> ASHA updates) ----------
const clients = new Set();
const clientSession = new WeakMap(); // secure mode: which session each SSE stream belongs to
store.onChange((evt) => {
  const line = `event: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`;
  for (const res of clients) {
    // secure mode: a record event reaches only the sessions that may read that record
    if (SECURE) {
      const live = auth.sessionFromToken(clientSession.get(res)?.token);
      if (!live) { clients.delete(res); res.end(); continue; }             // revoked, logged out, reset or expired: the stream ends
      if (evt.type === "record" && !canSeeRecord(live, evt.kind, evt.data, store.state)) continue;
    }
    res.write(line);
  }
});
setInterval(() => {
  for (const res of clients) {
    if (SECURE && !auth.sessionFromToken(clientSession.get(res)?.token)) { clients.delete(res); res.end(); continue; }
    res.write(": heartbeat\n\n");
  }
}, SECURE ? 5000 : 20000).unref();
setInterval(() => { try { store.tick(); } catch (e) { console.warn("[tick]", e.message); } }, 60000).unref();

function openEvents(req, res, sess = null) {
  if (sess) clientSession.set(res, sess);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(`event: hello\ndata: ${JSON.stringify({ version: VERSION, serverNow: store.now() })}\n\n`);
  clients.add(res);
  req.on("close", () => clients.delete(res));
}

// ---------- demo seed ----------
async function seed() {
  try {
    if (!seedMod) return 0;
    const records = seedMod.buildSeed(store.now());
    store.apply(records, { trusted: true });
    return records.length;
  } catch (e) {
    console.warn("[seed] skipped:", e.message);
    return 0;
  }
}

const CLIP_ID = /^v_[A-Za-z0-9]{8,32}$/;

// Demo controls (reset, seed, +24 h clock). On by default so `docker compose up` gives the full judge demo;
// set DEMO_ADMIN=false on a shared deployment to lock them.
const DEMO_ADMIN = process.env.DEMO_ADMIN !== "false";
const DEMO_ROUTES = new Set(["/api/clock", "/api/demo/reset", "/api/demo/seed"]);

/** Browser writes must come from this same site. Tools without Origin/Sec-Fetch headers (curl) are allowed. */
function sameOrigin(req) {
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}
const CLIP_EXT = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3" };   // a phone recorder or file picker may give mp4/m4a or mp3

// ---------- secure mode (SS_SECURE=1): identity, pairing, scoped reads, authorised writes ----------
const sendJsonH = (res, code, obj, headers) => send(res, code, JSON.stringify(obj), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
const err = (res, code, error, message, retryable = false) => sendJson(res, code, { error, message, retryable });
function sessionCookie(req, token) {
  const https = req.socket.encrypted || (process.env.TRUST_PROXY === "1" && req.headers["x-forwarded-proto"] === "https");
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.round(SESSION_MS / 1000)}${https ? "; Secure" : ""}`;
}
const clearCookie = `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
const jsonBody = async (req, max) => { const v = JSON.parse((await readBody(req, max)).toString("utf8") || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
const writes = new Map(); // session token -> timestamps of recently written records (flood limit)
function overQuota(token, n) {
  const now = Date.now(), list = (writes.get(token) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (list.length + n > 150) { writes.set(token, list); return true; }       // 150 records per 10 minutes per session
  for (let i = 0; i < n; i++) list.push(now);
  writes.set(token, list); return false;
}

/** Returns true when it answered; false to let the normal route code continue (after the gate passed). */
async function secureRoute(req, res, p, ip) {
  const m = req.method;
  const sess = auth.session(req.headers.cookie);
  if (m === "POST" && p === "/api/login") {
    const b = await jsonBody(req, 2048);
    const r = auth.login(typeof b.id === "string" ? b.id : "", b.pin, ip);
    sendJsonH(res, r.status, r.body, r.token ? { "Set-Cookie": sessionCookie(req, r.token) } : {});
    return true;
  }
  if (m === "POST" && p === "/api/pair/redeem") {
    const b = await jsonBody(req, 1024);
    const r = auth.redeem(b.ashaId, b.code, ip, req.headers.cookie);
    sendJsonH(res, r.status, r.body, r.token ? { "Set-Cookie": sessionCookie(req, r.token) } : {});
    return true;
  }
  if (m === "POST" && p === "/api/logout") { try { auth.logout(req.headers.cookie); } catch { /* the cookie is cleared regardless */ } sendJsonH(res, 200, { ok: true }, { "Set-Cookie": clearCookie }); return true; }
  const gated = p === "/api/me" || p === "/api/me/asha-clip" || p === "/api/mothers" || p === "/api/pair/code" || /^\/api\/pair\/m_/.test(p) || p === "/api/state" || p === "/api/events"
    || p === "/api/records" || p.startsWith("/api/clips/") || p === "/api/stt" || p === "/api/tts" || p === "/api/clock" || p.startsWith("/api/demo/");
  if (!gated) return false;
  if (!sess) { err(res, 401, "unauthenticated", "Please log in."); return true; }

  if (m === "GET" && p === "/api/me") {
    const out = { role: sess.role, id: sess.userId, name: sess.name, ashaId: sess.ashaId || null, motherId: sess.motherId || null };
    if (sess.role === "mother") {                       // only what her own screens need: first name, village, month, her ASHA's name, what she agreed to
      const mo = auth.mother(sess.motherId);
      if (mo) Object.assign(out, { mother: { firstName: mo.firstName, village: mo.village, months: mo.months, ageBand: mo.ageBand, consent: { share_asha: mo.consent.share_asha, speech_processing: mo.consent.speech_processing, triage: mo.consent.triage } }, ashaName: auth.state.users[mo.ashaId]?.name || mo.ashaId });
    }
    sendJson(res, 200, out); return true;
  }
  if (m === "GET" && p === "/api/me/asha-clip") {      // metadata of the newest recorded message of HER OWN ASHA (the family-step voice)
    const mine = Object.values(store.state.clips).filter((c) => c.scope === "asha_message" && c.ashaId === sess.ashaId).sort((a, b) => b.at - a.at)[0];
    const name = auth.state.users[sess.ashaId]?.name || sess.ashaId;
    sendJson(res, 200, mine ? { clip: { clipId: mine.id, ashaId: mine.ashaId, ashaName: name, recordedAt: mine.at, bytes: mine.bytes ?? null, mime: mine.mime ?? null, src: mine.src ?? null, label: "recorded message" } } : { clip: null, ashaName: name });
    return true;
  }
  if (p === "/api/mothers") {
    if (sess.role !== "asha" && sess.role !== "admin") { err(res, 403, "forbidden", "Not allowed."); return true; }
    if (m === "GET") { sendJson(res, 200, { mothers: auth.mothersOf(sess.role === "admin" ? null : sess.ashaId) }); return true; }
    if (m === "POST") {
      if (sess.role !== "asha") { err(res, 403, "forbidden", "Only an ASHA enrols a mother."); return true; }
      const r = auth.createMother(sess.ashaId, await jsonBody(req, 4096));
      if (r.error) err(res, 422, "validation", r.error); else sendJson(res, 200, r.mother);
      return true;
    }
  }
  if (m === "POST" && p === "/api/pair/code") {
    if (sess.role !== "asha") { err(res, 403, "forbidden", "Only an ASHA issues a code."); return true; }
    const b = await jsonBody(req, 1024);
    const r = auth.issueCode(sess.ashaId, String(b.motherId || ""));
    sendJson(res, r.status, r.body);
    return true;
  }
  const rev = p.match(/^\/api\/pair\/(m_[a-f0-9]{10})$/);
  if (rev && m === "DELETE") {
    if (sess.role !== "asha" && sess.role !== "admin") { err(res, 403, "forbidden", "Not allowed."); return true; }
    const r = auth.revokeMother(sess.ashaId, rev[1], sess.role === "admin");
    sendJson(res, r.status, r.body);
    return true;
  }
  if (m === "GET" && p === "/api/state") { sendJson(res, 200, scopeSnapshot(store.snapshot(), sess)); return true; }
  if (m === "GET" && p === "/api/events") { openEvents(req, res, sess); return true; }
  if (m === "POST" && p === "/api/records") {
    const parsed = await jsonBody(req, 64 * 1024);
    if (!parsed || !Array.isArray(parsed.records)) { err(res, 400, "validation", "records must be an array"); return true; }
    const list = parsed.records.slice(0, 200).sort((a, b) => (b?.kind === "cases") - (a?.kind === "cases"));
    // a plain copy for this batch: authorised cases are added to it WITH their level (so a later record in the same batch cannot lower it),
    // plus row counts (capacity) and a lookup (a record id already used by someone else is refused)
    const view = { cases: { ...store.state.cases }, counts: Object.fromEntries(KINDS.map((k) => [k, Object.keys(store.state[k]).length])), get: (k, id) => (Object.hasOwn(store.state[k] || {}, id) ? store.state[k][id] : null) };
    const okList = [], rejected = [];
    if (overQuota(sess.token, list.length)) { err(res, 429, "rate_limited", "Too many records. Wait a few minutes.", true); return true; }
    for (const r of list) {
      let a;
      try { a = authorizeRecord(sess, r, view, auth); } catch { a = { ok: false, reason: "bad data" }; }   // odd types never break a whole batch
      if (!a.ok) { rejected.push({ id: typeof r?.data?.id === "string" ? r.data.id.slice(0, 90) : null, reason: a.reason }); continue; }
      okList.push({ kind: r.kind, data: a.data });
      if (r.kind === "cases") { const prev = view.cases[a.data.id]; view.cases[a.data.id] = { ...(prev || {}), id: a.data.id, ashaId: a.data.ashaId, motherId: a.data.motherId ?? prev?.motherId, level: RANKED(a.data.level, prev?.level) }; if (!prev) view.counts.cases++; }
      else if (view.counts[r.kind] !== undefined) view.counts[r.kind]++;
    }
    const out = store.apply(okList);
    sendJson(res, 200, { accepted: out.accepted, rejected: [...rejected, ...out.rejected] });
    return true;
  }
  if (p.startsWith("/api/clips/")) {
    const id = p.slice("/api/clips/".length);
    const clip = store.state.clips[id];
    if (m === "GET") {
      const okRead = sess.role === "admin" || (clip && clip.ashaId && clip.ashaId === sess.ashaId)
        || (clip && clip.caseId && store.state.cases[clip.caseId]?.ashaId === sess.ashaId && sess.role === "asha");
      if (!okRead) { err(res, 404, "not_found", "No such clip."); return true; }
      return false;
    }
    if (m === "POST") {
      if (sess.role !== "asha") { err(res, 403, "forbidden", "Not allowed."); return true; }
      if (new URL(req.url, "http://localhost").searchParams.get("scope") === "asha_message") {
        // the ASHA's own family message (no case): needs HER consent row for asha_message; a new recording gets a new clip id
        if (!CLIP_ID.test(id)) { err(res, 400, "validation", "bad clip id"); return true; }
        if (clip) { err(res, 409, "conflict", "That clip id already exists."); return true; }
        const ext = CLIP_EXT[(req.headers["content-type"] || "").split(";")[0]];
        if (!ext) { err(res, 415, "unsupported", "Unsupported audio type."); return true; }
        const consented = Object.values(store.state.consents).some((c) => c.scope === "asha_message" && c.ashaId === sess.ashaId && c.granted === true);
        if (!consented) { err(res, 403, "no_consent", "Record her consent for the message first."); return true; }
        const buf = await readBody(req, 1.5 * 1024 * 1024);
        store.writeClip(id, ext, buf);
        store.apply([{ kind: "clips", data: { id, scope: "asha_message", ashaId: sess.ashaId, at: store.now(), mime: (req.headers["content-type"] || "").split(";")[0], bytes: buf.length } }]);
        sendJson(res, 200, { ok: true, id });
        return true;
      }
      const c = store.state.cases[url_case(req)];
      if (!c || c.ashaId !== sess.ashaId) { err(res, 403, "forbidden", "Not allowed."); return true; }
      return false;
    }
  }
  if (p === "/api/clock" || p.startsWith("/api/demo/")) {
    if (sess.role !== "admin") { err(res, 403, "forbidden", "Demo controls need an admin session."); return true; }
    return false;                                   // DEMO_ADMIN=false still applies below
  }
  if (p === "/api/stt" || p === "/api/tts") { err(res, 403, "disabled", "Speech providers are off in this mode: nothing she says or that is written about her leaves this server."); return true; }
  return false;
}
const url_case = (req) => new URL(req.url, "http://localhost").searchParams.get("case") || "";

// ---------- router ----------
async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  // Trust X-Forwarded-For only behind a known proxy (Render sets TRUST_PROXY=1); otherwise it is spoofable.
  const ip = (process.env.TRUST_PROXY === "1" && req.headers["x-forwarded-for"]?.split(",").pop().trim()) || req.socket.remoteAddress || "?";

  try {
    if (req.method === "GET" && p === "/health")
      return sendJson(res, 200, { ok: true, version: VERSION, uptimeSec: Math.round((Date.now() - started) / 1000), storage: store.mode });

    if (p.startsWith("/api/")) {
      // Writes are accepted only from our own pages (or non-browser tools like curl), never cross-site.
      if ((req.method === "POST" || req.method === "DELETE") && !sameOrigin(req)) return sendJson(res, 403, { error: "cross-site request refused" });
      if (SECURE && (await secureRoute(req, res, p, ip))) return;
      if (req.method === "GET" && p === "/api/config")
        return sendJson(res, 200, {
          mode: SECURE ? "secure" : "legacy",
          version: VERSION, sarvam: sarvam.keyStatus(), clockOffsetMs: store.state.clockOffsetMs,
          serverNow: store.now(), storage: store.mode,
          ashas: seedMod?.ASHAS ?? [], demoMother: SECURE ? null : seedMod?.DEMO_MOTHER ?? null, ashaMessages: SECURE ? {} : ashaMessages(),
        });
      if (req.method === "GET" && p === "/api/state") return sendJson(res, 200, store.snapshot());
      if (req.method === "GET" && p === "/api/events") return openEvents(req, res);

      if (req.method === "POST" && p === "/api/records") {
        const body = await readBody(req, 64 * 1024);
        const parsed = JSON.parse(body.toString("utf8") || "{}");
        // C-15: a non-array body is a client error, never a 500.
        if (!parsed || !Array.isArray(parsed.records)) return sendJson(res, 400, { error: "records must be an array" });
        return sendJson(res, 200, store.apply(parsed.records.slice(0, 200)));
      }

      const clipMatch = p.match(/^\/api\/clips\/([^/]+)$/);
      if (clipMatch) {
        const id = clipMatch[1];
        if (!CLIP_ID.test(id)) return sendJson(res, 400, { error: "bad clip id" });
        if (req.method === "GET") {
          const clip = store.readClip(id);
          if (!clip) return sendJson(res, 404, { error: "clip not found" });
          return send(res, 200, clip.buf, { "Content-Type": MIME["." + clip.ext], "Cache-Control": "no-store" });
        }
        if (req.method === "POST") {
          if (store.state.clips[id]) return sendJson(res, 409, { error: "clip exists" }); // C-16
          const mime = (req.headers["content-type"] || "").split(";")[0];
          const ext = CLIP_EXT[mime];
          if (!ext) return sendJson(res, 415, { error: "unsupported audio type" });
          const caseId = url.searchParams.get("case") || "";
          const consented = Object.values(store.state.consents)
            .some((c) => c.caseId === caseId && c.scope === "voice_clip" && c.granted === true);
          if (!consented) return sendJson(res, 403, { error: "no consent recorded for voice clip" });
          const buf = await readBody(req, 1.5 * 1024 * 1024);
          store.writeClip(id, ext, buf);
          store.apply([{ kind: "clips", data: { id, caseId, at: store.now(), mime, bytes: buf.length } }]);
          return sendJson(res, 200, { ok: true, id });
        }
      }

      if (req.method === "POST" && DEMO_ROUTES.has(p) && !DEMO_ADMIN) return sendJson(res, 403, { error: "demo controls are off on this server" });
      if (req.method === "POST" && p === "/api/clock") {
        const body = await readBody(req, 1024);
        store.setClock(JSON.parse(body.toString("utf8") || "{}"));
        return sendJson(res, 200, { clockOffsetMs: store.state.clockOffsetMs, serverNow: store.now() });
      }
      if (req.method === "POST" && p === "/api/demo/reset") { store.reset(); return sendJson(res, 200, { ok: true }); }
      if (req.method === "POST" && p === "/api/demo/seed") { store.reset(); const n = await seed(); return sendJson(res, 200, { ok: true, records: n }); }

      if (req.method === "POST" && p === "/api/stt") return sarvam.stt(req, res, await readBody(req, 2 * 1024 * 1024), ip);
      if (req.method === "POST" && p === "/api/tts") return sarvam.tts(req, res, await readBody(req, 8 * 1024), ip);

      return sendJson(res, 404, { error: "unknown api route" });
    }

    if (req.method === "GET" || req.method === "HEAD") return serveStatic(res, p);
    return send(res, 405, "method not allowed");
  } catch (e) {
    if (e.code === "AUTH_BUSY" || e.code === "AUTH_BROKEN") { if (!res.headersSent) sendJson(res, 503, { error: "auth_unavailable", message: "Login is unavailable for a moment. Try again.", retryable: true }); return; }
    const code = e.code === 413 ? 413 : e.code === 400 || e instanceof SyntaxError ? 400 : 500;
    if (code === 500) console.error("[server]", e);
    const msg = code === 413 ? "payload too large" : e.code === 400 ? e.message : code === 400 ? "bad json" : "server error";
    if (!res.headersSent) sendJson(res, code, { error: msg });
  }
}

const server = http.createServer(handle);
server.listen(PORT, HOST, async () => {
  if (process.env.SEED_DEMO !== "false" && Object.keys(store.state.cases).length === 0) await seed();
  console.log(`Suno Saheli v${VERSION} on http://localhost:${PORT}  (storage: ${store.mode}, sarvam key: ${sarvam.keyStatus()})`);
});

function shutdown() {
  store.flush();
  for (const res of clients) res.end();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
