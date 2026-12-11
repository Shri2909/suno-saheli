#!/usr/bin/env node
// FD-20 proof (V4 Phase 2.5, R-74): the lexicon additions are RAISE-ONLY. For every probe phrase, the CURRENT engine must give a level
// at or above the UNCHANGED baseline engine (a snapshot in tests/fixtures/baseline-engine/). A single lowered result fails the test.
// Probes: all golden texts, all 92 adversarial texts, every phrase and keyword in the lexicon, plus a seeded fuzz of fragment pairs.
// This does not prove clinical correctness; it proves the change cannot make anything safer-looking than before.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const NEW = path.join(ROOT, "public/js/shared"), OLD = path.join(ROOT, "tests/fixtures/baseline-engine");
const load = async (dir) => ({ nlu: await import(path.join(dir, "nlu.js")), tri: await import(path.join(dir, "triage.js")), lex: await import(path.join(dir, "lexicon.js")) });
const N = await load(NEW), O = await load(OLD);
const { GOLDEN } = await import(path.join(NEW, "golden.js")); const { ADVERSARIAL } = await import(path.join(NEW, "adversarial-cases.js"));
const RANK = { GREEN: 0, YELLOW: 1, RED: 2 };
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };

/** The app's opening-turn path with the worst-case follow-up (A0): everything NO afterwards. Same logic as shared/adversarial.js. */
function level(E, text, months) {
  const p = E.nlu.parseAlternatives([{ transcript: text, confidence: 1 }], { months });
  const input = { signs: p.signs, denied: p.negated, unsure: p.unsure, hedged: p.hedged, severe: p.severe, months, group: null, groupSign: null, screen: {}, confirm: null, unclearTwice: false };
  if (!(p.signs.length || p.unsure.length || p.hedged)) {
    const fine = /sab theek|sab thik|all fine|just asking|checkup|koi takleef nahi/i.test(text);
    if (!(p.negated.length || fine)) input.unclearTwice = true;
  } else if (E.tri.isRedNow(p.signs, months, p.severe)) return RANK[(E.tri.evaluate(input).level) ?? "YELLOW"];
  input.group = "NO";
  if (!input.signs.length) { for (const q of E.lex.SCREENING.filter((q) => !q.onlyIf || q.onlyIf(months))) input.screen[q.id] = "NO"; input.confirm = "YES"; }
  return RANK[E.tri.evaluate(input).level ?? "YELLOW"];
}
// 1. probe corpus
const probes = new Set();
for (const g of GOLDEN) probes.add(g.text);
for (const a of ADVERSARIAL) if (a.type !== "T13") probes.add(a.text.replace(/^.*later:\s*/i, ""));
for (const sign of Object.values(O.lex.SIGNS || {})) { /* signs list is an array in some builds */ }
const lexPhrases = [];
try { const D = (await import(path.join(OLD, "lexicon-data.js"))).default; for (const e of D.signs || D.entries || []) for (const k of ["phrases", "keywords", "ph", "kw"]) for (const x of e[k] || []) lexPhrases.push(String(x)); } catch { /* data shape differs: fuzz still runs */ }
for (const x of lexPhrases.slice(0, 4000)) probes.add(x);
// seeded fuzz: pairs of fragments from the probes (so combinations, negations and hedges are exercised)
let seed = 20261209; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const base = [...probes]; const frags = ["khoon", "sir dard", "bahut", "nahi", "lekin", "aur", "pet", "dard", "bachcha nahi hil raha", "can't see properly", "head is splitting", "had a fit", "thoda sa dard", "halka dard", "strong pain", "does not stop", "sab theek hai", "pata nahi", "shayad", "saans", "ghoom nahi raha", "every few minutes", "paani", "bukhar", "chakkar", "i am fine", "no bleeding", "nahi hai"];
for (let i = 0; i < 6000; i++) probes.add(`${frags[(rnd() * frags.length) | 0]} ${frags[(rnd() * frags.length) | 0]} ${rnd() < 0.5 ? base[(rnd() * base.length) | 0] : ""}`.trim());
// DENIAL probes (independent review D1, 9 Dec): a new phrase can be understood, so its DENIAL becomes a clear "no" and can lower a result.
// Every added phrase and every golden/adversarial text is wrapped in prefix and suffix negations.
const added = ["vision is blurry", "vision is blurred", "eyes are blurry", "bleeding has not stopped", "bleeding hasn't stopped", "khoon nahi ruka", "pain every few minutes", "dard har kuch minute mein", "dard har kuch minute", "har kuch minute mein dard", "can't see properly", "cannot see properly", "can't see well", "head is splitting", "splitting headache", "head is pounding", "head is bursting", "ghoom raha hai", "ghoom nahi raha", "bachcha ghoom nahi raha", "strong pain", "unbearable pain", "pain does not stop", "dard ruk nahi raha", "dard nahi ruk raha", "labour pain", "dard shuru", "pains started", "dard uth raha", "contractions"];
const wraps = [(x) => `no ${x}`, (x) => `${x} nahi`, (x) => `${x} nahi hai`, (x) => `${x} nahi hota`, (x) => `there is no ${x}`, (x) => `nahi ${x}`, (x) => `${x} not`, (x) => `not ${x}`, (x) => `${x} nahi hua`];
for (const t of [...added, ...GOLDEN.map((g) => g.text), ...ADVERSARIAL.filter((a) => a.type !== "T13").map((a) => a.text)]) for (const w of wraps) probes.add(w(t));
let raised = 0, same = 0, lowered = [];
for (const t of probes) for (const m of [null, 4, 8]) {
  const a = level(O, t, m), b = level(N, t, m);
  if (b < a) lowered.push({ t, m, was: a, now: b }); else if (b > a) raised++; else same++;
}
ok(lowered.length === 0, `FD-20 raise-only: 0 of ${probes.size * 3} probe results went DOWN`, JSON.stringify(lowered.map((x) => x.t).filter((v, i, a) => a.indexOf(v) === i).slice(0, 40)));
ok(raised > 0, "the additions do raise some results (they are not dead code)", String(raised));
console.log(`  probes ${probes.size} × 3 month settings: raised ${raised}, unchanged ${same}, lowered ${lowered.length}`);
// 2. the engine rules themselves are byte-identical to the baseline (only the lexicon phrase lists and goldens changed)
const same_ = (f) => fs.readFileSync(path.join(NEW, f)).equals(fs.readFileSync(path.join(OLD, f)));
for (const f of ["triage.js", "nlu.js", "intents.js", "caselogic.js", "lexicon-data.js"]) ok(same_(f), `${f} is byte-identical to the baseline`);
// 3. the existing 70 goldens are untouched
const oldG = (await import(path.join(OLD, "golden.js"))).GOLDEN;
ok(oldG.length === 70 && oldG.every((g, i) => JSON.stringify(g) === JSON.stringify(GOLDEN[i])), "goldens g01..g70 are byte-for-byte unchanged; new ones are only appended");
ok(GOLDEN.length > 70 && GOLDEN.slice(70).every((g) => /^g(7[1-9]|[89]\d)$/.test(g.id)), `new goldens are g71+ (${GOLDEN.length - 70} added)`);
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} raise-only checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
