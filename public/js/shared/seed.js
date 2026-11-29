// Suno Saheli — demo data (all fictional). 12 cases across 3 ASHAs in Bodh Gaya block, Gaya, Bihar.
// Timestamps are relative to "now" so the ASHA list and dashboard are never empty or stale.
import { HOUR } from "./caselogic.js";

export const ASHAS = [
  { id: "asha_rekha", name: "Rekha Devi", village: "Bakraur" },
  { id: "asha_sunaina", name: "Sunaina Kumari", village: "Mastipur" },
  { id: "asha_pushpa", name: "Pushpa Devi", village: "Silaunja" },
];

// C-08: the live 2 am case on `/` IS Sunita's (the judge creates it), so the seeded RED case is Priya.
export const DEMO_MOTHER = {
  name: "Sunita Devi", village: "Bakraur", landmark: "शिव मंदिर के पास", months: 8,
  phase: "antenatal", ashaId: "asha_rekha", familyAddress: "माता जी",
};

// [id, mother, village, months, ashaId, level, signs, hoursAgo, herWords]
const CASES = [
  ["c_seed01", "Priya Kumari", "Bakraur", 8, "asha_rekha", "RED", ["headache", "blurred_vision"], 1.5,
    "सिर में बहुत तेज़ दर्द है और आँखों के सामने धुंधला दिख रहा है"],
  ["c_seed02", "Kiran Kumari", "Bakraur", 7, "asha_rekha", "YELLOW", ["swelling"], 30, "पैर और हाथ फूल गए हैं"],
  ["c_seed03", "Meena Devi", "Bakraur", 9, "asha_rekha", "RED", ["bleeding"], 9, "थोड़ा खून जा रहा है"],
  ["c_seed04", "Pooja Kumari", "Bakraur", 6, "asha_rekha", "YELLOW", ["fever"], 5, "दो दिन से बुखार है"],
  ["c_seed05", "Rinki Devi", "Mastipur", 8, "asha_sunaina", "RED", ["reduced_movement"], 3, "बच्चा कल से नहीं हिल रहा"],
  ["c_seed06", "Anita Devi", "Mastipur", 5, "asha_sunaina", "YELLOW", ["vomiting"], 50, "बहुत उल्टी हो रही है, कुछ नहीं रुकता"],
  ["c_seed07", "Guddi Kumari", "Mastipur", 9, "asha_sunaina", "RED", ["leaking"], 26, "पानी जा रहा है"],
  ["c_seed08", "Sarita Devi", "Mastipur", 7, "asha_sunaina", "GREEN", [], 20, "बस थकान है"],
  ["c_seed09", "Lalita Devi", "Silaunja", 8, "asha_pushpa", "RED", ["fits"], 40, "बेहोश होकर काँपने लगी थी"],
  ["c_seed10", "Neha Kumari", "Silaunja", 6, "asha_pushpa", "YELLOW", ["pallor"], 12, "बहुत कमजोरी है, चक्कर आता है"],
  ["c_seed11", "Babli Devi", "Silaunja", 9, "asha_pushpa", "RED", ["abdominal_pain"], 70, "पेट में बहुत तेज़ दर्द"],
  ["c_seed12", "Sangita Devi", "Silaunja", 7, "asha_pushpa", "YELLOW", ["breathless"], 60, "साँस फूलती है"],
];

export function buildSeed(now) {
  const recs = [];
  const add = (kind, data) => recs.push({ kind, data: { ...data, demo: true } });
  for (const [id, motherName, village, months, ashaId, level, signs, h, herWords] of CASES) {
    const createdAt = now - h * HOUR;
    add("cases", {
      id, createdAt, updatedAt: createdAt, motherName, village, months, ashaId, level, signs, denied: [], herWords,
      lang: "hi-IN", engine: "seed", reasons: id === "c_seed01" ? ["C1_preeclampsia"] : undefined,
    });
    add("consents", { id: `k_${id}_share`, caseId: id, at: createdAt, scope: "share_asha", granted: true, words: "haan" });
  }
  const at = (caseId, hAfter) => now - CASES.find((c) => c[0] === caseId)[7] * HOUR + hAfter * HOUR;

  // Stories that make the dashboard meaningful:
  // Meena (RED, 9h): ASHA acknowledged, family said wait -> barrier money -> not reached yet (will escalate at 6h)
  add("actions", { id: "a_seed03_ack", caseId: "c_seed03", at: at("c_seed03", 0.5), type: "asha_ack", by: "asha_rekha" });
  add("followups", { id: "f_seed03_1", caseId: "c_seed03", at: at("c_seed03", 3), reached: false, by: "asha_rekha", words: "nahi gayi" });
  add("barriers", { id: "b_seed03_1", caseId: "c_seed03", at: at("c_seed03", 3), type: "money", by: "asha_rekha", words: "paise nahi hain" });
  // Guddi (RED, 26h): reached PHC -> closed
  add("actions", { id: "a_seed07_ack", caseId: "c_seed07", at: at("c_seed07", 0.3), type: "asha_ack", by: "asha_sunaina" });
  add("followups", { id: "f_seed07_1", caseId: "c_seed07", at: at("c_seed07", 4), reached: true, facility: "phc", by: "asha_sunaina", words: "PHC pahunch gayi" });
  // Lalita (RED, 40h): family refused twice, then reached district hospital
  add("actions", { id: "a_seed09_n1", caseId: "c_seed09", at: at("c_seed09", 0.1), type: "family_no", by: "family" });
  add("actions", { id: "a_seed09_n2", caseId: "c_seed09", at: at("c_seed09", 0.2), type: "family_no", by: "family" });
  add("barriers", { id: "b_seed09_1", caseId: "c_seed09", at: at("c_seed09", 0.2), type: "family_refused", by: "mother", words: "saas mana kar rahi hai" });
  add("followups", { id: "f_seed09_1", caseId: "c_seed09", at: at("c_seed09", 7), reached: true, facility: "district_hospital", by: "asha_pushpa", words: "sadar aspatal" });
  // Babli (RED, 70h): transport barrier, never reached -> escalated
  add("barriers", { id: "b_seed11_1", caseId: "c_seed11", at: at("c_seed11", 2), type: "transport", by: "asha_pushpa", words: "gaadi nahi mili" });
  add("followups", { id: "f_seed11_1", caseId: "c_seed11", at: at("c_seed11", 2), reached: false, by: "asha_pushpa", words: "nahi gayi" });
  // Anita (YELLOW, 50h): no one home
  add("barriers", { id: "b_seed06_1", caseId: "c_seed06", at: at("c_seed06", 26), type: "no_one_home", by: "asha_sunaina", words: "ghar pe koi nahi tha" });
  // Sangita (YELLOW, 60h): fear of hospital
  add("barriers", { id: "b_seed12_1", caseId: "c_seed12", at: at("c_seed12", 25), type: "fear", by: "asha_pushpa", words: "aspatal se darr lagta hai" });
  // Kiran (YELLOW, 30h): reached
  add("followups", { id: "f_seed02_1", caseId: "c_seed02", at: at("c_seed02", 25), reached: true, facility: "phc", by: "asha_rekha", words: "haan pahunch gayi" });
  // Rekha's daytime enrolment: consent + her 12 s family message ("Do Awaazein"). The MP3 is optional:
  // if public/audio/ASHA_REKHA_MSG.mp3 is missing, the family step plays F_ASHA_FALLBACK instead.
  add("consents", { id: "k_asha_rekha_msg", ashaId: "asha_rekha", at: now - 72 * HOUR, scope: "asha_message", granted: true, words: "haan" });
  add("clips", {
    id: "v_seedrekha01", scope: "asha_message", ashaId: "asha_rekha", at: now - 72 * HOUR,
    mime: "audio/mpeg", bytes: 0, durationMs: 12000, src: "/audio/ASHA_REKHA_MSG.mp3",
  });
  return recs;
}
