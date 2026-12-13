// Suno Saheli — V1 Voice Repair Ladder: what went wrong with an unclear voice turn, and the SAFE repair. PURE (no DOM, no audio, no storage).
// Not a frozen file. It never edits the frozen grammars: they are called only through match().
// Rules that no table row may break (tests/extra/voicerepair.mjs checks every row):
//   1. A repair NEVER guesses a yes. Unclear is never YES, never FAMILY_YES, never REACHED.
//   2. Unclear on a danger question is UNSURE (the case escalates); it is never "no".
//   3. Family step: two unclear tries = "not yes", and the ASHA is told (the existing family_no_answer / family_no records), never silence.
//   4. A failure kind only ever adds help (a corrective line, the level ring, big tiles); it never lowers a level.
// DRAFT: the corrective lines named below are in voice/prompts.js, unreviewed by a native speaker.
import { match } from "./intents.js";
import { normalize } from "./nlu.js";

/** Every failure kind. NONE = a clear answer. */
export const KINDS = ["NONE", "SILENT", "TOO_QUIET", "TOO_LOUD", "NOISY", "WRONG_SCRIPT", "UNINTELLIGIBLE", "OFF_SCRIPT", "CONTRADICTION", "AMBIGUOUS", "ECHO"];

/** Measured on the mic level (0..1 peak of a turn) and the recogniser's own confidence. A device's own noise floor (V3) raises the quiet line. */
export const T = Object.freeze({ SILENT: 0.03, QUIET: 0.12, LOUD: 0.92, LOW_CONF: 0.35, NOISY_FLOOR: 0.25, ECHO_OVERLAP: 0.7, ECHO_MIN_TOKENS: 4 });

/**
 * The table. One row per failure kind.
 *  say      : corrective prompt id (null = use the caller's own re-ask line, else `fallbackSay`)
 *  fallback : prompt id when the caller gave none
 *  familySay: the line for the family elder (null = same as `say`)
 *  ring     : show the live level ring more strongly ("you can see your own voice")
 *  tiles    : go to the big picture tiles at once (do not wait for the second try)
 *  slower   : speak the next line more slowly (an elder who did not catch it)
 *  safe     : what the question resolves to if the ladder runs out (never a yes)
 */
export const REPAIR = Object.freeze({
  NONE:           { say: null, fallback: null, familySay: null, ring: false, tiles: false, slower: false, safe: null },
  SILENT:         { say: null, fallback: "V_SILENT", familySay: null, ring: true, tiles: false, slower: false, safe: "UNSURE" },
  TOO_QUIET:      { say: "V_TOO_QUIET", fallback: "V_TOO_QUIET", familySay: null, ring: true, tiles: false, slower: false, safe: "UNSURE" },
  TOO_LOUD:       { say: "V_TOO_LOUD", fallback: "V_TOO_LOUD", familySay: null, ring: true, tiles: false, slower: false, safe: "UNSURE" },
  NOISY:          { say: "V_NOISY", fallback: "V_NOISY", familySay: null, ring: true, tiles: true, slower: false, safe: "UNSURE" },
  WRONG_SCRIPT:   { say: "V_WRONG_SCRIPT", fallback: "V_WRONG_SCRIPT", familySay: null, ring: false, tiles: true, slower: false, safe: "UNSURE" },
  UNINTELLIGIBLE: { say: null, fallback: "V_UNCLEAR", familySay: null, ring: false, tiles: false, slower: false, safe: "UNSURE" },
  OFF_SCRIPT:     { say: "V_OFF_SCRIPT", fallback: "V_OFF_SCRIPT", familySay: "F_SLOW_REPEAT", ring: false, tiles: false, slower: true, safe: "UNSURE" },
  CONTRADICTION:  { say: "V_CONTRADICTION", fallback: "V_CONTRADICTION", familySay: null, ring: false, tiles: true, slower: false, safe: "UNSURE" },
  AMBIGUOUS:      { say: null, fallback: null, familySay: null, ring: false, tiles: false, slower: false, safe: "UNSURE" },   // an UNSURE answer is accepted as UNSURE (it escalates on a danger question)
  ECHO:           { say: "V_ECHO", fallback: "V_ECHO", familySay: null, ring: false, tiles: false, slower: false, safe: "UNSURE" },
});

/** Every prompt id the table can ask for (the test checks each exists and is short). */
export const REPAIR_PROMPTS = [...new Set(Object.values(REPAIR).flatMap((r) => [r.say, r.fallback, r.familySay]).filter(Boolean))];

const toks = (s) => normalize(String(s || "")).tokens.filter((t) => t !== "|");
const POSITIVE = new Set(["YES", "FAMILY_YES", "REACHED"]);
const NEGATIVE = new Set(["NO", "FAMILY_NO", "NOT_REACHED"]);
const CONTRA_GRAMMARS = new Set(["G_YN", "G_GROUP", "G_CONSENT", "G_FAM", "G_CLOSE"]);
/** Grammars where an unresolved turn must be UNSURE; the family grammar resolves to "not yes". */
export const DANGER_GRAMMARS = new Set(["G_GROUP", "G_YN"]);
const WEAK = new Set(["hai", "hain", "ho", "hoon", "h", "है", "हैं", "हो", "हूँ", "हूं"].flatMap(toks));
const QWORDS = new Set(["kya", "kaun", "kyun", "kyon", "kaise", "kahan", "kisko", "kiska", "what", "who", "why", "huh", "hello", "ha", "hm", "क्या", "कौन", "क्यों", "कैसे", "कहाँ", "किसको"]);

const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s);
const hasLatin = (s) => /[A-Za-z]/.test(s);
const hasOtherLetters = (s) => /[\p{L}]/u.test(s.replace(/[ऀ-ॿ]/g, "").replace(/[A-Za-z]/g, ""));
const hasAnyLetter = (s) => /[\p{L}]/u.test(s);

/** Spoken commands (a short utterance): "dohraiye / repeat" = REPEAT, "dheere / slower" = SLOWER. The frozen REPEAT words ("dobara", "phir se") still go through match(). */
const REPEAT_WORDS = ["dohraiye", "dohraiye", "dohrao", "dohrana", "दोहराइए", "दोहराओ", "दोहराना", "repeat", "again"];
const SLOWER_SET = new Set(["dheere", "dhire", "dheeray", "धीरे", "slow", "slower", "slowly"].flatMap(toks));   // compared in the matcher's own spelling (dheere -> "dire")
export function command(text) {
  const t = toks(text);
  if (!t.length || t.length > 3) return null;
  if (t.some((w) => SLOWER_SET.has(w))) return "SLOWER";
  if (REPEAT_WORDS.some((w) => t.includes(toks(w)[0]))) return "REPEAT";
  return null;
}

/** Per-token polarity through the frozen grammar (match only): {pos, neg}. */
function polarity(grammar, text) {
  let pos = false, neg = false;
  for (const w of toks(text)) {
    if (WEAK.has(w)) continue;   // "hai / hain / ho" are not a yes ("khoon nahi aa raha hai" is one clear no)
    const i = match(grammar, w).intent;
    if (POSITIVE.has(i)) pos = true;
    if (NEGATIVE.has(i)) neg = true;
  }
  return { pos, neg };
}

/** Does the transcript repeat what Saheli herself just said (her speaker leaking into the mic)? `said` = strings of the last spoken line (hi, ro, en). */
export function isEcho(text, said = []) {
  const t = toks(text);
  if (t.length < T.ECHO_MIN_TOKENS) return false;
  const grams = (a) => a.slice(1).map((w, i) => `${a[i]} ${w}`);
  const mine = grams(t);
  for (const line of said) {
    const s = new Set(grams(toks(line)));
    if (!s.size) continue;
    if (mine.filter((g) => s.has(g)).length / mine.length >= T.ECHO_OVERLAP) return true;   // her words are mostly Saheli's own word PAIRS: "haan haan haan" is not an echo
  }
  return false;
}

/**
 * Classify one turn. Signals: { text, confidence, error, via, level, noiseFloor, grammar, said }.
 *  level = peak mic level 0..1 during the turn (null = unknown: no meter on this phone); noiseFloor = device-local floor from calibration (null = unknown).
 * Returns { kind, intent, repair, suppress }:
 *  intent   = the frozen grammar's answer (via match()) AFTER the safety vet: null when the answer must not be taken (never a guessed yes);
 *  suppress = true when a match was thrown away by the vet (contradiction).
 * A tile, key or button answer never comes here (it is not unclear).
 */
export function assess(sig = {}) {
  const text = String(sig.text || "").trim();
  const grammar = sig.grammar || null;
  const conf = Number.isFinite(sig.confidence) ? sig.confidence : null;
  const level = Number.isFinite(sig.level) ? sig.level : null;
  const floor = Number.isFinite(sig.noiseFloor) ? sig.noiseFloor : null;
  const quietLine = Math.max(T.QUIET, floor != null ? Math.min(0.5, floor * 2) : 0);
  const done = (kind, extra = {}) => ({ kind, intent: null, repair: REPAIR[kind], suppress: false, ...extra });

  // 1) no words at all
  if (!text) {
    if (level == null) return done("SILENT");
    if (level >= T.LOUD) return done("TOO_LOUD");
    if (level < T.SILENT) return done("SILENT");
    if (level < quietLine) return done("TOO_QUIET");
    return done("NOISY");   // sound, but no words came out of it
  }
  // 2) words
  if (!hasAnyLetter(text) || (!hasDevanagari(text) && !hasLatin(text) && hasOtherLetters(text))) return done("WRONG_SCRIPT");
  if (isEcho(text, sig.said || [])) return done("ECHO");
  const m = grammar ? match(grammar, text, { confidence: conf ?? 1 }) : { intent: null };
  const intent = m.intent || null;
  if (grammar && CONTRA_GRAMMARS.has(grammar) && intent !== "REPEAT" && intent !== "STOP") {
    const { pos, neg } = polarity(grammar, text);
    // both a yes-word and a no-word: neither is taken. (On the family and close grammars a NO or an objection already wins safely, so only a YES is thrown away.)
    // RAISE-ONLY: a matched danger SIGN is never thrown away. "haan, saans nahi aa rahi" has a "nahi" because the sign is itself a negation ("not breathing"); dropping it could lower RED to YELLOW.
    if (pos && neg && intent !== "SIGN" && (DANGER_GRAMMARS.has(grammar) || grammar === "G_CONSENT" || POSITIVE.has(intent))) return done("CONTRADICTION", { suppress: !!intent });
    // a YES that rests on no yes-word at all, beside a clear no-word ("nahin hai kuch" read as YES by the last word): not taken either
    if (neg && POSITIVE.has(intent)) return done("CONTRADICTION", { suppress: true });
  }
  if (intent === "UNSURE") return { kind: "AMBIGUOUS", intent, repair: REPAIR.AMBIGUOUS, suppress: false };
  if (intent) {
    // a clear answer: but a very low confidence on speech is not trusted as a yes (the engine's own rule turns a low-confidence NO into UNSURE)
    return { kind: "NONE", intent, repair: REPAIR.NONE, suppress: false };
  }
  // 3) words that are not an answer
  const t = toks(text);
  if (t.length && t.length <= 4 && t.some((w) => QWORDS.has(w))) return done("OFF_SCRIPT");
  if (conf != null && conf > 0 && conf < T.LOW_CONF) return done("NOISY");
  if (floor != null && floor >= T.NOISY_FLOOR && (conf == null || conf < 0.6)) return done("NOISY");
  return done("UNINTELLIGIBLE");
}

/** The prompt id to say after a failed try. `callerLine` = the question's own re-ask line (may be undefined). */
export function lineFor(kind, { callerLine = null, family = false } = {}) {
  const r = REPAIR[kind] || REPAIR.UNINTELLIGIBLE;
  if (family && r.familySay) return r.familySay;
  return r.say || callerLine || r.fallback || "X_REPEAT_HINT";
}

/** What the question resolves to when the ladder runs out. Never a yes: "UNSURE" for the danger and screening questions, "NO_ANSWER" for the family step. */
export function safeDefault(grammar) {
  if (grammar === "G_FAM") return "NO_ANSWER";
  return "UNSURE";
}

/** Max failed tries before the ladder ends (family: two). */
export function maxFails(grammar, dflt) { return grammar === "G_FAM" ? 2 : dflt; }
