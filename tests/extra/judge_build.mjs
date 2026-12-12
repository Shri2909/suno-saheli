#!/usr/bin/env node
// B-01 test: the judge build launcher starts PRODUCT mode on a fresh data folder with the demo-control routes closed.
// It does not drive a browser (journey.mjs does that); it checks the server-side facts a judge's build must have.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3991, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const data = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-jb-test-")), "fresh");
const child = spawn(process.execPath, ["tools/judge-build.mjs", "--port", String(PORT), "--data", data], { cwd: ROOT });
let out = ""; child.stdout.on("data", (b) => { out += b; }); child.stderr.on("data", (b) => { out += b; });
const done = () => { try { child.kill(); } catch { /* */ } };
try {
  for (let i = 0; i < 300 && !/JUDGE_BUILD_READY/.test(out); i++) await new Promise((r) => setTimeout(r, 100));
  ok(/JUDGE_BUILD_READY/.test(out), "the launcher reports ready", out.slice(-300));
  const cfg = await (await fetch(BASE + "/api/config")).json();
  ok(cfg.mode === "secure", "product mode is on (PIN login and pairing)", JSON.stringify(cfg.mode));
  ok(cfg.demoMother === null && JSON.stringify(cfg.ashaMessages) === "{}", "no demo mother and no open ASHA messages are served to an unpaired visitor");
  for (const route of ["/api/demo/reset", "/api/demo/seed", "/api/clock"]) {
    const r = await fetch(BASE + route, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    ok(r.status === 403 || r.status === 401, `${route} is closed (${r.status})`);
  }
  const st = await fetch(BASE + "/api/state");
  ok(st.status === 401, "an unknown visitor cannot read any case (401)", String(st.status));
  const pin = /Rekha Devi PIN : (\d{6})/.exec(out)?.[1];
  ok(!!pin, "a six-digit PIN is printed once for the fictional ASHA");
  const login = await fetch(BASE + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "asha_rekha", pin }) });
  ok(login.ok, "that PIN logs her in", String(login.status));
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  const state = await (await fetch(BASE + "/api/state", { headers: { cookie } })).json();
  const ids = Object.keys(state.cases || {});
  ok(ids.length > 0 && ids.every((i) => i.startsWith("c_seed")), "she sees only the fictional seeded cases", ids.join());
  ok(/Pairing code   : \d{6}/.test(out), "a one-time pairing code is printed for the enrolled fictional mother");
  ok(fs.existsSync(path.join(data, "auth.json")) && !fs.readFileSync(path.join(data, "auth.json"), "utf8").includes(pin), "the PIN is not stored in clear text");
  ok(data !== path.join(ROOT, "data") && fs.readdirSync(data).includes("auth.json"), "the data folder is a fresh folder (not the repo's ./data) holding only this run's logins");
  const again = spawn(process.execPath, ["tools/judge-build.mjs", "--port", "3992", "--data", data], { cwd: ROOT });
  let e2 = ""; again.stderr.on("data", (b) => { e2 += b; });
  const code = await new Promise((r) => again.on("exit", r));
  ok(code === 2 && /not empty/.test(e2), "it refuses to reuse a folder that already holds data (no stale cases)", e2.slice(0, 120));
  const own = spawn(process.execPath, ["tools/judge-build.mjs", "--port", "3993", "--data", path.join(ROOT, "data")], { cwd: ROOT });
  let e3 = ""; own.stderr.on("data", (b) => { e3 += b; });
  ok((await new Promise((r) => own.on("exit", r))) === 2 && /never uses the repo/.test(e3), "it refuses to use the repo's own ./data");
} finally { done(); fs.rmSync(path.dirname(data), { recursive: true, force: true }); }
console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
