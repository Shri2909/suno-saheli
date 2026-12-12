#!/usr/bin/env node
// Suno Saheli: ONE-COMMAND VERIFY (bridge item B-11). Runs the existing checks, changes nothing, prints one screen. Exit 0 only if all pass.
//   node tools/verify.mjs            everything: npm test, e2e, every suite in tests/extra, claims lint, failure rehearsal (needs Chrome; several minutes)
//   node tools/verify.mjs --quick    npm test, claims lint, failure rehearsal only (about a minute)
// It does not weaken or skip any test; it only calls them. A suite that cannot start counts as a failure.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const quick = process.argv.includes("--quick");
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const steps = [["npm test (golden, fuzz, unit, static, smoke)", ["tests/run.mjs"]]];
if (!quick) {
  steps.push(["end-to-end (headless Chrome, full judge path)", ["tests/e2e.mjs"]]);
  for (const f of fs.readdirSync(path.join(ROOT, "tests/extra")).filter((f) => f.endsWith(".mjs")).sort()) steps.push([`suite ${f.replace(".mjs", "")}`, [`tests/extra/${f}`]]);
}
steps.push(["claims lint (pitch, runbook, README)", ["tools/claims-lint.mjs"]], ["failure rehearsal state matches the documented limits", ["tools/rehearse-failures.mjs"]]);
const t0 = Date.now(); let bad = 0; const rows = [];
for (const [name, args] of steps) {
  const t = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", timeout: 900000 });
  const lines = strip((r.stdout || "") + (r.stderr || "")).trim().split("\n").filter(Boolean);
  const last = [...lines].reverse().find((l) => /PASS|FAIL|passed|failed|hit\(s\)|matches|DRIFT/i.test(l)) || lines.pop() || "(no output)";
  const ok = r.status === 0; if (!ok) bad++;
  rows.push([ok ? "PASS" : "FAIL", name, last.trim().slice(0, 70), ((Date.now() - t) / 1000).toFixed(0) + "s"]);
  process.stdout.write(`${ok ? "✓" : "✗"} ${name}\n`);
}
console.log(`\n${"result".padEnd(6)} ${"check".padEnd(52)} ${"last line".padEnd(72)} time`);
for (const [a, b, c, d] of rows) console.log(`${a.padEnd(6)} ${b.padEnd(52)} ${c.padEnd(72)} ${d}`);
console.log(`\n${bad ? "FAIL" : "PASS"} — ${steps.length - bad} of ${steps.length} checks passed in ${((Date.now() - t0) / 1000).toFixed(0)} s${quick ? " (quick mode: e2e and extra suites not run)" : ""}`);
process.exit(bad ? 1 : 0);
