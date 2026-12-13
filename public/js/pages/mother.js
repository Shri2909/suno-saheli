// Suno Saheli — entry for `/` (the mother's 2 am screen). Boot order: config -> capabilities -> store -> ui -> flow.
import { loadConfig, prefs } from "../config.js";
import { caps, detect, activeBanners, BANNERS, voiceLine } from "../capabilities.js";
import { setSuppressListen } from "../voice/earcons.js";
import { store } from "../store.js";
import { ui } from "../ui.js";
import { createMother } from "../flows/mother.js";
import { engine } from "../flows/engine.js";
import { unlock } from "../voice/audio.js";
import { secureBoot, sessionLost } from "./secure.js";
import { mountTrailPane } from "./trailpane.js";

const cfg = await loadConfig();
const me = await secureBoot("mother", cfg);   // legacy: {legacy:true}; secure: her session, or the pairing screen (never returns)
if (cfg.mode === "secure") {
  // product mode: the mother is the person the ASHA enrolled, not the demo mother. A null month stays null (unknown = the careful path).
  cfg.demoMother = { name: me.mother?.firstName || me.name, village: me.mother?.village || "", months: me.mother?.months ?? null, ashaId: me.ashaId, ashaName: me.ashaName || "आशा दीदी", landmark: "", speechOk: me.mother?.consent?.speech_processing === true };
  cfg.me = me; cfg.justPaired = !!me.justPaired;
  store.owner = me.motherId;   // her outbox is hers alone (a re-paired phone never sends the previous mother's records)
  const foot = document.querySelector(".c-foot__en");
  if (foot) foot.textContent = "A first-check helper, not a diagnosis. Demo: the story and names are fictional · pictures are illustrations, not real users · her consent was recorded at enrolment (DRAFT wording, not legally reviewed) · 102 is simulated.";
}
ui.init();
await store.init("mother");
await detect();
setSuppressListen(caps.android);
// the ear: hear the last thing again (always visible in product mode); the status board reads itself aloud when tapped (flows/mother.js)
// R-94: text size for elders (three steps, remembered on this phone). Body text only; targets stay >= 56 px.
  { const sizes = [17, 20, 24], key = "suno.textsize"; let n = Number(prefs.get(key, 0)) || 0; const btn = document.getElementById("size-toggle");
    const apply = () => { document.body.style.fontSize = sizes[n] + "px"; if (btn) btn.dataset.size = String(n); };
    apply(); btn?.addEventListener("click", () => { n = (n + 1) % sizes.length; prefs.set(key, n); apply(); }); }
if (cfg.mode === "secure") {
  const ear = document.getElementById("btn-ear");
  if (ear) { ear.hidden = false; ear.addEventListener("click", () => { unlock(); engine.repeat(); }); }
}
const refreshBanners = () => {
  const list = activeBanners(), sm = store.summary();
  if (!sm.storageOk) list.push("storage_failed");        // the phone could not keep her report: say so
  if (sm.rejected) list.push("outbox_rejected");         // the server refused something: never hide it
  else if (sm.queued) list.push("outbox_pending");
  ui.banners(list, BANNERS);
};
refreshBanners();
ui.sync(store.online ? "ok" : "pending");
store.on((e) => {
  if (e.type === "offline" || e.type === "online") { caps.online = e.type === "online"; refreshBanners(); ui.sync(store.online ? "ok" : "pending"); }
  if (["local", "flushed", "rejected", "storage_failed", "storage_ok"].includes(e.type)) refreshBanners();
  if (e.type === "auth" && cfg.mode === "secure") sessionLost("mother", cfg);
  if (e.type === "reset") ui.toast("डेमो रीसेट हुआ", "Demo was reset");
});
document.getElementById("version").textContent = `v${cfg.version}`;
// W2: when this window is the mother popup opened by /demo, report COUNTS ONLY (voice-coverage snapshot: no words, no ids) so the presenter's scorecard can show them.
if (window.opener && window.opener !== window) {
  import("../voice-coverage.js").then((m) => setInterval(() => { try { window.opener.postMessage({ ssScore: m.snapshot() }, "*"); } catch { /* the opener is gone */ } }, 2000)).catch(() => {});
}

// Rekha didi's phone is the third tab (every screen width); it loads lazily at the first verdict.
document.body.dataset.pane = "1";
document.getElementById("asha-pane").hidden = false;
if (me?.sandbox) { document.body.dataset.trail = "1"; mountTrailPane(store); }   // demo sandbox: the pane shows where the alert went (the ASHA page cannot be embedded here)

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// ?full=1: the complete (expert) interface for Q&A; the default is the calm simple mode.
if (params.get("full") === "1") delete document.body.dataset.simple;
// ?calm=1 (the first page /welcome opens the app this way; remembered for this tab): the home screen shows only the picture, one line and the big mic circle.
// The role tabs, loop rail, status strip, tagline and 102 band come back as soon as a case starts (css/calm.css). Nothing is removed from the page, so every flow and test is unchanged.
try { if (params.get("calm") === "1") sessionStorage.setItem("suno.calm", "1"); if (sessionStorage.getItem("suno.calm") === "1" && params.get("full") !== "1") document.body.dataset.calm = "1"; } catch { /* storage blocked: the normal screen */ }

// A scenario always starts from a clean page: forget any half-finished session first.
const scn = params.get("scn") || (params.get("demo") === "1" ? "story" : null);
if (scn) prefs.del("suno.session.mother");

createMother(cfg).start();

// ---------- simple-mode controls ----------
// role tabs: the active one follows the conversation; tapping another only PEEKS (never changes the call)
for (const tab of document.querySelectorAll(".c-role")) tab.addEventListener("click", () => {
  const r = tab.dataset.role, b = document.body;
  if (r === "asha") { b.dataset.view = b.dataset.view === "asha" && b.dataset.role !== "asha" ? "" : "asha"; ui.paneNotify(null); return; }
  if (r === b.dataset.role) { delete b.dataset.view; return; }
  ui.toast(r === "ghar" ? "अभी घर वालों की बारी नहीं" : "अभी होने वाली माँ की बारी नहीं", `It's ${b.dataset.role === "ghar" ? "the family's" : b.dataset.role === "asha" ? "Rekha's" : "the pregnant woman's"} turn now`);
});
$("hdr-102")?.addEventListener("click", () => { unlock(); ui.emit({ kind: "button", value: "call102" }); });
$("btn-cantspeak")?.addEventListener("click", () => { document.body.dataset.typed = "1"; $("typed-input")?.focus(); });
// E6 phone path (DRAFT): no secure origin or no recogniser (a phone on http://<laptop-IP>, or a browser that cannot listen). One picture card, the typed box open,
// and the tiles stay. Dictation by the phone's own keyboard mic key enters the typed box as ordinary text; the app does not claim any dictation product.
if ((!caps.secure || !caps.stt) && !params.get("voice") && !params.get("stt")) {
  const card = document.createElement("div"); card.id = "phone-path"; card.className = "c-phonepath"; card.setAttribute("role", "status");
  const pic = document.createElement("span"); pic.className = "c-phonepath__pic"; pic.textContent = "🎤"; pic.setAttribute("aria-hidden", "true");
  const hi = document.createElement("b"); hi.textContent = "अपने कीबोर्ड का 🎤 दबाइए और बोलिए · Tap the mic key on your keyboard and speak";
  const en = document.createElement("span"); en.textContent = "Your words appear in the box below. Then tap Send. Or tap a picture.";
  card.append(pic, hi, en);
  $("banners")?.after(card);
  document.body.dataset.typed = "1";
  const ti = $("typed-input"); if (ti) { ti.setAttribute("enterkeyhint", "send"); ti.setAttribute("autocapitalize", "none"); }
}
const menu = $("menu"), menuBtn = $("btn-menu");
const closeMenu = () => { menu.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); };
menuBtn?.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; menuBtn.setAttribute("aria-expanded", String(!menu.hidden)); });
document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== menuBtn) closeMenu(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

// speech language, inside the menu (Hindi by default; English for judges)
const langRow = $("menu-lang");
const paintLang = () => {
  langRow.replaceChildren(...[["hi-IN", "हिंदी", "Hindi"], ["en-IN", "English", "for judges"]].map(([code, hi, en]) => {
    const b = ui.el("button", `c-btn ${ui.sttLang === code ? "c-btn--primary" : "c-btn--ghost"}`);
    b.type = "button";
    b.append(ui.el("span", "c-btn__hi", hi), ui.el("span", "c-btn__en", en));
    b.addEventListener("click", () => { ui.sttLang = code; ui.savePrefs(); paintLang(); ui.toast(code === "en-IN" ? "अब अंग्रेज़ी में बोलिए" : "अब हिंदी में बोलिए", code === "en-IN" ? "Now speak in English — Saheli still answers in Hindi" : "Now speak in Hindi"); });
    return b;
  }));
};
paintLang();

// privacy: delete everything this phone keeps (session, outbox, preferences)
let deleteArmed = 0;
$("btn-delete")?.addEventListener("click", () => {
  // a report that has not reached the server would be lost for good: say so, and require a second tap within 8 seconds
  if (store.summary().queued > 0 && Date.now() - deleteArmed > 8000) {
    deleteArmed = Date.now();
    ui.toast("एक बात अभी भेजी नहीं गई — मिटाने पर वह खो जाएगी। फिर दबाइए।", "A report has NOT been sent yet and will be lost. Tap again to delete.");
    return;
  }
  prefs.clearAll("suno.");   // memory and storage both: nothing of hers is left on this phone
  try { sessionStorage.clear(); } catch { /* storage blocked */ }
  ui.toast("इस फ़ोन से मिटा दिया", "Deleted from this phone");
  setTimeout(() => location.assign("/?app=1"), 900);
});

// V8 S2: the Sound check card (from the gear), and the pre-warm of the demo recordings after the FIRST unlock (a tap): fetch only, nothing plays
import("../flows/soundcheck.js").then((m) => m.wireSoundCheck()).catch(() => {});
window.addEventListener("ss-unlocked", () => { setTimeout(() => import("../voice/prewarm.js").then((m) => m.prewarm()).catch(() => {}), 400); }, { once: true });
// scenarios: reload to a clean page, then one tap starts it (browsers need a tap before sound)
for (const b of document.querySelectorAll(".c-scn")) b.addEventListener("click", () => location.assign(`/?scn=${b.dataset.scn}`));

// ---------- the intro card (once per session; ?app=1 skips it) ----------
const intro = $("intro");
const runScn = async (name) => { unlock(); (await import("../flows/demo.js")).runScenario(name); };
let seenIntro = false;
try { seenIntro = sessionStorage.getItem("suno.intro") === "1"; } catch { /* blocked */ }
const showIntro = cfg.mode !== "secure" && document.body.dataset.simple === "1" && !params.get("app") && (scn || !seenIntro);
$("intro-try-sub").textContent = voiceLine();   // B1: one truthful line for THIS device, never a fixed "Chrome or Edge" claim
if (showIntro) {
  if (scn && scn !== "story") {
    // a scenario from the menu: one clear start button
    intro.querySelector(".c-intro__h").textContent = ({ red: "🩸 \"Bleeding from below\" → RED in one turn", hinglish: "🗣 Hinglish: \"mujhe bleeding ho rahi hai\"", magahi: "🗣 Magahi: \"maatha dukhaat ba\" (my head aches)", unclear: "🔊 Unclear speech never means safe", green: "🙂 GREEN only after 8 clear \"no\"s and an open last question" })[scn] || "Scenario";
    for (const el of intro.querySelectorAll(".c-intro__fact, .c-intro__p, #btn-intro-try")) el.hidden = true;
    $("btn-intro-story").querySelector(".c-btn__hi").textContent = "▶ Start";
    $("btn-intro-story").querySelector(".c-btn__en").textContent = "sound on · runs through the real app";
  }
  intro.hidden = false;
  $("btn-intro-story").focus();
}
const closeIntro = () => { intro.hidden = true; try { sessionStorage.setItem("suno.intro", "1"); } catch { /* blocked */ } };
$("btn-intro-story")?.addEventListener("click", () => { closeIntro(); runScn(scn || "story"); });
// V8 W1: the optional "hear Sunita" hook: the Round 2 role-play recording with karaoke captions, labelled role-play and simulated (never a user)
$("btn-intro-hear")?.addEventListener("click", async () => { unlock(); (await import("../voice/recordings.js")).playWithCaptions("ROLE_SUNITA", $("intro-hear-cap")); });
$("btn-intro-try")?.addEventListener("click", () => { closeIntro(); unlock(); $("orb")?.focus(); ui.toast("गोला दबाइए और बोलिए", "Tap the big circle and speak"); });
// old "Watch the story" button (full mode)
$("btn-demo")?.addEventListener("click", () => runScn("story"));
