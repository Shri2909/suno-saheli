// Suno Saheli: REFERRAL SLIP / case summary (V4 Phase 2.5, R-82). A DETERMINISTIC TEMPLATE: no model writes any word of it.
// Purpose: she arrives with one page that says what happened, so she does not have to explain it again (playbook 4 #34 L265 "closing of loops").
// Privacy: first name, village, month, her own words as typed or transcribed. No surname, no phone number, no address. Never a promise.
import { SIGN_BY_CODE } from "./lexicon.js";

export const SLIP_FOOTER = "DRAFT · not a medical record · not a diagnosis · rules, not AI · demo data until a real pilot";
const LEVEL = { RED: ["लाल · RED", "Go to a hospital now"], YELLOW: ["पीला · YELLOW", "Get checked today"], GREEN: ["हरा · GREEN", "No sign was reported"] };
const RULE = {
  SIGN_RED: "a sign on the danger list", SIGN_YELLOW: "a warning sign", SEVERE_YELLOW: "a warning sign with a severity word",
  C1_preeclampsia: "severe headache with another sign (pre-eclampsia warning)", C2_two_yellow: "two warning signs together",
  C3_fever_leaking: "fever with leaking water", C4_severe_anaemia: "severe weakness with breathlessness", C6_bleed_pain: "bleeding with belly pain",
  G1_fetal_movement_lt5: "baby moving less (early months)", G2_fetal_movement_unknown: "baby moving less, month unknown",
  G3_leaking_preterm: "water leaking before the 9th month", G4_leaking_term: "water leaking in the 9th month",
  G5_pains_preterm: "labour pains before the 9th month", G6_pains_term: "labour pains in the 9th month", G7_bleeding_early: "bleeding in the first 3 months",
  GROUP_YES: "she said yes to the danger question", UNSURE: "she was not sure (treated as at least YELLOW)", UNCLEAR_TWICE: "could not be understood twice (never GREEN)",
  SCREEN_CLEAR: "all checks answered no (not a guarantee)",
};
const FAMILY = [["family_yes", "The family said they are taking her."], ["family_conditional", "The family said yes with a condition."], ["family_nobody", "No adult was at home."],
  ["family_no", "The family said no."], ["family_no_answer", "No one answered the family step."], ["family_step_failed", "The family step had a technical problem."]];
const BARRIER = { money: "no money", transport: "no vehicle", family_refused: "family refused", no_one_home: "no one at home", fear: "fear", other: "another reason" };
const FACILITY = { phc: "PHC", chc: "CHC", sdh: "sub-divisional hospital", district_hospital: "district hospital", medical_college: "medical college", private: "private facility", other: "other facility" };

/** @param {{case:object, actions?:object[], barriers?:object[], followups?:object[]}} a  @returns {{title:string, rows:Array<[string,string]>, footer:string}} */
export function buildSlip({ case: c, actions = [], barriers = [], followups = [] }) {
  const clean = (t, n = 160) => String(t ?? "").replace(/[\r\n]+/g, " ").slice(0, n);
  const [lv, lvEn] = LEVEL[c.level] || [clean(c.level, 10), ""];
  const signs = (c.signs || []).map((s) => SIGN_BY_CODE[s]).filter(Boolean).map((s) => `${s.hi} (${s.en})`).join(", ") || "none recorded";
  const rules = (c.reasons || []).map((r) => RULE[r] || clean(r, 30)).join("; ") || "not recorded";
  const have = (t) => actions.some((x) => x.type === t);
  const fam = FAMILY.filter(([t]) => have(t)).map(([, s]) => s).join(" ") || "Not recorded.";
  const bar = barriers.map((b) => BARRIER[b.type] || clean(b.type, 20)).join(", ") || "none recorded";
  const done = [...followups].filter((f) => f.reached === true).sort((a, b) => b.at - a.at)[0];
  const when = c.createdAt ? new Date(c.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "unknown";
  const rows = [
    ["Name (first name only) · नाम", clean(c.motherName, 40) || "—"],
    ["Village · गाँव", clean(c.village, 40) || "—"],
    ["Month of pregnancy · महीना", c.months ? String(c.months) : "unknown"],
    ["Reported at · समय", when],
    ["Result · नतीजा", `${lv} (${lvEn})`],
    ["What she said · उनके शब्द", c.herWords ? `“${clean(c.herWords, 300)}”` : "not recorded"],
    ["Signs found · लक्षण", signs],
    ["Why this result · कारण (rule that fired)", rules],
    ["Family step · घर वाले", fam],
    ["What is stopping her · रुकावट", bar],
    ["Reached care · पहुँचीं?", done ? `ASHA reported: ${FACILITY[done.facility] || clean(done.facility, 30)}` : "Not confirmed yet"],
  ];
  return { title: "सुनो सहेली · Suno Saheli: case slip", rows, footer: SLIP_FOOTER };
}
