#!/usr/bin/env node
// V8 P1: sandbox practice pairing. Same rules as real pairing (6 digits, 15 min, single use, 5 wrong guesses burn the code), fictional mother,
// scoped to ONE sandbox, never creates a session, and is refused outside a sandbox. Playbook 2.3.2 "If approvals aren't given, it should tell you what to do."
import { spawn } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [], dirs = [];
async function boot(port, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-pairdemo-")); dirs.push(dir);
  const child = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SEED_DEMO: "false", SARVAM_API_KEY: "", ...env }, stdio: "ignore" });
  procs.push(child); const base = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/health")).ok) break; } catch { /* */ } await sleep(100); }
  return { base, child };
}
const jar = (base) => { let cookie = "";
  const call = async (method, p, body) => { const r = await fetch(base + p, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0]; let j = null; try { j = await r.json(); } catch { /* */ } return { status: r.status, json: j }; };
  return { get: (p) => call("GET", p), post: (p, b = {}) => call("POST", p, b), clear: () => { cookie = ""; } }; };
const ENV = { SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false", SS_TRY_PER_IP: "40", SS_SANDBOX_PER_IP: "40" };
try {
  const S = await boot(3991, ENV);
  const asha = jar(S.base), mother = jar(S.base);
  const t = await asha.post("/api/try", { role: "asha" }); const code = t.json.sandbox.code;
  await mother.post("/api/try", { role: "mother", join: code });
  ok((await asha.get("/api/pair/demo-status")).json?.state === "none", "status before any code: none");
  // the mother cannot issue a code
  ok((await mother.post("/api/pair/demo-code")).status === 403, "a mother cannot issue a practice code");
  const issued = await asha.post("/api/pair/demo-code");
  ok(issued.status === 200 && /^\d{6}$/.test(issued.json.code) && issued.json.singleUse && issued.json.fictionalMother === "Meena" && issued.json.simulated === true, "ASHA gets a 6-digit single-use SIMULATED code for fictional Meena", JSON.stringify(issued.json));
  const c = issued.json.code, wrong = c === "000000" ? "111111" : "000000";
  const bad = await mother.post("/api/pair/demo-redeem", { code: wrong });
  ok(bad.status === 404 && bad.json.error === "bad_code" && bad.json.message, "wrong code: 404 bad_code with a kind message");
  ok((await mother.post("/api/pair/demo-redeem", { code: "12ab" })).status === 404, "a malformed code is a wrong code");
  const good = await mother.post("/api/pair/demo-redeem", { code: c });
  ok(good.status === 200 && good.json.ok && good.json.simulated && good.json.motherName === "Meena", "right code works once, labelled simulated", JSON.stringify(good.json));
  ok((await asha.get("/api/pair/demo-status")).json?.state === "paired", "ASHA status shows paired after the mother redeems");
  const again = await mother.post("/api/pair/demo-redeem", { code: c });
  ok(again.status === 410 && again.json.error === "pair_code_used", "second use: 410 pair_code_used");
  // isolation: another sandbox cannot use this sandbox's code
  const c2 = (await asha.post("/api/pair/demo-code")).json.code;
  const other = jar(S.base); await other.post("/api/try", { role: "mother", fresh: true });
  ok((await other.post("/api/pair/demo-redeem", { code: c2 })).status === 404, "another sandbox cannot redeem this sandbox's code");
  // burn after 5 wrong guesses
  const asha2 = jar(S.base); await asha2.post("/api/try", { role: "asha", fresh: true });
  const c3 = (await asha2.post("/api/pair/demo-code")).json.code; const w = c3 === "000000" ? "111111" : "000000";
  let last; for (let i = 0; i < 5; i++) last = await asha2.post("/api/pair/demo-redeem", { code: w });
  const burned = await asha2.post("/api/pair/demo-redeem", { code: c3 });
  ok(burned.status === 429 && burned.json.error === "code_burned", "5 wrong guesses burn the live code (even the right one is refused)", `${last.status} ${burned.status}`);
  // never a session: a fresh jar with no cookie, and no state.mothers record
  const anon = jar(S.base);
  ok([401, 403].includes((await anon.post("/api/pair/demo-redeem", { code: c })).status), "no session: refused");
  // real pairing stays off in a sandbox
  ok((await asha.post("/api/pair/code", { motherId: "m_0123456789" })).status === 403, "real pairing stays disabled in a sandbox");
  ok((await asha.post("/api/mothers", { firstName: "X" })).status === 403, "real enrolling stays disabled in a sandbox");
  S.child.kill();
  // outside a sandbox (secure, no mentor): refused
  const P = await boot(3992, { SS_SECURE: "1", DEMO_ADMIN: "false" });
  const pj = jar(P.base);
  ok([401, 403, 404].includes((await pj.post("/api/pair/demo-code")).status), "outside a sandbox the practice routes are refused");
  P.child.kill();
} finally { for (const p of procs) try { p.kill(); } catch { /* */ } for (const d of dirs) try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* */ } }
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
