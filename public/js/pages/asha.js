// Suno Saheli — entry for `/asha` (Rekha didi). A1 today view: risk-sorted cards, live arrivals over SSE,
// ANM escalation badges, ⏩ +24h demo clock, inline-confirmed reset, the spoken round, and voice/keypad close.
import { loadConfig } from "../config.js";
import { detect, activeBanners, BANNERS } from "../capabilities.js";
import { store } from "../store.js";
import { ui } from "../ui.js";
import { engine } from "../flows/engine.js";
import { closeCase, runRound, ASHA_ID, FACILITY, BARRIER } from "../flows/round.js";
import { riskSort, caseStatus, escalationsFor, barriersFor, lastFollowup, barrierStats, incentiveFor } from "../shared/caselogic.js";
import { SIGN_BY_CODE } from "../shared/lexicon.js";
import { unlock } from "../voice/audio.js";
import { earcon } from "../voice/earcons.js";
import { say as ttsSay } from "../voice/tts.js";

const cfg = await loadConfig();
ui.init();
await store.init("asha");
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
  for (const b of barriersFor(store.state, c.id)) { const [hi, en] = BARRIER[b.type] || [b.type, b.type]; badges.append(el("span", "c-badge c-badge--bar", `रुकावट · ${hi} · ${en}`)); }
  if (badges.childElementCount) d.append(badges);
  play.addEventListener("click", () => { unlock(); ttsSay({ hi: c.herWords || "कोई बात रिकॉर्ड नहीं", ro: "", en: "her words" }); });
  d.querySelector('[data-act="close"]')?.addEventListener("click", () => withPanel(() => closeCase(c)));
  return d;
}

function render() {
  const now = store.now();
  const sorted = riskSort(store.state, Object.values(store.state.cases).filter((c) => c.ashaId === ASHA_ID), now);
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
