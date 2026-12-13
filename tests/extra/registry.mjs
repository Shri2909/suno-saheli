#!/usr/bin/env node
// H-B Living Guideline Registry, pure part (PROPOSALS_V9_PROACTIVE 5.1). Proves: coverage is computed honestly from the citations already in the
// frozen lexicon data; a change is detected; a level-lowering change is flagged; Approve stays disabled without a passing run AND a named clinician;
// rollback restores the previous registry; the module never touches the network, the DOM, or the frozen files.
// Playbook 1.2.16 "a curated proprietary knowledge base"; 1.2.6 "the bottleneck is verification."; 1.2.18 "Honesty is rewarded."
// REGISTRY_MODULE=<path> lets mutation checks point at a broken copy.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const modPath = process.env.REGISTRY_MODULE || path.join(ROOT, "public/js/shared/registry.js");
const R = await import(modPath);
const DATA = (await import(path.join(ROOT, "public/js/shared/lexicon-data.js"))).default;

const reg = R.buildRegistry(DATA, { asOf: "2026-12-13", lexVersion: "lex-0.3-r2", version: 1 });
const reg2 = R.buildRegistry(DATA, { asOf: "2026-12-13", lexVersion: "lex-0.3-r2", version: 1 });
ok(JSON.stringify(reg) === JSON.stringify(reg2), "registry: deterministic");
ok(reg.entries.length === DATA.signs.length && reg.entries.length > 20, `registry: one entry per lexicon sign (${reg.entries.length})`);
ok(reg.clinicianReview === "PENDING" && reg.approvedBy === null, "registry: clinician review PENDING, nobody approved");
ok(reg.sources.length === Object.keys(DATA.meta.sources).length && reg.sources.every((s) => /^https?:\/\//.test(s.url)), "registry: lists every cited source with its URL");
ok(/2010/.test(reg.ageNote) && /2021/.test(reg.ageNote), "registry: states the guidance is old (2010-2021)");

const cov = R.coverage(reg);
ok(cov.signs === reg.entries.length && cov.cited <= cov.signs && cov.located <= cov.cited, `coverage: counts consistent (signs ${cov.signs}, cited ${cov.cited}, located ${cov.located}, mapped ${cov.mapped})`);
ok(cov.cited >= Math.floor(cov.signs * 0.8), "coverage: most signs name a known source", `${cov.cited}/${cov.signs}`);
ok(Array.isArray(cov.uncited) && cov.uncited.length === cov.signs - cov.cited, "coverage: uncited signs are LISTED, not hidden");
ok(cov.codesWithoutEntry.length === 0, "coverage: every app sign code has a registry entry", cov.codesWithoutEntry.join());
ok(cov.mapped === Object.keys((await import(path.join(ROOT, "public/js/shared/lexicon.js"))).SIGN_CODE).length, "coverage: mapped count equals the engine's sign-code table");
// a made-up entry with no citation must show up as uncited
const bare = { ...reg, entries: [...reg.entries, { id: "Z9_made_up", code: null, level: "RED", label: {}, citation: "", sources: [], located: false, fingerprint: "00000000" }] };
const cb = R.coverage(bare);
ok(cb.uncited.includes("Z9_made_up") && cb.unmapped.includes("Z9_made_up"), "coverage: an uncited, unmapped entry is reported");
ok(R.sourcesIn("MCP p5 'x'; WHO PCPNC 'y'").join() === "WHO_PCPNC,MCP" || R.sourcesIn("MCP p5 'x'; WHO PCPNC 'y'").sort().join() === "MCP,WHO_PCPNC", "sourcesIn: reads two sources from one citation");
ok(R.sourcesIn("my own idea").length === 0, "sourcesIn: no known source -> empty");

// diff
ok(!R.diff(reg, reg2).any, "diff: identical registries show no change");
const sim = R.simulatedChange(reg);
const d = R.diff(reg, sim);
ok(d.any && d.changed.length === 1 && d.added.length === 0 && d.removed.length === 0, "diff: the simulated change is detected (1 changed)");
ok(sim.simulated === true && /SIMULATED/.test(sim.entries[0].citation), "simulated change: visibly labelled SIMULATED");
const lowered = { ...reg, entries: reg.entries.map((e, i) => (i === 0 ? { ...e, level: e.level === "RED" ? "YELLOW" : "GREEN", fingerprint: "ffffffff" } : e)) };
ok(R.diff(reg, lowered).changed[0].lowers === true, "diff: a level that goes DOWN is flagged");
const raised = { ...reg, entries: reg.entries.map((e, i) => (i === 0 ? { ...e, level: "RED", fingerprint: "eeeeeeee" } : e)) };
ok(R.diff(reg, raised).changed.every((c) => c.lowers === false), "diff: a level that stays or goes up is not flagged as lowering");
ok(R.fingerprint("a") !== R.fingerprint("b") && R.fingerprint("a") === R.fingerprint("a"), "fingerprint: stable and sensitive");

// gate
const g0 = R.gate({ diffResult: d });
ok(!g0.canApprove && g0.reasons.length >= 2, "gate: not approvable with no run and no clinician");
ok(!R.gate({ diffResult: d, goldenRun: { pass: true, falseGreen: 0 } }).canApprove, "gate: a passing run alone is not enough (no clinician)");
ok(!R.gate({ diffResult: d, approver: "Dr X", approvedOn: "2026-12-13" }).canApprove, "gate: a name alone is not enough (no run)");
ok(!R.gate({ diffResult: d, goldenRun: { pass: true, falseGreen: 1 }, approver: "Dr X", approvedOn: "2026-12-13" }).canApprove, "gate: a false GREEN blocks approval");
ok(!R.gate({ diffResult: R.diff(reg, lowered), goldenRun: { pass: true, falseGreen: 0 }, approver: "Dr X", approvedOn: "2026-12-13" }).canApprove, "gate: a level-lowering change can never be approved");
ok(!R.gate({ diffResult: R.diff(reg, reg2), goldenRun: { pass: true, falseGreen: 0 }, approver: "Dr X", approvedOn: "2026-12-13" }).canApprove, "gate: nothing to approve is not approvable");
ok(R.gate({ diffResult: d, goldenRun: { pass: true, falseGreen: 0 }, approver: "Dr X", approvedOn: "2026-12-13" }).canApprove, "gate: all conditions met -> approvable (logic only; no clinician exists today)");
ok(g0.reasons.every((r) => r.hi && r.en), "gate: every reason has Hindi and English text");

// rollback + footer
ok(R.rollback([reg, sim]) === reg && R.rollback([reg]) === null && R.rollback(null) === null, "rollback: returns the previous registry; nothing when there is none");
const line = R.asOfLine(reg, "13 Dec 2026");
ok(/2010-2021/.test(line) && /PENDING/.test(line) && /13 Dec 2026/.test(line) && !/(verified|approved|compliant|certified)/i.test(line), "footer: honest about age and review, no assurance words");

// code-level safety
const src = fs.readFileSync(path.join(ROOT, "public/js/shared/registry.js"), "utf8").replace(/\/\/.*$/gm, "");
ok(!/\bfetch\b|XMLHttpRequest|document\.|window\.|localStorage|tel:|sms:|require\(|node:fs/.test(src), "code: no network, DOM, storage or file access");
ok(!/followups|reached|\.level\s*=[^=]|Math\.random|Date\.now|new Date/.test(src), "code: no followups, no level assignment, no clock or randomness");
const imports = [...src.matchAll(/^import .* from "([^"]+)"/gm)].map((m) => m[1]);
ok(imports.length === 1 && imports[0] === "./lexicon.js", "code: imports only the lexicon's public table, no frozen engine file", imports.join());

console.log(`\nregistry: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
