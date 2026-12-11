#!/usr/bin/env node
// V4 Phase 1 test: PIN login, scoped state, pairing, authorisation (SS_SECURE=1). Additive; touches no pinned test.
// Starts throwaway servers on ports 3972 / 3973 with fresh data dirs. Everything is fictional.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function start(port, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-auth-"));
  const log = [];
  const p = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SS_SECURE: "1", SEED_DEMO: "true", ...env } });
  p.stdout.on("data", (b) => log.push(String(b))); p.stderr.on("data", (b) => log.push(String(b)));
  return { p, dir, log, base: `http://127.0.0.1:${port}` };
}
async function ready(s) { for (let i = 0; i < 50; i++) { try { if ((await fetch(s.base + "/health")).ok) return; } catch { /* wait */ } await sleep(100); } throw new Error("server did not start"); }
const prov = (s, args) => spawnSync(process.execPath, ["tools/provision.mjs", ...args], { cwd: ROOT, env: { ...process.env, DATA_DIR: s.dir }, encoding: "utf8" });
const pinOf = (r) => /PIN(?: reset for [a-z_0-9]+)?: (\d{6})/.exec(r.stdout)?.[1];
async function call(s, method, url, { body, cookie, headers } = {}) {
  const r = await fetch(s.base + url, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  const sc = r.headers.get("set-cookie");
  return { status: r.status, json, text, setCookie: sc, cookie: sc ? sc.split(";")[0] : null };
}
async function sse(s, cookie, ms) {
  const ac = new AbortController(); let text = "";
  const r = await fetch(s.base + "/api/events", { headers: { Cookie: cookie }, signal: ac.signal });
  const reader = r.body.getReader(); const dec = new TextDecoder();
  const done = (async () => { try { for (;;) { const { value, done } = await reader.read(); if (done) break; text += dec.decode(value); } } catch { /* aborted */ } })();
  return { stop: async () => { await sleep(ms); ac.abort(); await done; return text; }, status: r.status };
}

const s = start(3972, { SS_PAIR_TTL_MS: "2500" });
const s2 = start(3973);
try {
  await ready(s); await ready(s2);
  const pins = { rekha: pinOf(prov(s, ["--user", "asha_rekha", "--role", "asha", "--name", "Rekha"])), sunaina: pinOf(prov(s, ["--user", "asha_sunaina", "--role", "asha", "--name", "Sunaina"])), admin: pinOf(prov(s, ["--user", "admin1", "--role", "admin", "--name", "Admin"])) };
  ok(Object.values(pins).every((p) => /^\d{6}$/.test(p || "")), "provision prints a 6-digit PIN once for each user");
  const authFile = fs.readFileSync(path.join(s.dir, "auth.json"), "utf8");
  ok(!Object.values(pins).some((p) => authFile.includes(`"${p}"`)) && !/"pin"/.test(authFile), "auth.json holds no clear PIN");
  ok((fs.statSync(path.join(s.dir, "auth.json")).mode & 0o077) === 0, "auth.json is owner-only (0600)");

  // ---- access matrix without a session
  ok((await call(s, "GET", "/health")).status === 200, "GET /health 200");
  ok((await call(s, "GET", "/api/config")).json?.mode === "secure", "/api/config says mode secure");
  for (const [m, u] of [["GET", "/api/state"], ["GET", "/api/events"], ["GET", "/api/me"], ["GET", "/api/mothers"], ["POST", "/api/records"], ["POST", "/api/demo/reset"], ["POST", "/api/demo/seed"], ["POST", "/api/clock"], ["GET", "/api/clips/v_seedrekha01"], ["POST", "/api/pair/code"]])
    ok((await call(s, m, u, { body: m === "POST" ? {} : undefined })).status === 401, `no session: ${m} ${u} -> 401`);
  ok((await call(s, "GET", "/dashboard")).status === 404, "GET /dashboard stays 404 (pinned smoke S3)");
  ok((await call(s, "POST", "/api/records", { body: { records: [] }, headers: { Origin: "https://evil.example" } })).status === 403, "cross-site POST refused");

  // ---- login: uniform errors, no secrets in responses
  const bad1 = await call(s, "POST", "/api/login", { body: { id: "nobody", pin: "000000" } });
  const bad2 = await call(s, "POST", "/api/login", { body: { id: "asha_sunaina", pin: pins.sunaina === "111111" ? "222222" : "111111" } });
  ok(bad1.status === 401 && bad2.status === 401 && bad1.json.message === bad2.json.message, "wrong id and wrong PIN give the same 401 text");
  const lr = await call(s, "POST", "/api/login", { body: { id: "asha_rekha", pin: pins.rekha } });
  ok(lr.status === 200 && lr.json.role === "asha" && !lr.text.toLowerCase().includes("hash") && !lr.text.includes("salt"), "ASHA login 200 with no hash or salt in the body");
  ok(/HttpOnly/i.test(lr.setCookie) && /SameSite=Strict/i.test(lr.setCookie) && !lr.text.includes(lr.cookie.split("=")[1]), "session cookie is HttpOnly, SameSite=Strict, not in the body");
  const rekha = lr.cookie;
  const sun = (await call(s, "POST", "/api/login", { body: { id: "asha_sunaina", pin: pins.sunaina } })).cookie;
  const adm = (await call(s, "POST", "/api/login", { body: { id: "admin1", pin: pins.admin } })).cookie;
  const me = await call(s, "GET", "/api/me", { cookie: rekha });
  ok(me.json?.role === "asha" && me.json.ashaId === "asha_rekha", "/api/me returns her identity");

  // ---- scoped state (R-09)
  const st = (await call(s, "GET", "/api/state", { cookie: rekha })).json;
  ok(Object.keys(st.cases).length === 4 && Object.values(st.cases).every((c) => c.ashaId === "asha_rekha"), "ASHA Rekha sees exactly her 4 seeded cases");
  ok(Object.values(st.followups).every((f) => st.cases[f.caseId]) && Object.values(st.actions).every((a) => st.cases[a.caseId]), "child records are only for her cases");
  const st2 = (await call(s, "GET", "/api/state", { cookie: sun })).json;
  ok(Object.values(st2.cases).length === 4 && !Object.keys(st2.cases).some((id) => st.cases[id]), "ASHA Sunaina sees her own 4 and none of Rekha's");

  // ---- authorisation of writes (forged ashaId / forged close)
  const t0 = Date.now();
  const forged = await call(s, "POST", "/api/records", { cookie: rekha, body: { records: [{ kind: "cases", data: { id: "c_forge0001", createdAt: t0, updatedAt: t0, level: "RED", ashaId: "asha_sunaina", motherName: "FICTIONAL" } }] } });
  const snap = (await call(s, "GET", "/api/state", { cookie: rekha })).json;
  ok(forged.json.accepted.includes("c_forge0001") && snap.cases.c_forge0001?.ashaId === "asha_rekha", "forged ashaId on a new case is overwritten with the session's ASHA");
  const fclose = await call(s, "POST", "/api/records", { cookie: rekha, body: { records: [{ kind: "followups", data: { id: "f_forge0001", caseId: "c_seed05", at: t0, reached: true, facility: "phc", by: "asha_sunaina" } }] } });
  ok(fclose.json.rejected[0]?.reason === "forbidden" && fclose.json.accepted.length === 0, "closing another ASHA's case is forbidden");
  const other = await call(s, "POST", "/api/records", { cookie: rekha, body: { records: [{ kind: "followups", data: { id: "f_other0001", caseId: "c_seed01", at: t0, reached: true, facility: "other" } }] } });
  ok(other.json.rejected[0]?.reason === "facility name required", "facility 'other' without a typed name is rejected");
  const named = await call(s, "POST", "/api/records", { cookie: rekha, body: { records: [{ kind: "followups", data: { id: "f_named0001", caseId: "c_seed01", at: t0, reached: true, facility: "other", words: "Nijee clinic", by: "asha_pushpa" } }] } });
  const snap2 = (await call(s, "GET", "/api/state", { cookie: rekha })).json;
  ok(named.json.accepted.includes("f_named0001") && snap2.followups.f_named0001?.by === "asha_rekha", "named facility accepted and 'by' forced to the session's ASHA");
  ok((await call(s, "POST", "/api/records", { cookie: rekha, body: { records: [{ kind: "escalations", data: { id: "e_forge0001", caseId: "c_seed01", at: t0, reason: "x" } }] } })).json.rejected[0]?.reason === "forbidden", "a client cannot write escalations (server computes them)");

  // ---- demo controls need an admin session
  ok((await call(s, "POST", "/api/demo/reset", { cookie: rekha, body: {} })).status === 403, "ASHA cannot reset the demo");
  ok((await call(s, "POST", "/api/clock", { cookie: adm, body: { skipHours: 1 } })).status === 200, "admin may use the demo clock");

  // ---- mothers and pairing
  const mk = async (consent) => (await call(s, "POST", "/api/mothers", { cookie: rekha, body: { firstName: "FICTIONAL-A", village: "FICTIONAL", months: 8, ageBand: "18_plus", consent } })).json;
  const mA = await mk({ share_asha: true, speech_processing: false, triage: true, method: "spoken", fictional: true });
  const mB = await mk({ share_asha: true, speech_processing: true, triage: true, method: "tap", fictional: true });
  const mC = await mk({ share_asha: false, method: "tap", fictional: true });
  ok(/^m_[a-f0-9]{10}$/.test(mA.id) && mA.consent.textVersion.includes("DRAFT") && !("phone" in mA) && !("surname" in mA), "mother record: id, DRAFT consent text version, no phone or surname field");
  ok((await call(s, "POST", "/api/mothers", { cookie: rekha, body: { firstName: "X", village: "Y", ageBand: "bad" } })).status === 422, "enrolment validates ageBand");
  ok((await call(s, "GET", "/api/mothers", { cookie: sun })).json.mothers.length === 0, "another ASHA does not see Rekha's mothers");
  ok((await call(s, "POST", "/api/pair/code", { cookie: sun, body: { motherId: mA.id } })).status === 404, "another ASHA cannot issue a code for Rekha's mother");

  const code = async (m) => (await call(s, "POST", "/api/pair/code", { cookie: rekha, body: { motherId: m.id } })).json;
  const cA = await code(mA);
  ok(/^\d{6}$/.test(cA.code) && cA.expiresInSec === 3 && cA.singleUse === true, "PT-0 code is 6 digits, single use, expiry from SS_PAIR_TTL_MS (test value)");
  const rA = await call(s, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cA.code } });
  ok(rA.status === 200 && rA.json.motherId === mA.id && /HttpOnly/i.test(rA.setCookie) && !rA.text.includes(rA.cookie.split("=")[1]), "PT-1 valid pairing: mother cookie HttpOnly, token not in the body");
  const reuse = await call(s, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cA.code } });
  ok(reuse.status === 410 && reuse.json.error === "pair_code_used", "PT-3 reusing a code returns 410 pair_code_used");
  const cB = await code(mB); await sleep(2800);
  const exp = await call(s, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cB.code } });
  ok(exp.status === 410 && exp.json.error === "pair_code_expired", "PT-2 an expired code returns 410 pair_code_expired");
  const motherA = rA.cookie;

  // PT-6 a mother sees and writes only her own case
  const cB2 = await code(mB); const motherB = (await call(s, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cB2.code } })).cookie;
  const now = Date.now();
  const mw = await call(s, "POST", "/api/records", { cookie: motherA, body: { records: [
    { kind: "cases", data: { id: "c_moma0001", createdAt: now, updatedAt: now, level: "RED", ashaId: "asha_pushpa", motherName: "FICTIONAL-A", signs: ["bleeding"] } },
    { kind: "actions", data: { id: "a_moma0001", caseId: "c_moma0001", at: now, type: "family_no", by: "asha_rekha" } },
    { kind: "actions", data: { id: "a_moma0002", caseId: "c_moma0001", at: now, type: "asha_ack" } }] } });
  const seenA = (await call(s, "GET", "/api/state", { cookie: motherA })).json;
  ok(mw.json.accepted.includes("c_moma0001") && mw.json.accepted.includes("a_moma0001"), "mother A writes her case and a family action in one batch");
  ok(seenA.cases.c_moma0001?.ashaId === "asha_rekha" && seenA.cases.c_moma0001?.motherId === mA.id, "a forged ashaId on her case is overwritten and her own motherId is set");
  ok(seenA.actions.a_moma0001?.by === "mother", "action 'by' is forced to 'mother' (never an asha_ prefix)");
  ok(mw.json.rejected.some((r) => r.id === "a_moma0002" && r.reason === "forbidden"), "a mother cannot write an ASHA acknowledgement");
  ok(Object.keys(seenA.cases).join() === "c_moma0001", "PT-6 mother A sees only her own case, none of the seeded ones");
  const forgedMom = await call(s, "POST", "/api/records", { cookie: motherA, body: { records: [{ kind: "cases", data: { id: "c_forgem001", createdAt: now, updatedAt: now, level: "RED", motherId: mB.id, motherName: "FICTIONAL-A" } }] } });
  ok(forgedMom.json.rejected[0]?.reason === "forbidden" && forgedMom.json.accepted.length === 0, "a case written for ANOTHER mother's id (an old tab, a queue from a previous pairing) is refused, never re-labelled as hers");
  const cross = await call(s, "POST", "/api/records", { cookie: motherB, body: { records: [{ kind: "actions", data: { id: "a_cross0001", caseId: "c_moma0001", at: now, type: "family_yes" }}] } });
  ok(cross.json.rejected[0]?.reason === "forbidden", "mother B cannot write on mother A's case");
  const seenB = (await call(s, "GET", "/api/state", { cookie: motherB })).json;
  ok(Object.keys(seenB.cases).length === 0, "mother B sees no cases");
  const ashaView = (await call(s, "GET", "/api/state", { cookie: rekha })).json;
  ok(ashaView.cases.c_moma0001 && ashaView.actions.a_moma0001, "her ASHA sees the mother's case and action");
  ok(!(await call(s, "GET", "/api/state", { cookie: sun })).json.cases.c_moma0001, "another ASHA does not");
  // consent (R-13): enrolment without share_asha cannot create a case
  const cC = await code(mC); const motherC = (await call(s, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cC.code } })).cookie;
  ok((await call(s, "POST", "/api/records", { cookie: motherC, body: { records: [{ kind: "cases", data: { id: "c_nocons001", createdAt: now, updatedAt: now, level: "RED" } }] } })).json.rejected[0]?.reason === "no consent", "R-13 a mother who declined sharing cannot create a server case");
  ok((await call(s, "GET", "/api/mothers", { cookie: motherA })).status === 403, "a mother cannot list mothers");
  ok((await call(s, "POST", "/api/demo/reset", { cookie: motherA, body: {} })).status === 403, "a mother cannot reset the demo");

  // SSE scoping: Rekha and mother A see mother A's new event; Sunaina does not
  const sRek = await sse(s, rekha, 1500), sSun = await sse(s, sun, 1500), sMA = await sse(s, motherA, 1500), sMB = await sse(s, motherB, 1500);
  await sleep(300);
  await call(s, "POST", "/api/records", { cookie: motherA, body: { records: [{ kind: "barriers", data: { id: "b_sse00001", caseId: "c_moma0001", at: Date.now(), type: "money" } }] } });
  const [tRek, tSun, tMA, tMB] = [await sRek.stop(), await sSun.stop(), await sMA.stop(), await sMB.stop()];
  ok(tRek.includes("b_sse00001") && tMA.includes("b_sse00001"), "SSE: her ASHA and the mother receive the new barrier");
  ok(!tSun.includes("b_sse00001") && !tMB.includes("b_sse00001") && !tSun.includes("c_seed01"), "SSE: another ASHA and another mother receive nothing of it");

  // PT-9 shared device: a second pairing on the same browser replaces the first session
  const cA2 = await code(mA);
  const swap = await call(s, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: cA2.code }, cookie: motherB });
  ok(swap.status === 200 && swap.json.replacedSession === true && swap.json.motherId === mA.id, "PT-9 pairing on a browser that already has a mother session replaces it");
  ok((await call(s, "GET", "/api/me", { cookie: motherB })).status === 401, "PT-9 the replaced session is dead");

  // PT-7/8 revocation
  ok((await call(s, "DELETE", `/api/pair/${mA.id}`, { cookie: sun })).status === 404, "PT-8 another ASHA cannot revoke Rekha's mother");
  ok((await call(s, "DELETE", `/api/pair/${mA.id}`, { cookie: rekha })).status === 200, "PT-7 the owning ASHA revokes the pairing");
  ok((await call(s, "GET", "/api/state", { cookie: motherA })).status === 401 && (await call(s, "GET", "/api/state", { cookie: swap.cookie })).status === 401, "PT-7 revoked and replayed mother cookies get 401");

  // logout
  ok((await call(s, "POST", "/api/logout", { cookie: sun })).status === 200 && (await call(s, "GET", "/api/me", { cookie: sun })).status === 401, "logout ends the session; the old cookie is replayed -> 401");

  // lockout and admin recovery (FR-6, R-64)
  const lk = pinOf(prov(s, ["--user", "asha_pushpa", "--role", "asha", "--name", "Pushpa"]));
  const codes = []; for (let i = 0; i < 5; i++) codes.push((await call(s, "POST", "/api/login", { body: { id: "asha_pushpa", pin: lk === "999999" ? "888888" : "999999" } })).status);
  const locked = await call(s, "POST", "/api/login", { body: { id: "asha_pushpa", pin: lk } });
  ok(codes.every((c) => c === 401) && locked.status === 401 && locked.json.message === bad1.json.message, "5 wrong PINs lock the account: even the right PIN now fails, with the same 401 text as an unknown id (no way to learn that an id exists or is locked)");
  const t1 = Date.now(); const newPin = pinOf(prov(s, ["--reset", "asha_pushpa"]));
  const after = await call(s, "POST", "/api/login", { body: { id: "asha_pushpa", pin: newPin } });
  ok(newPin && after.status === 200 && Date.now() - t1 < 60000, "FR-6 admin reset restores access with the new PIN while the server keeps running (well under 60 s)");
  ok((await call(s, "POST", "/api/login", { body: { id: "asha_pushpa", pin: lk } })).status === 401, "the old PIN no longer works");

  // PT-4/5 throttles on a second server (so this IP's failures do not block the rest)
  const pr = pinOf(prov(s2, ["--user", "asha_rekha", "--role", "asha", "--name", "Rekha"]));
  const r2 = (await call(s2, "POST", "/api/login", { body: { id: "asha_rekha", pin: pr } })).cookie;
  const mm = (await call(s2, "POST", "/api/mothers", { cookie: r2, body: { firstName: "FICTIONAL", village: "FICTIONAL", ageBand: "18_plus", consent: { share_asha: true, fictional: true } } })).json;
  const real = (await call(s2, "POST", "/api/pair/code", { cookie: r2, body: { motherId: mm.id } })).json.code;
  const wrong = real === "000000" ? "000001" : "000000"; const sts = [];
  for (let i = 0; i < 6; i++) sts.push((await call(s2, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: wrong } })).status);
  ok(sts.slice(0, 5).every((x) => x === 404) && sts[5] === 429, "PT-4/5 five wrong codes from one IP, the sixth is throttled with 429");
  ok((await call(s2, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code: real } })).status === 429, "PT-5 while this IP is throttled even the right code is refused");

  // PT-10 secrets are not in the server log
  const logText = s.log.join("") + s2.log.join("");
  ok(![rekha, sun, adm, motherA].some((c) => logText.includes(c.split("=")[1])) && !Object.values(pins).some((p) => logText.includes(p)) && !logText.includes(cA.code), "PT-10 no session token, PIN or pairing code appears in the server log");
} catch (e) { failed++; console.log("  ✗ test crashed:", e.stack || e.message); }
finally { s.p.kill(); s2.p.kill(); for (const d of [s.dir, s2.dir]) fs.rmSync(d, { recursive: true, force: true }); }
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} auth checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
