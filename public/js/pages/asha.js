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
import { buildSlip } from "../shared/slip.js";
import { secureBoot, sessionLost } from "./secure.js";
import { SIGN_BY_CODE } from "../shared/lexicon.js";
import { unlock } from "../voice/audio.js";
import { earcon } from "../voice/earcons.js";
import { say as ttsSay } from "../voice/tts.js";

const cfg = await loadConfig();
const me = await secureBoot("asha", cfg);   // legacy: {legacy:true}; secure: her session, or the login screen (never returns)
const secure = cfg.mode === "secure";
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
if (secure) {
  const a = (cfg.ashas || []).find((x) => x.id === me.ashaId);
  const nm = document.querySelector(".c-who__name"), sb = document.querySelector(".c-who__sub");
  if (nm) nm.textContent = me.role === "admin" ? "प्रशासक · Admin" : `${me.name} · आशा`;
  if (sb) sb.textContent = me.role === "admin" ? "सभी केस · all cases (demo controls on)" : `आशा · ${a?.village || ""}`;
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

function card(c, now) {
  const status = caseStatus(store.state, c, now);
  const d = el("article", "c-card");
  d.dataset.case = c.id; d.dataset.level = c.level; d.dataset.status = status;
  if (c.id === mine) d.classList.add("is-mine");
  const title = el("div", "c-card__title");
  title.append(el("span", null, c.motherName || "—"), el("span", "c-card__level", LEVEL[c.level] || c.level));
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
  if (secure && c.level === "RED" && !hasAction(store.state, c.id, "asha_ack")) {
    const ackBtn = el("button", "c-btn c-btn--primary"); ackBtn.type = "button"; ackBtn.dataset.act = "ack";
    ackBtn.append(el("span", "c-btn__hi", "👁 देख लिया"), el("span", "c-btn__en", "I have seen this case"));
    ackBtn.addEventListener("click", () => store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: c.id, at: store.now(), type: "asha_ack", by: ASHA_ID } }]));
    acts.append(ackBtn);
  }
  if (status !== "reached" && status !== "info") {
    const close = el("button", "c-btn c-btn--primary"); close.type = "button"; close.dataset.act = "close";
    close.append(el("span", "c-btn__hi", "✔ पहुँची? बताइए"), el("span", "c-btn__en", "Did she reach care? Close only at a facility"));
    acts.append(close);
  }
  d.append(main, acts);
  if (c.herWords) d.append(el("p", "c-card__words", `“${c.herWords}”`));
  const badges = el("div", "c-card__badges");
  const f = lastFollowup(store.state, c.id);
  if (status === "reached" && f) badges.append(el("span", "c-badge c-badge--ok", `✅ पहुँच गई · Reached — ${(FACILITY[f.facility] || [f.facility])[0]}`));
  for (const e of escalationsFor(store.state, c.id)) { const [hi, en] = ESC_TEXT[e.reason] || [e.reason, e.reason]; badges.append(el("span", "c-badge c-badge--esc", `⬆ ANM को भेजा · ${hi} · ${en}`)); }
  // what the mother and the family reported themselves (never a closure: only the read-back close above closes a case)
  const acts2 = actionsFor(store.state, c.id), has2 = (t) => acts2.some((a) => a.type === t);
  const note = (t) => badges.append(el("span", "c-badge c-badge--bar", t));
  if (has2("mother_departed") && !has2("mother_arrived")) note("माँ निकल चुकी हैं (माँ ने बताया) · Mother says she has left");
  if (has2("mother_arrived") && status !== "reached") note("माँ ने बताया: अस्पताल पहुँचीं (पुष्टि बाकी) · Mother says she arrived (not yet confirmed)");
  if (has2("family_nobody")) note("घर पर कोई नहीं (माँ ने बताया) · No one at home");
  if (has2("family_conditional") && !has2("family_yes")) note("घर वालों ने शर्त के साथ हाँ कहा · Family said yes with a condition");
  if (has2("family_step_failed")) note("घर वालों को सुनाने में तकनीकी दिक्कत · The family step had a technical problem");
  for (const b of barriersFor(store.state, c.id)) { const [hi, en] = BARRIER[b.type] || [b.type, b.type]; badges.append(el("span", "c-badge c-badge--bar", `रुकावट · ${hi} · ${en}`)); }
  if (badges.childElementCount) d.append(badges);
  play.addEventListener("click", () => { unlock(); ttsSay({ hi: c.herWords || "कोई बात रिकॉर्ड नहीं", ro: "", en: "her words" }); });
  d.querySelector('[data-act="close"]')?.addEventListener("click", () => withPanel(() => closeCase(c)));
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

function render() {
  const now = store.now();
  const sorted = riskSort(store.state, Object.values(store.state.cases).filter((c) => !ASHA_ID || c.ashaId === ASHA_ID), now);
  markSeen(sorted);
  // the case that just arrived from this demo is pinned on top, so a judge sees it land
  const cases = mine ? [...sorted.filter((c) => c.id === mine), ...sorted.filter((c) => c.id !== mine)] : sorted;
  const box = $("cards");
  const fresh = [];
  box.replaceChildren(...cases.map((c) => { const d = card(c, now); if (!seen.has(c.id)) { d.classList.add("is-new"); fresh.push(c); seen.add(c.id); } return d; }));
  const stats = barrierStats({ ...store.state, barriers: Object.fromEntries(Object.entries(store.state.barriers).filter(([, b]) => store.state.cases[b.caseId]?.ashaId === ASHA_ID)) });
  const open = cases.filter((c) => !["reached", "info"].includes(caseStatus(store.state, c, now))).length;
  const esc = cases.filter((c) => escalationsFor(store.state, c.id).length && caseStatus(store.state, c, now) !== "reached").length;
  const openRed = cases.filter((c) => c.level === "RED" && !["reached", "info"].includes(caseStatus(store.state, c, now))).length;
  const closed = cases.filter((c) => caseStatus(store.state, c, now) === "reached").length;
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
  try { await fn(); } finally { busy = false; ui.tiles([]); ui.actions([]); $("panel").hidden = true; render(); }
}

render();
store.on((e) => {
  if (e.type === "record" && e.kind === "cases" && e.isNew && e.data.ashaId === ASHA_ID) {
    const fresh = render();
    if (fresh.length) { earcon("heard"); ui.toast(`नया ${e.data.level} केस: ${e.data.motherName}`, `New ${e.data.level} case: ${e.data.motherName}`); }
    return;
  }
  if (!busy) render();
});

$("btn-round").addEventListener("click", () => withPanel(runRound));

// ---- product mode: her mothers, and a one-time code to pair a mother's phone (V4 R-14). Enrolment itself is a tool for now (S1: wizard).
if (secure && me.role === "asha") {
  const box = el("section", "c-mothers"); box.id = "mothers";
  box.append(el("h2", "c-mothers__h", "आपकी माताएँ · Your mothers"));
  const list = el("div", "c-mothers__list"), note = el("p", "c-mothers__note", "नई माँ जोड़ना (नाम, महीना, सहमति) अभी इस ऐप में नहीं है। · Enrolling a new mother is not in this app yet.");
  box.append(list, note); $("toolbar").after(box);
  const load = async () => {
    const r = await fetch("/api/mothers", { cache: "no-store" });
    if (!r.ok) return;
    const { mothers } = await r.json();
    list.replaceChildren(...(mothers.length ? mothers : []).map((m) => {
      const row = el("div", "c-mothers__row"), info = el("span", "c-mothers__who", `${m.firstName} · ${m.village}${m.months ? ` · ${m.months} महीने` : ""} · बोलकर: ${m.consent?.speech_processing ? "हाँ" : "नहीं (तस्वीर/लिखकर)"} · आपको दिखाना: ${m.consent?.share_asha ? "हाँ" : "नहीं"}`);   // what she agreed to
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
