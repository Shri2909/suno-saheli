// Suno Saheli — triage rules engine (isomorphic, deterministic, no AI model). Clinician review pending.
// Binding rules: D12 §2.2 (from D08 §11.4) with D00 §4.8 reason codes.
// INVARIANT (tests/run.mjs, incl. a 5000-case fuzz):  level === "GREEN"  <=>  reasons === ["SCREEN_CLEAR"]
import { SIGN_BY_CODE, SCREENING, COMBOS, MODIFIERS, SEVERE_ESCALATES } from "./lexicon.js";

export const SCREEN_ORDER = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"];

const applicable = (months) => SCREENING.filter((q) => !q.onlyIf || q.onlyIf(months));

/** Effective level of one sign after month modifiers and severity. Returns { level, reason }. */
export function signLevel(code, months = null, severe = []) {
  for (const m of MODIFIERS) {
    const lvl = m.apply(code, months);
    if (lvl) return { level: lvl, reason: m.id };
  }
  const base = SIGN_BY_CODE[code]?.level || "YELLOW";
  if (base === "YELLOW" && SEVERE_ESCALATES.has(code) && severe.includes(code)) return { level: "RED", reason: "SEVERE_YELLOW" };
  return { level: base, reason: base === "RED" ? "SIGN_RED" : "SIGN_YELLOW" };
}

/** Combination reasons for a set of positive codes. C2 only when no other combination fired. */
export function combos(codeSet) {
  const s = codeSet instanceof Set ? codeSet : new Set(codeSet);
  const fired = COMBOS.filter((c) => c.test(s)).map((c) => c.id);
  if (!fired.length) {
    const yellow = [...s].filter((c) => SIGN_BY_CODE[c]?.level === "YELLOW" && c !== "unwell");
    if (yellow.length >= 2) fired.push("C2_two_yellow");
  }
  return fired;
}

/**
 * Evaluate everything known so far.
 * @param {{signs?:string[], denied?:string[], unsure?:string[], hedged?:boolean, severe?:string[], months?:number|null,
 *   group?:"YES"|"NO"|"UNSURE"|null, groupSign?:string|null, screen?:Object<string,"YES"|"NO"|"UNSURE">,
 *   confirm?:"YES"|"NO"|"UNSURE"|null, unclearTwice?:boolean}} input
 * @returns {{level: "RED"|"YELLOW"|"GREEN"|null, reasons: string[]}}  null = undecided (ask nextQuestion)
 */
export function evaluate(input = {}) {
  const {
    signs = [], unsure = [], hedged = false, severe = [], months = null,
    group = null, groupSign = null, screen = {}, confirm = null, unclearTwice = false,
  } = input;

  // Rule 1: collect positive codes (free speech + group tile + screening YES)
  const codes = new Set(signs);
  if (groupSign) codes.add(groupSign);
  const sev = new Set(severe);
  for (const q of applicable(months)) {
    if (screen[q.id] === "YES") { q.signs.forEach((c) => codes.add(c)); if (q.severeYes) q.signs.forEach((c) => sev.add(c)); }
  }

  // Rule 2: RED
  const reasons = new Set();
  let red = false;
  const levels = new Map();
  for (const c of codes) {
    const { level, reason } = signLevel(c, months, [...sev]);
    levels.set(c, { level, reason });
    if (level === "RED") { red = true; reasons.add(reason); }
  }
  for (const r of combos(codes)) { red = true; reasons.add(r); }
  if (group === "YES") { red = true; reasons.add("GROUP_YES"); }
  if (red) return { level: "RED", reasons: [...reasons] };

  // Rule 3: YELLOW floor
  let yellow = false;
  for (const [, v] of levels) { yellow = true; reasons.add(v.reason); }
  const unsureAny = (Array.isArray(unsure) ? unsure.length > 0 : !!unsure) || hedged || group === "UNSURE" ||
    Object.values(screen).includes("UNSURE") || (confirm !== null && confirm !== "YES");
  if (unsureAny) { yellow = true; reasons.add("UNSURE"); }
  if (unclearTwice) { yellow = true; reasons.add("UNCLEAR_TWICE"); }

  // Rule 4: GREEN — the only path
  if (!yellow) {
    const allNo = group === "NO" && applicable(months).every((q) => screen[q.id] === "NO");
    if (allNo && confirm === "YES" && codes.size === 0) return { level: "GREEN", reasons: ["SCREEN_CLEAR"] };
  }

  // A YELLOW verdict is final once the grouped question was answered (or speech failed twice);
  // until then we keep asking, because the group question can still reveal a hidden RED.
  if (yellow && (group !== null || unclearTwice || confirm !== null)) return { level: "YELLOW", reasons: [...reasons] };
  if (yellow && codes.size === 0 && group === null && !unclearTwice) return { level: null, reasons: [...reasons] };
  if (yellow) return { level: null, reasons: [...reasons] };

  // Rule 5: undecided
  return { level: null, reasons: [...reasons] };
}

/** Which question to ask next (prompt id), or null when a verdict is ready. */
export function nextQuestion(input = {}) {
  const r = evaluate(input);
  if (r.level) return null;
  const { group = null, screen = {}, months = null, signs = [], groupSign = null } = input;
  if (group === null) return "M_Q_GROUP";
  // A heard sign after a NO/UNSURE group answer is already decided above; the screen runs only with no sign.
  if (signs.length || groupSign) return null;
  for (const q of applicable(months)) if (!(q.id in screen)) return q.prompt;
  return "M_GREEN_CONFIRM";
}

/** After free speech: is this already a clear RED (go straight to the verdict, 1 turn)? */
export function isRedNow(signs, months = null, severe = []) {
  const codes = new Set(signs);
  for (const c of codes) if (signLevel(c, months, severe).level === "RED") return true;
  return combos(codes).length > 0;
}
