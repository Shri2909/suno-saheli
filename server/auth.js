// Suno Saheli: identity for the secure mode (SS_SECURE=1). Zero dependencies (node:crypto only).
// DRAFT (V4 plan, Phase 1, revision 2 after an independent adversarial review). NO security claim is made:
// nothing here has had an independent security review that passed.
//   - ASHA / ANM / admin: 6-digit PIN, scrypt hash, 5 failures in 15 minutes lock that account.
//   - Mother: a pairing code typed by her ASHA on the mother's phone, together with that ASHA's id (6 digits, 15 minutes, single use).
//   - Sessions: random 32-byte token in an HttpOnly cookie, stored only as a SHA-256 hash on the server.
// Persistence: its own file (auth.json, mode 0600), written under a lock file so the provisioning tool and the server never lose each other's writes.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const MIN = 60 * 1000, DAY = 24 * 60 * MIN;
export const COOKIE = "ss_sess";
export const SESSION_MS = Number(process.env.SS_SESSION_MS) > 0 ? Number(process.env.SS_SESSION_MS) : 90 * DAY; // policy value, founder to review
const PIN_FAILS = 5, PIN_WINDOW_MS = 15 * MIN;
const PAIR_TTL_MS = Number(process.env.SS_PAIR_TTL_MS) > 0 ? Number(process.env.SS_PAIR_TTL_MS) : 15 * MIN;
const REDEEM_ASHA_FAILS = 5;                                 // wrong codes for one ASHA burn her live codes
const REDEEM_IP_FAILS = 5, REDEEM_IP_WINDOW_MS = 15 * MIN;   // wrong codes per IP
const LOGIN_IP_MAX = 20, LOGIN_IP_WINDOW_MS = 10 * MIN;
export const MOTHER_CASE_CAP = 20, ASHA_CASE_CAP = 100, ASHA_MOTHER_CAP = 50;       // flood limits (a flood must not evict other people's cases)
const SOFT_CAP = { cases: 450, followups: 1800, barriers: 1800, escalations: 1800, consents: 1800, actions: 1800, clips: 180 }; // below db.js LIMITS, so prune() never runs on real rows

// RB2 (mentor entry, SS_MENTOR=1): a mentor gets a throwaway sandbox (one fictional ASHA + one fictional mother) for a few hours.
export const SANDBOX_TTL_MS = Number(process.env.SS_SANDBOX_TTL_MS) > 0 ? Number(process.env.SS_SANDBOX_TTL_MS) : 3 * 60 * MIN;
export const SANDBOX_CAP = 30;       // live sandboxes; 30 x SANDBOX_ROW_CAP stays below SOFT_CAP, so one visitor can never fill the store for the others
export const SANDBOX_ROW_CAP = 60;   // records one sandbox may hold (cases + their follow-ups, barriers, actions, consents)
const JOIN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // no 0/O/1/I/L: easy to read out loud

export const ROLES = ["asha", "anm", "admin"];
export const AGE_BANDS = ["under_18", "18_plus"];
export const CONSENT_TEXT_VERSION = "v0-DRAFT-not-legally-reviewed";
const USER_RE = /^[a-z][a-z0-9_]{2,40}$/, MOTHER_RE = /^m_[a-f0-9]{10}$/, REC_ID_RE = /^[a-z]{1,3}_[A-Za-z0-9_]{4,80}$/;
const RANK = { GREEN: 0, YELLOW: 1, RED: 2 };

const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const scrypt = (pin, salt) => crypto.scryptSync(String(pin), salt, 32);
const DUMMY_SALT = Buffer.alloc(16, 7);
const own = (tbl, k) => (typeof k === "string" && tbl && Object.hasOwn(tbl, k) ? tbl[k] : null);
const empty = () => ({ users: {}, mothers: {}, sessions: {}, codes: {} });
const cleanStr = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export class Auth {
  constructor(dir) {
    this.dir = dir;
    this.file = dir ? path.join(dir, "auth.json") : null;
    this.state = empty();
    this.mtime = 0;
    this.broken = false;           // unreadable auth.json: fail closed, never overwrite it
    this.depth = 0;
    this.ipLogin = new Map();      // ip -> [timestamps]
    this.ipRedeem = new Map();     // ip -> [timestamps of wrong codes]
    this.ashaWrong = new Map();    // ashaId -> wrong codes since her last issued code
    this.ipTry = new Map();        // ip -> [timestamps of sandbox starts] (mentor mode)
    this.load();
  }

  // ---------------- persistence ----------------
  load() {
    if (!this.file) return;
    let text, st;
    try { st = fs.statSync(this.file); text = fs.readFileSync(this.file, "utf8"); } catch { return; } // first boot
    try {
      const raw = JSON.parse(text);
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("not an object");
      const s = empty();
      for (const k of Object.keys(s)) if (raw[k] && typeof raw[k] === "object" && !Array.isArray(raw[k])) s[k] = raw[k];
      this.state = s; this.mtime = st.mtimeMs; this.broken = false;
    } catch (e) {
      if (!this.broken) {
        try { fs.copyFileSync(this.file, `${this.file}.bad.${Date.now()}`); } catch { /* ignore */ }
        console.warn("[auth] auth.json is unreadable; a copy was kept as auth.json.bad.*. Logins are refused until it is repaired or moved aside:", e.message);
      }
      this.broken = true; this.mtime = st.mtimeMs;
    }
  }
  refresh() { if (this.file) { try { if (fs.statSync(this.file).mtimeMs !== this.mtime) this.load(); } catch { /* none yet */ } } }
  lockFile() { return this.file + ".lock"; }
  lock() {
    const lf = this.lockFile(), end = Date.now() + 3000;
    for (;;) {
      try { fs.closeSync(fs.openSync(lf, "wx", 0o600)); return; } catch (e) {
        if (e.code !== "EEXIST") throw e;
        try { if (Date.now() - fs.statSync(lf).mtimeMs > 10000) fs.unlinkSync(lf); } catch { /* raced */ }
        if (Date.now() > end) throw Object.assign(new Error("auth store busy"), { code: "AUTH_BUSY" });
        sleepSync(15);
      }
    }
  }
  /** Run fn as one atomic change: lock, reload from disk, mutate, write, unlock. Nested calls join the outer one. */
  tx(fn) {
    if (!this.file || this.depth > 0) return fn();
    this.lock(); this.depth++;
    try {
      this.load();
      if (this.broken) throw Object.assign(new Error("auth store unreadable"), { code: "AUTH_BROKEN" });
      try {
        const r = fn();
        const tmp = this.file + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 });
        fs.renameSync(tmp, this.file);
        this.mtime = fs.statSync(this.file).mtimeMs;
        return r;
      } catch (e) {
        this.mtime = 0; this.load();                        // a failed change is rolled back: memory goes back to what is on disk
        throw e;
      }
    } finally { this.depth--; try { fs.unlinkSync(this.lockFile()); } catch { /* gone */ } }
  }

  // ---------------- users and PINs ----------------
  /** Create or replace a user. Returns the PIN ONCE; only a hash is stored. */
  provision({ id, role, name, ashaId }) {
    if (!USER_RE.test(id || "")) throw new Error("bad id");
    if (!ROLES.includes(role)) throw new Error("bad role");
    const pin = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const salt = crypto.randomBytes(16);
    this.tx(() => {
      for (const [k, s] of Object.entries(this.state.sessions)) if (s.userId === id) delete this.state.sessions[k];   // a new PIN ends the old sessions
      this.state.users[id] = {
        id, role, name: cleanStr(name, 60) || id, ashaId: role === "asha" ? (ashaId || id) : null,
        salt: salt.toString("hex"), hash: scrypt(pin, salt).toString("hex"), fails: [], lockUntil: 0, createdAt: Date.now(),
      };
    });
    return pin;
  }
  /** Admin recovery (R-64): new PIN, lockout cleared, that user's sessions ended. */
  resetPin(id) {
    return this.tx(() => {
      const u = own(this.state.users, id);
      if (!u) throw new Error("no such user");
      this.endSessionsFor((s) => s.userId === id);
      return this.provision({ id, role: u.role, name: u.name, ashaId: u.ashaId });
    });
  }
  listUsers() { this.refresh(); return Object.values(this.state.users).map((u) => ({ id: u.id, role: u.role, name: u.name, ashaId: u.ashaId, locked: u.lockUntil > Date.now() })); }
  ashaExists(id) { this.refresh(); const u = own(this.state.users, id); return !!u && u.role === "asha"; }

  tooMany(map, ip, max, windowMs, record = false) {
    const now = Date.now();
    if (map.size > 2000) for (const [k, v] of map) if (!v.some((t) => now - t < windowMs)) map.delete(k);   // never grows without bound
    const list = (map.get(ip) || []).filter((t) => now - t < windowMs);
    if (record) list.push(now);
    map.set(ip, list);
    return list.length >= max;
  }

  login(id, pin, ip) {
    const now = Date.now();
    if (this.tooMany(this.ipLogin, ip, LOGIN_IP_MAX, LOGIN_IP_WINDOW_MS))
      return { status: 429, body: { error: "too_many_attempts", message: "Too many tries. Wait and try again.", retryable: true } };
    this.tooMany(this.ipLogin, ip, 1e9, LOGIN_IP_WINDOW_MS, true);
    this.refresh();
    if (this.broken) return { status: 503, body: { error: "auth_unavailable", message: "Login is unavailable. Ask the admin.", retryable: true } };
    const sid = typeof id === "string" && USER_RE.test(id) ? id : null;
    const u0 = sid ? own(this.state.users, sid) : null;
    const salt = u0 ? Buffer.from(u0.salt, "hex") : DUMMY_SALT;
    const got = scrypt(typeof pin === "string" || typeof pin === "number" ? pin : "", salt);   // always one scrypt: same work for any id
    const good = !!u0 && crypto.timingSafeEqual(got, Buffer.from(u0.hash, "hex"));
    // a locked account answers exactly like a wrong PIN (no way to learn that an id exists or is locked)
    const generic = { status: 401, body: { error: "bad_login", message: "Wrong id or PIN. After 5 wrong tries an account waits 15 minutes.", retryable: true } };
    return this.tx(() => {
      const u = sid ? own(this.state.users, sid) : null;
      if (!u) return generic;
      if (u.lockUntil > now) return generic;
      if (!good) {
        u.fails = [...(u.fails || []).filter((t) => now - t < PIN_WINDOW_MS), now];
        if (u.fails.length >= PIN_FAILS) { u.lockUntil = now + PIN_WINDOW_MS; u.fails = []; }
        return generic;
      }
      u.fails = []; u.lockUntil = 0;
      const token = this.newSession({ role: u.role, userId: u.id, ashaId: u.ashaId, name: u.name });
      return { status: 200, token, body: { role: u.role, id: u.id, name: u.name, ashaId: u.ashaId } };
    });
  }

  // ---------------- sessions ----------------
  newSession(info, ttlMs = SESSION_MS) {
    const token = crypto.randomBytes(32).toString("hex");
    this.tx(() => { this.state.sessions[sha(token)] = { ...info, createdAt: Date.now(), expiresAt: Date.now() + ttlMs }; });
    return token;
  }
  tokenFrom(cookieHeader) {
    const all = [...String(cookieHeader || "").matchAll(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]*)`, "g"))].map((m) => m[1]);
    if (all.length !== 1) return null;                       // none, or two competing cookies: refuse rather than guess
    return /^[a-f0-9]{64}$/.test(all[0]) ? all[0] : null;
  }
  /** Look a session up by its token. Also re-checks that the user or mother still exists with the same role. */
  sessionFromToken(token) {
    if (!token) return null;
    this.refresh();
    if (this.broken) return null;
    const k = sha(token);
    const s = own(this.state.sessions, k);
    if (!s) return null;
    if (s.expiresAt < Date.now()) { try { this.tx(() => { delete this.state.sessions[k]; }); } catch { /* ignore */ } return null; }
    if (s.role === "mother") { const m = own(this.state.mothers, s.motherId); if (!m || m.ashaId !== s.ashaId) return null; }
    else { const u = own(this.state.users, s.userId); if (!u || u.role !== s.role) return null; }
    const owner = own(this.state.users, s.ashaId);
    if (owner?.sandbox && owner.sandbox.expiresAt <= Date.now()) return null;       // a mentor sandbox past its time ends every session on it
    return { ...s, token };
  }
  session(cookieHeader) { return this.sessionFromToken(this.tokenFrom(cookieHeader)); }
  logout(cookieHeader) {
    const token = this.tokenFrom(cookieHeader);
    if (token) this.tx(() => { delete this.state.sessions[sha(token)]; });
  }
  endSessionsFor(pred) { this.tx(() => { for (const [k, s] of Object.entries(this.state.sessions)) if (pred(s)) delete this.state.sessions[k]; }); }

  // ---------------- mentor sandboxes (RB2; only used when the server runs with SS_MENTOR=1) ----------------
  /** A throwaway ASHA plus one fictional mother for ONE mentor visit. The ASHA's PIN is random and thrown away: nobody can log in as her. */
  createSandbox(now = Date.now()) {
    return this.tx(() => {
      let id; do { id = "try_" + crypto.randomBytes(3).toString("hex"); } while (this.state.users[id]);
      let code; do { code = Array.from(crypto.randomBytes(5), (b) => JOIN_ALPHABET[b % JOIN_ALPHABET.length]).join(""); } while (Object.values(this.state.users).some((u) => u.sandbox?.code === code));
      const salt = crypto.randomBytes(16);
      this.state.users[id] = {
        id, role: "asha", name: "Rekha Devi", ashaId: id, salt: salt.toString("hex"),
        hash: scrypt(crypto.randomBytes(12).toString("hex"), salt).toString("hex"), fails: [], lockUntil: 0, createdAt: now,
        sandbox: { code, expiresAt: now + SANDBOX_TTL_MS },
      };
      const r = this.createMother(id, { firstName: "Sunita", village: "Bakraur", months: 8, ageBand: "18_plus", consent: { share_asha: true, speech_processing: true, triage: true, method: "tap", fictional: true } });
      if (r.error) throw new Error(r.error);
      return { ashaId: id, motherId: r.mother.id, code, expiresAt: now + SANDBOX_TTL_MS };
    });
  }
  sandboxInfo(u) { const m = Object.values(this.state.mothers).find((x) => x.ashaId === u.id); return { ashaId: u.id, motherId: m?.id || null, code: u.sandbox.code, expiresAt: u.sandbox.expiresAt }; }
  /** The live sandbox owned by this ASHA id, or null. */
  sandbox(ashaId) { this.refresh(); const u = own(this.state.users, ashaId); return u?.sandbox && u.sandbox.expiresAt > Date.now() ? this.sandboxInfo(u) : null; }
  sandboxByCode(code) {
    this.refresh();
    const c = typeof code === "string" ? code.trim().toUpperCase() : "";
    if (!/^[A-Z0-9]{5}$/.test(c)) return null;
    const u = Object.values(this.state.users).find((x) => x.sandbox && x.sandbox.code === c && x.sandbox.expiresAt > Date.now());
    return u ? this.sandboxInfo(u) : null;
  }
  sandboxCount() { this.refresh(); return Object.values(this.state.users).filter((u) => u.sandbox).length; }
  /** Remove expired sandboxes; with force, also the OLDEST live one when the cap is reached. Returns the ASHA ids removed, so the caller can drop their records. */
  /** ASHA ids of the live sandboxes, oldest first. */
  liveSandboxIds() { this.refresh(); const now = Date.now(); return Object.values(this.state.users).filter((u) => u.sandbox && u.sandbox.expiresAt > now).sort((a, b) => a.createdAt - b.createdAt).map((u) => u.id); }
  sweepSandboxes({ force = false, victim = null } = {}) {
    return this.tx(() => {
      const now = Date.now(), all = Object.values(this.state.users).filter((u) => u.sandbox);
      let doomed = all.filter((u) => u.sandbox.expiresAt <= now);
      if (victim) { const v = all.find((u) => u.id === victim); if (v && !doomed.includes(v)) doomed = [...doomed, v]; }
      if (force && all.length - doomed.length >= SANDBOX_CAP) doomed = [...doomed, all.filter((u) => !doomed.includes(u)).sort((a, b) => a.createdAt - b.createdAt)[0]];
      const ids = new Set(doomed.map((u) => u.id));
      for (const id of ids) delete this.state.users[id];
      for (const [k, m] of Object.entries(this.state.mothers)) if (ids.has(m.ashaId)) delete this.state.mothers[k];
      for (const [k, s] of Object.entries(this.state.sessions)) if (ids.has(s.ashaId) || ids.has(s.userId)) delete this.state.sessions[k];
      for (const [k, c] of Object.entries(this.state.codes)) if (ids.has(c.ashaId)) delete this.state.codes[k];
      return [...ids];
    });
  }

  // ---------------- mothers (no surname, no phone number) ----------------
  createMother(ashaId, input) {
    const firstName = cleanStr(input?.firstName, 40);
    const village = cleanStr(input?.village, 80);
    if (!firstName || !village) return { error: "firstName and village are required" };
    const months = input?.months === null || input?.months === undefined ? null : Number(input.months);
    if (months !== null && !(Number.isInteger(months) && months >= 1 && months <= 10)) return { error: "months must be 1-10 or null" };
    if (!AGE_BANDS.includes(input?.ageBand)) return { error: "ageBand must be under_18 or 18_plus" };
    const c = input?.consent && typeof input.consent === "object" ? input.consent : {};
    const consent = {
      share_asha: c.share_asha === true, speech_processing: c.speech_processing === true, triage: c.triage === true,
      method: ["spoken", "tap", "asha_assisted"].includes(c.method) ? c.method : "tap",
      fictional: c.fictional === true,           // E0-E2 rule: names are fictional (plan L-05)
      at: Date.now(), textVersion: CONSENT_TEXT_VERSION,
    };
    const m = { id: "m_" + crypto.randomBytes(5).toString("hex"), ashaId, firstName, village, months, ageBand: input.ageBand, consent, createdAt: Date.now() };
    const full = this.tx(() => {
      if (Object.values(this.state.mothers).filter((x) => x.ashaId === ashaId).length >= ASHA_MOTHER_CAP) return true;
      this.state.mothers[m.id] = m; return false;
    });
    return full ? { error: `at most ${ASHA_MOTHER_CAP} mothers per ASHA in this build` } : { mother: m };
  }
  mother(id) { this.refresh(); return MOTHER_RE.test(id || "") ? own(this.state.mothers, id) : null; }
  mothersOf(ashaId) { this.refresh(); return Object.values(this.state.mothers).filter((m) => !ashaId || m.ashaId === ashaId); }

  // ---------------- pairing ----------------
  issueCode(ashaId, motherId) {
    const nope = { status: 404, body: { error: "no_such_mother", message: "No such mother for you.", retryable: false } };
    if (!MOTHER_RE.test(motherId || "")) return nope;
    return this.tx(() => {
      const m = own(this.state.mothers, motherId);
      if (!m || m.ashaId !== ashaId) return nope;
      const now = Date.now();
      for (const [k, v] of Object.entries(this.state.codes)) if (now > v.expiresAt + 60 * MIN || (v.motherId === motherId && !v.usedAt)) delete this.state.codes[k];
      let code, key;
      do { code = String(crypto.randomInt(0, 1000000)).padStart(6, "0"); key = `${ashaId}:${code}`; } while (this.state.codes[key]);
      this.state.codes[key] = { motherId, ashaId, issuedAt: now, expiresAt: now + PAIR_TTL_MS, usedAt: 0 };
      this.ashaWrong.set(ashaId, 0);                       // a fresh code starts a fresh guess budget
      return { status: 200, body: { motherId, code, expiresInSec: Math.round(PAIR_TTL_MS / 1000), singleUse: true } };
    });
  }
  // ---------------- sandbox practice pairing (V8 P1) ----------------
  // A mentor sandbox cannot enrol or pair a real mother (D2). This is the SAME rules (6 digits, 15 minutes, single use, 5 wrong guesses burn the live code),
  // kept in memory and keyed by the sandbox's own id, for a FICTIONAL mother "Meena". It never creates a session and never touches state.mothers.
  demoIssue(sandboxId) {
    if (!this.demoCodes) this.demoCodes = new Map();
    const now = Date.now();
    for (const [k, v] of this.demoCodes) if (now > v.expiresAt + 60 * MIN || v.sandboxId === sandboxId) this.demoCodes.delete(k);   // one live practice code per sandbox: used ones are dropped too (bounded memory)
    let code, key;
    do { code = String(crypto.randomInt(0, 1000000)).padStart(6, "0"); key = `${sandboxId}:${code}`; } while (this.demoCodes.has(key));
    this.demoCodes.set(key, { sandboxId, issuedAt: now, expiresAt: now + PAIR_TTL_MS, usedAt: 0 });
    this.demoWrong = this.demoWrong || new Map(); if (this.demoWrong.size > 2000) this.demoWrong.clear(); this.demoWrong.set(sandboxId, 0);
    return { status: 200, body: { code, expiresInSec: Math.round(PAIR_TTL_MS / 1000), singleUse: true, fictionalMother: "Meena", simulated: true } };
  }
  demoStatus(sandboxId) {
    let best = null;
    for (const [k, v] of this.demoCodes || []) if (v.sandboxId === sandboxId && (!best || v.issuedAt > best.issuedAt)) best = v;
    if (!best) return { state: "none" };
    const now = Date.now();
    return { state: best.usedAt ? "paired" : now > best.expiresAt ? "expired" : "waiting", expiresAt: best.expiresAt, simulated: true };
  }
  demoRedeem(sandboxId, code) {
    if (!this.demoCodes) this.demoCodes = new Map();
    this.demoWrong = this.demoWrong || new Map();
    if ((this.demoWrong.get(sandboxId) || 0) >= REDEEM_ASHA_FAILS) return { status: 429, body: { error: "code_burned", message: "Too many wrong codes. Ask your ASHA for a new code.", retryable: false } };
    const c = typeof code === "string" && /^\d{6}$/.test(code) ? code : null;
    const rec = c ? this.demoCodes.get(`${sandboxId}:${c}`) : null;
    if (!rec) {
      const n = (this.demoWrong.get(sandboxId) || 0) + 1; this.demoWrong.set(sandboxId, n);
      if (n >= REDEEM_ASHA_FAILS) for (const [k, v] of this.demoCodes) if (v.sandboxId === sandboxId && !v.usedAt) this.demoCodes.delete(k);
      return { status: 404, body: { error: "bad_code", message: "That code is not right.", retryable: false } };
    }
    if (rec.usedAt) return { status: 410, body: { error: "pair_code_used", message: "This code was already used. Ask your ASHA for a new one.", retryable: false } };
    if (Date.now() > rec.expiresAt) return { status: 410, body: { error: "pair_code_expired", message: "This code has expired. Ask your ASHA for a new one.", retryable: false } };
    rec.usedAt = Date.now();
    return { status: 200, body: { ok: true, simulated: true, motherName: "Meena", ashaName: "Rekha Devi" } };
  }
  /** The mother's phone sends the ASHA's id (she picks her name tile) and the code she typed. Wrong guesses are charged to that ASHA. */
  redeem(ashaId, code, ip, oldCookie) {
    if (this.tooMany(this.ipRedeem, ip, REDEEM_IP_FAILS, REDEEM_IP_WINDOW_MS))
      return { status: 429, body: { error: "too_many_attempts", message: "Too many wrong codes from here. Wait and try again.", retryable: true } };
    this.refresh();
    if (this.broken) return { status: 503, body: { error: "auth_unavailable", message: "Pairing is unavailable. Ask the admin.", retryable: true } };
    const aid = typeof ashaId === "string" && USER_RE.test(ashaId) && this.ashaExists(ashaId) ? ashaId : null;
    if (aid && (this.ashaWrong.get(aid) || 0) >= REDEEM_ASHA_FAILS)
      return { status: 429, body: { error: "code_burned", message: "Too many wrong codes. Ask your ASHA for a new code.", retryable: false } };
    const wrong = () => {
      this.tooMany(this.ipRedeem, ip, 1e9, REDEEM_IP_WINDOW_MS, true);
      if (aid) {
        const n = (this.ashaWrong.get(aid) || 0) + 1; this.ashaWrong.set(aid, n);
        if (n >= REDEEM_ASHA_FAILS) this.tx(() => { for (const [k, v] of Object.entries(this.state.codes)) if (v.ashaId === aid && !v.usedAt) delete this.state.codes[k]; }); // burn her live codes
      }
      return { status: 404, body: { error: "bad_code", message: "That code is not right.", retryable: false } };
    };
    const c = typeof code === "string" && /^\d{6}$/.test(code) ? code : null;
    if (!aid || !c) return wrong();
    const key = `${aid}:${c}`, now = Date.now();
    const out = this.tx(() => {                            // re-read inside the lock: two parallel redeems cannot both win
      const rec = own(this.state.codes, key);
      if (!rec) return { miss: true };
      if (rec.usedAt) return { status: 410, body: { error: "pair_code_used", message: "This code was already used. Ask your ASHA for a new one.", retryable: false } };
      if (now > rec.expiresAt) return { status: 410, body: { error: "pair_code_expired", message: "This code has expired. Ask your ASHA for a new one.", retryable: false } };
      const mother = own(this.state.mothers, rec.motherId);
      if (!mother) return { miss: true };
      rec.usedAt = now;                                    // single use
      const replaced = !!this.session(oldCookie)?.motherId;
      if (replaced) this.logout(oldCookie);                // one mother per browser: the old session ends
      const asha = own(this.state.users, mother.ashaId);
      const token = this.newSession({ role: "mother", userId: mother.id, motherId: mother.id, ashaId: mother.ashaId, name: mother.firstName });
      return { status: 200, token, body: { motherId: mother.id, ashaId: mother.ashaId, ashaName: asha?.name || mother.ashaId, replacedSession: replaced } };
    });
    return out.miss ? wrong() : out;                       // used or expired codes are not charged as guesses
  }
  revokeMother(ashaId, motherId, isAdmin = false) {
    const nope = { status: 404, body: { error: "no_such_mother", message: "No such mother for you.", retryable: false } };
    if (!MOTHER_RE.test(motherId || "")) return nope;
    return this.tx(() => {
      const m = own(this.state.mothers, motherId);
      if (!m || (!isAdmin && m.ashaId !== ashaId)) return nope;
      for (const [k, v] of Object.entries(this.state.codes)) if (v.motherId === motherId) delete this.state.codes[k];
      this.endSessionsFor((s) => s.motherId === motherId);
      return { status: 200, body: { ok: true, motherId } };
    });
  }
}

// ---------------------------------------------------------------- authorisation of records
const MOTHER_ACTIONS = new Set(["family_yes", "family_no", "family_no_answer", "family_mode", "handover_repeat", "call_102_sim",
  "mother_departed", "mother_arrived", "family_conditional", "family_nobody", "family_step_failed", "asha_clip_played"]);
const MOTHER_SCOPES = new Set(["share_asha", "speech_processing", "triage"]);
const ASHA_SCOPES = new Set(["share_asha", "speech_processing", "triage", "voice_clip", "asha_message"]);
const CHILD = new Set(["followups", "barriers", "actions", "consents"]);

/** Decide whether this session may write this record. Returns {ok:true, data} (data with forced fields) or {ok:false, reason}. */
export function authorizeRecord(sess, rec, state, auth) {
  const no = (reason) => ({ ok: false, reason });
  const kind = rec?.kind, d = rec?.data;
  if (!d || typeof d !== "object" || Array.isArray(d)) return no("bad data");
  if (typeof d.id !== "string" || !REC_ID_RE.test(d.id)) return no("bad id");
  if (d.caseId !== undefined && (typeof d.caseId !== "string" || !REC_ID_RE.test(d.caseId))) return no("bad id");
  const data = { ...d };
  delete data.demo;                                         // clients never mark demo rows (also dropped by the store)
  const cases = state.cases;
  const full = (k) => (state.counts?.[k] ?? 0) >= SOFT_CAP[k];                 // the store is nearly full: refuse, never evict someone else's rows
  const taken = (k) => { const ex = state.get?.(k, data.id); return !!ex && ex.caseId !== data.caseId; };   // a record id first written elsewhere is not ours to reuse
  const caseOf = (id) => (typeof id === "string" && REC_ID_RE.test(id) ? own(cases, id) : null);
  if (kind === "clips" || kind === "escalations") return no("forbidden");   // clips only via the clip route; escalations are computed by the server
  const lowering = (prev) => prev && RANK[data.level] !== undefined && RANK[prev.level] !== undefined && RANK[data.level] < RANK[prev.level];
  if (sess.role === "asha") {
    if (kind === "cases") {
      const prev = caseOf(data.id);
      if (prev && prev.ashaId !== sess.ashaId) return no("forbidden");
      if (lowering(prev)) return no("level cannot be lowered");
      if (data.motherId !== undefined) {
        const m = auth.mother(data.motherId);
        if (!m || m.ashaId !== sess.ashaId) return no("forbidden");               // an ASHA can only attach her own mothers
        if (m.consent.share_asha !== true) return no("no consent");
        if (prev?.motherId && prev.motherId !== data.motherId) return no("forbidden");
      }
      if (!prev) {
        let n = 0; for (const c of Object.values(cases)) if (c.ashaId === sess.ashaId) n++;
        if (n >= ASHA_CASE_CAP) return no("case limit");
        if (full("cases")) return no("capacity");
      }
      data.ashaId = sess.ashaId;
      return { ok: true, data };
    }
    if (CHILD.has(kind)) {
      if (full(kind)) return no("capacity");
      if (kind !== "cases" && data.caseId && taken(kind)) return no("id taken");
      if (kind === "consents" && data.scope === "asha_message" && !data.caseId) { data.ashaId = sess.ashaId; return { ok: true, data }; }
      const c = caseOf(data.caseId);
      if (!c || c.ashaId !== sess.ashaId) return no("forbidden");
      if (kind === "consents") { if (!ASHA_SCOPES.has(data.scope)) return no("bad scope"); data.ashaId = sess.ashaId; }
      else data.by = sess.ashaId;
      if (kind === "followups" && data.reached === true && data.facility === "other" && cleanStr(data.words, 60).length < 3) return no("facility name required");
      return { ok: true, data };
    }
    return no("forbidden");
  }
  if (sess.role === "mother") {
    const m = auth.mother(sess.motherId);
    if (!m) return no("forbidden");
    if (kind === "cases") {
      if (m.consent.share_asha !== true) return no("no consent");           // R-13: no case without enrolment consent
      // a record composed for ANOTHER mother (an old tab, a queue from a previous pairing) is refused, never re-labelled as hers
      if (data.motherId !== undefined && data.motherId !== m.id) return no("forbidden");
      const prev = caseOf(data.id);
      if (prev && prev.motherId !== m.id) return no("forbidden");
      if (lowering(prev)) return no("level cannot be lowered");
      if (!prev) {
        let n = 0, byAsha = 0; for (const c of Object.values(cases)) { if (c.motherId === m.id) n++; if (c.ashaId === m.ashaId) byAsha++; }
        if (n >= MOTHER_CASE_CAP || byAsha >= ASHA_CASE_CAP) return no("case limit");      // her ASHA's total counts too: many mothers cannot add up to a flood
        if (full("cases")) return no("capacity");
      }
      data.motherId = m.id; data.ashaId = m.ashaId;
      return { ok: true, data };
    }
    if (kind === "barriers" || kind === "actions" || kind === "consents") {
      const c = caseOf(data.caseId);
      if (!c || c.motherId !== m.id) return no("forbidden");
      if (full(kind)) return no("capacity");
      if (taken(kind)) return no("id taken");
      if (kind === "actions" && !MOTHER_ACTIONS.has(data.type)) return no("forbidden");
      if (kind === "consents") { if (!MOTHER_SCOPES.has(data.scope)) return no("bad scope"); delete data.ashaId; }
      else data.by = "mother";                                               // never "asha_..." (caselogic treats that prefix as the ASHA)
      return { ok: true, data };
    }
    return no("forbidden");
  }
  return no("forbidden");                                  // anm and admin write nothing through this route in Phase 1
}

// ---------------------------------------------------------------- scoping of what a session may read
export function visibleCaseIds(sess, state) {
  const ids = new Set();
  for (const c of Object.values(state.cases || {})) {
    if (sess.role === "asha" && c.ashaId === sess.ashaId) ids.add(c.id);
    else if (sess.role === "mother" && c.motherId === sess.motherId) ids.add(c.id);
    else if (sess.role === "admin") ids.add(c.id);
  }
  return ids;
}
export function scopeSnapshot(snap, sess) {
  const ids = visibleCaseIds(sess, snap);
  const out = { clockOffsetMs: snap.clockOffsetMs, serverNow: snap.serverNow };
  for (const k of ["cases", "followups", "barriers", "escalations", "consents", "actions", "clips"]) {
    out[k] = {};
    for (const [id, r] of Object.entries(snap[k] || {})) {
      const mine = k === "cases" ? ids.has(id) : ids.has(r.caseId) || (sess.role === "asha" && r.ashaId === sess.ashaId && !r.caseId);
      if (mine || sess.role === "admin") out[k][id] = r;
    }
  }
  return out;
}
export function canSeeRecord(sess, kind, data, state) {
  if (!sess) return false;
  if (sess.role === "admin") return true;
  if (kind === "cases") return (sess.role === "asha" && data.ashaId === sess.ashaId) || (sess.role === "mother" && data.motherId === sess.motherId);
  if (data.caseId) { const c = state.cases[data.caseId]; return !!c && ((sess.role === "asha" && c.ashaId === sess.ashaId) || (sess.role === "mother" && c.motherId === sess.motherId)); }
  return sess.role === "asha" && data.ashaId === sess.ashaId;
}
