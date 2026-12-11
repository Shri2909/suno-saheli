#!/usr/bin/env node
// AC-01 static wording test (V4 plan, R-01 / NEW-6). Additive: does not touch tests/run.mjs.
// Fails if shipped text (public/, README.md) contains a claim the research does not support.
// Lines are normalised first (tags, &nbsp;, hyphens, case) so variants cannot slip through.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SKIP = new Set(["lexicon-data.js"]);           // phrase tables, not claims
const EXT = new Set([".html", ".js", ".md", ".css", ".json", ".txt", ".webmanifest"]);
const norm = (s) => s.replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/g, " ").replace(/[-_ ]+/g, " ").replace(/\s+/g, " ").toLowerCase();
const BANNED = [
  [/(?<!not )(?<!not likely )class b\b/, "regulatory class asserted (R3-013..R3-015: unresolved)"],
  [/(?<!non )(?<!not )\bcompliant\b/, "compliance claim"],
  [/clinically validated/, "validation claim (clinician review pending)"],
  [/pilot ready/, "pilot-ready claim (we say pilot-candidate)"],
  [/goes only to her asha/, "false privacy statement while /api/state is open (P-04)"],
  [/(most common|commonest|most often|most frequent)[^.]{0,40}(deciding|decision)/, "contradicts R1-009: reaching (56%) > deciding (47%)"],
  [/only (in|recorded in|written down in) (her|a|the) death review/, "unsupported: MDSR reviews exist (R1-042)"],
  [/in only one place:? ?her death review/, "unsupported: MDSR reviews exist (R1-042)"],
  [/\b1,? ?941\b|1\.9k ambulances/, "unverified ambulance count [U]"],
  [/spoken "?haan/, "claim not implemented (P-10)"],
  [/\bdelivered\b/, "AC-63: nothing is 'delivered': no phone, SMS or push exists; say stored / seen / acknowledged"],
];
function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (EXT.has(path.extname(e.name)) && !SKIP.has(e.name)) yield p;
  }
}
export function scan(text) { const hits = []; text.split("\n").forEach((ln, i) => { const n = norm(ln); for (const [re, why] of BANNED) if (re.test(n)) hits.push([i + 1, why]); }); return hits; }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0, files = 0;
  for (const f of [...walk(path.join(ROOT, "public")), path.join(ROOT, "README.md")]) {
    files++;
    for (const [line, why] of scan(fs.readFileSync(f, "utf8"))) { failed++; console.log(`  ✗ ${path.relative(ROOT, f)}:${line} ${why}`); }
  }
  // self-test: the variants the verifier found must be caught, honest disclaimers must not
  const must = ["Class&nbsp;B", "Class-B", "most often the family's decision to seek care", "the commonest delay was the decision", "only recorded in the death review", "1941 ambulances", "clinically-validated", "Pilot ready", 'Spoken "haan"', "Delivered to Rekha didi's screen", "Her case goes only to her ASHA"];
  const mustNot = ["not Class B, a lawyer must decide", "this is not compliant claim: non-compliant is fine", "reaching the facility (56%), deciding to go (47%)"];
  for (const t of must) if (!scan(t).length) { failed++; console.log(`  ✗ self-test missed: ${t}`); }
  for (const t of mustNot) if (scan(t).length) { failed++; console.log(`  ✗ self-test false positive: ${t}`); }
  console.log(failed ? `FAIL — ${failed} problem(s) in ${files} files` : `PASS — 0 banned phrases in ${files} files; self-test ${must.length + mustNot.length} cases ok`);
  process.exit(failed ? 1 : 0);
}
