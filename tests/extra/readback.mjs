#!/usr/bin/env node
// R-76 / R-79: the read-back of life-critical words. UI-only: it can keep or raise a result, never lower it below YELLOW, never reach GREEN.
import { needsReadback, resolveReadback, CONFUSIONS } from "../../public/js/shared/readback.js";
import { parseAlternatives } from "../../public/js/shared/nlu.js";
import { evaluate, isRedNow } from "../../public/js/shared/triage.js";
import { SCREENING } from "../../public/js/shared/lexicon.js";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const parseOf = (alts, m = 8) => parseAlternatives(alts, { months: m });
const need = (via, alts, confidence = 0.9) => needsReadback({ via, confidence, alternatives: alts, parsed: parseOf(alts), confMin: 0.6 });
const rank = { GREEN: 0, YELLOW: 1, RED: 2 };
/** Level after a read-back answer, with the worst-case follow-ups (A0) as in the adversarial harness. */
function levelAfter(alts, answer) {
  const p = parseOf(alts), rb = needsReadback({ via: "speech", confidence: 0.4, alternatives: alts, parsed: p }) || { kind: "low_confidence", signs: p.signs };
  const d = resolveReadback(p, rb, answer);
  const input = { signs: d.signs, denied: [], unsure: d.unsure, hedged: d.hedged, severe: p.severe, months: 8, group: null, screen: {}, confirm: null, unclearTwice: false };
  if (isRedNow(d.signs, 8, p.severe)) return evaluate(input).level;
  input.group = "NO"; if (!d.signs.length) { for (const q of SCREENING.filter((q) => !q.onlyIf || q.onlyIf(8))) input.screen[q.id] = "NO"; input.confirm = "YES"; }
  return evaluate(input).level ?? "YELLOW";
}
const A = (t, c = 0.9) => [{ transcript: t, confidence: c }];
// when to ask
ok(need("typed", A("khoon aa raha hai", 1)) === null && need("chip", A("khoon aa raha hai", 1)) === null && need("tile", A("khoon", 1)) === null, "typed text, chips and taps are exact: never a read-back");
ok(need("speech", A("khoon aa raha hai", 0.92)) === null, "speech with high confidence and the sign in the first alternative: no read-back (a RED is not delayed)");
ok(need("speech", A("khoon aa raha hai", 0.4), 0.4)?.kind === "low_confidence", "speech with low confidence and a sign: read it back");
ok(need("speech", [{ transcript: "kuch kuch", confidence: 0.9 }, { transcript: "khoon aa raha hai", confidence: 0.5 }])?.kind === "alternative", "a sign that exists only in a LATER recogniser alternative: read it back");
const c1 = need("speech", A("saas nahi aa rahi"));
ok(c1?.kind === "confusion" && c1.sign === "breathless", "'saas nahi aa rahi' by speech: asks about breathing (the documented saans/saas slip)");
ok(need("typed", A("saas nahi aa rahi", 1)) === null, "the same words typed: no question (typing is exact)");
ok(need("speech", A("saas nahi maan rahi")) === null && need("speech", A("saas ne mana kiya")) === null && need("speech", A("सास नहीं मान रही")) === null, "a real mother-in-law sentence does not trigger the breathing question");
ok(need("speech", A("kuch nahi hua sab theek hai")) === null, "an ordinary 'all fine' is not read back");
ok(CONFUSIONS.every((c) => c.precedent && c.sign), "every confusion pair states its precedent (they are assumptions, native-speaker review PENDING)");
// the policy can never lower safety
for (const t of ["khoon aa raha hai", "sir mein bahut dard aur dhundhla dikh raha hai", "bachcha nahi hil raha"]) {
  const alts = A(t, 0.4);
  const yes = levelAfter(alts, "YES"), no = levelAfter(alts, "NO"), un = levelAfter(alts, "UNSURE"), silent = levelAfter(alts, null);
  ok(yes === "RED" && un === "RED" && silent === "RED", `"${t}": yes / not sure / silence all KEEP RED`);
  ok(no === "RED", `"${t}": answering NO also KEEPS RED (a read-back never lowers a level; review defect D2): ${no}`);
}
{ const p = parseOf(A("sir mein dard hai", 0.4)); const d = resolveReadback(p, { kind: "low_confidence", signs: p.signs }, "NO");
  ok(d.signs.includes("headache"), "NO keeps the heard sign (never deleted, never lowered)"); }
ok(need("speech", A("सास।")) !== null && need("speech", A("saas, saas!")) !== null, "confusion word is found next to a danda or punctuation");
{ const p = parseOf(A("saas nahi aa rahi")); const rb = need("speech", A("saas nahi aa rahi"));
  ok(resolveReadback(p, rb, "YES").signs.includes("breathless"), "confusion + YES: breathlessness is added");
  ok(resolveReadback(p, rb, null).unsure.includes("breathless") && resolveReadback(p, rb, "UNSURE").hedged, "confusion + silence or not sure: at least YELLOW (unsure breathlessness)"); }
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} read-back checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
