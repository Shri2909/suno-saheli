#!/usr/bin/env node
// Coverage matrix checker (FINALE_PLAN_V5 section 5; playbook 5.12-E(12): "every row done with proof,
// or a gap the founder has consciously accepted that appears on the honest-limits slide").
//
// Reads round3/COVERAGE_MATRIX_V5.md (the dispositions are DATA, one table row per source row) and the
// source files, then prints rows per source, rows per disposition, and "UNMAPPED: N".
// Exit 1 when N > 0, when a BUILD row names a plan item id that is not in the plan, or when any row is invalid.
//
//   node tools/coverage-matrix.mjs                  (run from anywhere; the project root is found from this file)
//   node tools/coverage-matrix.mjs --matrix <file>  (check another copy of the matrix, e.g. the test's mutated copy)
//   node tools/coverage-matrix.mjs --root <dir>     (a project root that holds round3/ and suno-saheli/)
//
// Matrix row schema (6 cells): | id | source text | DISPOSITION | target | limits | note |
//   BUILD        target = plan item ids that exist in round3/FINALE_PLAN_V5.md (RB1, HF4, ...)
//   ARTIFACT     target = plan ids (the item that makes the page) and/or existing repo files (path#heading allowed)
//   DONE-BEFORE  target = existing repo files, path:line allowed (the file and the line must exist)
//   FOUNDER      target = founder checklist numbers F1..F11 (plan section 12)
//   EXCLUDED     target = short reason; limits column = limits-slide line ids (L-nn) defined in the matrix section 0
//   NA           only for playbook rows whose compliance status is n.a.
// Cross-checks: a compliance row with status n.a. must be NA, a row with status done must be DONE-BEFORE.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const argOf = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const ROOT = path.resolve(argOf("--root") || path.join(HERE, "..", ".."));
const MATRIX = path.resolve(argOf("--matrix") || path.join(ROOT, "round3", "COVERAGE_MATRIX_V5.md"));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

const DISPOSITIONS = ["BUILD", "ARTIFACT", "DONE-BEFORE", "FOUNDER", "EXCLUDED", "NA"];
const PLAN_ID = /^(RB|SF|UX|TS|HF|MS|VC|WF)\d+$/;
const errors = [];                       // invalid rows (any entry makes the exit code 1)
const err = (m) => errors.push(m);

// ---------- helpers ----------
const cells = (line) => line.replace(/^\|\s?/, "").replace(/\s?\|\s*$/, "").split(/ \| /).map((c) => c.trim());
const slug = (h) => h.replace(/^#+\s*/, "").toLowerCase().replace(/[^a-z0-9 \-]/g, "").trim().replace(/ /g, "-");
function section(text, startRe, endRe) {
  const lines = text.split("\n");
  const s = lines.findIndex((l) => startRe.test(l));
  if (s < 0) return [];
  let e = lines.length;
  for (let i = s + 1; i < lines.length; i++) if (endRe.test(lines[i])) { e = i; break; }
  return lines.slice(s + 1, e);
}

// ---------- plan: ids and founder checklist ----------
const planText = read("round3/FINALE_PLAN_V5.md");
const planIds = new Set(planText.match(/\b(?:RB|SF|UX|TS|HF|MS|VC|WF)\d+\b/g) || []);
const founderNums = new Set(section(planText, /^## 12\./, /^## 13\./).map((l) => (l.match(/^(\d+)\. /) || [])[1]).filter(Boolean).map((n) => "F" + n));

// ---------- sources ----------
const sources = {};                       // name -> Map(id -> {status?})
const add = (src, id, extra = {}) => { (sources[src] ||= new Map()).set(id, extra); };

// (a) rubric lines and awards: fixed ids, each must appear in the plan's Parity Gate
const RUBRIC = { "E1-a": "Build depth", "E1-b": "Live reliability", "E1-c": "Voice-first", "E1-d": "User fit", "E2-a": "Problem and market", "E2-b": "Edge, adoption", "E2-c": "Technical depth", "E2-d": "Risks", "Best UX": "Best UX", "Moonshot": "Moonshot", "Best Use of Voice": "Best Use of Voice" };
const planParity = section(planText, /^## 2\./, /^## 3\./).join("\n");
for (const [id, label] of Object.entries(RUBRIC)) { add("rubric", id); if (!planParity.includes(label)) err(`rubric source line "${id}" (${label}) not found in the plan's Parity Gate`); }

// (b) FAQ lines, each tied to a phrase in PLAYBOOK_COMPLIANCE section 8.1
const compText = read("round3/PLAYBOOK_COMPLIANCE.md");
const comp81 = section(compText, /^### 8\.1/, /^### 8\.2/).join("\n");
const FAQ = { "FAQ-1": "no new problem statement", "FAQ-2": "5-hour on-site build", "FAQ-3": "AI assistants allowed", "FAQ-4": "own API keys and any third-party services allowed", "FAQ-5": "no docker requirement", "FAQ-6": "hosted or local both fine", "FAQ-7": "commits before the day allowed", "FAQ-8": "deliverables explained in the opening keynote" };
for (const [id, phrase] of Object.entries(FAQ)) { add("faq", id); if (!comp81.includes(phrase)) err(`FAQ source line "${id}" phrase not found in PLAYBOOK_COMPLIANCE 8.1: ${phrase}`); }
for (const id of ["ORG-1", "ORG-2", "ORG-3"]) add("organiser", id);
if (!comp81.includes("Make it more robust. Add features. Polish the edge cases.")) err("organiser line not found in PLAYBOOK_COMPLIANCE 8.1");

// (c) every PLAYBOOK_COMPLIANCE matrix row (ids and statuses parsed from the table)
for (const l of section(compText, /^## 3\. THE MATRIX/, /^## 4\./)) {
  if (!l.startsWith("| ")) continue;
  const c = cells(l);
  if (c.length !== 8 || c[0] === "ID" || /^-+$/.test(c[0])) continue;
  add("playbook", c[0], { status: c[6].split(/[:\s(]/)[0].toLowerCase() });
}

// (d) PENDING_FEATURES: A/B/D from the index table; C ideas, E founder items and F defects from their sections
const pend = read("round3/PENDING_FEATURES.md");
for (const l of section(pend, /^## 1\. Index/, /^---/)) { const c = cells(l); if (/^[ABD]\d+$/.test(c[0] || "")) add("pending", c[0]); }
for (const l of section(pend, /^## 4\. C:/, /^## 5\./)) { const c = cells(l); if (/^\d+$/.test(c[0] || "")) add("pending", "C-" + c[0].padStart(2, "0")); }
for (const l of section(pend, /^## 6\. E:/, /^## 7\./)) { const c = cells(l); if (/^(B-\d\d|FO-\d)$/.test(c[0] || "")) add("pending", c[0]); }
for (const l of section(pend, /^## 7\. F:/, /^## 8\./)) { const m = l.match(/^(\d+)\. \*\*/); if (m) add("pending", "PF-" + m[1]); }

// (e) FAILURE_MATRIX rows F-01 .. F-52
for (const l of read("round3/FAILURE_MATRIX.md").split("\n")) { const m = l.match(/^\| (F-\d\d) \|/); if (m) add("failure", m[1]); }

// ---------- the matrix (data) ----------
if (!fs.existsSync(MATRIX)) { console.log(`MATRIX NOT FOUND: ${MATRIX}`); process.exit(1); }
const mText = fs.readFileSync(MATRIX, "utf8");
const limits = new Map();
const rows = new Map();                   // id -> row
const dupes = [];
for (const l of mText.split("\n")) {
  if (!l.startsWith("| ")) continue;
  const c = cells(l);
  if (/^L-\d\d$/.test(c[0])) { limits.set(c[0], c[1] || ""); continue; }
  if (c.length !== 6 || c[0] === "ID" || /^-+$/.test(c[0])) continue;
  const row = { id: c[0], source: c[1], disp: c[2], target: c[3], limits: c[4], note: c[5] };
  if (rows.has(row.id)) dupes.push(row.id);
  rows.set(row.id, row);
}
for (const d of dupes) err(`${d}: duplicate row in the matrix`);
if (limits.size === 0) err("no limits-slide lines (L-nn) defined in the matrix");

// ---------- validate each row ----------
const tokens = (t) => t.replace(/\([^)]*\)/g, "").split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
function checkPath(id, tok) {
  let rel = tok, anchor = null, line = null;
  const h = rel.indexOf("#"); if (h >= 0) { anchor = rel.slice(h + 1); rel = rel.slice(0, h); }
  const m = rel.match(/^(.*?):(\d+)$/); if (m) { rel = m[1]; line = +m[2]; }
  if (!exists(rel)) { err(`${id}: target file not found: ${rel}`); return false; }
  const full = path.join(ROOT, rel);
  if (line !== null && fs.statSync(full).isFile() && fs.readFileSync(full, "utf8").split("\n").length < line) err(`${id}: ${rel} has fewer than ${line} lines`);
  if (anchor && !fs.readFileSync(full, "utf8").split("\n").filter((x) => x.startsWith("#")).some((x) => slug(x) === anchor)) err(`${id}: heading anchor #${anchor} not found in ${rel}`);
  return true;
}
const buildNamesMissing = [];
const referencedPlanIds = new Set();
const sourceOf = (id) => Object.keys(sources).find((s) => sources[s].has(id));
for (const row of rows.values()) {
  const { id, disp, target, limits: lim, note } = row;
  if (!DISPOSITIONS.includes(disp)) { err(`${id}: bad disposition "${disp}"`); continue; }
  if (!note || note.length < 12) err(`${id}: one-line justification missing`);
  const toks = tokens(target);
  if (disp === "BUILD") {
    if (!toks.length) err(`${id}: BUILD with no plan item id`);
    for (const t of toks) { if (!PLAN_ID.test(t)) err(`${id}: BUILD target "${t}" is not a plan item id`); else if (!planIds.has(t)) { buildNamesMissing.push(`${id}->${t}`); err(`${id}: BUILD names plan item ${t} which does not exist in the plan`); } else referencedPlanIds.add(t); }
  } else if (disp === "ARTIFACT") {
    if (!toks.length) err(`${id}: ARTIFACT with no target`);
    for (const t of toks) { if (PLAN_ID.test(t)) { if (!planIds.has(t)) err(`${id}: ARTIFACT plan item ${t} not in the plan`); else referencedPlanIds.add(t); } else checkPath(id, t); }
  } else if (disp === "DONE-BEFORE") {
    if (!toks.length) err(`${id}: DONE-BEFORE with no file pointer`);
    for (const t of toks) { if (PLAN_ID.test(t)) err(`${id}: DONE-BEFORE must point to an existing file, not a plan item (${t})`); else checkPath(id, t); }
  } else if (disp === "FOUNDER") {
    if (!toks.length) err(`${id}: FOUNDER with no checklist number`);
    for (const t of toks) if (!founderNums.has(t)) err(`${id}: founder checklist item ${t} does not exist in plan section 12`);
  } else if (disp === "EXCLUDED") {
    const ls = lim.split(/\s*,\s*/).filter((x) => x && x !== "-");
    if (!ls.length) err(`${id}: EXCLUDED without a limits-slide line`);
    if (!target || target === "-") err(`${id}: EXCLUDED without a reason`);
  }
  if (lim && lim !== "-") for (const l of lim.split(/\s*,\s*/)) { if (!limits.has(l)) err(`${id}: limits line ${l} is not defined in the matrix`); else if ((limits.get(l) || "").split(/\s+/).length < 5) err(`${id}: limits line ${l} has no slide wording`); }
  const src = sourceOf(id);
  if (src === "rubric" && !["P=", "T=", "A=", "D=", "S=", "L="].every((k) => note.includes(k))) err(`${id}: rubric row must carry the six Parity Gate parts (P= T= A= D= S= L=)`);
  if (src === "playbook") {
    const st = sources.playbook.get(id).status;
    if (st === "n.a." && disp !== "NA") err(`${id}: compliance status is n.a. but disposition is ${disp}`);
    if (st === "done" && disp !== "DONE-BEFORE") err(`${id}: compliance status is done but disposition is ${disp}`);
    if (disp === "NA" && st !== "n.a.") err(`${id}: NA is only for compliance rows with status n.a. (status ${st})`);
  } else if (disp === "NA") err(`${id}: NA is only for playbook rows`);
}

// ---------- count ----------
let unmapped = 0; const unmappedIds = [];
const perSource = {}; const perDisp = Object.fromEntries(DISPOSITIONS.map((d) => [d, 0]));
const matrix = {};
for (const [src, map] of Object.entries(sources)) {
  perSource[src] = { total: map.size, mapped: 0, byDisp: Object.fromEntries(DISPOSITIONS.map((d) => [d, 0])) };
  for (const id of map.keys()) {
    const r = rows.get(id);
    if (!r || !DISPOSITIONS.includes(r.disp)) { unmapped++; unmappedIds.push(`${src}:${id}`); continue; }
    perSource[src].mapped++; perSource[src].byDisp[r.disp]++; perDisp[r.disp]++;
  }
}
const known = new Set(Object.values(sources).flatMap((m) => [...m.keys()]));
const orphans = [...rows.keys()].filter((id) => !known.has(id));
for (const o of orphans) err(`${o}: matrix row has no source row (orphan)`);
const unreferenced = [...planIds].filter((p) => !referencedPlanIds.has(p)).sort();

// ---------- print ----------
const out = [];
out.push("COVERAGE MATRIX V5 (" + path.relative(ROOT, MATRIX) + ")");
out.push("rows per source (total / mapped):");
for (const [s, v] of Object.entries(perSource)) out.push(`  ${s.padEnd(10)} ${String(v.total).padStart(3)} / ${String(v.mapped).padStart(3)}   ` + DISPOSITIONS.map((d) => `${d} ${v.byDisp[d]}`).join(", "));
out.push("rows per disposition (all sources):");
out.push("  " + DISPOSITIONS.map((d) => `${d} ${perDisp[d]}`).join(", "));
out.push(`limits-slide lines defined: ${limits.size}; plan items in plan: ${planIds.size}; founder checklist items: ${founderNums.size}`);
out.push(`plan items not named by any BUILD or ARTIFACT row: ${unreferenced.length ? unreferenced.join(" ") : "none"}`);
if (unmappedIds.length) out.push("unmapped rows: " + unmappedIds.slice(0, 40).join(" ") + (unmappedIds.length > 40 ? " ..." : ""));
out.push(`UNMAPPED: ${unmapped}`);
out.push(`INVALID: ${errors.length}`);
for (const e of errors.slice(0, 60)) out.push("  x " + e);
if (errors.length > 60) out.push(`  ... ${errors.length - 60} more`);
if (buildNamesMissing.length) out.push("BUILD rows naming a missing plan item: " + buildNamesMissing.join(" "));
const total = Object.values(perSource).reduce((a, v) => a + v.total, 0);
const bad = unmapped > 0 || errors.length > 0;
out.push(bad ? `FAIL: ${unmapped} unmapped, ${errors.length} invalid of ${total} source rows` : `PASS: ${total} source rows, all mapped, UNMAPPED 0`);
console.log(out.join("\n"));
process.exit(bad ? 1 : 0);
