// Suno Saheli: HF3 SIMULATED escalation ledger. Pure (no DOM, no network); imported by the ASHA card and by the /depth dossier.
// What WOULD happen, and when, if a case is not handled in time. The rules are NOT copied here: the rows come from the frozen
// computeEscalations() in shared/caselogic.js (read only), run on a copy of this one case with the clock pushed far ahead, so the
// ledger can never drift from the rule the server really applies. NOTHING is sent: a row is a record, not an SMS and not a call.
import { computeEscalations, HOUR } from "../shared/caselogic.js";

export const LEDGER_LABEL = "SIMULATED";
export const LEDGER_NOTE = "recorded; no SMS or call is sent";

const STEP_TEXT = {
  red_no_ack: ["2 घंटे में आशा का जवाब नहीं", "No ASHA response in 2 h"],
  red_not_reached: ["6 घंटे में अस्पताल नहीं", "Not at a facility in 6 h"],
  yellow_48h: ["48 घंटे में जाँच नहीं", "Not confirmed at care in 48 h"],
  family_refused: ["घर वालों ने दो बार मना किया", "Family refused twice"],
  family_no_answer: ["स्पीकर पर किसी ने जवाब नहीं दिया", "No one answered on loudspeaker"],
};

const tableFor = (t, caseId) => Object.fromEntries(Object.entries(t || {}).filter(([, r]) => r?.caseId === caseId));

/**
 * @param {object} caseObj  a case {id, level, createdAt, ...}
 * @param {number} nowMs    the clock (the demo clock: store.now())
 * @param {{state?:object}} [ctx]  the store state; without it the case is treated as untouched (nobody acknowledged, nobody reached)
 * @returns {Array<{step:string, who:"ANM", atMs:number, label:"SIMULATED", state:"recorded"|"scheduled", note:string, hi:string, en:string}>}
 *  rows in time order. `recorded`: the time has passed (at atMs the record would exist or already exists); `scheduled`: still in the future.
 *  An empty list: the case is closed at a named facility, GREEN, or has nothing that would escalate.
 */
export function ledgerFor(caseObj, nowMs, ctx = {}) {
  if (!caseObj?.id || !Number.isFinite(caseObj.createdAt)) return [];
  const s = ctx.state || {};
  const mine = {
    cases: { [caseObj.id]: caseObj },
    followups: tableFor(s.followups, caseObj.id), barriers: tableFor(s.barriers, caseObj.id),
    actions: tableFor(s.actions, caseObj.id), escalations: tableFor(s.escalations, caseObj.id),
  };
  // the frozen rule, evaluated as if the case stayed untouched from now on, 100 days ahead (so future steps appear too)
  const future = computeEscalations(mine, caseObj.createdAt + 2400 * HOUR);
  return future
    .map((e) => {
      const [hi, en] = STEP_TEXT[e.reason] || [e.reason, e.reason];
      return { step: e.reason, who: "ANM", atMs: e.at, label: LEDGER_LABEL, state: e.at <= nowMs ? "recorded" : "scheduled", note: LEDGER_NOTE, hi, en };
    })
    .sort((a, b) => a.atMs - b.atMs);
}

/** Clock time in India (24 h), e.g. "14:35". */
export const clockIST = (ms) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(ms));

