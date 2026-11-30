// Suno Saheli — closed-set grammars (isomorphic). Names and keypad maps: D00 §5.1.
// Rules: the longer phrase wins ("pata nahi" -> UNSURE, never NO); G_FAM can never return STOP.
import { normalize, parse } from "./nlu.js";
import { YES_WORDS, NO_WORDS, UNSURE_WORDS, BARRIER_WORDS, FACILITY_WORDS, COMMAND_WORDS } from "./lexicon.js";

export const GRAMMARS = ["G_INTAKE", "G_GROUP", "G_YN", "G_WHO", "G_FAM", "G_BAR", "G_CLOSE", "G_FACILITY", "G_CONSENT", "G_ROUND", "G_RED"];

const toks = (s) => normalize(s).tokens.filter((t) => t !== "|");
const prep = (list) => list.map(toks).filter((p) => p.length).sort((a, b) => b.length - a.length);

/** Positions of every occurrence of phrase p in token list t (exact tokens). */
function occurrences(t, p) {
  const out = [];
  for (let i = 0; i + p.length <= t.length; i++) if (p.every((w, j) => t[i + j] === w)) out.push(i);
  return out;
}

/** Find matches of several phrase lists; longer phrases claim their tokens first. Returns [{label, at, len}]. */
function scan(t, table) {
  const claimed = new Set(), found = [];
  const entries = Object.entries(table).flatMap(([label, list]) => prep(list).map((p) => ({ label, p })))
    .sort((a, b) => b.p.length - a.p.length);
  for (const { label, p } of entries) {
    for (const at of occurrences(t, p)) {
      if (p.some((_, j) => claimed.has(at + j))) continue;
      p.forEach((_, j) => claimed.add(at + j));
      found.push({ label, at, len: p.length });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

const YN = { UNSURE: UNSURE_WORDS, YES: YES_WORDS, NO: NO_WORDS };
const CMD = COMMAND_WORDS;
const WHO = {
  WHO_SAAS: ["saas", "saasu", "maa ji", "mata ji", "amma", "सास", "माँ जी", "माता जी", "mother in law"],
  WHO_PATI: ["pati", "husband", "inke papa", "bachche ke papa", "पति", "मर्द", "mard"],
  WHO_SASUR: ["sasur", "ससुर", "father in law"],
  WHO_OTHER: ["devar", "nanad", "bahan", "behen", "bhai", "padosi", "padosan", "देवर", "ननद", "बहन", "भाई", "पड़ोसी", "neighbour", "sister"],
  WHO_NOBODY: ["koi nahi", "akeli", "akele", "कोई नहीं", "अकेली", "nobody", "no one"],
};
const FAM = {
  OBJ_MORNING: ["subah", "subah dekhenge", "kal", "baad mein", "intezaar", "ruko", "ruk jao", "thoda ruko", "wait", "सुबह", "कल", "बाद में", "रुको"],
  OBJ_MONEY: [...BARRIER_WORDS.money],
  OBJ_VEHICLE: [...BARRIER_WORDS.transport],
  FAMILY_YES: ["haan", "haan le ja rahe", "le ja rahe", "le jayenge", "le chalte", "chalo", "chalte hain", "abhi le ja", "ja rahe", "theek hai", "ok", "yes", "हाँ", "ले जा रहे", "चलो", "ठीक है"],
  FAMILY_NO: ["nahi", "nahin", "mat", "nahi jayenge", "nahi le jayenge", "no", "नहीं", "मत"],
  REPEAT: CMD.REPEAT,
};
// RED screen by voice: "ambulance" calls 102 (simulated), "let the family hear" starts Do Awaazein.
const RED = {
  CANT: ["nahi ja sakte", "nahi ja sakti", "nahi jayenge", "nahi ja payenge", "नहीं जा सकते", "नहीं जा सकती", "नहीं जाएँगे", "can't go", "cannot go", "we can't"],
  FAMILY: ["ghar walon ko sunao", "ghar walon ko", "ghar wale", "ghar", "sunao", "sunaiye", "saas", "saasu", "pati", "amma", "family", "घर वालों को सुनाओ", "घर वालों को", "घर वाले", "घर", "सुनाओ", "सुनाइए", "सास", "पति", "अम्मा"],
  AMBULANCE: ["ambulance", "ambulence", "embulance", "102", "ek sau do", "gaadi bulao", "gadi bulao", "bulao", "call", "phone", "haan", "han", "yes", "एम्बुलेंस", "एंबुलेंस", "एम्बुलेन्स", "१०२", "एक सौ दो", "गाड़ी बुलाओ", "बुलाओ", "बुलाइए", "फ़ोन", "हाँ", "हां"],
};
const REACH = ["pahunch gayi", "pahunch gai", "pahunch gaye", "pahunchi", "pahuch gayi", "pahunch", "pahuch", "reached", "admit", "bharti", "bharti ho gayi", "पहुँच गई", "पहुंच गई", "पहुँची", "पहुंची", "भर्ती"];
const NOT_REACH = ["nahi gayi", "nahi pahunchi", "nahi gai", "nahi", "nahin", "raste mein", "on the way", "not yet", "नहीं गई", "नहीं पहुँची", "नहीं", "रास्ते में"];

const KEYPAD = {
  G_GROUP: { 1: ["YES"], 2: ["NO"], 3: ["UNSURE"], 0: ["REPEAT"] },
  G_YN: { 1: ["YES"], 2: ["NO"], 3: ["UNSURE"], 0: ["REPEAT"] },
  G_WHO: { 1: ["WHO_SAAS"], 2: ["WHO_PATI"], 3: ["WHO_OTHER"], 4: ["WHO_NOBODY"] },
  G_FAM: { 1: ["FAMILY_YES"], 2: ["FAMILY_NO"], 0: ["REPEAT"] },
  G_BAR: { 1: ["BARRIER", "money"], 2: ["BARRIER", "transport"], 3: ["BARRIER", "family_refused"], 4: ["BARRIER", "no_one_home"], 5: ["BARRIER", "fear"], 0: ["REPEAT"] },
  G_CLOSE: { 1: ["REACHED"], 2: ["NOT_REACHED"], 9: ["NEXT"], 0: ["REPEAT"] },
  G_FACILITY: { 1: ["FACILITY", "phc"], 2: ["FACILITY", "chc"], 3: ["FACILITY", "district_hospital"], 4: ["FACILITY", "other"] },
  G_CONSENT: { 1: ["YES"], 2: ["NO"], 0: ["REPEAT"] },
  G_ROUND: { 9: ["NEXT"], 0: ["REPEAT"], 8: ["STOP"] },
};

/** Keypad digit -> intent (confidence 1). Returns null for an unmapped digit. */
export function keypad(grammar, digit) {
  const hit = KEYPAD[grammar]?.[String(digit)];
  return hit ? { intent: hit[0], slot: hit[1] ?? null, confidence: 1, words: `key ${digit}` } : null;
}

const firstOf = (found, labels) => found.find((f) => labels.includes(f.label))?.label ?? null;
const lastOf = (found, labels) => [...found].reverse().find((f) => labels.includes(f.label))?.label ?? null;
const slotFrom = (t, table) => scan(t, table)[0]?.label ?? null;

/**
 * Match one utterance against a grammar.
 * @returns {{intent: string|null, slot: string|null, confidence: number, words: string}}
 */
export function match(grammar, text, opts = {}) {
  const words = String(text || "");
  const t = toks(words);
  const confidence = Number.isFinite(opts.confidence) ? opts.confidence : 1;
  const out = (intent, slot = null) => ({ intent, slot, confidence, words });
  if (!t.length) return out(null);

  const cmd = scan(t, CMD);
  const shortCmd = t.length <= 3 ? cmd[0]?.label : null;

  switch (grammar) {
    case "G_INTAKE": return out(shortCmd === "REPEAT" || shortCmd === "STOP" ? shortCmd : null);

    case "G_YN":
    case "G_CONSENT":
    case "G_GROUP": {
      if (shortCmd === "REPEAT" || (shortCmd === "STOP" && grammar !== "G_CONSENT")) return out(shortCmd);
      if (grammar === "G_GROUP") {
        const p = parse(words);
        if (p.signs.length) return out("SIGN", p.signs[0]);
        if (p.negated.length && !p.signs.length) return out("NO");
      }
      // "theek hai" claims its tokens first (so the bare "hai" in it is not a YES); it is YES only as a read-back.
      const found = scan(t, { OK: ["theek hai", "thik hai", "theek", "ठीक है", "ठीक"], ...YN });
      if (found.some((f) => f.label === "UNSURE") && grammar !== "G_CONSENT") return out("UNSURE");
      if (found.some((f) => f.label === "OK") && !found.some((f) => f.label === "YES" || f.label === "NO")) return out(opts.readback ? "YES" : null);
      // contradiction "haan… nahi nahi": the last word wins
      return out(lastOf(found, ["YES", "NO"]));
    }

    case "G_WHO": {
      if (shortCmd === "REPEAT") return out("REPEAT");
      return out(firstOf(scan(t, WHO), Object.keys(WHO)));
    }

    case "G_FAM": {
      // Safety: no STOP here — "ruko" is an objection (wait), which counts as a refusal.
      const found = scan(t, FAM);
      const obj = firstOf(found, ["OBJ_MORNING", "OBJ_MONEY", "OBJ_VEHICLE"]);
      if (obj) return out(obj);
      const yn = lastOf(found, ["FAMILY_YES", "FAMILY_NO"]);
      if (yn) return out(yn);
      return out(found.some((f) => f.label === "REPEAT") ? "REPEAT" : null);
    }

    case "G_BAR": {
      if (shortCmd) return out(shortCmd);
      const slot = slotFrom(t, BARRIER_WORDS);
      if (slot) return out("BARRIER", slot);
      if (scan(t, { NONE: ["kuch nahi", "koi dikkat nahi", "kuch bhi nahi", "nothing", "कुछ नहीं"] }).length) return out("NONE");
      return out(null);
    }

    case "G_CLOSE": {
      if (shortCmd) return out(shortCmd);
      const found = scan(t, { REACHED: REACH, NOT: NOT_REACH });
      const reached = found.some((f) => f.label === "REACHED") && !found.some((f) => f.label === "NOT" && f.len > 1);
      if (reached) return out("REACHED", slotFrom(t, FACILITY_WORDS));
      const barrier = slotFrom(t, BARRIER_WORDS);
      if (found.some((f) => f.label === "NOT") || barrier) return out("NOT_REACHED", barrier);
      return out(null);
    }

    case "G_FACILITY": {
      if (shortCmd === "REPEAT") return out("REPEAT");
      const slot = slotFrom(t, FACILITY_WORDS);
      return out(slot ? "FACILITY" : null, slot);
    }

    case "G_ROUND": return out(cmd[0]?.label ?? null);

    case "G_RED": {
      if (shortCmd === "REPEAT") return out("REPEAT");
      return out(firstOf(scan(t, RED), ["CANT", "FAMILY", "AMBULANCE"]));
    }

    default: return out(null);
  }
}
