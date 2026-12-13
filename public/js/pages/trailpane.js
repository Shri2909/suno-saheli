// Demo sandbox only, on the MOTHER's window: the "Rekha didi's phone" pane cannot show the real ASHA page (the iframe would share the mother's login and show the start page).
// So the pane shows the live "who has been told" trail for her case, read from her own records. Read-only; nothing is sent. DRAFT wording.
import { trailList } from "./alerttrail.js";
import { caseStatus, lastFollowup } from "../shared/caselogic.js";

const FAC = { phc: "PHC", chc: "CHC", sdh: "sub-divisional hospital", district_hospital: "district hospital", medical_college: "medical college", private: "private facility", other: "a facility" };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

export function mountTrailPane(store) {
  const pane = document.getElementById("asha-pane"), frame = document.getElementById("asha-frame");
  if (!pane) return;
  if (frame) { frame.hidden = true; frame.setAttribute("src", "about:blank"); }
  const head = pane.querySelector(".c-pane__head b"); if (head) head.textContent = "अलर्ट कहाँ पहुँचा · Where the alert went";
  const box = el("div", "c-trailpane"); box.id = "trail-pane"; box.setAttribute("aria-live", "polite"); pane.append(box);
  let current = null;
  const latest = () => Object.values(store.state?.cases || {}).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0] || null;
  const render = () => {
    const c = (current && store.state?.cases?.[current]) || latest();
    box.replaceChildren();
    if (!c) { box.append(el("p", "c-trailpane__empty", "No alert yet. When she speaks a danger sign, every hop it takes appears here, and each one says whether it is real in this app, SIMULATED, or NOT CONNECTED.")); return; }
    const status = caseStatus(store.state, c, store.now()), f = lastFollowup(store.state, c.id);
    box.append(el("p", "c-trailpane__h", `${c.motherName || "Sunita"} · ${c.level === "RED" ? "🔴 RED · अभी अस्पताल" : c.level === "YELLOW" ? "🟡 YELLOW · आज जाँच" : "🟢 GREEN · कोई निशान नहीं बताया"}`));
    if (c.level !== "RED") { box.append(el("p", "c-trailpane__empty", "Only a RED case alerts the ASHA straight away. This case is on her list for a check-up.")); }
    else box.append(trailList({ c, state: store.state, status, facility: f && (FAC[f.facility] || f.facility) }));
    box.append(el("p", "c-trailpane__foot", "Read-only. Nothing on this panel sends a message, calls 102 or alerts a hospital: the demo never does. Who actually receives what in a pilot is listed on the Depth page."));
  };
  document.addEventListener("suno:pane", (e) => { if (e.detail?.caseId) current = e.detail.caseId; render(); });
  store.on(() => render());
  setInterval(render, 2000);
  render();
}
