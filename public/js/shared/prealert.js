// Suno Saheli: H-A pre-alert chain (PROPOSALS_V9_PROACTIVE sections 4.2, 4.3). PURE: no DOM, no network, no clock of its own.
// What it does: from ONE RED case it DRAFTS a handover packet (SBAR, fixed template, no model) and works out where the case stands on an
// escalation ladder from the records already stored (actions). NOTHING is sent anywhere: every "send" is a SIMULATED record written by a human tap.
// Hard rules kept here (CLAUDE.md 5.2, 5.9): never reads or changes a triage level (raise-only is not in play: this file only READS level), never
// writes a followup (so it can NEVER close a case; closure stays with closeguard + a named facility), makes no promise and gives no ETA.
// All wording is DRAFT: no native speaker, clinician or ASHA has read it. Timings are DRAFT parameters for an ops/clinical owner to set.
import { SIGN_BY_CODE, VERSION as RULES_VERSION } from "./lexicon.js";

export const LABEL = "SIMULATED";
export const MIN = 60 * 1000;

/** DRAFT ladder timings, minutes after the RED verdict (demo clock). The frozen caselogic POLICY (2 h / 6 h) keeps running later and is not touched. */
export const TIMING = Object.freeze({ ASHA_AGAIN: 2, SECOND_CONTACT: 5, MOTHER_TOLD: 10, BOARD: 15, ACK_TO_SEND: 10 });

/** Action types this chain writes (by the ASHA, so server auth already allows them; a mother may NOT write them: MOTHER_ACTIONS is a closed list). */
export const ACTION = Object.freeze({ ACK: "prealert_ack", SENT: "prealert_sent", CANCEL: "prealert_cancel", ARRIVAL_SIM: "facility_arrival_sim" });

/** Tiles for the cancel reason (a picture-first choice, never typed). */
export const CANCEL_REASONS = Object.freeze({
  false_alarm: ["गलत अलार्म", "False alarm"],
  at_facility: ["वो अस्पताल में है", "She is at a facility"],
  family_took: ["घर वाले ले गए", "Family took her"],
  other: ["कुछ और", "Other"],
});

export const FACILITIES = Object.freeze({
  phc: ["PHC", "PHC"], chc: ["CHC", "CHC"], district_hospital: ["सदर अस्पताल", "District hospital"],
});

const isRed = (c) => c?.level === "RED";
const mine = (state, caseId, type) => Object.values(state?.actions || {}).filter((a) => a.caseId === caseId && a.type === type).sort((a, b) => a.at - b.at);
const last = (xs) => (xs.length ? xs[xs.length - 1] : null);

/** Clock time in India (24 h), e.g. "02:04". */
export const clockIST = (ms) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(ms));

const signNames = (c) => {
  const list = (c.signs || []).map((s) => SIGN_BY_CODE[s]).filter(Boolean);
  return { hi: list.map((s) => s.hi).join(", ") || "बताया गया लक्षण", en: list.map((s) => s.en).join(", ") || "reported sign" };
};

/**
 * The handover packet (SBAR). Deterministic: the same case gives the same text. Minimum-necessary: name, months, signs, time, village, ASHA name.
 * No phone number, no address, no age (none is stored: open privacy item P-07). `facility` is the one the ASHA CHOSE (never defaulted).
 * "R" is a REQUEST to the facility, not a promise that anything is ready.
 */
export function packetFor(c, { ashaName = "आशा", facility = null, rules = RULES_VERSION } = {}) {
  if (!c) return null;
  const s = signNames(c);
  const fac = facility && FACILITIES[facility] ? { hi: FACILITIES[facility][0], en: FACILITIES[facility][1] } : { hi: "(अस्पताल चुनिए)", en: "(choose a facility)" };
  const months = Number.isFinite(c.months) ? c.months : null;
  const t = Number.isFinite(c.createdAt) ? clockIST(c.createdAt) : "--:--";
  return {
    label: LABEL, draft: true, rules,
    S: { hi: `ख़तरे का निशान (लाल): ${s.hi}`, en: `Danger sign (RED): ${s.en}` },
    B: { hi: `${c.motherName || "माँ"}, ${months ? months + " महीने की गर्भवती" : "गर्भवती"}, ${c.village || "गाँव ?"}; पहली बार ${t} बजे बताया`, en: `${c.motherName || "Mother"}, ${months ? months + " months pregnant" : "pregnant"}, ${c.village || "village ?"}; first reported ${t} IST` },
    A: { hi: `नियम-सेट ${rules} से लाल; डॉक्टर की जाँच बाकी है`, en: `RED by rule set ${rules}; clinician review pending` },
    R: { hi: `कृपया आपातकालीन वार्ड तैयार रखने का अनुरोध है (${fac.hi}); संपर्क: ${ashaName}`, en: `Request: please keep the emergency ward ready (${fac.en}); contact: ${ashaName}` },
    facility: facility && FACILITIES[facility] ? facility : null,
  };
}

/** Plain-text lines of a packet, for the ASHA card and for tests. */
export const packetLines = (p) => (p ? ["S", "B", "A", "R"].map((k) => ({ k, hi: p[k].hi, en: p[k].en })) : []);

/**
 * Where does this case stand? Pure function of (case, now, stored actions). Returns null for a case that gets no chain (not RED).
 * ambulance: an ambulance REQUEST was prepared (SIMULATED); facility: the facility the ASHA chose in her latest send.
 * state: "stood_down" (cancelled after the last send/ack) | "sent" | "acked" | "waiting"
 * rows: the ladder, in time order, each {step, atMs, who, hi, en, state: "done" | "due" | "upcoming" | "skipped"}
 * motherNotice: true once the safe default is due: the MOTHER is told to call 102 herself (nobody has sent anything on her behalf in time).
 */
export function viewFor(c, nowMs, state) {
  if (!isRed(c) || !Number.isFinite(c.createdAt)) return null;
  const T0 = c.createdAt;
  const acks = mine(state, c.id, ACTION.ACK), sents = mine(state, c.id, ACTION.SENT), cancels = mine(state, c.id, ACTION.CANCEL);
  const lastEvent = Math.max(0, ...[...acks, ...sents].map((a) => a.at));
  const cancelled = !!last(cancels) && last(cancels).at >= lastEvent;
  const ack = acks[0] || null, sent = last(sents);   // the LATEST send decides the tier shown
  const facilitySent = [...sents].reverse().map((a) => /^(?:facility|ambulance):(\w+)$/.exec(a.detail || "")).find(Boolean);
  const at = (m) => T0 + m * MIN;
  const stepState = (when, skip) => (skip ? "skipped" : when <= nowMs ? "due" : "upcoming");
  const resolved = !!sent || cancelled;                 // someone acted (sent) or stood it down: the "nobody answered" steps no longer apply
  const rows = [
    { step: "asha_again", atMs: at(TIMING.ASHA_AGAIN), who: "ASHA", hi: "आशा को दोबारा सूचना", en: "ASHA reminded again", skip: !!ack || resolved },
    { step: "second_contact", atMs: at(TIMING.SECOND_CONTACT), who: "ANM", hi: "दूसरे संपर्क (ANM) को सूचना", en: "Second contact (ANM) told", skip: !!ack || resolved },
    { step: "mother_told", atMs: at(TIMING.MOTHER_TOLD), who: "माँ · mother", hi: "माँ को बताया: अभी 102 लगाइए", en: "Mother told: call 102 now", skip: resolved },
    { step: "board", atMs: at(TIMING.BOARD), who: "ANM", hi: "बोर्ड पर खुला केस", en: "Open case shown on the board", skip: resolved },
  ];
  // acknowledged but nothing sent: the ladder must not stop at "seen"
  if (ack && !sent && !cancelled) rows.push({ step: "acked_no_send", atMs: ack.at + TIMING.ACK_TO_SEND * MIN, who: "ASHA", hi: "देखा, पर कुछ भेजा नहीं", en: "Seen, but nothing sent", skip: false });
  const out = rows.sort((a, b) => a.atMs - b.atMs).map((r) => ({ step: r.step, atMs: r.atMs, who: r.who, hi: r.hi, en: r.en, label: LABEL, state: stepState(r.atMs, r.skip) }));
  const motherNotice = !cancelled && !sent && out.some((r) => (r.step === "mother_told" || r.step === "acked_no_send") && r.state === "due");
  const st = cancelled ? "stood_down" : sent ? "sent" : ack ? "acked" : "waiting";
  return { caseId: c.id, state: st, acked: !!ack, sent: sent ? sent.detail || "" : null, ambulance: sents.some((a) => String(a.detail || "").startsWith("ambulance:")), facility: facilitySent ? facilitySent[1] : null, cancelled, rows: out, motherNotice };
}

/** The records to write for a tap. `by` is forced by the server to the ASHA session; the id/at come from the caller (store clock). */
export function recordFor(type, caseId, { id, at, by, detail = "" }) {
  if (!Object.values(ACTION).includes(type)) throw new Error("unknown pre-alert action");
  return { kind: "actions", data: { id, caseId, at, type, by, detail: String(detail).slice(0, 80) } };
}

/** Wording the mother may hear/see (DRAFT). Never a promise, never an ETA. Used only after the L3 step is due. */
export const MOTHER_LINE = Object.freeze({
  hi: "दीदी तक अभी बात नहीं हो पाई। 102 अभी लगाइए, देर मत कीजिए।",
  en: "We could not reach didi yet. Please call 102 now; do not wait.",
});
