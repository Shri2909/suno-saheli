#!/usr/bin/env node
// RB8: tools/deploy-check.mjs passes on our blueprints, fails when a blueprint is made unsafe, and its --url probe passes on a locked mentor
// server and FAILS on an open demo server. Server ports 3989 and 3988 (the Orchestrator's range).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const check = (...a) => spawnSync(process.execPath, ["tools/deploy-check.mjs", ...a], { cwd: ROOT, encoding: "utf8" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let r = check();
ok(r.status === 0 && /PASS/.test(r.stdout), "static check passes on render.yaml and render.mentor.yaml", r.stdout.slice(-300));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ss-deploy-"));
for (const f of ["render.yaml", "render.mentor.yaml"]) fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f));
fs.writeFileSync(path.join(tmp, "render.mentor.yaml"), fs.readFileSync(path.join(tmp, "render.mentor.yaml"), "utf8").replace(/key: DEMO_ADMIN\n(\s*)value: "false"/, 'key: DEMO_ADMIN\n$1value: "true"'));
r = check("--root", tmp);
ok(r.status === 1 && /✗ render\.mentor\.yaml: demo reset/.test(r.stdout), "mutation: DEMO_ADMIN=true in a blueprint is caught (exit 1)");
fs.copyFileSync(path.join(ROOT, "render.mentor.yaml"), path.join(tmp, "render.mentor.yaml"));
fs.appendFileSync(path.join(tmp, "render.mentor.yaml"), '      - key: SARVAM_API_KEY\n        value: "abc"\n');
r = check("--root", tmp);
ok(r.status === 1 && /no speech-provider key/.test(r.stdout.split("\n").filter((l) => l.startsWith("✗")).join("\n")), "mutation: a committed speech key is caught");
fs.rmSync(tmp, { recursive: true, force: true });

async function serve(port, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-deploy-srv-"));
  const child = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: "", ...env }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch { /* */ } await sleep(100); }
  return { child, dir };
}
const locked = await serve(3989, { SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false", SEED_DEMO: "false" });
r = check("--url", "http://localhost:3989");
ok(r.status === 0 && /✓ \/api\/demo\/reset refuses a stranger/.test(r.stdout), "--url probe passes on a locked mentor server", r.stdout.split("\n").filter((l) => l.startsWith("✗")).join("; "));
locked.child.kill(); fs.rmSync(locked.dir, { recursive: true, force: true });
const open = await serve(3988, {});
r = check("--url", "http://localhost:3988");
ok(r.status === 1 && /✗ the server is in locked product mode/.test(r.stdout), "--url probe FAILS on an open demo server (legacy mode)");
open.child.kill(); fs.rmSync(open.dir, { recursive: true, force: true });
await sleep(200);
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} deploy checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
