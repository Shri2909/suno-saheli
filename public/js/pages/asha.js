// Suno Saheli — entry for `/asha` (Rekha didi). A1 today view: risk-sorted cards, live arrivals over SSE,
// ANM escalation badges, ⏩ +24h demo clock, inline-confirmed reset, the spoken round, and voice/keypad close.
import { loadConfig } from "../config.js";
import { detect, activeBanners, BANNERS } from "../capabilities.js";
import { store } from "../store.js";
import { ui } from "../ui.js";
import { engine } from "../flows/engine.js";
import { closeCase, runRound, ASHA_ID, setAsha, FACILITY, BARRIER } from "../flows/round.js";
import { riskSort, caseStatus, escalationsFor, barriersFor, lastFollowup, barrierStats, incentiveFor, hasAction, actionsFor } from "../shared/caselogic.js";
import { newId } from "../shared/ids.js";
import { closureState, CLOSURE_TEXT } from "../flows/status.js";
import { ledgerFor, clockIST, LEDGER_LABEL, LEDGER_NOTE } from "../flows/escalation-ledger.js";
import { alertTrail } from "./alerttrail.js";
import { prealertBox } from "../flows/prealert-box.js";
import { buildSlip } from "../shared/slip.js";
import { secureBoot, sessionLost } from "./secure.js";
import { SIGN_BY_CODE } from "../shared/lexicon.js";
import { unlock, playUrl } from "../voice/audio.js";
import { prompt, fill } from "../voice/prompts.js";
import { buildDiary, toCsv, csvFileName } from "../shared/diary.js";
import { earcon } from "../voice/earcons.js";
import { say as ttsSay } from "../voice/tts.js";

const cfg = await loadConfig();
const me = await secureBoot("asha", cfg);   // legacy: {legacy:true}; secure: her session, or the login screen (never returns)
const secure = cfg.mode === "secure";
const sandbox = !!(secure && me?.sandbox);   // a mentor demo sandbox: no pairing, one fictional mother already linked
if (secure) setAsha(me.role === "admin" ? null : me.ashaId, me.name);
ui.init();
await store.init("asha");
store.on((e) => { if (e.type === "auth" && secure) sessionLost("asha", cfg); });
await detect();
ui.banners(activeBanners().filter((b) => b !== "no_voice"), BANNERS);
document.getElementById("version").textContent = `v${cfg.version}`;

const $ = (id) => document.getElementById(id);
const el = ui.el;
const params = new URLSearchParams(location.search);
let mine = params.get("c");
// embedded live in the mother's screen (desktop split view): compact, read-only
if (params.get("embed") === "1") document.body.dataset.embed = "1";
addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.data?.type !== "suno:mine") return;
  mine = e.data.caseId || null;
  render();
  // scroll only THIS document (scrollIntoView inside an iframe also scrolls the mother's page)
  const card = document.querySelector(`[data-case="${CSS.escape(mine || "")}"]`);
  if (card) window.scrollTo({ top: window.scrollY + card.getBoundingClientRect().top - 80, behavior: "smooth" });
});
const seen = new Set(Object.keys(store.state.cases));
let busy = false;
/** The case that just arrived LIVE (not on first load) is pinned on top and highlighted for a few seconds, so a watcher sees it land. */
let livePin = null;
/** A close attempt that left the case OPEN (refused name, "no" at the read-back): the card keeps saying so for a while after the panel shuts. */
const stillOpen = new Map();
const PIN_MS = 9000;
const isSample = (c) => c.engine === "seed" || /\(sample\)/.test(c.motherName || "");
if (secure) {
  const a = (cfg.ashas || []).find((x) => x.id === me.ashaId);
  const nm = document.querySelector(".c-who__name"), sb = document.querySelector(".c-who__sub");
  if (nm) nm.textContent = me.role === "admin" ? "प्रशासक · Admin" : `${me.name} · आशा`;
  if (sb) sb.textContent = me.role === "admin" ? "सभी केस · all cases (demo controls on)" : `आशा${a?.village ? " · " + a.village : ""}`;
  if (me.role !== "admin") document.querySelector(".c-demotools")?.setAttribute("hidden", "");       // reset / clock are demo-admin only
  const out = ui.el("button", "c-captoggle", "बाहर · Log out"); out.type = "button"; out.id = "btn-logout";
  out.addEventListener("click", async () => { await fetch("/api/logout", { method: "POST" }); location.reload(); });
  document.querySelector(".c-top__chips")?.append(out);
}
/** Her app showed the case: write it ONCE per case (the mother's status board reads it). Product mode only. */
const seenSent = new Set();
function markSeen(cases) {
  if (!secure || me.role !== "asha") return;
  const recs = [];
  for (const c of cases) {
    if (seenSent.has(c.id) || hasAction(store.state, c.id, "notification_seen")) continue;
    seenSent.add(c.id);
    recs.push({ kind: "actions", data: { id: newId("a", store.now()), caseId: c.id, at: store.now(), type: "notification_seen", by: ASHA_ID } });
  }
  if (recs.length) store.putMany(recs);
}

const ESC_TEXT = {
  red_no_ack: ["2 घंटे में जवाब नहीं", "No ASHA response in 2 h"],
  red_not_reached: ["6 घंटे में अस्पताल नहीं", "Not at a facility in 6 h"],
  yellow_48h: ["48 घंटे में जाँच नहीं", "Not checked in 48 h"],
  family_refused: ["घर वालों ने दो बार मना किया", "Family refused twice"],
  family_no_answer: ["स्पीकर पर किसी ने जवाब नहीं दिया — अभी फ़ोन कीजिए", "No one answered on loudspeaker — call now"],
};
/** "33 घंटे पहले · 33 h ago" (Devanagari + English, never mixed script). */
function ago(ts, now) {
  const h = Math.max(0, (now - ts) / 3600000);
  return h < 1 ? `${Math.round(h * 60)} मिनट पहले · ${Math.round(h * 60)} min ago` : `${Math.round(h)} घंटे पहले · ${Math.round(h)} h ago`;
}
const LEVEL = { RED: "🔴 लाल · RED", YELLOW: "🟡 पीला · YELLOW", GREEN: "🟢 हरा · GREEN" };

/** UX3: what the screen may call this case. A closure that is only queued on this phone, or that the server refused later, is NOT "reached". */
function closureOf(c) { return closureState(store.outbox(), c.id, store.state); }
function effStatus(c, now) {
  const st = caseStatus(store.state, c, now);
  if (st !== "reached") return st;
  const cl = closureOf(c);
  return cl === "queued" ? "close_queued" : cl === "rejected" ? "close_rejected" : st;
}

/** HF3: a collapsed "what happens next" ledger for an open RED case. SIMULATED: rows are records, no SMS or call is sent. */
function ledgerBox(c, now) {
  const rows = ledgerFor(c, now, { state: store.state });
  if (!rows.length) return null;
  const d = el("details", "c-esc"); d.dataset.ledger = c.id;
  d.append(el("summary", "c-esc__sum", "आगे क्या · Next"));
  d.append(el("p", "c-esc__label", `${LEDGER_LABEL} — ${LEDGER_NOTE}`));
  const ul = el("ul", "c-esc__rows");
  for (const r of rows) {
    const li = el("li", "c-esc__row"); li.dataset.step = r.step; li.dataset.state = r.state;
    li.append(el("b", null, `${clockIST(r.atMs)} IST`), ` · ${r.who} · ${r.hi} · ${r.en} · `, el("span", "c-esc__state", r.state === "recorded" ? "समय हो गया · time passed" : "आगे · upcoming"), ` · ${r.label}`);
    ul.append(li);
  }
  d.append(ul);
  return d;
}

// ---- "Play for the family" (her own recorded voice, from her phone, then one tap on what they said). Demo clip only: a real ASHA's own recording is not built.
const demoClip = !secure || sandbox;
const famAsk = new Set();   // case ids waiting for her tap; kept here because render() rebuilds the cards
let famBusy = false;
async function playForFamily(c) {
  if (famBusy) return;
  famBusy = true; unlock();
  const cap = $("fam-cap"), p = fill(prompt("ASHA_REKHA_MSG")), words = p.hi.split(/\s+/).filter(Boolean);
  cap.hidden = false; cap.replaceChildren();
  const spans = words.map((w) => { const sp = el("span", "c-famcap__w", w + " "); cap.append(sp); return sp; });
  cap.append(el("br"), el("small", null, "रेखा दीदी की रिकॉर्ड की आवाज़ · role-play recording, SIMULATED · Rekha didi's recorded voice"));
  const light = (x) => spans.forEach((sp, i) => sp.classList.toggle("is-on", i < Math.ceil(x * spans.length)));
  let ok = false;
  try { const r = await playUrl("/audio/ASHA_REKHA_MSG.mp3", { timeoutMs: 20000, onProgress: light }); ok = !!r?.ok; } catch { /* the words stay on screen */ }
  light(1);
  famBusy = false;
  famAsk.add(c.id);
  await store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: c.id, at: store.now(), type: "asha_family_played", by: ASHA_ID, detail: ok ? "played" : "words only" } }]);
  render();
}

function card(c, now) {
  const status = effStatus(c, now);
  const d = el("article", "c-card");
  d.dataset.case = c.id; d.dataset.level = c.level; d.dataset.status = status;
  if (c.id === mine) d.classList.add("is-mine");
  if (livePin && c.id === livePin.id && Date.now() < livePin.until) d.classList.add("is-fresh");
  const title = el("div", "c-card__title");
  title.append(el("span", null, c.motherName || "—"), el("span", "c-card__level", LEVEL[c.level] || c.level));
  if (isSample(c)) { d.dataset.sample = "1"; title.append(el("span", "c-card__sample", "SAMPLE")); }   // B1: the pre-loaded sandbox case is never mistaken for the mother's own
  const signs = (c.signs || []).map((s) => SIGN_BY_CODE[s]).filter(Boolean);
  const meta = el("div", "c-card__meta", `${c.village || ""} · ${c.months ? c.months + " महीने · months" : ""} · ${ago(c.createdAt, now)}`);
  const main = el("div");
  main.append(title, meta, el("div", "c-card__meta", signs.map((s) => `${s.hi} · ${s.en}`).join("  |  ")));
  const acts = el("div", "c-card__acts");
  const play = el("button", "c-btn c-btn--ghost"); play.type = "button"; play.dataset.act = "play";
  play.append(el("span", "c-btn__hi", "▶ उनकी बात"), el("span", "c-btn__en", "Her words"));
  acts.append(play);
  const slipBtn = el("button", "c-btn c-btn--ghost"); slipBtn.type = "button"; slipBtn.dataset.act = "slip";
  slipBtn.append(el("span", "c-btn__hi", "🖨 पर्ची"), el("span", "c-btn__en", "Print slip"));
  slipBtn.addEventListener("click", () => showSlip(c));
  acts.append(slipBtn);
  if (demoClip && status !== "reached" && status !== "info" && status !== "close_queued" && c.level === "RED") {   // convince the family from HER phone (the demo's role-play clip only)
    const fam = el("button", "c-btn c-btn--ghost"); fam.type = "button"; fam.dataset.act = "family";
    fam.append(el("span", "c-btn__hi", "🔊 घर वालों को सुनाइए"), el("span", "c-btn__en", "Play for the family"));
    fam.addEventListener("click", () => playForFamily(c));
    acts.append(fam);
  }
  if (secure && (c.level === "RED" || (c.level === "YELLOW" && c.motherId)) && !hasAction(store.state, c.id, "asha_ack")) {   // a mother's own YELLOW report can be acknowledged too, so her status board's "seen" line can light
    const ackBtn = el("button", "c-btn c-btn--primary"); ackBtn.type = "button"; ackBtn.dataset.act = "ack";
    ackBtn.append(el("span", "c-btn__hi", "👁 देख लिया"), el("span", "c-btn__en", "I have seen this case"));
    ackBtn.addEventListener("click", () => store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: c.id, at: store.now(), type: "asha_ack", by: ASHA_ID } }]));
    acts.append(ackBtn);
  }
  if (status !== "reached" && status !== "info" && status !== "close_queued") {
    const close = el("button", "c-btn c-btn--primary"); close.type = "button"; close.dataset.act = "close";
    close.append(el("span", "c-btn__hi", "✔ पहुँची? बताइए"), el("span", "c-btn__en", "Reached care? Close it"));
    acts.append(close);
  }
  d.append(main, acts);
  if (c.herWords) d.append(el("p", "c-card__words", `“${c.herWords}”`));
  const badges = el("div", "c-card__badges");
  const f = lastFollowup(store.state, c.id);
  if (status === "close_queued") badges.append(el("span", "c-badge c-badge--wait", `${CLOSURE_TEXT.badgeQueued.hi} · ${CLOSURE_TEXT.badgeQueued.en}`));
  if (status === "close_rejected") badges.append(el("span", "c-badge c-badge--wait", `${CLOSURE_TEXT.badgeRejected.hi} · ${CLOSURE_TEXT.badgeRejected.en}`));
  if (status === "reached" && f) badges.append(el("span", "c-badge c-badge--ok", `✅ पहुँच गई · Reached — ${(FACILITY[f.facility] || [f.facility])[0]}`));
  for (const e of escalationsFor(store.state, c.id)) { const [hi, en] = ESC_TEXT[e.reason] || [e.reason, e.reason]; badges.append(el("span", "c-badge c-badge--esc", `⬆ ANM को भेजा · ${hi} · ${en}`)); }
  // what the mother and the family reported themselves (never a closure: only the read-back close above closes a case)
  const acts2 = actionsFor(store.state, c.id), has2 = (t) => acts2.some((a) => a.type === t);
  const note = (t) => badges.append(el("span", "c-badge c-badge--bar", t));
  if (has2("mother_departed") && !has2("mother_arrived")) note("माँ निकल चुकी हैं (माँ ने बताया) · Mother says she has left");
  if (has2("mother_arrived") && status !== "reached") note("माँ ने बताया: अस्पताल पहुँचीं (पुष्टि बाकी) · Mother says she arrived (not yet confirmed)");
  if (stillOpen.has(c.id) && Date.now() < stillOpen.get(c.id) && status !== "reached") note("केस अभी खुला है — बंद नहीं हुआ · Case is still OPEN, not closed");
  if (has2("family_nobody")) note("घर पर कोई नहीं (माँ ने बताया) · No one at home");
  if (has2("family_conditional") && !has2("family_yes")) note("घर वालों ने शर्त के साथ हाँ कहा · Family said yes with a condition");
  if (has2("family_step_failed")) note("घर वालों को सुनाने में तकनीकी दिक्कत · The family step had a technical problem");
  for (const b of barriersFor(store.state, c.id)) { const [hi, en] = BARRIER[b.type] || [b.type, b.type]; badges.append(el("span", "c-badge c-badge--bar", `रुकावट · ${hi} · ${en}`)); }
  if (has2("asha_family_agreed")) note("आपने बताया: घर वाले मान गए · You noted: the family agrees");
  if (has2("asha_family_notyet") && !has2("asha_family_agreed")) note("आपने बताया: घर वाले अभी तैयार नहीं · You noted: the family is not ready yet");
  if (badges.childElementCount) d.append(badges);
  if (demoClip) { const tr = alertTrail({ c, state: store.state, status, facility: f && (FACILITY[f.facility] || [f.facility])[0], sample: isSample(c) }); if (tr) d.append(tr); }   // "who has been told", read-only, each hop labelled live / simulated / not connected
  if (famAsk.has(c.id) && status !== "reached") {   // after the clip: what did they say? (a note for her record, NEVER a closure)
    const q = el("div", "c-fam"); q.dataset.fam = c.id;
    q.append(el("p", "c-fam__q", "घर वाले क्या बोले? · What did the family say?"));
    for (const [t, hi, en, cls] of [["asha_family_agreed", "✅ मान गए", "They agree", "c-btn c-btn--primary"], ["asha_family_notyet", "⏳ अभी नहीं", "Not yet", "c-btn c-btn--ghost"]]) {
      const b = el("button", cls); b.type = "button"; b.dataset.fam = t; b.append(el("span", "c-btn__hi", hi), el("span", "c-btn__en", en));
      b.addEventListener("click", () => { famAsk.delete(c.id); store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: c.id, at: store.now(), type: t, by: ASHA_ID } }]); render(); });
      q.append(b);
    }
    d.append(q);
  }
  play.addEventListener("click", () => { unlock(); ttsSay({ hi: c.herWords || "कोई बात रिकॉर्ड नहीं", ro: "", en: "her words" }); });
  d.querySelector('[data-act="close"]')?.addEventListener("click", () => withPanel(Object.assign(() => closeCase(c), { caseId: c.id })));
  return d;
}

/** R-82: a printable one-page slip (deterministic template, no AI). Rendered with textContent only. */
function showSlip(c) {
  const slip = buildSlip({ case: c, actions: actionsFor(store.state, c.id), barriers: barriersFor(store.state, c.id), followups: Object.values(store.state.followups || {}).filter((f) => f.caseId === c.id) });
  document.getElementById("slip-overlay")?.remove();
  const o = el("div", "c-slip"); o.id = "slip-overlay"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Case slip");
  const sheet = el("div", "c-slip__sheet"); sheet.append(el("h2", "c-slip__h", slip.title));
  const dl = el("dl", "c-slip__dl");
  for (const [k, v] of slip.rows) { dl.append(el("dt", null, k), el("dd", null, v)); }
  const bar = el("div", "c-slip__bar");
  const pr = el("button", "c-btn c-btn--primary", "🖨 Print · छापिए"); pr.type = "button"; pr.addEventListener("click", () => window.print());
  const cl = el("button", "c-btn c-btn--ghost", "✕ Close · बंद"); cl.type = "button"; cl.addEventListener("click", () => o.remove());
  bar.append(pr, cl);
  sheet.append(dl, el("p", "c-slip__foot", slip.footer), bar); o.append(sheet); document.body.append(o); cl.focus();
}

// ---- "आज का दिन · My day": three numbers, a day log, and her record as a CSV (client-side only; the demo's data is fictional and the file says so)
const diaryLabels = { facility: (k) => FACILITY[k] || [k, k], barrier: (k) => BARRIER[k] || [k, k] };
const simulatedData = !secure || sandbox;
function paintDiary(now) {
  if (!$("diary")) return;
  const d = buildDiary(store.state, ASHA_ID, now, diaryLabels);
  const num = (n, hi, en, tone) => { const k = el("div", `c-dnum c-dnum--${tone}`); k.append(el("span", "c-dnum__n", String(n)), el("span", "c-dnum__hi", hi), el("span", "c-dnum__en", en)); return k; };
  $("diary-nums").replaceChildren(num(d.counts.newAlerts, "नए अलर्ट", "New alerts", "red"), num(d.counts.followUpsDue, "फ़ॉलो-अप बाकी", "Follow-ups due", "open"), num(d.counts.reachedToday, "अस्पताल पहुँचीं", "Reached care", "ok"));
  $("diary-n").textContent = String(d.events.length);
  $("diary-list").replaceChildren(...d.events.slice(0, 80).map((e) => el("li", null, `${clockIST(e.at)} · ${e.mother || "—"} · ${e.hi} · ${e.en}${e.detail ? " · " + e.detail : ""}`)));
}
$("diary-csv")?.addEventListener("click", () => {
  const now = store.now(), d = buildDiary(store.state, ASHA_ID, now, diaryLabels);
  const url = URL.createObjectURL(new Blob([toCsv(d.events, { simulated: simulatedData })], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = csvFileName(now, simulatedData); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  ui.toast("रिकॉर्ड की फ़ाइल बनी", "Your record file is saved");
});

function render() {
  const now = store.now();
  const sorted = riskSort(store.state, Object.values(store.state.cases).filter((c) => !ASHA_ID || c.ashaId === ASHA_ID), now);
  markSeen(sorted);
  // the case that just arrived from this demo is pinned on top, so a judge sees it land
  const pin = mine || (livePin && Date.now() < livePin.until && store.state.cases[livePin.id] ? livePin.id : null);
  const cases = pin ? [...sorted.filter((c) => c.id === pin), ...sorted.filter((c) => c.id !== pin)] : sorted;
  const box = $("cards");
  const fresh = [];
  box.replaceChildren(...cases.map((c) => { const d = card(c, now); if (!seen.has(c.id)) { d.classList.add("is-new"); fresh.push(c); seen.add(c.id); } return d; }));
  // a mentor sandbox starts with only a labelled sample: say plainly that the mother's own report has not arrived yet
  if (sandbox) {
    let w = $("waiting");
    if (!w) { w = el("p", "c-waiting"); w.id = "waiting"; w.setAttribute("role", "status"); w.append(el("b", null, "माँ की रिपोर्ट का इंतज़ार · Waiting for the mother's report."), " माँ से कहिए: माइक या कोई चिप दबाएँ · Ask her to tap the mic or a chip."); box.before(w); }
    w.hidden = cases.some((c) => !isSample(c));
  }
  // HF3: the simulated escalation ledgers sit AFTER the list (a control inside each card pushed the second card out of the first screen at 360x640, ashaview P4-2)
  for (const c of cases.filter((x) => x.level === "RED" && !["reached", "info", "close_queued"].includes(effStatus(x, now)))) { const pa = prealertBox(c, now, { ashaId: ASHA_ID, ashaName: me?.name || "रेखा", rerender: render }); if (pa) box.append(pa); const lg = ledgerBox(c, now); if (lg) box.append(lg); }
  const stats = barrierStats({ ...store.state, barriers: Object.fromEntries(Object.entries(store.state.barriers).filter(([, b]) => store.state.cases[b.caseId]?.ashaId === ASHA_ID)) });
  const isOpen = (c) => !["reached", "info"].includes(effStatus(c, now));   // a queued closure is still open (UX3)
  const open = cases.filter(isOpen).length;
  const esc = cases.filter((c) => escalationsFor(store.state, c.id).length && isOpen(c)).length;
  const openRed = cases.filter((c) => c.level === "RED" && isOpen(c)).length;
  const closed = cases.filter((c) => effStatus(c, now) === "reached").length;
  const kpi = (n, hi, en, tone) => { const k = el("div", `c-kpi c-kpi--${tone}`); k.append(el("span", "c-kpi__n", String(n)), el("span", "c-kpi__hi", hi), el("span", "c-kpi__en", en)); return k; };
  $("stats").replaceChildren(
    kpi(openRed, "लाल, खुले", "Open RED", "red"),
    kpi(open, "खुले केस", "Open cases", "open"),
    kpi(esc, "ANM को गए", "Escalated", "esc"),
    kpi(closed, "अस्पताल पहुँचीं", "Reached care (closed)", "ok"),
  );
  $("stats-sub").replaceChildren(
    el("span", "c-stat", `रुकावटें · Barriers: ${Object.entries(stats).map(([k, v]) => `${(BARRIER[k] || [k])[0]} ${v}`).join(" · ") || "—"}`),
    el("span", "c-stat", `₹ फ़ॉलो-अप (अनुमान) · Follow-up incentive (est.): ₹${incentiveFor(store.state, ASHA_ID)}`),
  );
  paintDiary(now);
  const off = store.state.clockOffsetMs || 0;
  $("clock").textContent = off ? `डेमो समय +${Math.round(off / 3600000)} घंटे · demo time +${Math.round(off / 3600000)} h` : "अभी · now";
  if (mine && store.state.cases[mine] && !document.body.dataset.embed) { $("ribbon").hidden = false; $("ribbon").textContent = "आपने अभी जो केस भेजा, वह नीले घेरे में है · The case you just sent is outlined in blue"; }
  return fresh;
}

async function withPanel(fn) {
  if (busy) return;
  busy = true;
  unlock();
  $("panel").hidden = false;
  $("panel").scrollIntoView({ block: "nearest", behavior: "smooth" });
  try { const r = await fn(); if (r === "open" && fn.caseId) { stillOpen.set(fn.caseId, Date.now() + 30000); setTimeout(() => { if (!busy) render(); }, 30100); } } finally { busy = false; ui.tiles([]); ui.actions([]); $("panel").hidden = true; render(); }
}

render();
store.on((e) => {
  if (e.type === "record" && e.kind === "cases" && e.isNew && e.data.ashaId === ASHA_ID) {
    livePin = { id: e.data.id, until: Date.now() + PIN_MS };
    setTimeout(() => { if (!busy) render(); }, PIN_MS + 100);
    const fresh = render();
    if (fresh.length) { earcon("heard"); ui.toast(`नया ${e.data.level} केस: ${e.data.motherName}`, `New ${e.data.level} case: ${e.data.motherName}`); }
    return;
  }
  if (!busy) render();
});

$("btn-round").addEventListener("click", () => withPanel(runRound));

// V8 P1/P3: a sandbox ASHA can rehearse pairing a SECOND, fictional mother ("Meena"): same rules as real pairing, simulated, one sandbox only.
function practicePairing() {
  const row = el("div", "c-mothers__row"), info = el("span", "c-mothers__who", "मीना (काल्पनिक) · Meena (fictional) · अभ्यास · practice pairing, simulated");
  const status = el("span", "c-mothers__linked"); status.setAttribute("aria-live", "polite");
  const out = el("p", "c-mothers__code"); out.hidden = true; out.setAttribute("aria-live", "polite");
  const b = el("button", "c-btn c-btn--ghost"); b.type = "button"; b.id = "btn-pair-practice";
  b.append(el("span", "c-btn__hi", "📲 फ़ोन जोड़ने का अभ्यास"), el("span", "c-btn__en", "Practice: pair Meena's phone with a one-time code"));
  let timer = 0;
  const show = (st) => {
    if (st.state === "waiting") status.textContent = `⏳ फ़ोन का इंतज़ार · waiting for her phone (${Math.max(0, Math.round((st.expiresAt - Date.now()) / 60000))} min left)`;
    else if (st.state === "paired") status.textContent = "✓ जुड़ गई, सहमति: डेमो में नकली · paired; consent is SIMULATED here";
    else if (st.state === "expired") status.textContent = "⌛ कोड ख़त्म · code expired, make a new one";
    else status.textContent = "";
  };
  const poll = async () => { try { const r = await fetch("/api/pair/demo-status", { cache: "no-store" }); if (r.ok) { const st = await r.json(); show(st); if (st.state !== "waiting") { clearInterval(timer); timer = 0; } } } catch { /* offline: the next tick retries */ } };
  b.addEventListener("click", async () => {
    const c = await fetch("/api/pair/demo-code", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const j = await c.json().catch(() => ({}));
    out.hidden = false;
    out.replaceChildren(...(c.ok ? [el("b", "c-mothers__digits", j.code), el("span", null, ` · ${Math.round(j.expiresInSec / 60)} मिनट, एक बार · ${Math.round(j.expiresInSec / 60)} min, works once. मदर वाली खिड़की में यह कोड डालिए · Type it in the mother window.`)] : [el("span", null, j.message || "Could not make a code")]));
    if (c.ok) { poll(); if (!timer) timer = setInterval(poll, 2000); }
  });
  row.append(info, b, status, out);
  return row;
}

// ---- product mode: her mothers, and a one-time code to pair a mother's phone (V4 R-14). Enrolment itself is a tool for now (S1: wizard).
if (secure && me.role === "asha") {
  const box = el("section", "c-mothers"); box.id = "mothers";
  box.append(el("h2", "c-mothers__h", "आपकी माताएँ · Your mothers"));
  const list = el("div", "c-mothers__list"), note = el("p", "c-mothers__note", "नई माँ जोड़ना (नाम, महीना, सहमति) अभी इस ऐप में नहीं है। · Enrolling a new mother is not in this app yet.");
  if (sandbox) { box.append(list, practicePairing()); } else box.append(list, note);   // a sandbox has no enrolling or pairing: one line, no dead ends
  $("toolbar").after(box);
  const load = async () => {
    const r = await fetch("/api/mothers", { cache: "no-store" });
    if (!r.ok) return;
    const { mothers } = await r.json();
    list.replaceChildren(...(mothers.length ? mothers : []).map((m) => {
      const row = el("div", "c-mothers__row"), info = el("span", "c-mothers__who", `${m.firstName} · ${m.village}${m.months ? ` · ${m.months} महीने` : ""} · बोलकर: ${m.consent?.speech_processing ? "हाँ" : "नहीं (तस्वीर/लिखकर)"} · आपको दिखाना: ${m.consent?.share_asha ? "हाँ" : "नहीं"}`);   // what she agreed to
      if (sandbox) { row.append(info, el("span", "c-mothers__linked", "✓ इस डेमो से जुड़ी · Linked to this demo")); return row; }   // pairing is off in a sandbox: no dead-end button
      const b = el("button", "c-btn c-btn--ghost"); b.type = "button"; b.dataset.mother = m.id;
      b.append(el("span", "c-btn__hi", "📲 फ़ोन जोड़ें"), el("span", "c-btn__en", "Pair her phone: give a one-time code"));
      const out = el("p", "c-mothers__code"); out.hidden = true; out.setAttribute("aria-live", "polite");
      b.addEventListener("click", async () => {
        const c = await fetch("/api/pair/code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ motherId: m.id }) });
        const j = await c.json();
        out.hidden = false;
        out.replaceChildren(...(c.ok ? [el("b", "c-mothers__digits", j.code), el("span", null, ` · ${Math.round(j.expiresInSec / 60)} मिनट, एक बार · ${Math.round(j.expiresInSec / 60)} min, works once. माँ के फ़ोन पर अपना नाम दबाकर यह कोड डालिए · On her phone tap your name, then type this code.`)] : [el("span", null, j.message || "Could not make a code")]));
      });
      row.append(info, b, out);
      return row;
    }));
  };
  load();
}
$("btn-clock").addEventListener("click", async () => {
  unlock();
  const before = Object.keys(store.state.escalations).length;
  await store.skipClock(24);
  const fresh = Object.keys(store.state.escalations).length - before;
  render();
  if (fresh > 0) earcon("error");
  ui.toast(fresh > 0 ? `24 घंटे आगे — ${fresh} केस ANM को गए` : "24 घंटे आगे — कोई नया ANM केस नहीं", fresh > 0 ? `24 h later — ${fresh} cases went to the ANM` : "24 h later — no new ANM case");
  if (!busy) engine.say(fresh > 0 ? "A_CLOCK_DONE" : "A_CLOCK_NONE", { n: String(fresh) });
});
$("btn-reset").addEventListener("click", () => { $("reset-confirm").hidden = false; });
$("btn-reset-no").addEventListener("click", () => { $("reset-confirm").hidden = true; });
$("btn-reset-yes").addEventListener("click", async () => { $("reset-confirm").hidden = true; await store.resetDemo(); seen.clear(); Object.keys(store.state.cases).forEach((id) => seen.add(id)); render(); ui.toast("डेमो रीसेट हुआ", "Demo data reset"); });
