#!/usr/bin/env node
// W3 (lane P): voice-first review of every screen. Static: reads the real source. Fails if a screen the flow can enter is missing from public/js/voice-paths.js,
// if a core-task step has no input path, or if a claimed path's pattern is not in the file it names. Prints the number per role.
// Playbook 1.1.1: "The tool must be voice-first, so end users give it input by voice."
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const { SCREEN_PATHS, coverage, coverageLine } = await import(pathToFileURL(path.join(ROOT, "public/js/voice-paths.js")).href);
const run = (table, label) => {
  const bad = [];
  for (const r of table) {
    for (const [kind, [file, pat]] of Object.entries(r.paths)) { let txt = ""; try { txt = read(file); } catch { /* missing */ } if (!new RegExp(pat).test(txt)) bad.push(`${r.screen}.${kind} (${file}: /${pat}/)`); }
    if (r.spoken) { let txt = ""; try { txt = read(r.spoken[0]); } catch { /* missing */ } if (!new RegExp(r.spoken[1]).test(txt)) bad.push(`${r.screen}.spoken`); }
  }
  return bad;
};
// 1. every claimed path is really in the source
const bad = run(SCREEN_PATHS);
ok(bad.length === 0, `all ${SCREEN_PATHS.reduce((a, r) => a + Object.keys(r.paths).length + (r.spoken ? 1 : 0), 0)} claimed paths are found in the source files they name`, bad.slice(0, 3).join(" | "));
// 2. every screen the mother flow can enter is in the table
const mother = read("public/js/flows/mother.js") + read("public/js/flows/family.js");
const entered = new Set([...mother.matchAll(/\bgo\("([a-z]+)"/g)].map((m) => m[1]).concat([...mother.matchAll(/ui\.screen\("([a-z]+)"/g)].map((m) => m[1])));
const listed = new Set(SCREEN_PATHS.map((r) => r.screen));
const missing = [...entered].filter((s) => !listed.has(s));
ok(entered.size >= 8 && missing.length === 0, `every screen the flow can enter is in the table (${[...entered].sort().join(", ")})`, "missing: " + missing.join(","));
// 3. a core step with no input path fails
ok(SCREEN_PATHS.filter((r) => r.core).every((r) => Object.keys(r.paths).length > 0), "every core-task step has at least one input path");
const mutated = SCREEN_PATHS.map((r) => (r.screen === "verdict" ? { ...r, paths: {} } : r));
ok(!mutated.filter((r) => r.core).every((r) => Object.keys(r.paths).length > 0), "MUTATION: removing the verdict screen's paths makes the rule fail");
const mutated2 = SCREEN_PATHS.map((r) => (r.screen === "home" ? { ...r, paths: { voice: ["public/js/flows/mother.js", "NO_SUCH_PATTERN_ZZZ"] } } : r));
ok(run(mutated2).length > 0, "MUTATION: a path whose pattern is not in the source is caught");
// 4. the number
const c = coverage();
for (const role of ["mother", "family", "asha"]) console.log("  " + coverageLine(role, c));
ok(c.mother.core >= 6 && c.mother.voiceInput >= 3 && c.mother.voiceInput < c.mother.core, `mother: ${c.mother.voiceInput} of ${c.mother.core} core steps accept voice input (printed honestly: verdict, 102 card and status are taps)`);
ok(c.family.voiceInput === 1 && c.asha.voiceInput === 1, "family and ASHA voice steps are counted");
console.log(`${failed ? "FAIL" : "PASS"} — voicepaths: ${passed} checks passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
