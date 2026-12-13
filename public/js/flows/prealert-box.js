// Suno Saheli: H-A pre-alert sheet on the ASHA page (DOM part). One collapsed <details> per open RED case, placed AFTER the list like the HF3 ledger
// (a control inside each card pushed the second card out of the first screen at 360x640, ashaview P4-2). Everything here is SIMULATED: a tap writes
// a record into this app's own store; nothing leaves the app, no SMS, no call, no dispatcher. It can never close a case (no followups are written here).
// Kill switch: ?prealert=off hides every sheet (more cautious: the product behaves exactly as before). All wording is DRAFT (no native-speaker read).
import { store } from "../store.js";
import { ui } from "../ui.js";
import { newId } from "../shared/ids.js";
import { ACTION, LABEL, FACILITIES, CANCEL_REASONS, TIMING, packetFor, packetLines, viewFor, recordFor, clockIST } from "../shared/prealert.js";

const el = ui.el;
export const prealertOff = () => { try { return new URLSearchParams(globalThis.location?.search || "").get("prealert") === "off"; } catch { return false; } };

// UI state that survives render() (which rebuilds the DOM): which sheets are open, which facility she picked, whether the ambulance read-back is showing.
const openSheets = new Set(), picked = new Map(), ambAsk = new Set();

const STEP_STATE = { done: ["हो गया", "done"], due: ["समय हो गया", "due"], upcoming: ["आगे", "upcoming"], skipped: ["ज़रूरत नहीं", "not needed"] };

async function write(type, caseId, detail, ashaId, rerender) {
  const now = store.now();
  await store.putMany([recordFor(type, caseId, { id: newId("a", now), at: now, by: ashaId, detail })]);
  rerender();
}

/** @returns {HTMLElement|null} the sheet for one RED case, or null when there is nothing to show (not RED, off, closed). */
export function prealertBox(c, now, { ashaId, ashaName, rerender }) {
  if (prealertOff() || c?.level !== "RED") return null;
  const view = viewFor(c, now, store.state);
  if (!view) return null;
  const fac = picked.get(c.id) || null;
  const pk = packetFor(c, { ashaName, facility: fac });
  const d = el("details", "c-pre"); d.dataset.prealert = c.id; d.dataset.state = view.state;
  d.open = openSheets.has(c.id);
  d.addEventListener("toggle", () => { if (d.open) openSheets.add(c.id); else openSheets.delete(c.id); });
  d.append(el("summary", "c-pre__sum", "अलर्ट/Alert"));
  d.append(el("p", "c-pre__label", `${LABEL}, DRAFT: कुछ भेजा नहीं जाता · nothing leaves this app. नियम · rules ${pk.rules}`));

  // progress strip: Drafted -> Seen -> Sent -> (Arrived, demo)
  const arrived = Object.values(store.state.actions || {}).some((a) => a.caseId === c.id && a.type === ACTION.ARRIVAL_SIM);
  const strip = el("ol", "c-pre__strip");
  for (const [k, hi, en, on] of [["draft", "तैयार", "Drafted", true], ["seen", "देखा", "Seen", view.acked], ["sent", "भेजा", "Sent (sim)", view.sent !== null], ["arrived", "पहुँची (डेमो)", "Arrived (demo)", arrived]]) {
    const li = el("li", "c-pre__step"); li.dataset.on = on ? "1" : "0"; li.dataset.k = k; li.textContent = `${hi} · ${en}`; strip.append(li);
  }
  d.append(strip);
  if (view.cancelled) d.append(el("p", "c-pre__stand", "रोक दिया गया · Stood down"));

  const ul = el("ul", "c-pre__lines");
  for (const l of packetLines(pk)) { const li = el("li", null); li.dataset.k = l.k; li.append(el("b", null, `${l.k} `), `${l.hi} · ${l.en}`); ul.append(li); }
  d.append(ul);

  const btn = (cls, text, fn, dis = false) => { const b = el("button", `c-pre__btn ${cls}`, text); b.type = "button"; b.disabled = dis; b.addEventListener("click", fn); return b; };
  const acts = el("div", "c-pre__acts");
  if (!view.acked && !view.cancelled) acts.append(btn("c-pre__seen", "देखा · Seen", () => write(ACTION.ACK, c.id, "", ashaId, rerender)));

  // facility is CHOSEN, never defaulted (a wrong default would be a guess about where she can be treated)
  if (view.sent === null || view.cancelled) {
    const row = el("div", "c-pre__fac"); row.setAttribute("role", "group"); row.setAttribute("aria-label", "अस्पताल चुनिए · Choose facility");
    for (const [k, [hi, en]] of Object.entries(FACILITIES)) {
      const b = btn(`c-pre__facbtn${fac === k ? " is-on" : ""}`, `${hi} · ${en}`, () => { picked.set(c.id, k); rerender(); });
      b.dataset.fac = k; b.setAttribute("aria-pressed", String(fac === k)); row.append(b);
    }
    acts.append(row);
    acts.append(btn("c-pre__send", "भेजें · Send heads-up (SIMULATED)", () => write(ACTION.SENT, c.id, `facility:${fac}`, ashaId, rerender), !fac));
  } else {
    // second, explicit tier: the ambulance request is read back first and needs its own confirm; it is only a prepared request, the call is hers to place
    if (!view.ambulance) {
      if (!ambAsk.has(c.id)) acts.append(btn("c-pre__amb", "एम्बुलेंस अनुरोध · Ambulance request", () => { ambAsk.add(c.id); rerender(); }));
      else {
        const f = FACILITIES[view.facility || ""] || ["", ""];
        acts.append(el("p", "c-pre__rb", `पढ़कर पक्का करें · Read back: ${c.village || "गाँव ?"} → ${f[0]} · ${f[1]}`));
        acts.append(btn("c-pre__ambok", "हाँ, अनुरोध तैयार करें · Yes, prepare (SIMULATED)", () => { ambAsk.delete(c.id); write(ACTION.SENT, c.id, `ambulance:${view.facility || ""}`, ashaId, rerender); }));
        acts.append(btn("c-pre__ambno", "नहीं · No", () => { ambAsk.delete(c.id); rerender(); }));
      }
    } else acts.append(el("p", "c-pre__note", "अनुरोध तैयार (डेमो): 102 आप खुद लगाइए · Request prepared (demo): you place the 102 call"));
    if (!arrived) acts.append(btn("c-pre__arr", "अस्पताल पहुँची (डेमो) · Arrived (demo)", () => write(ACTION.ARRIVAL_SIM, c.id, "", ashaId, rerender)));
  }
  d.append(acts);

  if (!view.cancelled && (view.acked || view.sent !== null)) {
    const cr = el("div", "c-pre__cancel"); cr.setAttribute("role", "group"); cr.setAttribute("aria-label", "रोकें · Stand down");
    cr.append(el("span", "c-pre__cl", "रोकें · Stand down:"));
    for (const [k, [hi, en]] of Object.entries(CANCEL_REASONS)) { const b = btn("c-pre__cbtn", `${hi} · ${en}`, () => write(ACTION.CANCEL, c.id, k, ashaId, rerender)); b.dataset.reason = k; cr.append(b); }
    d.append(cr);
  }

  const rows = el("ul", "c-pre__rows");
  for (const r of view.rows) {
    const li = el("li", "c-pre__row"); li.dataset.step = r.step; li.dataset.state = r.state;
    const [shi, sen] = STEP_STATE[r.state] || ["", ""];
    li.append(el("b", null, `${clockIST(r.atMs)} IST`), ` · ${r.who} · ${r.hi} · ${r.en} · `, el("span", "c-pre__st", `${shi} · ${sen}`), ` · ${LABEL}`);
    rows.append(li);
  }
  d.append(rows);
  d.append(el("p", "c-pre__note", `समय DRAFT हैं (2, 5, 10, 15 मिनट) · timings are DRAFT: ${Object.values(TIMING).join("/")} min`));
  return d;
}

export { viewFor };
