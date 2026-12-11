#!/usr/bin/env node
// Suno Saheli: CLINICIAN IMPACT SIMULATOR (V4 Phase 2.5, R-72). DRAFT.
// "If a clinician says X, which of our test cases change?" It patches the rules IN MEMORY for one run and prints the effect on the 75 goldens
// and the 92 adversarial cases. It NEVER edits a file and NEVER applies anything: applying a rule change needs the founder's written word
// and a clinician (FD-01 / FD-20), then the pinned goldens it would break must be reviewed one by one.
//   node tools/impact.mjs --list
//   node tools/impact.mjs F1            (swelling alone becomes RED)
//   node tools/impact.mjs all           (every proposal in turn)
import { parse } from "../public/js/shared/nlu.js";
import { evaluate } from "../public/js/shared/triage.js";
import * as LEX from "../public/js/shared/lexicon.js";
import { GOLDEN, runGolden } from "../public/js/shared/golden.js";
import { runAdversarial } from "../public/js/shared/adversarial.js";
import { fileURLToPath } from "node:url";

const lv = (code, level) => ({ apply: () => { const old = LEX.SIGN_BY_CODE[code].level; LEX.SIGN_BY_CODE[code].level = level; return () => { LEX.SIGN_BY_CODE[code].level = old; }; } });
/** Proposals are the open clinician questions F1..F9 of the adversarial plan (section 6). Each is a QUESTION, not a recommendation. */
export const PROPOSALS = {
  F1: { q: "Should swelling of face/hands ALONE be RED?", ...lv("swelling", "RED") },
  F2: { q: "Should headache ALONE be RED (not only with a severity word or blurred vision)?", ...lv("headache", "RED") },
  F3: { q: "Should plain breathlessness be RED?", ...lv("breathless", "RED") },
  F4: { q: "Should ANY fever be RED?", ...lv("fever", "RED") },
  F5: { q: "Should reduced movement at months 1-4 be RED (remove the G1 downgrade)?", apply: () => { const i = LEX.MODIFIERS.findIndex((m) => m.id === "G1_fetal_movement_lt5"); const [m] = LEX.MODIFIERS.splice(i, 1); return () => LEX.MODIFIERS.splice(i, 0, m); } },
  F7: { q: "Should severe weakness/dizziness ALONE be RED?", ...lv("pallor", "RED") },
  F8: { q: "Should vomiting ALONE be RED?", ...lv("vomiting", "RED") },
};
const RANK = { GREEN: 0, YELLOW: 1, RED: 2 };
function snapshot() {
  const g = runGolden({ parse, evaluate, screening: LEX.SCREENING });
  const a = runAdversarial();
  return { goldenFail: new Set(g.failures.map((f) => f.id)), goldenFailRows: g.failures, adv: Object.fromEntries(a.rows.filter((r) => !r.grammar).map((r) => [r.id, r])), falseGreen: a.falseGreen.length, under: a.underTriage.length };
}
export function simulate(key) {
  const p = PROPOSALS[key]; if (!p) throw new Error(`unknown proposal ${key}`);
  const before = snapshot(); const undo = p.apply(); let after; try { after = snapshot(); } finally { undo(); }
  const goldenBroken = after.goldenFailRows.filter((f) => !before.goldenFail.has(f.id));
  const changed = Object.keys(after.adv).filter((id) => after.adv[id].level !== before.adv[id].level).map((id) => ({ id, text: before.adv[id].text, from: before.adv[id].level, to: after.adv[id].level }));
  const lowered = changed.filter((c) => RANK[c.to] < RANK[c.from]);
  return { key, question: p.q, goldenBroken, changed, lowered, falseGreenBefore: before.falseGreen, falseGreenAfter: after.falseGreen, underBefore: before.under, underAfter: after.under };
}
const arg = process.argv[2];
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!arg || arg === "--list") { for (const [k, v] of Object.entries(PROPOSALS)) console.log(`${k}  ${v.q}`); process.exit(arg ? 0 : 2); }
  for (const k of arg === "all" ? Object.keys(PROPOSALS) : [arg]) {
    const r = simulate(k);
    console.log(`\n${r.key}: ${r.question}\n  pinned goldens that would FAIL if applied: ${r.goldenBroken.length}${r.goldenBroken.length ? " (" + r.goldenBroken.map((f) => `${f.id} ${f.expect}->${f.got}`).join(", ") + ")" : ""}`);
    console.log(`  adversarial cases whose level would change: ${r.changed.length}${r.changed.length ? "" : " (none)"}`);
    for (const c of r.changed) console.log(`    ${c.id} ${c.from} -> ${c.to}  "${c.text}"`);
    console.log(`  under-triage ${r.underBefore} -> ${r.underAfter}; false GREEN ${r.falseGreenBefore} -> ${r.falseGreenAfter}; cases LOWERED: ${r.lowered.length}`);
  }
  console.log("\nNothing was changed on disk. A rule change needs a clinician and the founder's written word.");
}
