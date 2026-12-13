// "Who has been told": a plain, read-only trail on each RED case on the ASHA's screen. DRAFT wording (no native speaker has read the Hindi).
// It only READS records the app already keeps (actions, escalations, the closure) and says honestly which hop is live, which is SIMULATED and which is NOT CONNECTED.
// Nothing here sends anything. No hospital, ambulance or SMS integration exists in this prototype; the trail says so on screen.
// Playbook 2.2.17 "Overclaiming offline / diagnosis / privacy"; 1.2.18 "Honesty is rewarded."
import { actionsFor, escalationsFor } from "../shared/caselogic.js";

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const pref = new Map();   // caseId -> open?  (render() rebuilds every card, so her own open/close choice is kept here)

/** Pure: the rows for one case. state: ok (done, real in the app) | wait (not yet) | sim (simulated) | off (not connected in this demo). */
export function trailRows({ c, state, status, facility }) {
  const acts = actionsFor(state, c.id), has = (t) => acts.some((a) => a.type === t);
  const esc = escalationsFor(state, c.id);
  const rows = [];
  rows.push({ id: "report", ic: "🗣", hi: "माँ की रिपोर्ट", en: "Her report", st: "ok", say: "Reached Rekha didi's phone the moment she spoke (live in this app)." });
  rows.push(has("asha_family_played") || has("family_yes")
    ? { id: "family", ic: "👵", hi: "घर वाले", en: "Family", st: "ok", say: has("family_yes") ? "The family said yes on the mother's phone." : "The family heard Rekha didi's recorded voice (role-play recording)." }
    : { id: "family", ic: "👵", hi: "घर वाले", en: "Family", st: "wait", say: "Not reached yet. The mother taps 'let the family hear', or Rekha plays it from her phone." });
  rows.push(has("asha_ack")
    ? { id: "asha", ic: "👩🏽", hi: "आशा दीदी", en: "ASHA", st: "ok", say: "Rekha didi has seen the case." }
    : { id: "asha", ic: "👩🏽", hi: "आशा दीदी", en: "ASHA", st: "wait", say: "Waiting for 'I have seen this'. With no reply in 2 hours the case is flagged to the ANM." });
  rows.push(has("call_102_sim")
    ? { id: "amb", ic: "🚑", hi: "102 एम्बुलेंस", en: "102 ambulance", st: "sim", say: "She tapped the 102 card. SIMULATED: nothing was dialled and no ambulance was sent. In real life she dials 102 from her own phone." }
    : { id: "amb", ic: "🚑", hi: "102 एम्बुलेंस", en: "102 ambulance", st: "sim", say: "Not tapped yet. SIMULATED in this demo: the card never dials 102 and no ambulance is alerted." });
  if (status === "reached") rows.push({ id: "fac", ic: "🏥", hi: "अस्पताल", en: "Facility", st: "ok", say: `Arrived at ${facility || "a named facility"}: named by the ASHA and read back, so the case closed.` });
  else if (has("mother_arrived")) rows.push({ id: "fac", ic: "🏥", hi: "अस्पताल", en: "Facility", st: "wait", say: "The mother says she arrived. Not confirmed, so the case stays OPEN until the ASHA names the facility." });
  else if (has("mother_departed")) rows.push({ id: "fac", ic: "🏥", hi: "अस्पताल", en: "Facility", st: "wait", say: "The mother says she has set out. Not confirmed; the case stays OPEN." });
  else rows.push({ id: "fac", ic: "🏥", hi: "अस्पताल", en: "Facility", st: "off", say: "NOT CONNECTED. This demo sends no alert to any hospital. The printed slip (🖨) is what she carries to the facility." });
  rows.push(esc.length
    ? { id: "anm", ic: "🧑‍⚕️", hi: "ANM", en: "ANM", st: "ok", say: "Flagged in the app (a record only; no SMS or call was sent)." }
    : { id: "anm", ic: "🧑‍⚕️", hi: "ANM", en: "ANM", st: "sim", say: "Flagged automatically if no ASHA reply in 2 h or not at a facility in 6 h. SIMULATED: recorded, never sent. The '+24 hours' demo button shows it." });
  return rows;
}

/** The <details> element for a RED case; null for any other level. */
export function alertTrail({ c, state, status, facility, sample }) {
  if (c.level !== "RED") return null;
  const d = el("details", "c-trail"); d.dataset.trail = c.id;
  const def = !sample && status !== "reached" && status !== "info";
  d.open = pref.has(c.id) ? pref.get(c.id) : def;
  d.addEventListener("toggle", () => pref.set(c.id, d.open));
  const sum = el("summary", null);
  sum.append(el("b", null, "📡 कौन-कौन जान चुका · Who has been told"), el("span", "c-trail__tag", "LIVE + SIMULATED"));
  d.append(sum, trailList({ c, state, status, facility }));
  return d;
}

/** The <ol> of hops (also used, without the <details>, by the sandbox mother's side panel). */
export function trailList({ c, state, status, facility }) {
  const ol = el("ol", "c-trail__list");
  for (const r of trailRows({ c, state, status, facility })) {
    const li = el("li", `c-trail__row is-${r.st}`); li.dataset.hop = r.id;
    li.append(el("span", "c-trail__ic", r.ic), el("span", "c-trail__who", `${r.hi} · ${r.en}`), el("span", "c-trail__mark", { ok: "✓ done", wait: "⏳ not yet", sim: "SIMULATED", off: "NOT CONNECTED" }[r.st]), el("span", "c-trail__say", r.say));
    ol.append(li);
  }
  return ol;
}
