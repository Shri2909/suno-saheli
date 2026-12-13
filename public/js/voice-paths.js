// W3: the voice path of every screen, in ONE table. "Voice" = the person can answer by speaking; "tile" = a tap on a picture or button; "typed" = the typed box.
// "spoken" = the app speaks to her on this screen (output). Each claimed path names the file and the pattern in it that proves it; tests/extra/voicepaths.mjs checks every pattern against the real source,
// checks every screen the mother flow can enter is in this table, and fails if a CORE-TASK step has no input path at all. The numbers printed on /demo come from this table (a static map, not a usage measurement).
// Playbook 1.1.1: "The tool must be voice-first, so end users give it input by voice." Research R2-031: icons beat speech, so it is voice PLUS tiles.
const M = "public/js/flows/mother.js", F = "public/js/flows/family.js", E = "public/js/flows/engine.js", R = "public/js/flows/round.js", A = "public/js/pages/asha.js";
export const SCREEN_PATHS = [
  { screen: "home", role: "mother", step: "say what is wrong", core: true, paths: { voice: [M, "ui\\.input\\(\\[\"orb\", \"chip\", \"typed\", \"button\"\\]\\)"], tile: [M, "ui\\.chips\\(CHIPS\\)"], typed: [M, "ui\\.input\\(\\[\"orb\", \"chip\", \"typed\", \"button\"\\]\\)"] }, spoken: [M, "M_HOME_PROMPT"] },
  { screen: "listening", role: "mother", step: "describe the sign", core: true, paths: { voice: [E, "sttHandle"], tile: [M, "kinds: \\[\"chip\", \"typed\", \"button\", \"tile\", \"key\"\\]"], typed: [M, "kinds: \\[\"chip\", \"typed\", \"button\", \"tile\", \"key\"\\]"] }, spoken: [M, "M_READBACK_LIFE"] },
  { screen: "group", role: "mother", step: "answer the danger question", core: true, paths: { voice: [M, "engine\\.ask\\(\"M_Q_GROUP\", \"G_GROUP\""], tile: [M, "tiles: document\\.body\\.dataset\\.simple"], typed: [E, "ui\\.input\\(\\[\"tile\", \"key\", \"typed\", \"chip\", \"button\", \"orb\"\\]\\)"] }, spoken: [M, "M_Q_GROUP"] },
  { screen: "verdict", role: "mother", step: "act on the verdict (family or 102)", core: true, paths: { tile: [M, "engine\\.turn\\(\\{ kinds: \\[\"button\", \"key\"\\]"] }, spoken: [M, "M_RED_CALLOUT"] },
  { screen: "handover", role: "mother", step: "the simulated 102 card", core: true, paths: { tile: [M, "id: \"skip\", hi: \"आगे ▶\""] }, spoken: [M, "M_102_SAY"] },
  { screen: "family", role: "family", step: "the family answers yes or no", core: true, paths: { voice: [F, "engine\\.ask\\(first \\? \"F_ASK\""], tile: [F, "ui\\.tiles\\(FAM_TILES\\)"] }, spoken: [F, "F_SPEAKER"] },
  { screen: "barrier", role: "mother", step: "say what stops her going", core: true, paths: { voice: [M, "engine\\.ask\\(\"M_BARRIER_Q\""], tile: [M, "tiles: BARRIER_TILES"] }, spoken: [M, "M_BARRIER_Q"] },
  { screen: "sent", role: "mother", step: "see where her report has reached", core: true, paths: { tile: [M, "ui\\.actions\\(buttons\\(\\)\\)"] }, spoken: [M, "M_SENT_SAVED_RED"] },
  { screen: "resume", role: "mother", step: "carry on after a refresh", core: false, paths: { tile: [M, "id: \"resume\""] }, spoken: null },
  { screen: "today", role: "asha", step: "open a mother's case from the list", core: true, paths: { tile: [A, "data-act|dataset\\.act"] }, spoken: null },
  { screen: "close", role: "asha", step: "close a case on a named facility", core: true, paths: { voice: [R, "engine\\.ask\\(\"A_CLOSE_WHERE\", \"G_FACILITY\""], tile: [R, "engine\\.ask\\(\"A_CLOSE_WHERE\", \"G_FACILITY\""] }, spoken: [R, "A_READBACK_CLOSE"] },
];
/** Per role: core steps, how many accept voice input, how many have any input path, how many speak to the person. */
export function coverage(table = SCREEN_PATHS) {
  const out = {};
  for (const r of table.filter((x) => x.core)) {
    const o = (out[r.role] ||= { core: 0, voiceInput: 0, anyInput: 0, spoken: 0 });
    o.core++; if (r.paths.voice) o.voiceInput++; if (r.paths.voice || r.paths.tile || r.paths.typed) o.anyInput++; if (r.spoken) o.spoken++;
  }
  return out;
}
export const coverageLine = (role, c = coverage()) => (c[role] ? `${role}: ${c[role].voiceInput} of ${c[role].core} core steps accept voice input; ${c[role].anyInput} of ${c[role].core} have some input path; ${c[role].spoken} of ${c[role].core} speak to the person` : `${role}: no core steps`);
