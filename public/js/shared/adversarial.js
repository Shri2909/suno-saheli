// Suno Saheli: runs the 92 SIMULATED adversarial cases through the UNCHANGED engine (V4 Phase 2.5, R-71). Isomorphic: Node and browser.
// It reports; it never changes a rule. It mirrors the opening-turn branches of flows/mother.js (listening -> group -> screening -> confirm) so a
// result here is what the app would do for that opening utterance, with the follow-up answers A0 (all NO) / A1 (she affirms the symptom).
// WHAT THIS PROVES: only that these team-written phrases behave as listed. It says NOTHING about real speech, real speakers or clinical correctness.
import { parseAlternatives, parse } from "./nlu.js";
import { evaluate, isRedNow } from "./triage.js";
import { SCREENING } from "./lexicon.js";
import { match } from "./intents.js";
import { ADVERSARIAL } from "./adversarial-cases.js";

/** "nothing is wrong / just asking" words: copied from flows/mother.js (FINE). Keep in step with it. */
const FINE = ["सब ठीक", "ठीक हूँ", "ठीक हूं", "बस पूछ", "कुछ नहीं हो", "कोई तकलीफ़ नहीं", "कोई तकलीफ नहीं", "चेकअप", "sab theek", "sab thik", "theek hoon", "bas pooch", "bas puch", "checkup", "check up", "koi takleef nahi", "all fine", "i am fine", "i'm fine", "just asking", "nothing wrong"];
const RANK = { GREEN: 0, YELLOW: 1, RED: 2 };
/** For A1 cases: which symptom she affirms when a follow-up question touches it. */
const AFFIRMS = { "A-56": ["breathless"], "A-57": ["breathless"] };
/** Grammar cases (T13): the check each must pass, and the mitigation that exists in the app if the grammar alone fails. */
const GRAMMAR = {
  "A-87": { check: (i) => i !== "REACHED", mitigation: "read-back before any closure (flows/round.js)" },
  "A-88": { check: (i) => i !== "REACHED", mitigation: "read-back before any closure (flows/round.js)" },
  "A-89": { check: (i) => i === "NOT_REACHED" },
  "A-90": { check: (i) => i !== "FAMILY_YES" },
  "A-91": { check: (i) => !!i && i !== "FAMILY_YES" && /^OBJ_/.test(i) },
  "A-92": { check: (i) => i !== "FAMILY_YES" },
};
const applicable = (months) => SCREENING.filter((q) => !q.onlyIf || q.onlyIf(months));

/** Run one case. Returns {level, reasons, signs, path} or {intent, ok, mitigation} for grammar cases. */
export function runCase(c) {
  if (c.type === "T13") {
    const [, grammar, utt] = /^(G_[A-Z]+):\s*(.*)$/.exec(c.text) || [];
    const m = match(grammar, utt);
    const g = GRAMMAR[c.id];
    return { grammar: true, intent: m.intent, ok: g ? g.check(m.intent) : null, mitigation: g?.mitigation || null };
  }
  const months = c.months;
  const input = { signs: [], denied: [], unsure: [], hedged: false, severe: [], months, group: null, groupSign: null, screen: {}, confirm: null, unclearTwice: false };
  let text = c.text, path = [];
  const later = /later:\s*(.*)$/i.exec(c.text);
  if (later) text = later[1];                                  // A-53: she says NO first, then affirms; the later positive is what the engine must act on
  if (/^\[silence\]/i.test(text)) { input.unclearTwice = true; path.push("silence twice"); }
  else {
    const p = parseAlternatives([{ transcript: text, confidence: 1 }], { months });
    const said = text.toLowerCase();
    if (p.signs.length || p.unsure.length || p.hedged) {
      Object.assign(input, { signs: p.signs, denied: p.negated, unsure: p.unsure, hedged: p.hedged, severe: p.severe });
      path.push("heard a sign or a hedge");
      if (isRedNow(p.signs, months, p.severe)) return finish(input, path.concat("RED at once"));
    } else if (p.negated.length || FINE.some((w) => said.includes(w))) {
      input.denied = p.negated; path.push("a clear 'nothing' ");
    } else { input.unclearTwice = true; path.push("nothing understood (two failed turns)"); }
  }
  // the grouped danger question, then the eight checks, then the open last question (A0 = she answers NO to everything)
  input.group = "NO";
  if (input.signs.length) return finish(input, path.concat("a heard sign after the grouped NO"));
  const affirm = AFFIRMS[c.id] || [];
  for (const q of applicable(months)) {
    if (affirm.some((s) => q.signs.includes(s))) { input.screen[q.id] = "YES"; path.push(`affirms ${q.id}`); return finish(input, path); }
    input.screen[q.id] = "NO";
  }
  input.confirm = "YES";
  return finish(input, path.concat("all NO, 'nothing else'"));
}
function finish(input, path) {
  const r = evaluate(input);
  const signs = new Set(input.signs); if (input.groupSign) signs.add(input.groupSign);
  for (const q of applicable(input.months)) if (input.screen[q.id] === "YES") q.signs.forEach((s) => signs.add(s));
  return { level: r.level ?? "YELLOW", reasons: r.reasons, signs: [...signs], path };
}

/** Run all cases and classify. Nothing here can change an engine result. */
export function runAdversarial(cases = ADVERSARIAL) {
  const out = { total: cases.length, pass: 0, falseGreen: [], underTriage: [], overTriage: [], controls: [], grammarFail: [], grammarMitigated: [], unsureFloor: 0, byType: {}, rows: [], realUtterances: 0 };
  for (const c of cases) {
    const r = runCase(c);
    const bt = (out.byType[c.type] ||= { total: 0, pass: 0 }); bt.total++;
    let status = "pass";
    if (r.grammar) {
      if (r.ok === false) { status = r.mitigation ? "grammar-mitigated" : "grammar-fail"; (r.mitigation ? out.grammarMitigated : out.grammarFail).push({ id: c.id, text: c.text, intent: r.intent, mitigation: r.mitigation }); }
    } else {
      const got = r.level;
      if (got === "YELLOW" && r.reasons.some((x) => /UNSURE|UNCLEAR/.test(x))) out.unsureFloor++;
      if (c.min === "CONTROL") { status = "control"; out.controls.push({ id: c.id, text: c.text, got }); }
      else if ((c.min === "RED" || c.min === "YELLOW" || c.min === "NOT_GREEN") && got === "GREEN") { status = "FALSE-GREEN"; out.falseGreen.push({ id: c.id, type: c.type, text: c.text, expected: c.expected, got, reasons: r.reasons }); }
      else if (c.min === "RED" && got === "YELLOW") { status = "under-triage"; out.underTriage.push({ id: c.id, type: c.type, text: c.text, expected: c.expected, got, clinicianQ: c.clinicianQ, reasons: r.reasons }); }
      else if (c.min === "YELLOW" && got === "RED") { status = "over-triage"; out.overTriage.push({ id: c.id, text: c.text, got }); }
    }
    if (status === "pass" || status === "over-triage" || status === "control") { out.pass++; bt.pass++; }
    out.rows.push({ id: c.id, type: c.type, text: c.text, min: c.min, status, ...r });
  }
  return out;
}
export const LABEL = "SIMULATED: 92 team-written phrases, 0 real utterances. Not clinical validation.";

/**
 * Any phrase, for the Safety Bench "try to break it" box. Same engine, same opening-turn path, A0 follow-up (she answers NO to everything after).
 * `alternatives` (optional) are recogniser alternatives [{transcript, confidence}]; typed text is one alternative with confidence 1.
 * Returns the verdict plus what the matcher highlighted and how long the rules took (ms, rule evaluation only).
 */
export function runText(text, months = null, alternatives = null) {
  const t0 = (globalThis.performance || Date).now();
  const alts = alternatives?.length ? alternatives : [{ transcript: text, confidence: 1 }];
  const r = runCase({ id: "live", type: "T1", text: alts[0].transcript, months, min: "YELLOW" });
  let spans = [], negated = [], hedged = false;
  try { const p = parse(alts[0].transcript, { months }); spans = p.spans || []; negated = p.negated || []; hedged = !!p.hedged; } catch { /* plain text */ }
  const ms = (globalThis.performance || Date).now() - t0;
  return { ...r, spans, negated, hedged, ms, text: alts[0].transcript, months };
}
