// Suno Saheli — danger-sign lexicon (isomorphic: browser + Node). Clinician review pending.
// Clinical content: lexicon-data.js (MCP card, ASHA Module 7, NHSRC, PMSMA, WHO PCPNC; LEX v0.1).
// Matching rules + additions: D08 §8–§11, D12 §2 (binding). Sign codes: D00 §4.7. Antenatal only (Round 2).
import DATA from "./lexicon-data.js";

export const VERSION = "lex-0.3-r2";

/** LEX id -> app sign code (D00 §4.7). Postpartum P-signs are Round 3 (D00 X-07). */
export const SIGN_CODE = {
  A1_bleeding: "bleeding", A2_headache: "headache", A3_blurred_vision: "blurred_vision", A4_fits: "fits",
  A5_fever: "fever", A6_abdominal_pain: "abdominal_pain", A7_leaking: "leaking", A8_fetal_movement: "reduced_movement",
  A9_swelling: "swelling", A10_breathlessness: "breathless", A11_vomiting: "vomiting", A12_pallor_weakness: "pallor",
  A13_labour_pains: "labour_pain", A14_unwell_worry: "unwell",
};

// Display data (D00 §4.7): [hi, ro, en, icon, tile, screen]
const UI = {
  bleeding: ["ख़ून आना", "khoon aana", "bleeding", "i-blood", 1, "S1"],
  headache: ["तेज़ सिर दर्द", "tez sir dard", "severe headache", "i-head", 2, "S3"],
  blurred_vision: ["धुंधला दिखना", "dhundhla dikhna", "blurred vision", "i-head", null, "S3"],
  fits: ["झटके / बेहोशी", "jhatke / behoshi", "fits / fainting", "i-fits", 3, "S2"],
  fever: ["बुख़ार", "bukhaar", "fever", "i-fever", null, "S7"],
  abdominal_pain: ["पेट में तेज़ दर्द", "pet mein tez dard", "severe belly pain", "i-belly", null, "S6"],
  leaking: ["पानी गिरना", "paani girna", "waters leaking", "i-water", null, "S4"],
  reduced_movement: ["बच्चा कम हिलना", "bachcha kam hilna", "baby moving less", "i-baby", 4, "S5"],
  swelling: ["चेहरे/हाथों में सूजन", "chehre/haathon mein soojan", "swelling of face and hands", "i-swelling", null, null],
  breathless: ["साँस फूलना", "saans phoolna", "breathlessness", "i-breath", null, "S8"],
  vomiting: ["बहुत उल्टी", "bahut ulti", "severe vomiting", "i-vomit", null, null],
  pallor: ["बहुत कमज़ोरी / चक्कर", "bahut kamzori / chakkar", "severe weakness, dizziness", "i-weak", null, null],
  labour_pain: ["जचगी का दर्द", "jachgi ka dard", "labour pains", "i-belly", null, null],
  unwell: ["कुछ ठीक नहीं लग रहा", "kuch theek nahi lag raha", "something feels wrong", "i-worry", null, null],
  presenting_part: ["हाथ/पैर/नाल बाहर दिखना", "haath/pair/naal bahar dikhna", "a hand, foot or cord showing", "i-baby", null, null],
};
/** Signs not in LEX v0.1, with their level (clinician review pending). */
const LEVEL_EXTRA = { presenting_part: "RED" };

/** Additions beyond LEX (D08 §10.2 English + Devanagari loans; D06 §9.3 dialect forms). Stems end in `*`. */
const EXTRA = {
  bleeding: { kw: ["bleeding", "blood", "spotting", "bleed", "bled", "ब्लीडिंग", "ब्लड", "lahu", "रक्तस्राव", "raktsrav", "raktasrav"], ph: ["khoon gir", "khun gir", "khoon ja raha", "khoon nahi ruk", "खून नहीं रुक"] },
  headache: {
    kw: ["headache", "हेडेक", "हैडेक", "kapar", "कपार", "matha", "maatha", "माथा", "kapaar", "sir", "sar", "सिर", "head", "dard", "pain", "दर्द"],
    ph: ["head ache", "head hurts", "head is hurting", "head pain", "my head hurts", "sir dard", "sar dard", "head is splitting", "head splitting", "splitting headache", "head is pounding", "head is bursting"],
  },
  blurred_vision: {
    kw: ["blurry", "blurred", "blur", "ब्लर", "dhundla", "dhundhla", "dhundh", "धुंधला", "धुंध"],
    ph: ["vision blur", "can't see clearly", "cant see clearly", "can't see properly", "cant see properly", "cannot see properly", "can't see well", "cant see well", "cannot see well", "is blurry", "is blurred", "are blurry", "are blurred", "spots in eyes", "flashing lights", "विज़न ब्लर", "dhundh lagat", "saaf nahi dikh", "saaf na lauke", "nai dekhai", "aankhon ke aage andhera", "aankh ke aage andhera", "andhera chha", "andhera dikh", "आँखों के आगे अंधेरा", "आंखों के आगे अंधेरा", "अंधेरा छा"],
  },
  fits: {
    kw: ["fits", "seizure", "convulsion", "fainted", "unconscious", "behosh", "बेहोश", "behoshi", "बेहोशी", "jhatka", "jhatke", "झटका", "झटके"],
    ph: ["fit came", "passed out", "मुंह से झाग", "muh se jhag", "munh se jhaag", "haath pair ainth gaye", "daura pad", "daura padal", "daura aaya", "दौरा पड़", "aankh upar chadh", "aankh palat", "dant baith", "आंख ऊपर चढ़", "आँख ऊपर चढ़"],
  },
  fever: { kw: ["fever", "feverish", "temperature", "फीवर", "bukhar", "bokhar", "बोखार", "बुखार"], ph: ["high temperature", "high fever"] },
  abdominal_pain: {
    kw: ["cramps", "pet", "पेट", "stomach", "tummy", "belly", "pain", "dard", "दर्द"],
    ph: ["stomach pain", "tummy pain", "belly pain", "abdominal pain", "pain in stomach", "स्टमक पेन", "pet dard", "pet mein dard"],
  },
  leaking: { kw: [], ph: ["water broke", "water break", "waters broke", "fluid leaking", "water bag", "paani ki thaili", "paani ke thaili", "thaili phat", "thaili phoot", "thaili fut", "paani toot gaya", "paani tut gaya", "pani toot gaya", "paani toot gayi", "thaili toot", "jhilli phat", "पानी टूट गया", "थैली फट"] },
  reduced_movement: {
    kw: ["movement", "moving", "kicking", "harkat", "हरकत", "halchal", "हलचल", "hil*", "dol*", "hal", "ghoom*"],
    ph: ["not moving", "stopped moving", "not kicking", "less movement", "no movement", "moving less", "हरकत बंद", "movement band", "cannot feel the baby", "cannot feel baby", "can't feel the baby", "cant feel the baby", "baby is not moving", "baby not moving", "do not feel the baby"],
  },
  swelling: { kw: ["swelling", "swollen", "sujan", "soojan", "सूजन", "ful*", "phool*", "फूल*", "फुल*"], ph: ["puffy face", "face swelling", "फेस पे सूजन"], ex: ["saans phool", "saans ful", "sans phool", "sans ful", "saans phul", "dam phool", "dam ful", "साँस फूल", "सांस फूल", "सास फूल"] },
  breathless: { kw: ["breathless"], ph: ["short of breath", "can't breathe", "cant breathe", "breathing problem", "breathing difficulty", "saans phool", "saans ful", "saans nahi aa rahi", "sans nahi aa rahi", "साँस नहीं आ रही", "सांस फूल", "cannot breathe", "can not breathe", "saans nahi le pa", "saans nahi le paa", "सांस नहीं ले पा", "साँस नहीं ले पा", "seene mein dard", "chhati mein dard", "chhaati mein dard", "chest pain", "सीने में दर्द", "छाती में दर्द"], ex: ["aankh upar chadh", "aankh chadh"] },
  vomiting: { kw: ["vomiting", "vomit", "वोमिटिंग", "ulti*", "उल्टी"], ph: ["throwing up", "cant keep anything down", "can't keep anything down"] },
  pallor: { kw: ["weak", "weakness", "dizzy", "dizziness", "anaemia", "anemia", "kamzori", "kamjori", "कमज़ोरी", "कमजोरी", "chakkar", "चक्कर"], ph: ["low hb", "khoon ki kami"] },
  labour_pain: { kw: ["contractions", "lahar", "लहर"], ph: ["labour pain", "labor pain", "delivery pain", "lahar jaisa dard", "dard ke jhatke", "दर्द के झटके", "dard shuru", "dard uth raha", "pains started", "pain started", "दर्द शुरू", "bachcha nahi hua", "bachcha nahi ho raha", "बच्चा नहीं हुआ"] },
  presenting_part: { kw: [], ph: ["haath bahar", "hath bahar", "pair bahar", "naal bahar", "cord bahar", "kuch bahar aa gaya", "हाथ बाहर", "पैर बाहर", "नाल बाहर", "cord is out", "hand is out"] },
  unwell: { kw: ["unwell", "ghabrahat", "घबराहट"], ph: ["not feeling well", "feeling weird", "something is wrong", "kuch theek nahi lag", "कुछ ठीक नहीं लग"] },
};

/**
 * Ambiguous words fire only with a partner within 4 tokens in the same clause (D08 §9.1 step 4).
 * key = a word, value = partner words/stems. Words not listed here need no partner.
 */
const HEAD = ["sir", "sar", "matha", "maatha", "kapar", "kapaar", "head", "सिर", "माथा", "कपार"];
const PAIN = ["dard", "dukh*", "pira*", "fat*", "phat*", "pain", "ache", "hurt*", "दर्द", "दुख*", "पिरा*", "फाट*", "फट*", "bhari", "भारी"];
const BELLY = ["pet", "stomach", "tummy", "belly", "abdomen", "पेट"];
const BODY = ["chehra", "chehre", "muh", "munh", "haath", "hath", "pair*", "gor", "badan", "aankh", "body", "face", "चेहरा", "चेहरे", "मुंह", "हाथ", "पैर*", "बदन", "आँख"];
export const GATES = {
  headache: { sir: PAIN, sar: PAIN, "सिर": PAIN, matha: PAIN, maatha: PAIN, "माथा": PAIN, kapar: PAIN, "कपार": PAIN, head: PAIN, dard: HEAD, "दर्द": HEAD, pain: HEAD },
  abdominal_pain: { pet: [...PAIN, "sakht", "सख्त", "patthar", "पत्थर", "ainth*"], "पेट": [...PAIN, "sakht", "सख्त", "patthar", "पत्थर"], stomach: PAIN, tummy: PAIN, belly: PAIN, dard: BELLY, "दर्द": BELLY, pain: BELLY },
  leaking: { pani: ["gir*", "ja*", "bah*", "nikal*", "fut*", "phut*", "phoot*", "fat*", "phat*", "thaili", "tut*", "ris*", "leak*", "गिर*", "बह*", "निकल*", "फूट*", "फट*", "थैली"], paani: ["gir*", "ja*", "bah*", "nikal*", "phut*", "phoot*", "phat*", "thaili", "tut*", "leak*"], "पानी": ["गिर*", "जा*", "बह*", "निकल*", "फूट*", "फट*", "थैली"], water: ["break*", "broke*", "leak*", "bag"] },
  fits: { daura: ["pad*", "aaya", "aa", "pail", "aail", "पड़*", "पड*", "आया"], "दौरा": ["पड़*", "पड*", "आया"], fit: ["aaya", "aa", "pada", "came"], jhatka: ["aaya", "aail", "laga", "lag*", "behosh*", "aa"], jhatke: ["aaye", "aa", "lag*", "behosh*"] },
  breathless: { saans: ["ful*", "phool*", "chadh*", "ghut*", "nahi", "le*", "फूल*", "चढ़*"], sans: ["ful*", "phool*", "chadh*", "ghut*", "nahi"], "साँस": ["फूल*", "चढ़*", "नहीं"], "सांस": ["फूल*", "चढ़*", "नहीं"], dam: ["ful*", "ghut*"] },
  swelling: { "ful*": BODY, "phool*": BODY, "फूल*": BODY, "फुल*": BODY, sujan: BODY, soojan: BODY, "सूजन": BODY },
  reduced_movement: { hal: ["bacha", "bachcha", "baby", "bauaa", "bacche", "बच्चा", "बच्चे"] },
};

/** reduced_movement is an inverted sign: a movement word fires ONLY with a marker within 3 tokens (D08 §9.2 step 3). */
export const MOVEMENT_MARKERS = ["nahi", "nahin", "na", "nai", "naikhe", "naikhi", "kam", "band", "shaant", "shant", "chup", "not", "stopped", "less", "no", "नहीं", "ना", "नै", "नइखे", "कम", "बंद", "शांत"];

/** Collision routes K1–K18 (D08 §9.3, D12 §2.1). Matched first; their tokens are masked from later matching. */
export const ROUTES = [
  { id: "K1", match: ["pair mein paani", "pairon mein paani", "pair me pani", "gor mein paani", "पैर में पानी", "पैरों में पानी"], to: "swelling" },
  { id: "K2", match: ["khoon ki kami", "khoon kam hai", "hb kam", "खून की कमी", "खून कम है"], to: "pallor" },
  { id: "K3", match: ["khoon ki jaanch", "khoon ki janch", "blood test", "blood group", "khoon chadhaya", "खून की जांच", "ब्लड टेस्ट"], to: null },
  { id: "K4", match: ["ulti mein khoon", "उल्टी में खून"], to: "vomiting", severe: true },
  { id: "K6", match: ["saas nahi maan rahi", "saas ne mana kiya", "saas bol rahi", "सास नहीं मान रही"], to: null },
  { id: "K7", match: ["asha didi ka daura", "doctor ka daura", "daura kab", "दौरा कब"], to: null },
  { id: "K8", match: ["main fit hoon", "bilkul fit", "fit hai", "fit hoon", "फिट हूं", "फिट हूँ"], to: null },
  { id: "K9", match: ["dard ke jhatke", "दर्द के झटके"], to: "labour_pain" },
  { id: "K10", match: ["bachcha ulta", "ulta hai", "बच्चा उल्टा"], to: null },
  { id: "K11", match: ["paani nahi tik raha", "pani nahi tik raha", "paani bhi nahi tik raha", "पानी नहीं टिक रहा"], to: "vomiting", severe: true },
  { id: "K12", match: ["safed paani", "safed pani", "सफेद पानी", "सफ़ेद पानी", "white discharge"], to: null, unsure: "leaking" },
  { id: "K5", match: ["सास फूल", "saas phool", "saas ful", "सास चढ़"], to: "breathless" },
  { id: "K19", match: ["ka pata nahi chal", "ki pata nahi chal", "का पता नहीं चल", "ki halchal ka pata nahi"], to: "reduced_movement" },
  { id: "K20", match: ["kamar mein dard", "kamar dard", "कमर में दर्द", "कमर दर्द"], to: "unwell" },
  { id: "K21", match: ["dar lag", "darr lag", "डर लग"], to: "unwell" },
];

/** Severity markers for the three R-02 codes only (SEVERE_YELLOW; D12 §6, D08 §11.3). Same clause. */
export const SEVERE_MARKERS = {
  headache: ["bahut", "bahot", "tez", "tej", "fat*", "phat*", "bhayankar", "lagatar", "pirail", "severe", "very", "badly", "splitting", "pounding", "bursting", "unbearable", "बहुत", "तेज", "फट*", "फाट*", "भयंकर", "लगातार"],
  fever: ["tez", "tej", "high", "bahut", "bahot", "kanpkanpi", "kaanp*", "kamp*", "jaada", "jada", "103", "104", "तेज", "बहुत", "कंपकंपी", "काँप*"],
  abdominal_pain: ["bahut", "bahot", "tez", "tej", "bhayankar", "lagatar", "patthar", "sakht", "fat*", "sahan", "bardasht", "upar", "severe", "very", "a lot", "strong", "unbearable", "does not stop", "doesn't stop", "not stopping", "ruk nahi", "nahi ruk", "बहुत", "तेज", "भयंकर", "लगातार", "पत्थर", "सख्त", "ja nahi raha", "nahi ja raha"],
  breathless: ["lete", "baithe", "aaram", "chhaati", "chhati", "hoth", "rest", "lying", "chest", "लेटे", "बैठे", "छाती", "nahi aa rahi", "नहीं आ रही", "nahi le pa", "नहीं ले पा", "cannot", "seene", "सीने", "dard", "pain"],
  vomiting: ["continuous", "lagatar", "lagaataar", "bahut", "bahot", "tikta", "tik", "रुक नहीं", "लगातार", "बहुत", "kuch nahi tikta"],
};
export const SEVERE_ESCALATES = new Set(Object.keys(SEVERE_MARKERS));

const G = DATA.global;
export const YES_WORDS = [...G.yes_words, "yes", "yeah", "ok", "okay"];
export const NO_WORDS = [...G.no_words, "no", "nope"];
// FD-20 (2026-12-09): "thoda sa" / "halka" (a little / mild) are hedges (YELLOW floor): never a sign, never negated, and they use no word that a sign rule needs (an earlier draft that included "dard" swallowed a belly-pain word and LOWERED a RED: caught by tests/extra/raise-only.mjs).
export const UNSURE_WORDS = [...G.unsure_words, "don't know", "dont know", "not sure", "maybe", "bas thoda sa", "thoda sa", "halka", "थोड़ा सा", "हल्का"];
export const NEGATIONS = G.negators;
export const EN_NEGATORS = ["no", "not", "don't", "dont", "never", "without", "isn't", "isnt", "cannot"];
export const NEG_EXCEPTIONS = [...(G.global_negation_exceptions || []), "ja nahi raha", "ja nahi rahi", "saans nahi aa rahi", "sans nahi aa rahi", "saans nahi aa raha", "साँस नहीं आ रही", "सांस नहीं आ रही", "jaan nahi", "hosh nahi",
  // "won't stop" / "can't breathe" style: the negator describes the sign, it does not deny it
  "nahi ruk", "ruk nahi", "nahi ruk raha", "nahi ruk rahi", "band nahi ho raha", "band nahi ho rahi", "nahi le pa", "le nahi pa", "nahi le paa",
  "नहीं रुक", "रुक नहीं", "बंद नहीं हो", "नहीं ले पा",
  // FD-20 (2026-12-09), English parallels: "does not stop" describes the sign
  "does not stop", "doesn't stop", "not stopping", "will not stop", "won't stop", "cannot stop", "can't stop", "has not stopped", "hasn't stopped", "have not stopped", "haven't stopped", "not stopped", "nahi ruka", "nahi ruki", "ruka nahi", "ruki nahi"];
/** Stoplist: never a keyword, never fuzzy (D08 §9.1). */
export const STOPLIST = ["gaya", "gayi", "gaye", "gai", "hua", "hui", "aya", "aaya", "aayi", "ayi", "jata", "jati", "jate", "lag", "laga", "lagta", "lagti", "pad", "men", "main", "mai", "hun", "hoon", "hu", "ek", "yeh", "ye", "vo", "wo", "hai", "he", "ha", "na", "nahi", "nahin", "sab", "me", "mein", "se", "ka", "ki", "ke", "ko", "bhi", "to", "aur", "par", "ho", "raha", "rahi", "rahe", "tha", "thi", "kya", "koi", "kuch", "ab", "bas", "ji", "didi", "is", "the", "a", "my", "i", "am", "and", "since", "an", "ba", "hey"];
/** Clause split words (always) and conditional ones (only when the next token is a subject noun). */
export const CLAUSE_WORDS = ["par", "lekin", "magar", "but", "पर", "लेकिन", "मगर"];
export const AND_WORDS = ["aur", "or", "और", "अउर", "aa", "aau", "आउ"];
export const SUBJECTS = ["sir", "sar", "pet", "bachcha", "bacha", "baby", "bauaa", "aankh", "saans", "sans", "chehra", "muh", "munh", "haath", "pair", "khun", "khoon", "pani", "paani", "bukhar", "matha", "maatha", "kapar", "सिर", "पेट", "बच्चा", "आँख", "साँस", "सांस", "मुंह", "हाथ", "पैर", "खून", "पानी", "बुखार", "माथा"];

/**
 * LEX entries removed as too generic (logged in docs/BUILD_LOG.md): "tabiyat (kharab)" = "general illness", which
 * golden g09 (binding) does not read as the A14 sign. "tabiyat theek nahi" stays.
 */
const DROP = new Set(["tabiyat", "तबीयत", "तबियत", "तबीअत", "tabiyat kharab hai", "tabiyat kharab ba", "तबीयत खराब है"]);

/** Matching entries: LEX keywords/phrases/variants/negations + EXTRA (both scripts). */
export const ENTRIES = Object.entries(UI).map(([code]) => {
  const lex = DATA.signs.find((s) => SIGN_CODE[s.sign_id] === code && s.phase !== "postpartum");
  const ex = EXTRA[code] || { kw: [], ph: [] };
  const words = [...(lex?.keywords || []), ...ex.kw].filter((w) => !DROP.has(w));
  return {
    code,
    lex: lex?.sign_id,
    level: LEVEL_EXTRA[code] || lex?.level || "YELLOW",
    keywords: words.filter((w) => !w.includes(" ") && !w.endsWith("*")),
    stems: words.filter((w) => w.endsWith("*")).map((w) => w.slice(0, -1)),
    phrases: [...(lex?.phrases || []), ...ex.ph, ...words.filter((w) => w.includes(" "))].filter((w) => !DROP.has(w)),
    variants: (lex?.asr_variants || []).filter((w) => !DROP.has(w)),
    negations: lex?.negations || [],
    negExceptions: lex?.negation_exceptions || [],
    exclusions: [...(lex?.context_exclusions || []), ...(ex.ex || [])],
    source: lex?.source || "",
  };
});

/** One row per code (D00 §4.7 order) with display data. */
export const SIGNS = Object.entries(UI).map(([code, [hi, ro, en, icon, tile, screen]]) => {
  const e = ENTRIES.find((x) => x.code === code);
  return { code, lex: e.lex, level: e.level, hi, ro, en, icon, tile, screen, source: e.source, words: [...e.keywords, ...e.phrases] };
});
export const SIGN_BY_CODE = Object.fromEntries(SIGNS.map((s) => [s.code, s]));
export const TILE_SIGNS = SIGNS.filter((s) => s.tile).sort((a, b) => a.tile - b.tile).map((s) => s.code);

/** Combinations (D00 §4.8 ids). C5 needs a postpartum sign, so it is inert in Round 2. */
export const COMBOS = [
  { id: "C1_preeclampsia", test: (s) => s.has("headache") && ["blurred_vision", "swelling", "abdominal_pain", "fits"].some((c) => s.has(c)) },
  { id: "C3_fever_leaking", test: (s) => s.has("fever") && s.has("leaking") },
  { id: "C4_severe_anaemia", test: (s) => s.has("pallor") && s.has("breathless") },
  { id: "C6_bleed_pain", test: (s) => s.has("bleeding") && s.has("abdominal_pain") },
  // C2 is evaluated in triage.js only when no other combination fired (D12 §2.2 rule 2).
];

/** Gestational-month modifiers G1–G7 (antenatal). Return {level, reason} or null. */
export const MODIFIERS = [
  { id: "G1_fetal_movement_lt5", apply: (c, m) => (c === "reduced_movement" && m != null && m <= 4 ? "YELLOW" : null) },
  { id: "G2_fetal_movement_unknown", apply: (c, m) => (c === "reduced_movement" && m == null ? "RED" : null) },
  { id: "G3_leaking_preterm", apply: (c, m) => (c === "leaking" && m != null && m < 9 ? "RED" : null) },
  { id: "G4_leaking_term", apply: (c, m) => (c === "leaking" && m === 9 ? "RED" : null) },
  { id: "G5_pains_preterm", apply: (c, m) => (c === "labour_pain" && m != null && m < 9 ? "RED" : null) },
  { id: "G6_pains_term", apply: (c, m) => (c === "labour_pain" && m === 9 ? "RED" : null) },
  { id: "G7_bleeding_early", apply: (c, m) => (c === "bleeding" && m != null && m <= 3 ? "RED" : null) },
];

/** Screening checklist S1–S8 (D00 §4.7; LEX verbatim). YES adds `signs`; S6 YES also marks severe (D12 §2.2 rule 1). */
export const SCREENING = DATA.screening.map((q) => ({
  id: q.id, prompt: `M_Q_${q.id}`, hi: q.hi, ro: q.roman, en: q.en,
  signs: q.id === "S3" ? ["headache", "blurred_vision"] : [SIGN_CODE[q.sign]].filter(Boolean),
  severeYes: q.id === "S6" || q.id === "S7", // severe belly pain, high fever
  onlyIf: q.only_if ? (months) => months == null || months >= 5 : null,
}));

export const BARRIER_WORDS = {
  money: ["paisa", "paise", "rupaya", "rupaye", "kharcha", "kharch", "money", "पैसा", "पैसे", "रुपया", "खर्चा", "खर्च"],
  transport: ["gaadi", "gadi", "garhi", "ambulance", "vehicle", "sawari", "rasta", "sadak", "गाड़ी", "गाडी", "सवारी", "एम्बुलेंस", "रास्ता"],
  family_refused: ["saas", "sasur", "ghar wale", "gharwale", "pati", "mana", "family", "सास", "ससुर", "घर वाले", "घरवाले", "पति", "मना"],
  no_one_home: ["koi nahi", "akeli", "akele", "ghar pe koi", "ghar par koi", "bahar gaye", "कोई नहीं", "अकेली", "अकेले"],
  fear: ["darr", "dar", "ghabrahat", "ghabra", "darna", "afraid", "scared", "डर", "घबराहट", "घबरा"],
};

export const FACILITY_WORDS = {
  phc: ["phc", "पीएचसी", "primary", "prathmik", "प्राथमिक"],
  chc: ["chc", "सीएचसी", "community", "सामुदायिक"],
  sdh: ["anumandal", "अनुमंडल", "sub division", "subdivision", "referral"],
  district_hospital: ["sadar", "सदर", "zila", "jila", "ज़िला", "जिला", "district"],
  medical_college: ["medical college", "मेडिकल कॉलेज", "anmmch", "pmch"],
  private: ["private", "praivet", "प्राइवेट", "nursing home", "नर्सिंग होम", "clinic", "क्लिनिक"],
};

export const COMMAND_WORDS = {
  REPEAT: ["dobara", "doobara", "phir se", "fir se", "phir bolo", "dubara", "दोबारा", "फिर से", "repeat", "again"],
  STOP: ["ruko", "rukiye", "bas", "band karo", "रुको", "रुकिए", "बस", "बंद करो", "stop"],
  NEXT: ["agla", "agli", "aage", "next", "अगला", "अगली", "आगे"],
};

export const LEXICON_SOURCES = DATA.meta.sources;

/** Total phrases the matcher knows (shown from runtime, never hard-coded). */
export function phraseCount() {
  return ENTRIES.reduce((n, e) => n + e.keywords.length + e.stems.length + e.phrases.length + e.variants.length, 0);
}
