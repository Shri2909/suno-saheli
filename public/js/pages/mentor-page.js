// /mentor: one card a mentor can read in a minute (E5). Static copy plus this server's own address. DRAFT wording.
// Playbook 1.2.19 "I have a backup in case my build doesn't work, because most demos don't work."
import { showRibbon } from "./secure.js";
import { FALLBACKS, HONESTY } from "./demo-copy.js";
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const root = document.getElementById("mentor");
showRibbon();
root.replaceChildren();
root.append(el("h1", null, "Mentor card"));
const card = (id, title) => { const c = el("section", "dp-card"); c.id = id; c.append(el("h2", null, title)); root.append(c); return c; };
const list = (c, items, tag = "ul") => { const l = el(tag, "dp-fb"); for (const t of items) l.append(el("li", null, t)); c.append(l); return l; };
const links = (c, rows) => { const d = el("div", "dp-links"); for (const [h, t] of rows) { const a = el("a", null, t); a.href = h; d.append(a); } c.append(d); };

const c1 = card("mentor-links", "1 · The pages");
c1.append(el("p", "dp-note", `This server: ${location.origin}`));
links(c1, [["/try", "Try it: one tap, Be Sunita"], ["/demo", "Presenter control (preflight, start, script)"], ["/depth", "Depth: what is behind it, ours vs borrowed"], ["/safety", "Safety Bench, Failure Lab, known wrong"]]);
const c2 = card("mentor-tiles", "2 · No microphone, or no sound: tiles only");
c2.append(el("p", null, "Open the mother's screen with ?voice=off added to the address. Speaking is switched off and every question is answered by tapping a picture or typing. The verdict comes from the same rules."));
const a2 = el("a", "dp-btn", "Open the mother's screen, tiles only ▸"); a2.href = "/?voice=off"; a2.id = "mentor-tiles-link"; c2.append(a2);
c2.append(el("p", "dp-note", "On a phone without a secure address, tap the mic key on the phone's own keyboard and speak into the typed box."));
const c3 = card("mentor-path", "3 · The 90-second path on ONE device");
list(c3, [
  "Open /try and tap 'Be Sunita'. You are the mother at 2 am. (About 5 s)",
  "Tap a 'try saying' picture, or speak: 'sir mein bahut dard aur dhundhla dikh raha hai'. Answer the read-back. (About 20 s)",
  "RED: tap 'let the family hear'. The family hears the ASHA's recorded voice. Tap yes. (About 30 s)",
  "Tap Continue on the simulated 102 card. The status board shows what the ASHA has seen. (About 10 s)",
  "Open /safety and press 'Run the checks' to watch the rules run in your browser. (About 25 s)",
], "ol");
const c4 = card("mentor-fallbacks", "4 · If something fails (three lines the presenter can say)");
list(c4, FALLBACKS);
const c5 = card("mentor-honesty", "5 · Five honesty sentences");
list(c5, HONESTY);
