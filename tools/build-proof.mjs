#!/usr/bin/env node
// Suno Saheli: builds public/proof.json for the Safety Bench (V4 Phase 2.5, R-87). Every number comes from running a command; none is typed.
//   node tools/build-proof.mjs            quick: engine, adversarial, impact, raise-only, unit suites
//   node tools/build-proof.mjs --full     also the auth suites, the two-browser journey and the pinned e2e (slow, needs Chrome)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const full = process.argv.includes("--full");
const run = (args) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", timeout: 600000 });
const lastLine = (o) => (o.stdout + o.stderr).trim().split("\n").filter(Boolean).pop() || "";
const suites = [];
const addSuite = (name, args, lineRe) => { const t0 = Date.now(); const o = run(args); const line = lastLine(o); suites.push({ name, ok: o.status === 0, summary: line.replace(/\x1b\[[0-9;]*m/g, ""), ms: Date.now() - t0 }); return o; };

// 1. the pinned suites
const unit = addSuite("npm test (unit, golden, fuzz, static, smoke)", ["tests/run.mjs"]);
const txt = unit.stdout;
const golden = /golden (\d+)\/(\d+) pass · false GREEN (\d+)/.exec(txt) || [];
const fuzz = /fuzz (\d+)\/(\d+)/.exec(txt) || [];
// 2. the new quick suites
for (const [n, f] of [["adversarial (92 simulated cases)", "adversarial"], ["raise-only (lexicon additions cannot lower a result)", "raise-only"], ["impact simulator", "impact"], ["client outbox", "store"], ["status board", "status"], ["contract", "contract"], ["wording (no false or overreaching claims)", "wording"], ["read-back of life-critical words", "readback"], ["recordings intake (consent gate)", "intake"], ["case slip (no promise, no surname)", "slip"], ["close guard (a negated \"reached\" cannot close a case)", "closeguard"], ["deployment config (locked judge override)", "deploy_config"], ["judge build launcher (product mode, fresh data)", "judge_build"]]) addSuite(n, [`tests/extra/${f}.mjs`]);
if (full) {
  for (const [n, f] of [["auth (login, pairing, scoped data)", "auth"], ["auth attack regressions", "auth_attack"], ["two-browser journey (13 steps)", "journey"], ["zero-reading audit (360x640)", "zeroread"], ["Safety Bench page", "safety"], ["ASHA page: own palette, short list (360x640)", "ashaview"], ["pre-alert chain (pure: packet, ladder, safety)", "prealert"], ["pre-alert sheet on the ASHA page (browser)", "prealertui"], ["guideline registry (pure: coverage, diff, gate, rollback)", "registry"], ["Rules & sources panel on /safety (browser)", "rulespanel"]]) addSuite(n, [`tests/extra/${f}.mjs`]);
  addSuite("pinned end-to-end browser test", ["tests/e2e.mjs"]);
}
// 3. engine facts, computed now in this process
const { runAdversarial } = await import("../public/js/shared/adversarial.js");
const adv = runAdversarial();
const { simulate, PROPOSALS } = await import("./impact.mjs");
const impact = Object.keys(PROPOSALS).map((k) => { const r = simulate(k); return { key: k, question: r.question, goldenBroken: r.goldenBroken.map((g) => g.id), changed: r.changed.map((c) => ({ id: c.id, text: c.text, from: c.from, to: c.to })), lowered: r.lowered.length }; });
const GUIDE = JSON.parse(fs.readFileSync(path.join(ROOT, "public/clinician-questions.json"), "utf8"));
// 4. the frozen engine files: identical to the baseline snapshot?
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const files = ["triage.js", "nlu.js", "intents.js", "caselogic.js", "lexicon-data.js"].map((f) => ({ file: f, identicalToBaseline: sha(path.join(ROOT, "public/js/shared", f)) === sha(path.join(ROOT, "tests/fixtures/baseline-engine", f)) }));
const failureLog = JSON.parse(fs.readFileSync(path.join(ROOT, "public/failure-log.json"), "utf8"));
const proof = {
  generated: new Date().toISOString(), node: process.version, mode: full ? "full" : "quick",
  command: `node tools/build-proof.mjs${full ? " --full" : ""}`,
  note: "Every number on the Safety Bench comes from running a command (this file is the output). SIMULATED test phrases written by the team; 0 real utterances; not clinical validation.",
  engine: { golden: { pass: +golden[1], total: +golden[2], falseGreen: +golden[3] }, fuzz: { pass: +fuzz[1], total: +fuzz[2] }, frozen: files },
  adversarial: { total: adv.total, falseGreen: adv.falseGreen.length, underTriage: adv.underTriage.map((x) => ({ id: x.id, text: x.text, expected: x.expected, got: x.got, clinicianQ: x.clinicianQ })), overTriage: adv.overTriage.length, controls: adv.controls.length, grammarGuarded: adv.grammarMitigated.length, unsureFloor: adv.unsureFloor, byType: adv.byType },
  impact, clinicianQuestions: GUIDE.questions,
  suites, allSuitesPass: suites.every((s) => s.ok),
  failureCounts: failureLog.entries.reduce((a, e) => ((a[e.severity] = (a[e.severity] || 0) + 1), a), {}),
};
fs.writeFileSync(path.join(ROOT, "public/proof.json"), JSON.stringify(proof, null, 1));
console.log(`proof.json written (${proof.mode}): golden ${golden[1]}/${golden[2]}, false GREEN ${golden[3]}, fuzz ${fuzz[1]}/${fuzz[2]}, adversarial false GREEN ${adv.falseGreen.length}, suites ${suites.filter((s) => s.ok).length}/${suites.length} pass`);
process.exit(proof.allSuitesPass ? 0 : 1);
