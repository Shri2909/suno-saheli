#!/usr/bin/env node
// RB3: the snapshot tool copies the app with a sha256 manifest, never copies live data or secrets, restores copy-only
// (never deletes), and refuses a tampered snapshot. Playbook 1.2.19 "I have a backup in case my build doesn't work".
import { spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const run = (...a) => spawnSync(process.execPath, ["tools/snapshot.mjs", ...a], { cwd: ROOT, encoding: "utf8" });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ss-snap-")), out = path.join(tmp, "snaps");

// 1. dry run writes nothing
let r = run("--dry-run", "--out", out);
ok(r.status === 0 && /DRY RUN/.test(r.stdout) && !fs.existsSync(out), "--dry-run reports and writes nothing", r.stdout + r.stderr);

// 2. a real snapshot
r = run("--label", "unit", "--out", out);
ok(r.status === 0 && /verified: \d+ files match the manifest/.test(r.stdout), "a snapshot is written and verifies itself", r.stdout + r.stderr);
const dir = path.join(out, fs.readdirSync(out)[0]);
const man = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
const paths = man.files.map((f) => f.path);
ok(man.count === paths.length && paths.length > 100, "the manifest lists every file (more than 100)", String(paths.length));
ok(!paths.some((p) => p.startsWith("data/") || p.startsWith("node_modules/") || p.startsWith(".git/") || p === ".env" || p.endsWith(".log")), "live data, node_modules, .git, .env and logs are NOT in the snapshot");
ok(paths.includes("server/server.js") && paths.includes("public/js/flows/engine.js") && paths.includes("tests/extra/snapshot.mjs"), "code, front end and tests are in the snapshot");
ok(man.files.every((f) => /^[0-9a-f]{64}$/.test(f.sha256)), "every file carries a sha256");

// 3. verify passes, then fails on a tampered file
r = run("--verify", dir);
ok(r.status === 0 && /PASS/.test(r.stdout), "--verify passes on an untouched snapshot");
const tampered = path.join(dir, "suno-saheli", "server/server.js");
const original = fs.readFileSync(tampered);
fs.appendFileSync(tampered, "\n// tamper\n");
r = run("--verify", dir);
ok(r.status === 1 && /hash mismatch server\/server\.js/.test(r.stdout), "--verify fails on a tampered file and names it");

// 4. restore refuses a tampered snapshot, and touches nothing
const target = path.join(tmp, "target"); fs.mkdirSync(target, { recursive: true });
r = run("--restore", dir, "--target", target);
ok(r.status === 1 && /REFUSED/.test(r.stderr) && fs.readdirSync(target).length === 0, "--restore refuses a tampered snapshot and copies nothing");
fs.writeFileSync(tampered, original);

// 5. restore is copy-only: fixes a changed file, recreates a missing one, never deletes an extra one
fs.mkdirSync(path.join(target, "server"), { recursive: true });
fs.writeFileSync(path.join(target, "server/server.js"), "// broken edit\n");
fs.writeFileSync(path.join(target, "NEW_FILE_NOT_IN_SNAPSHOT.txt"), "keep me");
r = run("--restore", dir, "--target", target, "--dry-run");
ok(r.status === 0 && /DRY RUN/.test(r.stdout) && fs.readFileSync(path.join(target, "server/server.js"), "utf8") === "// broken edit\n", "--restore --dry-run changes nothing");
r = run("--restore", dir, "--target", target);
ok(r.status === 0 && fs.readFileSync(path.join(target, "server/server.js")).equals(original), "--restore puts the known-good file back");
ok(fs.existsSync(path.join(target, "public/js/flows/engine.js")) && fs.existsSync(path.join(target, "tools/snapshot.mjs")), "--restore recreates files that were missing");
ok(fs.existsSync(path.join(target, "NEW_FILE_NOT_IN_SNAPSHOT.txt")) && /NEW_FILE_NOT_IN_SNAPSHOT/.test(r.stdout) && /NOT deleted/.test(r.stdout), "--restore never deletes a file that is not in the snapshot; it lists it");
r = run("--verify", dir);
ok(r.status === 0, "the snapshot itself is unchanged by a restore");

// 6. a restore that matches the snapshot is idempotent
r = run("--restore", dir, "--target", target);
ok(/Copied 0 file\(s\)/.test(r.stdout), "a second restore copies 0 files (idempotent)", r.stdout.split("\n")[0]);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} snapshot checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
