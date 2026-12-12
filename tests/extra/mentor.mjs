#!/usr/bin/env node
// RB2: the mentor entry. One tap starts a throwaway sandbox; sandboxes are isolated, capped, expire, and cannot reach the demo-control or
// speech routes; the default server answers 404 to /api/try. Playbook 2.3.12 "no demo access code... straight-through, easy".
// Real servers on 3985-3989, fresh data folders. No browser needed (the click-through is covered by firstuse/offscript).
import { spawn } from "node:child_process"; import http from "node:http";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [], dirs = [];
async function boot(port, env) {
  const { _dir, ...rest } = env; const dir = _dir || fs.mkdtempSync(path.join(os.tmpdir(), "ss-mentor-")); if (!_dir) dirs.push(dir);
  const child = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SEED_DEMO: "false", SARVAM_API_KEY: "", ...rest }, stdio: "ignore" });
  procs.push(child);
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/health")).ok) break; } catch { /* not yet */ } await sleep(100); }
  return { base, dir, child };
}
const jar = (base) => {
  let cookie = "";
  const call = async (method, p, body, headers = {}) => {
    const r = await fetch(base + p, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
    let j = null; const ct = r.headers.get("content-type") || ""; if (ct.includes("json")) { try { j = await r.json(); } catch { /* */ } } else await r.arrayBuffer();
    return { status: r.status, json: j, headers: r.headers, raw: sc };
  };
  return { get: (p) => call("GET", p), post: (p, b = {}) => call("POST", p, b), cookie: () => cookie, clear: () => { cookie = ""; } };
};
const authFile = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "auth.json"), "utf8"));
const MENTOR = { SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false" };

try {
  // ---------- 1. the default and the kill switch: the entry does not exist ----------
  { const s = await boot(3985, { SS_SECURE: "0" }); const j = jar(s.base);
    const r = await j.post("/api/try", { role: "mother" });
    ok(r.status === 404, "default (legacy) server: POST /api/try is 404", String(r.status)); s.child.kill(); }
  { const s = await boot(3986, { SS_SECURE: "1", DEMO_ADMIN: "false" }); const j = jar(s.base);
    const r = await j.post("/api/try", { role: "mother" }); const c = await j.get("/api/config");
    ok(r.status === 404 && c.json.mentor === false, "secure server WITHOUT SS_MENTOR: /api/try is 404 and config says mentor:false", `${r.status} ${c.json?.mentor}`); s.child.kill(); }
  { const s = await boot(3987, { ...MENTOR, SS_KILL: "try" }); const j = jar(s.base);
    const r = await j.post("/api/try", { role: "asha" }); const c = await j.get("/api/config");
    ok(r.status === 404 && c.json.mentor === false, "SS_KILL=try switches the mentor entry off (404, mentor:false)", `${r.status} ${c.json?.mentor}`); s.child.kill(); }

  // ---------- 2. the main scenario ----------
  const S = await boot(3988, { ...MENTOR, SS_TRY_PER_IP: "40" });
  const cfg = (await jar(S.base).get("/api/config")).json;
  ok(cfg.mode === "secure" && cfg.mentor === true && cfg.demoMother === null, "mentor server: secure mode, mentor:true, no open demo mother", JSON.stringify([cfg.mode, cfg.mentor]));
  const tryPage = await fetch(S.base + "/try"); const html = await tryPage.text();
  ok(tryPage.status === 200 && /id="try"/.test(html) && /Try Suno Saheli/.test(html), "/try is served as a page");
  const tryJs = await (await fetch(S.base + "/js/pages/try.js")).text();
  ok(/fictional/.test(tryJs) && /deleted after 3 hours/.test(tryJs) && /does not save your voice recordings/.test(tryJs), "the page shows the privacy notice: fictional, 3-hour deletion, no recordings saved");

  const A = jar(S.base);
  const startA = await A.post("/api/try", { role: "asha" });
  ok(startA.status === 200 && startA.json.next === "/asha" && /^[A-Z2-9]{5}$/.test(startA.json.sandbox.code), "one tap (no PIN, no keys) starts an ASHA sandbox with a 5-letter code", JSON.stringify(startA.json));
  ok(/HttpOnly/.test(startA.raw || "") && /SameSite=Strict/.test(startA.raw || "") && Number((/Max-Age=(\d+)/.exec(startA.raw || "") || [])[1]) <= 3 * 3600, "the session is an HttpOnly cookie that lasts at most 3 hours", startA.raw);
  const meA = (await A.get("/api/me")).json;
  ok(meA.role === "asha" && meA.name === "Rekha Devi" && meA.sandbox?.code === startA.json.sandbox.code, "/api/me shows the sandbox ASHA and the code");
  const stateA = (await A.get("/api/state")).json;
  const idsA = Object.keys(stateA.cases);
  ok(idsA.length === 1 && idsA[0].startsWith("c_try") && /sample/.test(stateA.cases[idsA[0]].motherName), "her list is never empty: one labelled sample case", idsA.join());
  ok((await A.get("/api/mothers")).json.mothers.length === 1, "she has one fictional mother");

  // a second visitor is a different sandbox
  const B = jar(S.base);
  const startB = await B.post("/api/try", { role: "asha" });
  ok(startB.status === 200 && startB.json.sandbox.code !== startA.json.sandbox.code, "a second visitor gets a different sandbox");
  const idsB = Object.keys((await B.get("/api/state")).json.cases);
  ok(idsB.length === 1 && idsB[0] !== idsA[0], "visitor B sees only B's own case, never A's", `${idsA} vs ${idsB}`);
  const forge = await B.post("/api/records", { records: [{ kind: "followups", data: { id: "f_forge_1", caseId: idsA[0], at: Date.now(), reached: false, by: "x" } }] });
  ok(forge.json.accepted.length === 0 && forge.json.rejected.length === 1, "B cannot write onto A's case", JSON.stringify(forge.json));

  // switching role inside the same sandbox, and joining from a second device
  const sw = await A.post("/api/try", { role: "mother" });
  const meM = (await A.get("/api/me")).json;
  ok(sw.status === 200 && sw.json.next === "/" && meM.role === "mother" && meM.sandbox.code === startA.json.sandbox.code, "the same visitor can switch to the mother's view of the SAME sandbox");
  const caseId = "c_mentor_t1";
  const put = await A.post("/api/records", { records: [{ kind: "cases", data: { id: caseId, createdAt: Date.now(), updatedAt: Date.now(), motherName: "Sunita", village: "Bakraur", months: 8, level: "RED", signs: ["bleeding"], denied: [], herWords: "khoon aa raha hai" } }] });
  ok(put.json.accepted.includes(caseId), "the sandbox mother can raise a case", JSON.stringify(put.json));
  const C = jar(S.base);
  const join = await C.post("/api/try", { role: "asha", join: startA.json.sandbox.code.toLowerCase() });
  const idsC = Object.keys((await C.get("/api/state")).json.cases);
  ok(join.status === 200 && idsC.includes(caseId), "a second device joins with the code and sees the mother's alert (both sides at once)", idsC.join());
  const bad = await jar(S.base).post("/api/try", { role: "asha", join: "ZZZZZ" }); const bad2 = await jar(S.base).post("/api/try", { role: "asha", join: "x'; drop" });
  ok(bad.status === 404 && bad2.status === 404 && bad.json.error === "bad_code", "a wrong or malformed join code is refused with a plain message", `${bad.status} ${bad2.status}`);
  ok((await jar(S.base).post("/api/try", { role: "doctor" })).status === 400, "an unknown role is a 400, not a crash");
  ok((await jar(S.base).post("/api/try", "{not json")).status === 400, "bad JSON is a 400, not a crash");

  // ---------- 3. what a sandbox visitor cannot reach ----------
  for (const [m, p] of [["POST", "/api/demo/reset"], ["POST", "/api/demo/seed"], ["POST", "/api/clock"]]) {
    const r = await C.post(p, {}); const anon = await jar(S.base).post(p, {});
    ok(r.status === 403 && (anon.status === 401 || anon.status === 403), `${p} is closed to a sandbox visitor (${r.status}) and to a stranger (${anon.status})`);
  }
  ok((await C.post("/api/stt", {})).status === 403 && (await C.post("/api/tts", {})).status === 403, "/api/stt and /api/tts stay 403 (nothing she says leaves this server)");
  ok((await jar(S.base).get("/api/state")).status === 401, "a stranger with no cookie reads nothing (401)");
  const login = await jar(S.base).post("/api/login", { id: startA.json.sandbox ? "try_" + "000000" : "", pin: "123456" });
  const sbId = Object.keys(authFile(S.dir).users).find((u) => u.startsWith("try_"));
  const guess = await jar(S.base).post("/api/login", { id: sbId, pin: "000000" });
  ok(login.status === 401 && guess.status === 401, "no PIN opens a sandbox ASHA: her PIN was thrown away (401)");
  const upload = await C.post("/api/clips/v_Abcdefgh12345678?scope=asha_message", {});
  ok(upload.status === 403 && upload.json.error === "disabled", "a sandbox ASHA cannot store a recording", `${upload.status} ${upload.json?.error}`);
  const clipMeta = (await C.get("/api/me/asha-clip")).json;
  ok(clipMeta.clip?.clipId === "v_SharedRolePlay1", "the family step has a voice: the one shared role-play recording", JSON.stringify(clipMeta));
  const clipGet = await fetch(S.base + "/api/clips/v_SharedRolePlay1", { headers: { cookie: C.cookie() } });
  ok(clipGet.status === 200 && /audio\/mpeg/.test(clipGet.headers.get("content-type")) && (await clipGet.arrayBuffer()).byteLength > 10000, "the shared clip plays for a sandbox visitor (200, audio/mpeg)");
  ok((await fetch(S.base + "/api/clips/v_SharedRolePlay1")).status === 401, "the shared clip is not open to a stranger (401)");

  // ---------- 4. the record cap: one visitor cannot fill the store ----------
  const D = jar(S.base); await D.post("/api/try", { role: "mother" });
  const recs = [{ kind: "cases", data: { id: "c_flood_0", createdAt: Date.now(), updatedAt: Date.now(), motherName: "S", village: "B", months: 8, level: "YELLOW", signs: [], denied: [], herWords: "x" } }];
  for (let i = 0; i < 90; i++) recs.push({ kind: "actions", data: { id: `a_flood_${i}`, caseId: "c_flood_0", at: Date.now(), type: "family_yes" } });
  const flood = await D.post("/api/records", { records: recs });
  ok(flood.json.accepted.length < 60 && flood.json.rejected.some((x) => x.reason === "sandbox full"), "a flood of 91 records is cut at the sandbox cap with a plain reason", `${flood.json.accepted.length} accepted`);
  const stD = (await D.get("/api/state")).json; const rows = Object.keys(stD.cases).length + Object.keys(stD.actions).length;
  ok(rows <= 60, "the sandbox holds at most 60 records", String(rows));

  // ---------- 5. the cap of live sandboxes (30) and the per-IP limit ----------
  const jars = [A, B, C, D];
  let i = 4, last = null;
  for (; i < 32; i++) { const j = jar(S.base); last = await j.post("/api/try", { role: "mother" }); jars.push(j); if (last.status !== 200) break; }
  ok(last.status === 200, "31 sandboxes can be started in a row (the oldest is retired to make room)", String(last?.status));
  const live = Object.values(authFile(S.dir).users).filter((u) => u.sandbox).length;
  ok(live <= 30, "never more than 30 live sandboxes", String(live));
  const evicted = await A.get("/api/state");
  ok(evicted.status === 401, "the retired sandbox's session ends cleanly (401, so the page sends the visitor back to /try)", String(evicted.status));
  await sleep(400);
  const db = JSON.parse(fs.readFileSync(path.join(S.dir, "db.json"), "utf8"));
  ok(!Object.keys(db.cases).includes(idsA[0]) && !Object.keys(db.cases).includes(caseId), "its records are gone from the store too (no orphaned rows)");
  let limited = null; for (let k = 0; k < 15; k++) { limited = await jar(S.base).post("/api/try", { role: "mother" }); if (limited.status === 429) break; }
  ok(limited.status === 429 && limited.json.retryable === true, "after the per-IP limit the answer is a polite 429 that says to wait", String(limited.status));
  S.child.kill();

  // ---------- 6. expiry: an expired sandbox ends and is swept ----------
  const E = await boot(3989, { ...MENTOR, SS_SANDBOX_TTL_MS: "1500" });
  const e1 = jar(E.base); await e1.post("/api/try", { role: "asha" });
  ok((await e1.get("/api/me")).status === 200, "a fresh sandbox works");
  await sleep(2200);
  ok((await e1.get("/api/me")).status === 401, "after its time is up the session is refused (401)");
  const e2 = jar(E.base); await e2.post("/api/try", { role: "asha" });
  await sleep(500);
  const users = Object.values(authFile(E.dir).users).filter((u) => u.sandbox);
  const dbE = JSON.parse(fs.readFileSync(path.join(E.dir, "db.json"), "utf8"));
  ok(users.length === 1 && Object.keys(dbE.cases).length === 1, "the next start sweeps the expired sandbox: 1 sandbox and 1 case remain", `${users.length} users, ${Object.keys(dbE.cases).length} cases`);
  E.child.kill();

  // ---------- 7. verifier findings D1 to D4 (lane X): a hostile address, enrolling, open streams, and the 3-hour promise ----------
  const fromIp = (ip, port, method, p, body, cookie) => new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const rq = http.request({ host: "127.0.0.1", port, localAddress: ip, method, path: p, headers: { ...(data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}), ...(cookie ? { cookie } : {}) } }, (rs) => {
      let t = ""; rs.on("data", (c) => { t += c; }); rs.on("end", () => { let j = null; try { j = JSON.parse(t); } catch { /* */ } resolve({ status: rs.statusCode, json: j, cookie: (rs.headers["set-cookie"] || [""])[0].split(";")[0] }); });
    });
    rq.on("error", reject); if (data) rq.write(data); rq.end();
  });
  const X = await boot(3985, { ...MENTOR, SS_TRY_PER_IP: "200" });
  const mentors = [];
  for (const ip of ["127.0.0.11", "127.0.0.12", "127.0.0.13", "127.0.0.14"]) { const r = await fromIp(ip, 3985, "POST", "/api/try", { role: "asha" }); mentors.push(r.cookie); }
  for (let k = 0; k < 40; k++) await fromIp("127.0.0.99", 3985, "POST", "/api/try", { role: "mother", fresh: true });
  const alive = []; for (const c of mentors) alive.push((await fromIp("127.0.0.11", 3985, "GET", "/api/me", undefined, c)).status);
  ok(alive.every((st) => st === 200), "D1: one hostile address starting 40 sandboxes does not end the four other mentors' sandboxes", alive.join(","));
  const liveX = Object.values(authFile(X.dir).users).filter((u) => u.sandbox).length;
  ok(liveX <= 4 + 10, "D1: that address holds at most its own 10 live sandboxes", String(liveX));
  const en = await fromIp("127.0.0.11", 3985, "POST", "/api/mothers", { firstName: "Asha", village: "Bakraur", months: 5, ageBand: "18_plus" }, mentors[0]);
  const pc = await fromIp("127.0.0.11", 3985, "POST", "/api/pair/code", { motherId: "m_x" }, mentors[0]);
  ok(en.status === 403 && pc.status === 403, "D2: a sandbox ASHA cannot enrol a mother or issue a pairing code (403, 403)", `${en.status} ${pc.status}`);
  const aborts = [], codes = [];
  for (let k = 0; k < 7; k++) { const ac = new AbortController(); aborts.push(ac); const r = await fetch(X.base + "/api/events", { headers: { cookie: mentors[1] }, signal: ac.signal }); codes.push(r.status); }
  aborts.forEach((a) => a.abort());
  ok(codes.slice(0, 5).every((c) => c === 200) && codes.slice(5).every((c) => c === 429), "D4: at most 5 live streams per login; the 6th and 7th get a polite 429", codes.join(","));
  X.child.kill(); await sleep(300);
  const R = await boot(3988, { ...MENTOR, SS_SANDBOX_TTL_MS: "1500" });
  await jar(R.base).post("/api/try", { role: "asha" }); R.child.kill(); await sleep(2500);
  const R2 = await boot(3988, { SS_SECURE: "1", DEMO_ADMIN: "false", SS_KILL: "try", _dir: R.dir });
  const left = Object.values(authFile(R.dir).users).filter((u) => u.sandbox).length;
  ok(left === 0, "D3: an expired sandbox is deleted at the next start even when mentor mode is switched off", String(left));
  R2.child.kill();
  // ---------- 8. lane E (2026-12-13): the two-window connection ----------
  { const E = await boot(3989, { ...MENTOR, SS_TRY_PER_IP: "40" });
    const none = await jar(E.base).get("/api/try/recent");
    ok(none.status === 200 && !none.json.code, "E: /api/try/recent with no demo running answers {} (nothing to join)");
    const a = jar(E.base); const sa = await a.post("/api/try", { role: "asha" });
    ok(sa.json.created === true, "E: the first tap reports created:true");
    const rec = await jar(E.base).get("/api/try/recent");
    ok(rec.json.code === sa.json.sandbox.code && Object.keys(rec.json).sort().join() === "code,expiresAt", "E: a window with no login on this laptop is offered the running demo's code (and nothing else)", JSON.stringify(rec.json));
    const spoof = await fromIp("127.0.0.77", 3989, "GET", "/api/try/recent", undefined, "");
    ok(spoof.status === 200 && !spoof.json.code, "E: any address other than the laptop's own 127.0.0.1 / ::1 gets {} (a venue network never sees a code)", JSON.stringify(spoof.json));
    const sw = await a.post("/api/try", { role: "mother" }); ok(sw.json.created === false && sw.json.sandbox.code === sa.json.sandbox.code, "E: switching role in the window reports created:false and keeps the code");
    const j = jar(E.base); const sj = await j.post("/api/try", { role: "mother", join: sa.json.sandbox.code }); ok(sj.json.created === false, "E: joining by code reports created:false");
    const fr = await a.post("/api/try", { role: "asha", fresh: true });
    ok(fr.json.created === true && fr.json.sandbox.code !== sa.json.sandbox.code, "E: Start over (fresh) makes a new code");
    ok((await j.get("/api/me")).status === 401, "E: Start over retires the OLD demo, so the other window is told it ended (401), not left in a stale demo");
    ok((await jar(E.base).post("/api/try", { role: "asha", join: sa.json.sandbox.code })).status === 404, "E: the old code no longer joins (404 bad_code)");
    const live = Object.values(authFile(E.dir).users).filter((u) => u.sandbox).length; ok(live === 1, "E: exactly one live demo after Start over", String(live));
    // a joiner cannot retire a demo another address started
    const k = jar(E.base); const sk = await k.post("/api/try", { role: "asha" });
    const spy = await fromIp("127.0.0.55", 3989, "POST", "/api/try", { role: "mother", join: sk.json.sandbox.code }, "");
    ok(spy.status === 200, "E: (setup) a joiner from another address joins by code");
    await fromIp("127.0.0.55", 3989, "POST", "/api/try", { role: "mother", fresh: true }, spy.cookie);
    ok((await k.get("/api/me")).status === 200, "E: a joiner's Start over does NOT retire a demo another address started");
    E.child.kill(); }
} catch (e) { failed++; console.log("  ✗ test crashed:", e.stack || e); }
finally { for (const p of procs) { try { p.kill(); } catch { /* gone */ } } await sleep(200); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); }
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} mentor-entry checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
