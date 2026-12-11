#!/usr/bin/env node
// V4 Phase 1, second test file: one check per defect an independent adversarial reviewer found (D1..D11 + blind spots).
// Throwaway servers on ports 3974-3977, fresh data dirs, fictional data only. Additive; touches no pinned test.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const servers = [];
function start(port, env = {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-atk-"))) {
  const log = [];
  const p = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SS_SECURE: "1", SEED_DEMO: "true", ...env } });
  p.stdout.on("data", (b) => log.push(String(b))); p.stderr.on("data", (b) => log.push(String(b)));
  const s = { p, dir, log, base: `http://127.0.0.1:${port}`, port }; servers.push(s); return s;
}
async function ready(s) { for (let i = 0; i < 60; i++) { try { if ((await fetch(s.base + "/health")).ok) return; } catch { /* wait */ } await sleep(100); } throw new Error("server did not start"); }
const stop = async (s) => { s.p.kill(); await sleep(300); };
const provArgs = (s, args) => spawnSync(process.execPath, ["tools/provision.mjs", ...args], { cwd: ROOT, env: { ...process.env, DATA_DIR: s.dir }, encoding: "utf8" });
const pinOf = (r) => /: (\d{6})\b/.exec(r.stdout)?.[1];
async function call(s, method, url, { body, cookie, headers, raw } = {}) {
  const r = await fetch(s.base + url, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* */ }
  const sc = r.headers.get("set-cookie");
  return { status: r.status, json, text, cookie: sc ? sc.split(";")[0] : null, setCookie: sc };
}
async function login(s, id, pin) { return (await call(s, "POST", "/api/login", { body: { id, pin } })).cookie; }
function openStream(s, cookie) {
  const ac = new AbortController(); const o = { text: "", ended: false };
  o.done = fetch(s.base + "/api/events", { headers: { Cookie: cookie }, signal: ac.signal }).then(async (r) => {
    const rd = r.body.getReader(), dec = new TextDecoder();
    try { for (;;) { const { value, done } = await rd.read(); if (done) break; o.text += dec.decode(value); } } catch { /* aborted */ }
    o.ended = true;
  });
  o.abort = () => ac.abort();
  return o;
}
const T = Date.now();
const caseRec = (id, extra = {}) => ({ kind: "cases", data: { id, createdAt: T, updatedAt: T, level: "RED", motherName: "FICTIONAL", signs: ["bleeding"], ...extra } });

try {
  // =================== main server
  const s = start(3974, { SS_PAIR_TTL_MS: "60000" }); await ready(s);
  const pins = {}; for (const [id, role] of [["asha_rekha", "asha"], ["asha_sunaina", "asha"], ["asha_pushpa", "asha"], ["admin1", "admin"]]) pins[id] = pinOf(provArgs(s, ["--user", id, "--role", role, "--name", id]));
  const rek = await login(s, "asha_rekha", pins.asha_rekha), sun = await login(s, "asha_sunaina", pins.asha_sunaina), adm = await login(s, "admin1", pins.admin1);
  const mkMother = async (ck, consent) => (await call(s, "POST", "/api/mothers", { cookie: ck, body: { firstName: "FICTIONAL", village: "FICTIONAL", months: 8, ageBand: "18_plus", consent } })).json;
  const pair = async (ck, m, ashaId) => { const c = (await call(s, "POST", "/api/pair/code", { cookie: ck, body: { motherId: m.id } })).json.code; return (await call(s, "POST", "/api/pair/redeem", { body: { ashaId, code: c } })).cookie; };
  const mA = await mkMother(rek, { share_asha: true, fictional: true }), mNo = await mkMother(rek, { share_asha: false, fictional: true }), mS = await mkMother(sun, { share_asha: true, fictional: true });
  const ckA = await pair(rek, mA, "asha_rekha");

  // D1 flood: a mother cannot create unlimited cases, and cannot evict another ASHA's real case
  await call(s, "POST", "/api/records", { cookie: sun, body: { records: [caseRec("c_victim001", { ashaId: "asha_sunaina" })] } });
  const batch = Array.from({ length: 30 }, (_, i) => caseRec(`c_flood${String(i).padStart(4, "0")}`));
  const fl = await call(s, "POST", "/api/records", { cookie: ckA, body: { records: batch } });
  ok(fl.json.accepted.length === 20 && fl.json.rejected.length === 10 && fl.json.rejected.every((r) => r.reason === "case limit"), "D1 a mother is capped at 20 cases; the rest are rejected 'case limit'", JSON.stringify(fl.json.rejected?.slice(0, 1)));
  let quota = 0; for (let i = 0; i < 8; i++) quota = (await call(s, "POST", "/api/records", { cookie: ckA, body: { records: Array.from({ length: 25 }, (_, k) => caseRec(`c_fl${i}x${String(k).padStart(3, "0")}`)) } })).status;
  ok(quota === 429, "D1 a session that writes more than 150 records in 10 minutes gets 429 rate_limited", String(quota));
  ok(!!(await call(s, "GET", "/api/state", { cookie: sun })).json.cases.c_victim001, "D1 another ASHA's real case survives the flood");

  // blind spots M1/M2: existing-case ownership, and the downgrade rule
  ok((await call(s, "POST", "/api/records", { cookie: rek, body: { records: [caseRec("c_seed05")] } })).json.rejected[0]?.reason === "forbidden", "M1 an ASHA cannot overwrite another ASHA's existing case by reusing its id");
  const ckS = await pair(sun, mS, "asha_sunaina");
  ok((await call(s, "POST", "/api/records", { cookie: ckS, body: { records: [caseRec("c_flood0000")] } })).json.rejected[0]?.reason === "forbidden", "M2 a mother cannot overwrite another mother's existing case by reusing its id");
  const low = await call(s, "POST", "/api/records", { cookie: ckA, body: { records: [caseRec("c_flood0000", { level: "GREEN", updatedAt: T + 5000 })] } });
  ok(low.json.rejected[0]?.reason === "level cannot be lowered", "a mother cannot rewrite her RED case as GREEN");
  ok((await call(s, "POST", "/api/records", { cookie: rek, body: { records: [caseRec("c_seed01", { level: "GREEN", updatedAt: T + 9000 })] } })).json.rejected[0]?.reason === "level cannot be lowered", "an ASHA cannot lower a case either");

  // D4/D5: an ASHA cannot attach a case to another ASHA's mother, nor to a mother who declined sharing
  ok((await call(s, "POST", "/api/records", { cookie: rek, body: { records: [caseRec("c_inject001", { motherId: mS.id })] } })).json.rejected[0]?.reason === "forbidden", "D4 an ASHA cannot inject a case into another ASHA's mother");
  ok((await call(s, "POST", "/api/records", { cookie: rek, body: { records: [caseRec("c_noconsent1", { motherId: mNo.id })] } })).json.rejected[0]?.reason === "no consent", "D5 an ASHA cannot save a case for a mother who declined sharing");
  ok((await call(s, "POST", "/api/records", { cookie: rek, body: { records: [{ kind: "followups", data: { id: "f_short0001", caseId: "c_seed01", at: T, reached: true, facility: "other", words: "ab" } }] } })).json.rejected[0]?.reason === "facility name required", "a 2-character facility name is not a name");

  // D10 odd types never give a 500
  const odd = await call(s, "POST", "/api/records", { cookie: rek, body: { records: [{ kind: "actions", data: { id: { toString: "x" }, caseId: "c_seed01" } }, { kind: "actions", data: { id: "a_odd00001", caseId: { a: 1 } } }, { kind: "cases", data: null }, null, 7, { kind: "__proto__", data: { id: "x_proto0001" } }, { kind: "actions", data: { id: "a_proto0001", caseId: "__proto__" } }] } });
  ok(odd.status === 200 && odd.json.accepted.length === 0 && odd.json.rejected.length === 7, "D10 odd types in a batch are rejected one by one, never a 500", `${odd.status} ${odd.text.slice(0, 120)}`);
  ok((await call(s, "POST", "/api/login", { raw: "null" })).status === 401 && (await call(s, "POST", "/api/login", { body: { id: "__proto__", pin: "1" } })).status === 401 && (await call(s, "POST", "/api/login", { body: { id: ["a"], pin: {} } })).status === 401, "D10 login with null, '__proto__', array or object input gives 401, not 500");

  // D8 enumeration: a locked id looks exactly like an unknown id
  for (let i = 0; i < 5; i++) await call(s, "POST", "/api/login", { body: { id: "asha_pushpa", pin: "000000" === pins.asha_pushpa ? "111111" : "000000" } });
  const lockedR = await call(s, "POST", "/api/login", { body: { id: "asha_pushpa", pin: "123456" } }), unk = await call(s, "POST", "/api/login", { body: { id: "asha_nobody", pin: "123456" } });
  ok(lockedR.status === unk.status && lockedR.text === unk.text, "D8 a locked id and an unknown id give byte-identical responses");

  // D9 config
  const cfg = (await call(s, "GET", "/api/config")).json;
  ok(cfg.demoMother === null && Object.keys(cfg.ashaMessages).length === 0 && Array.isArray(cfg.ashas), "D9 /api/config shows names for the pairing tiles but no demo mother or clip ids in secure mode");

  // D2 revoked streams are closed
  const mB = await mkMother(rek, { share_asha: true, fictional: true }); const ckB = await pair(rek, mB, "asha_rekha");
  const strm = openStream(s, ckB); await sleep(500);
  await call(s, "DELETE", `/api/pair/${mB.id}`, { cookie: rek });
  for (let i = 0; i < 40 && !strm.ended; i++) await sleep(250);
  ok(strm.ended, "D2 a live stream is closed after the mother's pairing is revoked (within the 5 s heartbeat)");
  // D2 the window before the heartbeat: right after revocation the stream must receive NOTHING more
  const mW = await mkMother(rek, { share_asha: true, fictional: true }); const ckW = await pair(rek, mW, "asha_rekha");
  await call(s, "POST", "/api/records", { cookie: ckW, body: { records: [caseRec("c_window001")] } });
  const strmW = openStream(s, ckW); await sleep(500);
  await call(s, "DELETE", `/api/pair/${mW.id}`, { cookie: rek });
  await call(s, "POST", "/api/records", { cookie: rek, body: { records: [{ kind: "actions", data: { id: "a_window001", caseId: "c_window001", at: T, type: "asha_ack" } }] } });
  await sleep(700);
  ok(!strmW.text.includes("a_window001"), "D2 an event written right after revocation never reaches the revoked stream");
  strmW.abort();
  const strmL = openStream(s, sun); await sleep(500);
  await call(s, "POST", "/api/logout", { cookie: sun });
  for (let i = 0; i < 40 && !strmL.ended; i++) await sleep(250);
  ok(strmL.ended, "D2 a live stream is closed after logout");

  // cookies: two competing cookies and junk are refused
  const tok = rek.split("=")[1];
  ok((await call(s, "GET", "/api/me", { headers: { Cookie: `ss_sess=${"0".repeat(64)}; ss_sess=${tok}` } })).status === 401 && (await call(s, "GET", "/api/me", { headers: { Cookie: `ss_sess=${tok}; ss_sess=${"0".repeat(64)}` } })).status === 401, "two ss_sess cookies in one request are refused whichever comes first");

  // PIN not stored in clear anywhere in auth.json (walks every string)
  const strings = []; (function walk(o) { if (typeof o === "string") strings.push(o); else if (o && typeof o === "object") Object.entries(o).forEach(([k, v]) => { strings.push(k); walk(v); }); })(JSON.parse(fs.readFileSync(path.join(s.dir, "auth.json"), "utf8")));
  ok(!Object.values(pins).some((p) => strings.includes(p)), "no PIN appears as any string in auth.json");
  // D3: pairing denial of service must not hit other ASHAs
  // (done on its own server below, with distinct client IPs)

  // D11 lost updates: provisioning while the server writes
  const N = 12, M = 40;
  const provs = Array.from({ length: N }, (_, i) => new Promise((res) => { const c = spawn(process.execPath, ["tools/provision.mjs", "--user", `asha_race${String(i).padStart(2, "0")}`, "--role", "asha", "--name", "R"], { cwd: ROOT, env: { ...process.env, DATA_DIR: s.dir } }); c.on("close", res); }));
  const mothers = Array.from({ length: M }, () => mkMother(rek, { share_asha: true, fictional: true }));
  await Promise.all([...provs, ...mothers]);
  const after = JSON.parse(fs.readFileSync(path.join(s.dir, "auth.json"), "utf8"));
  const users = Object.keys(after.users).filter((u) => u.startsWith("asha_race")).length, mothersN = Object.keys(after.mothers).length;
  ok(users === N, `D11 all ${N} users created while the server was writing survive`, `${users}/${N}`);
  ok(mothersN >= M + 4, `D11 all ${M} mothers created while the tool was writing survive`, `${mothersN}`);
  // H1 (reviewer 2): a level cannot be lowered even inside ONE batch
  const h1 = await call(s, "POST", "/api/records", { cookie: rek, body: { records: [caseRec("c_h1test001", { updatedAt: T + 1 }), caseRec("c_h1test001", { level: "GREEN", updatedAt: T + 2 })] } });
  ok(h1.json.rejected[0]?.reason === "level cannot be lowered" && (await call(s, "GET", "/api/state", { cookie: rek })).json.cases.c_h1test001?.level === "RED", "H1 RED then GREEN in the same batch: the GREEN is rejected and the case stays RED");
  const mHm = await mkMother(rek, { share_asha: true, fictional: true }); const ckH = await pair(rek, mHm, "asha_rekha");
  const h1m = await call(s, "POST", "/api/records", { cookie: ckH, body: { records: [caseRec("c_h1mom0001", { updatedAt: T + 1 }), caseRec("c_h1mom0001", { level: "YELLOW", updatedAt: T + 2 })] } });
  ok(h1m.json.rejected[0]?.reason === "level cannot be lowered", "H1 the same holds for a mother's batch (RED then YELLOW)");
  const h1y = await call(s, "POST", "/api/records", { cookie: rek, body: { records: [caseRec("c_h1yel0001", { level: "YELLOW", updatedAt: T + 1 }), caseRec("c_h1yel0001", { level: "RED", updatedAt: T + 2 })] } });
  ok(h1y.json.accepted.length === 2, "raising a level inside a batch (YELLOW then RED) is allowed");
  // speech providers are off in secure mode (no case word or name may leave this server)
  ok((await call(s, "POST", "/api/tts", { cookie: rek, body: { text: "FICTIONAL" } })).status === 403 && (await call(s, "POST", "/api/stt", { cookie: rek, body: {} })).status === 403, "AC-58e /api/tts and /api/stt answer 403 in secure mode even for a logged-in ASHA");
  // a clip id cannot be probed
  const sun2 = await login(s, "asha_sunaina", pins.asha_sunaina);
  ok((await call(s, "GET", "/api/clips/v_seedrekha01", { cookie: sun2 })).status === 404 && (await call(s, "GET", "/api/clips/v_doesnotexist1", { cookie: sun2 })).status === 404, "another ASHA gets the same 404 for someone's clip and for a missing clip");
  // M3 (Phase 2 review): a mother is only ever served HER OWN ASHA's recording
  const clipA = (await call(s, "GET", "/api/me/asha-clip", { cookie: ckA })).json, clipS = (await call(s, "GET", "/api/me/asha-clip", { cookie: ckS })).json;
  ok(clipA.clip?.clipId === "v_seedrekha01" && clipA.clip.ashaId === "asha_rekha", "a Rekha mother is offered Rekha's recording");
  ok(clipS.clip === null, "a Sunaina mother (Sunaina has no recording) is offered NO clip, never Rekha's");
  // re-provisioning an existing user ends her old sessions
  const pt = pinOf(provArgs(s, ["--user", "asha_tmpusr", "--role", "asha", "--name", "T"])); const ckT = await login(s, "asha_tmpusr", pt);
  const beforeRe = (await call(s, "GET", "/api/me", { cookie: ckT })).status; provArgs(s, ["--user", "asha_tmpusr", "--role", "asha", "--name", "T"]);
  ok(beforeRe === 200 && (await call(s, "GET", "/api/me", { cookie: ckT })).status === 401, "provisioning an existing id ends its old sessions");
  // M1 (reviewer 2): the stale-lock rules, with a real lock file
  const lockF = path.join(s.dir, "auth.json.lock");
  fs.writeFileSync(lockF, ""); const t0l = Date.now();
  const busy = await call(s, "POST", "/api/login", { body: { id: "asha_rekha", pin: pins.asha_rekha } });
  ok(busy.status === 503 && busy.json.retryable === true && Date.now() - t0l < 6000, "a fresh lock file gives a retryable 503 within a few seconds (not a 500)");
  const old = new Date(Date.now() - 60000); fs.utimesSync(lockF, old, old);
  ok((await call(s, "POST", "/api/login", { body: { id: "asha_rekha", pin: pins.asha_rekha } })).status === 200 && !fs.existsSync(lockF), "a lock older than 10 s is treated as stale: it is removed and login works");
  // the Secure cookie flag is set behind an https proxy and only then
  const sc = await call(s, "POST", "/api/login", { body: { id: "asha_rekha", pin: pins.asha_rekha }, headers: { "X-Forwarded-Proto": "https" } });
  ok(!/;\s*Secure/i.test(sc.setCookie), "without TRUST_PROXY an X-Forwarded-Proto header does not add Secure (it is client-controlled)");
  await stop(s);

  // =================== D3: pairing guess budget is charged to the targeted ASHA, not to everyone
  const s3 = start(3975, { TRUST_PROXY: "1" }); await ready(s3);
  const p3 = { r: pinOf(provArgs(s3, ["--user", "asha_rekha", "--role", "asha", "--name", "R"])), s: pinOf(provArgs(s3, ["--user", "asha_sunaina", "--role", "asha", "--name", "S"])) };
  const xff = (n) => ({ "X-Forwarded-For": `10.0.${n >> 8}.${n & 255}` });
  const lg = async (id, pin, n) => (await call(s3, "POST", "/api/login", { body: { id, pin }, headers: xff(n) })).cookie;
  const r3 = await lg("asha_rekha", p3.r, 1), s3c = await lg("asha_sunaina", p3.s, 2);
  const mk3 = async (ck, n) => (await call(s3, "POST", "/api/mothers", { cookie: ck, headers: xff(n), body: { firstName: "F", village: "F", ageBand: "18_plus", consent: { share_asha: true, fictional: true } } })).json;
  const code3 = async (ck, m, n) => (await call(s3, "POST", "/api/pair/code", { cookie: ck, headers: xff(n), body: { motherId: m.id } })).json.code;
  const mR = await mk3(r3, 3), mSu = await mk3(s3c, 4);
  const cR = await code3(r3, mR, 5), cS = await code3(s3c, mSu, 6);
  const wrong = cR === "000000" ? "000001" : "000000"; const st = [];
  for (let i = 0; i < 6; i++) st.push((await call(s3, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: wrong }, headers: xff(100 + i) })).status);   // six different IPs
  ok(st.slice(0, 5).every((x) => x === 404) && st[5] === 429, "D3 five wrong codes against one ASHA burn her live codes; the sixth is 429 even from a new IP", st.join());
  ok((await call(s3, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cR }, headers: xff(200) })).status === 429, "D3 her burned code is refused");
  ok((await call(s3, "POST", "/api/pair/redeem", { body: { ashaId: "asha_sunaina", code: cS }, headers: xff(201) })).status === 200, "D3 another ASHA's pairing is NOT blocked by an attack on Rekha");
  const cR2 = await code3(r3, mR, 7);
  ok((await call(s3, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cR2 }, headers: xff(202) })).status === 200, "D3 re-issuing a code restores pairing for the attacked ASHA");
  ok((await call(s3, "POST", "/api/pair/redeem", { body: { ashaId: "asha_sunaina", code: cR2 }, headers: xff(203) })).status === 404, "a code only works with the ASHA id it was issued for");
  const reuseTwice = []; const cR3 = await code3(r3, mR, 8);
  await call(s3, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cR3 }, headers: xff(210) });
  for (let i = 0; i < 6; i++) reuseTwice.push((await call(s3, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cR3 }, headers: xff(211) })).status);
  ok(reuseTwice.every((x) => x === 410), "D3 double-tapping a used code is not charged as a guess (stays 410, never 429)");
  // D7 XFF spoofing: only the LAST entry (our proxy's) counts; rotating the client-controlled first entry does not escape the per-IP limit
  const codes = []; for (let i = 0; i < 25; i++) codes.push((await call(s3, "POST", "/api/login", { body: { id: `asha_nobody${i}`, pin: "1" }, headers: { "X-Forwarded-For": `${i}.9.9.9, 7.7.7.7` } })).status);
  ok(codes.slice(0, 18).every((x) => x === 401) && codes.slice(-3).every((x) => x === 429), "D7 rotating the first X-Forwarded-For entry does not reset the per-IP login limit", codes.join());
  await stop(s3);

  // =================== D6 + restart: corrupt auth.json fails closed and is never overwritten; sessions survive a restart
  const s4 = start(3976); await ready(s4);
  const pin4 = pinOf(provArgs(s4, ["--user", "asha_rekha", "--role", "asha", "--name", "R"]));
  const ck4 = await login(s4, "asha_rekha", pin4);
  await stop(s4);
  const s4b = start(3976, {}, s4.dir); await ready(s4b);
  ok((await call(s4b, "GET", "/api/me", { cookie: ck4 })).status === 200, "a session survives a server restart");
  await stop(s4b);
  const f = path.join(s4.dir, "auth.json"); fs.writeFileSync(f, '{"users": {"asha_rekha": '); // truncated
  const s4c = start(3976, {}, s4.dir); await ready(s4c);
  const bl = await call(s4c, "POST", "/api/login", { body: { id: "asha_rekha", pin: pin4 } });
  ok(bl.status === 503 && (await call(s4c, "GET", "/api/me", { cookie: ck4 })).status === 401, "D6 a corrupt auth.json fails closed (login 503, old cookie refused)");
  ok(fs.readFileSync(f, "utf8") === '{"users": {"asha_rekha": ' && fs.readdirSync(s4.dir).some((n) => n.startsWith("auth.json.bad.")), "D6 the corrupt file is NOT overwritten and a .bad copy is kept");
  const pr = provArgs(s4c, ["--user", "asha_x", "--role", "asha", "--name", "X"]);
  ok(pr.status !== 0 && fs.readFileSync(f, "utf8") === '{"users": {"asha_rekha": ', "D6 the provisioning tool refuses to write over a corrupt file");
  ok(s4c.log.join("").includes("unreadable"), "D6 the server logs that the file is unreadable");
  const lo = await call(s4c, "POST", "/api/logout", { cookie: ck4 });
  ok(lo.status === 200 && /Max-Age=0/.test(lo.setCookie), "logout still clears the cookie while auth.json is unreadable");
  await stop(s4c);

  // =================== H2 (reviewer 2): many mothers cannot add up to a flood; capacity limits are enforced
  const s6 = start(3978, { TRUST_PROXY: "1" }); await ready(s6);
  const p6 = { r: pinOf(provArgs(s6, ["--user", "asha_rekha", "--role", "asha", "--name", "R"])), s: pinOf(provArgs(s6, ["--user", "asha_sunaina", "--role", "asha", "--name", "S"])) };
  const r6 = await login(s6, "asha_rekha", p6.r), s6c = await login(s6, "asha_sunaina", p6.s);
  await call(s6, "POST", "/api/records", { cookie: s6c, body: { records: [caseRec("c_victim006", { ashaId: "asha_sunaina" })] } });
  let created = 0, capped = null;
  for (let i = 0; i < 52; i++) { const r = await call(s6, "POST", "/api/mothers", { cookie: r6, body: { firstName: "F" + i, village: "V", ageBand: "18_plus", consent: { share_asha: true, fictional: true } } }); if (r.status === 200) created++; else capped = r; }
  ok(created === 50 && capped?.status === 422, "H2 an ASHA can enrol at most 50 mothers in this build", `${created}`);
  const ms = (await call(s6, "GET", "/api/mothers", { cookie: r6 })).json.mothers.slice(0, 8);
  let accepted = 0, caseLimit = 0;
  for (const [k, m] of ms.entries()) {
    const code = (await call(s6, "POST", "/api/pair/code", { cookie: r6, body: { motherId: m.id } })).json.code;
    const ck = (await call(s6, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code }, headers: { "X-Forwarded-For": `10.1.0.${k}` } })).cookie;
    const out = await call(s6, "POST", "/api/records", { cookie: ck, headers: { "X-Forwarded-For": `10.1.0.${k}` }, body: { records: Array.from({ length: 20 }, (_, i) => caseRec(`c_h2m${k}x${String(i).padStart(3, "0")}`)) } });
    accepted += out.json.accepted.length; caseLimit += out.json.rejected.filter((x) => x.reason === "case limit").length;
  }
  ok(accepted <= 100 && caseLimit > 0, "H2 eight mothers of one ASHA together cannot create more than her 100-case total", `accepted ${accepted}`);
  const vic = (await call(s6, "GET", "/api/state", { cookie: s6c })).json;
  ok(!!vic.cases.c_victim006, "H2 the other ASHA's case survives the multi-mother flood");
  await stop(s6);
  { // unit level: the exact limits (these fail if a limit check is deleted)
    const { authorizeRecord, ASHA_CASE_CAP, MOTHER_CASE_CAP, Auth } = await import("../../server/auth.js");
    const fake = { mother: () => ({ id: "m_aaaaaaaaaa", ashaId: "asha_x", consent: { share_asha: true } }) };
    const asha = { role: "asha", ashaId: "asha_x" }, mom = { role: "mother", motherId: "m_aaaaaaaaaa", ashaId: "asha_x" };
    const cases = {}; for (let i = 0; i < ASHA_CASE_CAP; i++) cases[`c_u${String(i).padStart(4, "0")}`] = { id: `c_u${i}`, ashaId: "asha_x", motherId: i < MOTHER_CASE_CAP ? "m_aaaaaaaaaa" : "m_bbbbbbbbbb", level: "RED" };
    const newCase = { kind: "cases", data: { id: "c_unewcase1", level: "RED" } };
    ok(authorizeRecord(asha, newCase, { cases, counts: { cases: 100 } }, fake).reason === "case limit", "unit: an ASHA at her 100-case cap cannot add one more");
    ok(authorizeRecord(mom, newCase, { cases: { ...cases }, counts: { cases: 100 } }, fake).reason === "case limit", "unit: a mother is refused when her ASHA is at the cap, even with few cases of her own");
    ok(authorizeRecord(asha, newCase, { cases: {}, counts: { cases: 450 } }, fake).reason === "capacity", "unit: at 450 cases in the store a new case is refused (prune() must never evict real rows)");
    ok(authorizeRecord(asha, { kind: "actions", data: { id: "a_ucap00001", caseId: "c_u0001", type: "asha_ack" } }, { cases, counts: { actions: 1800 } }, fake).reason === "capacity", "unit: at 1800 actions a new action is refused");
    ok(authorizeRecord(asha, { kind: "actions", data: { id: "a_utaken001", caseId: "c_u0001", type: "asha_ack" } }, { cases, counts: {}, get: () => ({ caseId: "c_other0001" }) }, fake).reason === "id taken", "unit: a child id first written for another case is refused (no id squatting)");
    ok(authorizeRecord(asha, { kind: "actions", data: { id: "a_utaken001", caseId: "c_u0001", type: "asha_ack" } }, { cases, counts: {}, get: () => ({ caseId: "c_u0001" }) }, fake).ok === true, "unit: re-sending the same child id for the same case is accepted (idempotent)");
  }
  // Secure flag behind a trusted proxy (kills the 'Secure never added' mutation)
  const s7 = start(3979, { TRUST_PROXY: "1" }); await ready(s7);
  const p7 = pinOf(provArgs(s7, ["--user", "asha_rekha", "--role", "asha", "--name", "R"]));
  const a7 = await call(s7, "POST", "/api/login", { body: { id: "asha_rekha", pin: p7 }, headers: { "X-Forwarded-Proto": "https", "X-Forwarded-For": "10.2.0.1" } });
  const b7 = await call(s7, "POST", "/api/login", { body: { id: "asha_rekha", pin: p7 }, headers: { "X-Forwarded-For": "10.2.0.2" } });
  ok(/;\s*Secure/i.test(a7.setCookie) && !/;\s*Secure/i.test(b7.setCookie), "behind a trusted https proxy the cookie is Secure; over plain http it is not");
  await stop(s7);

  // =================== M3 session expiry
  const s5 = start(3977, { SS_SESSION_MS: "1500" }); await ready(s5);
  const p5 = pinOf(provArgs(s5, ["--user", "asha_rekha", "--role", "asha", "--name", "R"])); const c5 = await login(s5, "asha_rekha", p5);
  const before = (await call(s5, "GET", "/api/me", { cookie: c5 })).status; await sleep(1900);
  ok(before === 200 && (await call(s5, "GET", "/api/me", { cookie: c5 })).status === 401, "M3 a session expires after its lifetime");
  // re-provisioned user: an old session of a deleted/changed user dies (reset ends sessions)
  const c5b = await login(s5, "asha_rekha", p5); provArgs(s5, ["--reset", "asha_rekha"]);
  ok((await call(s5, "GET", "/api/me", { cookie: c5b })).status === 401, "a PIN reset ends that user's sessions at once");
  await stop(s5);
} catch (e) { failed++; console.log("  ✗ test crashed:", e.stack || e.message); }
finally { for (const s of servers) { try { s.p.kill(); } catch { /* */ } fs.rmSync(s.dir, { recursive: true, force: true }); } }
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} adversarial auth checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
