#!/usr/bin/env node
// SF1 (playbook 2.2.17 "Overclaiming offline / diagnosis / privacy"; FAILURE_MATRIX F-18): every GREEN-verdict string the mother sees or hears
// must say "no sign was reported, not a guarantee" in spirit, and the spoken line and the on-screen label must agree.
// Grep-style over public/. SS_PUBLIC=<dir> points the test at a mutated copy (used for the mutation check).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PUB = process.env.SS_PUBLIC ? path.resolve(process.env.SS_PUBLIC) : path.join(ROOT, "public");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const read = (rel) => fs.readFileSync(path.join(PUB, rel), "utf8");
const QUALIFIED = /not a guarantee|not certain|पक्का नहीं|pakka nahi/i;
const OVERCLAIM = /no danger|no risk|all clear|you are safe|you're safe|\bsafe\b|अभी ख़तरा नहीं|अभी खतरा नहीं|कोई ख़तरा नहीं|कोई खतरा नहीं|सब ठीक है/i;
const clean = (s, what) => { ok(QUALIFIED.test(s), `${what} is qualified (not a guarantee)`, JSON.stringify(s)); ok(!OVERCLAIM.test(s), `${what} does not overclaim`, JSON.stringify(s)); };

// 1. every CSS rule that paints text for the GREEN verdict
const css = read("css/app.css").split("\n");
const cssGreen = css.filter((l) => /data-level="GREEN"/.test(l) && /content:\s*"/.test(l));
ok(cssGreen.length >= 1, "found the GREEN verdict banner rule in app.css", `${cssGreen.length}`);
for (const l of cssGreen) clean(l.match(/content:\s*"([^"]*)"/)[1], "CSS GREEN banner");

// 2. the label under the verdict (mother.js)
const lab = read("js/flows/mother.js").match(/GREEN:\s*"([^"]*)"/);
ok(!!lab, "found the GREEN label in mother.js");
if (lab) { clean(lab[1], "mother.js GREEN label"); ok(/not a guarantee/i.test(lab[1]) && /पक्का नहीं/.test(lab[1]), "label carries Hindi and English qualifier"); }

// 3. the result card (index.html) and its 'next' line (ui.js)
const seg = read("index.html").match(/data-l="GREEN"[^>]*>(.*)$/m);
ok(!!seg, "found the GREEN segment in index.html");
if (seg) clean(seg[1].replace(/<[^>]*>/g, " "), "index.html GREEN segment");
const nxt = read("js/ui.js").match(/GREEN:\s*\["([^"]*)",\s*"([^"]*)"\]/);
ok(!!nxt, "found the GREEN next-step line in ui.js");
if (nxt) { clean(nxt[1], "ui.js GREEN next (hi)"); clean(nxt[2], "ui.js GREEN next (en)"); }

// 4. the spoken line and the GREEN follow-up: all three scripts
const { PROMPTS } = await import(pathToFileURL(path.join(PUB, "js/voice/prompts.js")).href);
const g = PROMPTS.M_GREEN;
ok(!!g, "M_GREEN exists");
if (g) { clean(g.hi, "M_GREEN hi"); clean(g.ro, "M_GREEN ro"); clean(g.en, "M_GREEN en"); }
const sos = PROMPTS.M_GREEN_SOS;
ok(sos && /102/.test(sos.hi + sos.en) && !OVERCLAIM.test(sos.hi + sos.en), "M_GREEN_SOS names 102 and does not overclaim");

// 5. F-18: spoken line and on-screen label both carry a qualifier (one is not stronger than the other)
if (g && lab && cssGreen[0]) {
  const spoken = QUALIFIED.test(g.hi) && QUALIFIED.test(g.en);
  const shown = QUALIFIED.test(lab[1]) && QUALIFIED.test(cssGreen[0]);
  ok(spoken && shown, "F-18: spoken line and on-screen label agree (both qualified)");
}

// 6. nothing else under public/js or index.html paints a bare GREEN claim on the mother's side
const claimFiles = ["js/flows/mother.js", "js/flows/family.js", "js/ui.js", "index.html"];
const bad = [];
for (const f of claimFiles) read(f).split("\n").forEach((ln, i) => { if (/(अभी ख़तरा नहीं|NO DANGER FOUND)/.test(ln)) bad.push(`${f}:${i + 1}`); });
ok(bad.length === 0, "no 'no danger' claim string remains on the mother's side", bad.join(", "));

console.log(failed ? `FAIL — ${failed} of ${passed + failed} checks failed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
