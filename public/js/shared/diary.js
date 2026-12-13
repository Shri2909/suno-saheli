// Suno Saheli: the ASHA's "आज का दिन · My day": three numbers, a one-line-per-event day log, and a CSV she can keep or hand to her ANM.
// Pure functions, no DOM, no Node APIs (imported by the browser and by tests). Reads the case state only; it writes nothing and decides nothing (no triage, no closure).
// Playbook 1.2.13 "Frequency, motivation, and think about reach."; CLAUDE.md 5.11 lists an ANM view with CSV export as part of a finished product.
// Honest limit: no ASHA has used this yet. Everything in the demo is fictional, so the CSV says so in its file name and in every row. DRAFT wording (no native speaker has read the Hindi).
import { caseStatus, actionsFor, barriersFor, escalationsFor } from "./caselogic.js";

export const DAY_MS = 24 * 3600 * 1000;

/** What each recorded event is called for the ASHA. Unknown action types are NOT shown (internal bookkeeping stays internal). */
export const EVENT_TEXT = {
  asha_ack: ["आपने केस देख लिया", "You saw the case"],
  family_yes: ["घर वालों ने हाँ कहा (माँ के फ़ोन पर)", "The family said yes (on the mother's phone)"],
  family_no: ["घर वालों ने मना किया (माँ के फ़ोन पर)", "The family said no (on the mother's phone)"],
  family_no_answer: ["स्पीकर पर किसी ने जवाब नहीं दिया", "No one answered on the loudspeaker"],
  family_conditional: ["घर वालों ने शर्त के साथ हाँ कहा", "The family said yes with a condition"],
  family_nobody: ["घर पर कोई नहीं था", "No one was at home"],
  family_step_failed: ["घर वालों को सुनाने में तकनीकी दिक्कत", "The family step had a technical problem"],
  asha_clip_played: ["घर वालों ने आपकी आवाज़ सुनी", "The family heard your recorded voice"],
  mother_departed: ["माँ निकल चुकी हैं (माँ ने बताया)", "Mother says she has left"],
  mother_arrived: ["माँ पहुँचीं (माँ ने बताया, पुष्टि बाकी)", "Mother says she arrived (not yet confirmed)"],
  call_102_sim: ["102 (डेमो: असली कॉल नहीं)", "102 (demo: no real call)"],
  asha_family_played: ["आपने घर वालों को अपनी आवाज़ सुनाई", "You played your voice for the family"],
  asha_family_agreed: ["आपने बताया: घर वाले मान गए", "You noted: the family agrees"],
  asha_family_notyet: ["आपने बताया: घर वाले अभी तैयार नहीं", "You noted: the family is not ready yet"],
};
const ESC_TEXT = {
  red_no_ack: ["2 घंटे में जवाब नहीं, ANM को भेजा (डेमो)", "No response in 2 h, sent to the ANM (demo)"],
  red_not_reached: ["6 घंटे में अस्पताल नहीं, ANM को भेजा (डेमो)", "Not at a facility in 6 h, sent to the ANM (demo)"],
  yellow_48h: ["48 घंटे में जाँच नहीं, ANM को भेजा (डेमो)", "Not checked in 48 h, sent to the ANM (demo)"],
  family_refused: ["घर वालों ने दो बार मना किया, ANM को भेजा (डेमो)", "Family refused twice, sent to the ANM (demo)"],
  family_no_answer: ["स्पीकर पर जवाब नहीं, ANM को भेजा (डेमो)", "No answer on loudspeaker, sent to the ANM (demo)"],
};
const LEVEL_TEXT = { RED: "RED", YELLOW: "YELLOW", GREEN: "GREEN" };
const ASHA_TYPES = new Set(["asha_ack", "asha_family_played", "asha_family_agreed", "asha_family_notyet"]);

/**
 * @param state   the case state ({cases, actions, followups, barriers, escalations})
 * @param ashaId  hers (null = every case, the demo admin)
 * @param now     ms (the app's clock, so the demo's "+24 h" button moves the day too)
 * @param labels  { facility(code) -> [hi,en], barrier(code) -> [hi,en] } supplied by the page (kept out of here so this file stays pure)
 * @returns { counts: {newAlerts, followUpsDue, reachedToday}, events: [{at, caseId, mother, level, hi, en, detail}] } newest first
 */
export function buildDiary(state, ashaId, now, labels = {}) {
  const cases = Object.values(state?.cases || {}).filter((c) => !ashaId || c.ashaId === ashaId);
  const since = now - DAY_MS;
  const events = [];
  const add = (c, at, [hi, en], detail = "") => { if (at >= since && at <= now + 1000) events.push({ at, caseId: c.id, mother: c.motherName || "", level: LEVEL_TEXT[c.level] || "", hi, en, detail }); };
  const fac = (code) => (labels.facility ? labels.facility(code) : [code, code]);
  const bar = (code) => (labels.barrier ? labels.barrier(code) : [code, code]);
  let newAlerts = 0, followUpsDue = 0, reachedToday = 0;
  for (const c of cases) {
    const st = caseStatus(state, c, now);
    const isOpen = st !== "reached" && st !== "info";
    const acts = actionsFor(state, c.id);
    const responded = acts.some((a) => ASHA_TYPES.has(a.type)) || Object.values(state.followups || {}).some((f) => f.caseId === c.id);
    if (isOpen) followUpsDue++;
    if (isOpen && c.createdAt >= since && !responded) newAlerts++;
    add(c, c.createdAt, ["नया अलर्ट", "Alert received"], c.level === "GREEN" ? "no danger sign reported" : "");
    for (const a of acts) { const t = EVENT_TEXT[a.type]; if (t) add(c, a.at, t); }
    for (const f of Object.values(state.followups || {}).filter((x) => x.caseId === c.id)) {
      if (f.reached) { const [, fe] = fac(f.facility); add(c, f.at, ["अस्पताल पहुँचीं", "Reached care"], fe); if (f.at >= since) reachedToday++; }
      else add(c, f.at, ["अभी नहीं पहुँचीं", "Not yet reached"]);
    }
    for (const b of barriersFor(state, c.id)) { const [, be] = bar(b.type); add(c, b.at, ["रुकावट दर्ज हुई", "Barrier noted"], be); }
    for (const e of escalationsFor(state, c.id)) { const t = ESC_TEXT[e.reason]; if (t) add(c, e.at, t); }
  }
  events.sort((a, b) => b.at - a.at);
  return { counts: { newAlerts, followUpsDue, reachedToday }, events };
}

/** IST wall-clock "YYYY-MM-DD HH:MM" (IST is a fixed +05:30). */
export const istStamp = (ms) => new Date(ms + 330 * 60000).toISOString().slice(0, 16).replace("T", " ");

/** One CSV cell, quoted, with spreadsheet formula injection neutralised (a cell that starts with = + - @ tab or CR gets a leading apostrophe). */
export function csvCell(v) {
  let s = String(v ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * The record as CSV text. `simulated` is true for every demo build (all people fictional): then every row says so.
 * A leading BOM lets Excel show the Devanagari text.
 */
export function toCsv(events, { simulated = true } = {}) {
  const head = ["time_ist", "mother", "case_id", "level", "event_hi", "event_en", "detail", "note"];
  const note = simulated ? "SIMULATED: fictional people, demo data" : "pilot candidate: no clinician review yet";
  const rows = events.map((e) => [istStamp(e.at), e.mother, e.caseId, e.level, e.hi, e.en, e.detail, note]);
  return "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const csvFileName = (now, simulated = true) => `suno-saheli-record${simulated ? "-SIMULATED" : ""}-${istStamp(now).slice(0, 10)}.csv`;
