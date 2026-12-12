#!/usr/bin/env node
// Coverage matrix suite (FINALE_PLAN_V5 section 5; playbook 5.12-E(12)).
// 1. The real matrix maps every source row: the tool exits 0 and prints "UNMAPPED: 0" and "INVALID: 0".
// 2. The tool's row counts equal counts this suite takes from the source files on its own (so a parser that
//    silently reads fewer rows cannot pass).
// 3. MUTATIONS on a temp copy of the matrix: delete a row, name a missing plan item, drop a limits line,
//    break the n.a. cross-check, point DONE-BEFORE at a missing file. Each must make the tool exit 1.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SUITE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(SUITE, "..", "..");
const ROOT = path.resolve(APP, "..");
const TOOL = path.join(APP, "tools", "coverage-matrix.mjs");
const MATRIX = path.join(ROOT, "round3", "COVERAGE_MATRIX_V5.md");
let passed = 0, failed = 0;
const ok = (c, m, d = "") => { if (c) { passed++; console.log("  ✓ " + m); } else { failed++; console.log("  ✗ " + m + (d ? "  -> " + d : "")); } };
const run = (matrix) => { const r = spawnSync(process.execPath, [TOOL, ...(matrix ? ["--matrix", matrix] : [])], { encoding: "utf8", timeout: 60000 }); return { code: r.status, out: (r.stdout || "") + (r.stderr || "") }; };
const num = (out, key) => { const m = out.match(new RegExp(key + ": (\\d+)")); return m ? +m[1] : NaN; };

// ---- 1. the real matrix ----
console.log("real matrix");
const real = run();
ok(real.code === 0, "tool exits 0 on the real matrix", real.out.split("\n").slice(-6).join(" / "));
ok(num(real.out, "UNMAPPED") === 0, "prints UNMAPPED: 0");
ok(num(real.out, "INVALID") === 0, "prints INVALID: 0");
ok(/rows per disposition/.test(real.out) && /rows per source/.test(real.out), "prints rows per source and per disposition");

// ---- 2. independent counts from the sources ----
console.log("independent source counts");
const perSource = (name) => { const m = real.out.match(new RegExp("^\\s+" + name + "\\s+(\\d+) /\\s+(\\d+)", "m")); return m ? [+m[1], +m[2]] : [NaN, NaN]; };
const comp = fs.readFileSync(path.join(ROOT, "round3", "PLAYBOOK_COMPLIANCE.md"), "utf8").split("\n");
const s = comp.findIndex((l) => l.startsWith("## 3. THE MATRIX")), e = comp.findIndex((l) => l.startsWith("## 4. AMBIG"));
const pbRows = comp.slice(s, e).filter((l) => l.startsWith("| ") && l.split(" | ").length === 8 && !l.startsWith("| ID |") && !/^\| -+/.test(l)).length;
ok(pbRows >= 285 && perSource("playbook")[0] === pbRows, `playbook rows: tool ${perSource("playbook")[0]} equals independent count ${pbRows} (and at least 285)`);
const fRows = fs.readFileSync(path.join(ROOT, "round3", "FAILURE_MATRIX.md"), "utf8").split("\n").filter((l) => /^\| F-\d\d \|/.test(l)).length;
ok(fRows === 52 && perSource("failure")[0] === fRows, `failure rows: tool ${perSource("failure")[0]} equals independent count ${fRows} (F-01 to F-52)`);
const pend = fs.readFileSync(path.join(ROOT, "round3", "PENDING_FEATURES.md"), "utf8");
const pendHeads = (pend.match(/^### [AB]\d+\./gm) || []).length;
ok(perSource("pending")[0] >= pendHeads && pendHeads >= 16, `pending rows: tool ${perSource("pending")[0]} covers the ${pendHeads} A and B headings plus ideas, founder items and defects`);
ok(perSource("rubric")[0] === 11 && perSource("faq")[0] === 8 && perSource("organiser")[0] === 3, "rubric 11, faq 8, organiser 3");
for (const k of ["rubric", "faq", "organiser", "playbook", "pending", "failure"]) { const [t, m] = perSource(k); ok(t > 0 && t === m, `${k}: every source row mapped (${m} of ${t})`); }

// ---- 3. mutations on a temp copy ----
console.log("mutations");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "covmat-"));
const original = fs.readFileSync(MATRIX, "utf8");
const lines = original.split("\n");
function mutate(name, fn, expectOut) {
  const f = path.join(tmp, name.replace(/\W+/g, "_") + ".md");
  const next = fn(lines.slice());
  if (next.join("\n") === original) { ok(false, name + ": mutation changed nothing (test is stale)"); return; }
  fs.writeFileSync(f, next.join("\n"));
  const r = run(f);
  ok(r.code === 1, `${name}: tool exits 1`, `exit ${r.code}`);
  if (expectOut) ok(expectOut.test(r.out), `${name}: reports ${expectOut}`, r.out.split("\n").filter((l) => /x |UNMAPPED|INVALID/.test(l)).slice(0, 3).join(" / "));
  return r;
}
const idx = (id) => lines.findIndex((l) => l.startsWith(`| ${id} |`));
const del = (id) => (L) => { const i = L.findIndex((l) => l.startsWith(`| ${id} |`)); if (i >= 0) L.splice(i, 1); return L; };
let r = mutate("delete one playbook row (N15)", del("N15"), /UNMAPPED: 1\b/);
ok(r && num(r.out, "UNMAPPED") > 0, "deleted row leaves UNMAPPED > 0");
r = mutate("delete one failure row (F-30)", del("F-30"), /UNMAPPED: 1\b/);
r = mutate("delete one rubric row (Moonshot)", del("Moonshot"), /UNMAPPED: 1\b/);
r = mutate("delete one pending row (A3)", del("A3"), /UNMAPPED: 1\b/);
mutate("BUILD names a plan item that does not exist", (L) => { const i = L.findIndex((l) => l.startsWith("| 1.2.26 |")); L[i] = L[i].replace("| TS1 |", "| TS99 |"); return L; }, /does not exist in the plan/);
mutate("EXCLUDED row loses its limits line", (L) => { const i = L.findIndex((l) => l.startsWith("| 1.4 #9 |")); L[i] = L[i].replace("| L-12 |", "| - |"); return L; }, /EXCLUDED without a limits-slide line/);
mutate("a referenced limits line is not defined", (L) => L.filter((l) => !l.startsWith("| L-12 |")), /limits line L-12 is not defined/);
mutate("an n.a. compliance row is given a real disposition", (L) => { const i = L.findIndex((l) => l.startsWith("| 1.1.3 |")); L[i] = L[i].replace("| NA |", "| BUILD |").replace(/\| - \| - \|/, "| HF1 | - |"); return L; }, /status is n\.a\./);
mutate("DONE-BEFORE points at a missing file", (L) => { const i = L.findIndex((l) => l.startsWith("| F-10 |")); L[i] = L[i].replace("suno-saheli/public/js/voice/tts.js", "suno-saheli/public/js/voice/no-such-file.js"); return L; }, /target file not found/);
mutate("FOUNDER names a checklist item that does not exist", (L) => { const i = L.findIndex((l) => l.startsWith("| 1.2.5 |")); L[i] = L[i].replace("| F10 |", "| F99 |"); return L; }, /does not exist in plan section 12/);
mutate("a heading anchor in the run sheet is wrong", (L) => { const i = L.findIndex((l) => l.startsWith("| 1.3-b |")); L[i] = L[i].replace("#3-time-cuts", "#3-no-such-heading"); return L; }, /heading anchor/);
fs.rmSync(tmp, { recursive: true, force: true });
ok(fs.readFileSync(MATRIX, "utf8") === original, "the real matrix file was not modified by the suite");

console.log(failed ? `FAIL — ${failed} of ${passed + failed} checks failed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
