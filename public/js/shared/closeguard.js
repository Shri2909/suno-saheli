// Suno Saheli: CLOSE GUARD (P3-4, founder lifted the freeze 2026-12-12). Pure and isomorphic. UI only: it never changes a triage rule.
// Why: the frozen G_CLOSE grammar (intents.js) hears "pahunch" as REACHED even in "pahunch gayi nahi" (not reached) and "haan par pahunchi nahi".
// The read-back after it is the second guard; this is the first: when her words carry a negation near a reach word, the first answer is NOT
// trusted and she is asked once more. Anything still unclear leaves the case OPEN and writes nothing. A wrong "open" costs one more tap; a wrong
// "closed" tells a family the mother is safe when she is not. It can only ever make a closure LESS likely, never more.
import { normalize } from "./nlu.js";

const flat = (list) => new Set(list.flatMap((s) => normalize(s).tokens.filter((t) => t !== "|")));
/** Words that mean "she got to care". Compared after the same transliteration the grammar uses. */
const REACH = flat(["pahunch", "pahuch", "pahunchi", "pahunchna", "reached", "reach", "admit", "admitted", "bharti", "पहुँच", "पहुंच", "पहुँची", "पहुंची", "भर्ती"]);
/** Words that turn it around. "na" and "no" are included on purpose: over-flagging costs one extra tap. */
const NEGATION = flat(["nahi", "nahin", "nai", "nhi", "nahee", "not", "no", "na", "mat", "never", "नहीं", "नही", "ना", "न"]);
const WINDOW = 3;

/** True when a negation sits within three words of a reach word, on either side. Empty or missing words: false (a tap carries no words). */
export function negatedReach(words) {
  const t = normalize(words).tokens.filter((x) => x !== "|");
  const isReach = (w) => REACH.has(w) || w.startsWith("pahu");
  for (let i = 0; i < t.length; i++) {
    if (!isReach(t[i])) continue;
    for (let j = Math.max(0, i - WINDOW); j <= Math.min(t.length - 1, i + WINDOW); j++) if (j !== i && NEGATION.has(t[j])) return true;
  }
  return false;
}

/** A closure needs a facility she can NAME from the list; "private" or "other" said aloud carries no name, so it is asked again. */
export const NEEDS_NAME = new Set(["private", "other"]);
export const namedFacility = (slot) => (slot && !NEEDS_NAME.has(slot) ? slot : null);
