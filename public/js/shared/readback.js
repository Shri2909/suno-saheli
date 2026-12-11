// Suno Saheli: READ-BACK of life-critical words (V4 Phase 2.5, R-76 + R-79). Pure and isomorphic. UI only: it never changes a rule.
// Why: a real deployed ASHA bot heard "saans" (breath) as "saas" (mother-in-law) and answered the wrong question (R2-014). A bigger model is not
// the answer; asking back is. POLICY (each line is tested in tests/extra/readback.mjs):
//   - only for speech (typed text and taps are exact); only when the recogniser was unsure, or the sign came from a LATER alternative, or the
//     word is a known confusion pair;
//   - YES keeps the sign; NO, "not sure" and silence all KEEP the sign (a RED is never delayed past a short question and one misheard "no" never lowers it);
//     so a read-back can never lower any level and can never lead to GREEN.
import { parse } from "./nlu.js";

/** Known confusion pairs. Each is an ASSUMPTION with a stated precedent, not a validated list (native-speaker review is PENDING). */
export const CONFUSIONS = [
  { heard: ["saas", "सास"], sign: "breathless", askHi: "क्या साँस लेने में दिक्कत है?", precedent: "R2-014: a deployed ASHA bot heard 'saans' as 'saas'" },
];
/** "saas" that really is the mother-in-law ("saas nahi maan rahi", "saas ne mana kiya") must not trigger the question. */
const MOTHER_IN_LAW = /saas\s+(nahi\s+maan|ne\s+mana|bol|ka\s|ki\s|ke\s)|सास\s+(नहीं\s+मान|ने\s+मना|बोल|का\s|की\s|के\s)/i;

/**
 * @param {{via:string, confidence?:number, alternatives?:Array<{transcript:string,confidence?:number}>, parsed:{signs:string[],best?:number}, confMin?:number}} a
 * @returns {null | {kind:"low_confidence"|"alternative", signs:string[]} | {kind:"confusion", sign:string, askHi:string}}
 */
export function needsReadback({ via, confidence, alternatives = [], parsed, confMin = 0.6 }) {
  if (via !== "speech" || !parsed) return null;                 // typed text, chips and taps are exact
  const text = (alternatives[0]?.transcript || "").toLowerCase();
  if (parsed.signs.length) {
    const first = alternatives[0] ? parse(alternatives[0].transcript).signs : [];
    if (!first.length && (parsed.best ?? 0) > 0) return { kind: "alternative", signs: parsed.signs };      // the sign came from a later alternative only
    if (Number.isFinite(confidence) && confidence < confMin) return { kind: "low_confidence", signs: parsed.signs };
    return null;
  }
  if (MOTHER_IN_LAW.test(text)) return null;
  const hit = CONFUSIONS.find((c) => c.heard.some((w) => text.split(/[\s,.!?।]+/).includes(w)));
  return hit ? { kind: "confusion", sign: hit.sign, askHi: hit.askHi } : null;
}

/**
 * Apply her answer. `answer` is "YES" | "NO" | "UNSURE" | null (silence). Returns the new {signs, unsure, hedged}.
 * Never removes or lowers a heard sign, whatever she answers.
 */
export function resolveReadback(parsed, rb, answer) {
  const signs = [...parsed.signs], unsure = [...(parsed.unsure || [])];
  if (rb.kind === "confusion") {
    if (answer === "YES") return { signs: [...new Set([...signs, rb.sign])], unsure, hedged: !!parsed.hedged };
    if (answer === "NO") return { signs, unsure, hedged: !!parsed.hedged };                       // she says it is not that: nothing added
    return { signs, unsure: [...new Set([...unsure, rb.sign])], hedged: true };                    // silence or "not sure": at least YELLOW
  }
  // YES, NO, "not sure" or silence all KEEP the heard sign. A single "no" to a recogniser question must never lower a RED (independent review, 9 Dec:
  // a NO used to turn RED into YELLOW). The read-back can only confirm or leave the level as it was.
  return { signs, unsure, hedged: !!parsed.hedged };
}
