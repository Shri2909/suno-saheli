// Suno Saheli — DOM helpers + one input bus (orb, tiles, keypad digits, typed text, chips, buttons).
// CSP: no inline styles or handlers; elements are built with createElement + textContent; state lives in classes/data-*.
import { SIGN_BY_CODE } from "./shared/lexicon.js";
import { parse } from "./shared/nlu.js";
import { prefs } from "./config.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const ORB_LABEL = {
  idle: ["दबाइए और बोलिए", "Tap and speak"],
  listening: ["अब बोलिए", "Your turn — speak now"],
  speaking: ["सहेली बोल रही है", "Saheli is speaking · tap to interrupt"],
  thinking: ["समझ रही हूँ…", "Understanding…"],
};
/** Which person each screen belongs to (role tabs). "handover" keeps whoever holds the phone. */
const ROLE_OF = { boot: "maa", home: "maa", listening: "maa", group: "maa", verdict: "maa", resume: "maa", barrier: "maa", family: "ghar", sent: "asha" };
const ROLE_NAME = { maa: ["होने वाली माँ", "the pregnant woman"], ghar: ["घर वाले", "the family"], asha: ["रेखा दीदी", "the ASHA"] };
/** What we are waiting for, per screen (shown, never spoken). */
const WAIT_FOR = {
  home: ["होने वाली माँ: गोला दबाकर अपनी तकलीफ़ बोलें", "the pregnant woman: tap the circle and say what's wrong"],
  listening: ["होने वाली माँ की बात", "the pregnant woman's words"],
  group: ["होने वाली माँ: हाँ / नहीं", "the pregnant woman: yes / no"],
  verdict: ["घर वालों को बुलाना (या 'एम्बुलेंस')", "calling the family over (or 'ambulance')"],
  family: ["घर वालों का जवाब: हाँ / नहीं", "the family's answer: yes / no"],
  barrier: ["होने वाली माँ: क्या रोक रहा है?", "the pregnant woman: what's stopping you?"],
  handover: ["102 को फ़ोन (डेमो)", "the 102 call (demo)"],
  sent: ["रेखा दीदी: क्या वह अस्पताल पहुँची?", "Rekha didi: did she reach care?"],
};
/** The 5 steps of every case: where we are, and what comes next (shown, never spoken). */
const STEP_OF = {
  home: [1, "तकलीफ़ बताना", "say what's wrong", "नतीजा", "the result"],
  listening: [1, "तकलीफ़ बताना", "say what's wrong", "नतीजा", "the result"],
  group: [1, "तकलीफ़ बताना", "a few yes/no questions", "नतीजा", "the result"],
  verdict: [2, "नतीजा", "the result", "घर वालों का फ़ैसला", "the family decides"],
  resume: [2, "नतीजा", "the result", "घर वालों का फ़ैसला", "the family decides"],
  family: [3, "घर वालों का फ़ैसला", "the family decides", "102 और अस्पताल", "102 and hospital"],
  barrier: [4, "क्या रोक रहा है", "what's stopping her", "आशा दीदी तक", "to the ASHA"],
  handover: [4, "102 को फ़ोन (डेमो)", "the 102 call (demo)", "आशा दीदी तक", "to the ASHA"],
  sent: [5, "आशा दीदी तक", "the ASHA follows up", "", ""],
};
let lastRole = "maa", paintedKey = "";
let waiters = [];
let screenAt = 0;
/** Ignore a tap/key that lands within 400 ms of a screen change (a double-press must not answer the next question). */
const GUARD_MS = 400;
/** A button press nobody was waiting for (e.g. tapped while a line was being explained) is held briefly for the
 *  next waiter on the SAME screen — so a tap is never silently lost. */
let pending = null;
const PENDING_MS = 8000; // long enough to outlast one spoken line; cleared on any screen change
let tilesAt = 0;
function emit(evt) {
  // a tap within 400 ms of a new screen OR a new question's answers is ignored (a double-press never answers the next one)
  if ((evt.kind === "key" || evt.kind === "tile") && Date.now() - Math.max(screenAt, tilesAt) < GUARD_MS) return;
  const keep = [];
  let taken = false;
  for (const w of waiters) { if (w.kinds.includes(evt.kind)) { w.resolve(evt); taken = true; } else keep.push(w); }
  waiters = keep;
  // a tap nobody was waiting for (Saheli still speaking) is held for the next waiter on the same question
  if (!taken && ["button", "tile", "key"].includes(evt.kind)) pending = { evt, at: Date.now(), screen: document.body.dataset.screen };
}

/** The one label every 102 action carries (V4 R-60). It never changes: no call is placed in this build. */
export const DEMO_102 = "102 — DEMO ONLY — NO CALL IS PLACED";

export const ui = {
  el, $,
  captions: prefs.get("suno.prefs", { captions: "en" }).captions ?? "en",
  /** Speech-input language (D00 X-34): Hindi by default; English for judges who don't speak Hindi. */
  sttLang: prefs.get("suno.prefs", {}).sttLang === "en-IN" ? "en-IN" : "hi-IN",
  savePrefs() { prefs.set("suno.prefs", { captions: this.captions, sttLang: this.sttLang }); },

  init() {
    // UX4: in the product build the mother's page starts with English captions OFF (they live behind the gear) unless someone chose otherwise on this phone
    if (document.body.dataset.product === "1" && document.body.dataset.page === "mother" && prefs.get("suno.prefs", null)?.captions === undefined) this.captions = "off";
    document.body.dataset.captions = this.captions;
    this.speaker(document.body.dataset.page === "asha" ? "saheli" : "mother");
    $("orb")?.addEventListener("click", () => emit({ kind: "orb" }));
    $("typed")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("typed-input").value.trim();
      if (v) { $("typed-input").value = ""; emit({ kind: "typed", value: v }); }
    });
    const paintLang = () => { const b = $("lang-toggle"); if (!b) return; const en = this.sttLang === "en-IN"; b.textContent = en ? "🎤 EN" : "🎤 हिं"; b.setAttribute("aria-pressed", String(en)); b.title = en ? "Speech language: English (tap for Hindi)" : "Speech language: Hindi (tap for English)"; };
    paintLang();
    $("lang-toggle")?.addEventListener("click", () => {
      this.sttLang = this.sttLang === "en-IN" ? "hi-IN" : "en-IN";
      this.savePrefs(); paintLang();
      this.toast(this.sttLang === "en-IN" ? "अब अंग्रेज़ी में बोलिए" : "अब हिंदी में बोलिए", this.sttLang === "en-IN" ? "Now speak in English" : "Now speak in Hindi");
    });
    const paintCaps = () => { document.body.dataset.captions = this.captions; $("captions-toggle")?.setAttribute("aria-pressed", String(this.captions === "en")); $("menu-captions")?.setAttribute("aria-pressed", String(this.captions === "en")); };
    paintCaps();
    for (const id of ["captions-toggle", "menu-captions"]) $(id)?.addEventListener("click", () => { this.captions = this.captions === "en" ? "off" : "en"; this.savePrefs(); paintCaps(); });
    document.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) emit({ kind: "key", value: e.key });
      else if (e.key === " " && document.body.dataset.screen === "home") { e.preventDefault(); emit({ kind: "orb" }); }
      else if (e.key === "Escape") emit({ kind: "button", value: "stop" });
    });
  },

  /** Wait for the next input of the given kinds. Returns {promise, cancel}. */
  input(kinds = ["orb", "tile", "key", "typed", "chip", "button"]) {
    let w;
    if (pending && kinds.includes(pending.evt.kind) && Date.now() - pending.at < PENDING_MS && pending.screen === document.body.dataset.screen) {
      const evt = pending.evt; pending = null;
      return { promise: Promise.resolve(evt), cancel: () => {} };
    }
    const promise = new Promise((resolve) => { w = { kinds, resolve }; waiters.push(w); });
    return { promise, cancel: () => { waiters = waiters.filter((x) => x !== w); w.resolve({ kind: "cancelled" }); } };
  },
  emit,
  /** A NEW question starts: an old held tap must never answer it, and taps in its first 400 ms are ignored. */
  newQuestion() { tilesAt = Date.now(); if (pending && pending.evt.kind !== "button") pending = null; },

  screen(name) {
    if (document.body.dataset.screen !== name) { screenAt = Date.now(); pending = null; try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch { /* ignore */ } }
    document.body.dataset.screen = name; this.paintRole();
  },

  /**
   * Role tabs + the "who → whom / waiting for" strip, derived in ONE place from what the app is already doing
   * (screen, speaker, orb). The flow files never set it, so it can't drift from the real conversation.
   */
  paintRole() {
    const b = document.body, scr = b.dataset.screen || "home";
    const role = ROLE_OF[scr] || (scr === "handover" ? lastRole : "maa");
    if (role !== lastRole && role !== b.dataset.role) delete b.dataset.view; // an automatic handoff ends any peek
    lastRole = role;
    b.dataset.role = role;
    const orb = $("orb")?.dataset.state || "idle";
    const [rh, re] = ROLE_NAME[role];
    let now;
    if (b.dataset.ashaVoice === "1") now = ["🔊 अभी बात: रेखा दीदी (रिकॉर्डिंग) → घर वाले", "Now: Rekha didi's recorded voice → the family"];
    else if (orb === "speaking" && scr === "sent") now = ["🔊 अभी बात: सहेली → होने वाली माँ (बात पहुँच गई)", "Now: Saheli → the pregnant woman (her report is saved)"];
    else if (orb === "speaking") now = [`🔊 अभी बात: सहेली → ${rh}`, `Now: Saheli → ${re}`];
    else if (orb === "listening") now = [`🎤 अब बोल रहे हैं: ${rh} → सहेली`, `Now: ${re} → Saheli (mic open)`];
    else if (scr === "sent") now = ["📲 केस रेखा दीदी के फ़ोन पर", "The case is on Rekha didi's phone"];
    else now = [`🌸 सहेली सुन रही है · ${rh}`, `Saheli is with ${re}`];
    const calm = scr === "verdict" && b.dataset.level && b.dataset.level !== "RED"; // YELLOW / GREEN: no family step
    const wait = calm ? ["सुनिए, फिर 'आगे' (या 102)", "listen, then 'Continue' (or 102)"] : (WAIT_FOR[scr] || WAIT_FOR.home);
    let [stepN, stepHi, stepEn, nextHi, nextEn] = STEP_OF[scr] || STEP_OF.home;
    if (calm) [nextHi, nextEn] = ["आशा दीदी तक", "to the ASHA"];
    const key = [role, scr, orb, b.dataset.ashaVoice, b.dataset.level].join("|");
    if (key === paintedKey) return;
    paintedKey = key;
    const rail = $("loop-rail");
    if (rail) {
      const NODES = [["🤰", "बताना", "she speaks"], ["🌸", "नतीजा", "Saheli decides"], ["👵", "घर वाले", "family decides"], ["🚑", "102", "the call"], ["👩🏽", "आशा दीदी", "ASHA follows up"]];
      rail.replaceChildren(...NODES.map(([ic, hi, en], i) => {
        const n = el("li", `c-loop__n ${i + 1 < stepN ? "is-done" : i + 1 === stepN ? "is-now" : ""}`);
        n.append(el("span", "c-loop__ic", i + 1 < stepN ? "✓" : ic), el("span", "c-loop__hi", hi), el("span", "c-loop__en", en));
        return n;
      }));
    }
    const st = $("status-step");
    if (st) st.replaceChildren(el("b", null, `स्टेप ${stepN}/5 · ${stepHi}`), el("span", "c-status__en", `Step ${stepN} of 5 · ${stepEn}`), el("span", "c-status__next", nextHi ? `अगला → ${nextHi} · next: ${nextEn}` : "✓ पूरा · done"));
    const n = $("status-now"), w = $("status-wait");
    if (n) { n.replaceChildren(el("b", null, now[0]), el("span", "c-status__en", now[1])); n.hidden = !(orb === "speaking" || orb === "listening" || b.dataset.ashaVoice === "1"); }
    if (w) w.replaceChildren(el("b", null, `⏳ इंतज़ार: ${wait[0]}`), el("span", "c-status__en", `Waiting for ${wait[1]}`));
  },
  level(lvl) { if (lvl) document.body.dataset.level = lvl; else delete document.body.dataset.level; },
  orb(state) {
    const o = $("orb"); if (!o) return;
    o.dataset.state = state;
    queueMicrotask(() => this.paintRole());
    o.setAttribute("aria-busy", String(state === "thinking"));
    const [hi, en] = ORB_LABEL[state] || ORB_LABEL.idle;
    const l = o.querySelector(".c-orb__label"), e = o.querySelector(".c-orb__en");
    if (l) l.textContent = hi;
    if (e) e.textContent = en;
  },
  /** Live mic level 0..1 drives the orb's ring (CSSOM custom property; allowed under our CSP). */
  meter(v) { const o = $("orb"); if (o) o.style.setProperty("--lvl", (Math.round(v * 20) / 20).toFixed(2)); },

  /** Show a spoken line (always on screen, whatever the voice tier). */
  line({ hi = "", ro = "", en = "" } = {}) {
    $("line-hi").textContent = hi;
    delete $("line-hi").dataset.k;
    const lh = $("line-hi"); lh.classList.remove("is-new"); void lh.offsetWidth; lh.classList.add("is-new");
    $("line-ro").textContent = ro;
    $("line-en").textContent = en;
  },

  /** Word-by-word highlight of the current Hindi line, driven by clip progress 0..1 (Rekha's voice). */
  karaoke(p) {
    const h = $("line-hi"); if (!h) return;
    if (!h.dataset.k) {
      const parts = h.textContent.split(/(\s+)/);
      h.replaceChildren(...parts.map((w) => (/^\s+$/.test(w) ? document.createTextNode(w) : el("span", "w", w))));
      h.dataset.k = "1";
    }
    const ws = h.querySelectorAll(".w");
    const n = Math.ceil(p * ws.length);
    ws.forEach((w, i) => w.classList.toggle("is-on", i < n));
  },

  /** One small status line under the verdict ("RED in 3.8 s · 1 turn") or the sent receipt. */
  meta(text) { const m = $("verdict-meta"); if (!m) return; m.textContent = text || ""; m.hidden = !text; },

  /** Live ASHA pane (desktop): tell it which case is ours, and ping it so the eye goes there. */
  paneOn() { return document.body.dataset.pane === "1" && globalThis.matchMedia?.("(min-width: 1100px)").matches; },
  paneNotify(caseId) {
    if (document.body.dataset.trail === "1") {   // demo sandbox, mother window: the pane is the live alert trail, not an iframe (see pages/trailpane.js)
      document.dispatchEvent(new CustomEvent("suno:pane", { detail: { caseId } }));
      const tp = $("asha-pane"); if (tp) { tp.classList.remove("is-ping"); void tp.offsetWidth; tp.classList.add("is-ping"); }
      return;
    }
    const f = $("asha-frame");
    if (f && f.getAttribute("src") === "about:blank") f.src = caseId ? `/asha?embed=1&c=${encodeURIComponent(caseId)}` : "/asha?embed=1"; // Rekha's phone loads at the first verdict (or a peek)
    try { $("asha-frame")?.contentWindow?.postMessage({ type: "suno:mine", caseId }, location.origin); } catch { /* pane not ready */ }
    const p = $("asha-pane"); if (!p) return;
    p.classList.remove("is-ping"); void p.offsetWidth; p.classList.add("is-ping");
  },

  /** "क्यों? · Why": her words with the matched danger words highlighted, the rule in plain words, and the time. */
  why({ words = "", spans = [], reasons = [], signs = [], level, turns, ms } = {}) {
    const box = $("why"); if (!box) return;
    if (!level) { box.hidden = true; return; }
    box.hidden = false; box.open = false;
    const w = $("why-words"); w.replaceChildren();
    if (words) {
      let at = 0;
      for (const sp of [...spans].sort((a, b) => a.start - b.start)) {
        if (sp.start < at) continue;
        w.append(document.createTextNode(words.slice(at, sp.start)), el("mark", null, words.slice(sp.start, sp.end)));
        at = sp.end;
      }
      w.append(document.createTextNode(words.slice(at)));
    } else w.textContent = "— (tapped, not spoken)";
    const sign = (c) => SIGN_BY_CODE[c]?.en || c;
    const RULE = {
      C1_preeclampsia: "Severe headache with blurred vision, swelling, belly pain or fits → a pre-eclampsia warning (MCP card) → RED",
      C2_two_yellow: "Two different warning signs together → RED",
      C3_fever_leaking: "Fever with leaking water → infection risk → RED",
      C4_severe_anaemia: "Severe weakness with breathlessness → severe anaemia → RED",
      C6_bleed_pain: "Bleeding with belly pain → RED",
      G2_fetal_movement_unknown: "Baby moving less, month unknown → RED",
      G3_leaking_preterm: "Water leaking before the 9th month → RED",
      G4_leaking_term: "Water leaking in the 9th month → go now (RED)",
      G5_pains_preterm: "Labour pains before the 9th month → RED",
      G6_pains_term: "Labour pains in the 9th month → go now (RED)",
      G7_bleeding_early: "Bleeding in the first 3 months → RED",
      GROUP_YES: "She said yes to the danger question (bleeding, severe headache, fits, baby not moving) → RED",
      UNSURE: "Not sure or unclear → never 'safe' → at least YELLOW",
      UNCLEAR_TWICE: "Couldn't understand her twice → YELLOW, never GREEN",
      SCREEN_CLEAR: "A clear 'no' to all 8 checklist questions and 'nothing else' → GREEN (not a guarantee)",
    };
    const items = reasons.map((r) => RULE[r]).filter(Boolean);
    for (const c of signs) if (!items.some((t) => t.toLowerCase().includes(sign(c).toLowerCase()))) items.push(`${SIGN_BY_CODE[c]?.hi || c} · ${sign(c)} → on the MCP card's ${level === "RED" ? "danger" : "warning"} list`);
    $("why-rules").replaceChildren(...(items.length ? items : ["Checklist rules from the MCP card"]).map((t) => el("li", null, t)));
    $("why-meta").textContent = [turns && `${turns} ${turns === 1 ? "turn" : "turns"}`, ms >= 500 && `${(ms / 1000).toFixed(1)} s from tap to verdict`, "deterministic rules · no AI model · clinician review pending"].filter(Boolean).join("  ·  ");
  },

  /** One English caption line for the story (a judge who doesn't read Hindi always knows what is happening). */
  caption(html) {
    const c = $("caption"); if (!c) return;
    if (!html) { c.hidden = true; return; }
    c.replaceChildren(); // trusted, fixed strings only: **bold** markup, no HTML injection
    c.append(el("span", "c-caption__who", "📖 कहानी · Story  "));
    for (const [i, part] of html.split("**").entries()) c.append(i % 2 ? el("b", null, part) : document.createTextNode(part.replace(/\*/g, "")));
    c.hidden = false;
  },

  /** The result card: all three colours with their meaning, the current one lit, why, and what happens next. */
  result({ level, words = "", signs = [] } = {}) {
    const box = $("result"); if (!box) return;
    if (!level) { box.hidden = true; return; }
    box.hidden = false;
    box.dataset.level = level;
    const names = signs.map((c) => SIGN_BY_CODE[c]?.hi).filter(Boolean).join(", ");
    const namesEn = signs.map((c) => SIGN_BY_CODE[c]?.en).filter(Boolean).join(", ");
    $("result-why").replaceChildren(el("b", null, "क्यों · Why: "), document.createTextNode(words ? `“${words.split(" · ")[0]}”` : "आपके जवाब · your answers"), names ? el("span", "c-result__signs", ` → ${names} · ${namesEn}`) : document.createTextNode(""));
    const NEXT = {
      RED: ["अब: घर वालों को बुलाकर अभी अस्पताल भेजना (102 मुफ़्त)", "Next: call the family, go to hospital now (102 is free)"],
      YELLOW: ["अब: आज ही जाँच; रेखा दीदी आज मिलेंगी", "Next: a check-up today; Rekha didi visits today"],
      GREEN: ["अब: कुछ भी बदले, तो फिर गोला दबाइए (पक्का नहीं)", "Next: press again if anything changes (not a guarantee)"],
    }[level];
    $("result-next").replaceChildren(el("b", null, NEXT[0]), el("span", "c-status__en", NEXT[1]));
  },

  /** "मैंने सुना: …" — what Saheli heard, always on screen under the conversation (read-back, 0 ms). */
  heard(text) {
    const t = $("transcript"); if (!t || !text) return;
    // her danger words light up red as Saheli understood them
    let spans = [];
    try { spans = parse(text).spans || []; } catch { /* plain text */ }
    t.replaceChildren(document.createTextNode("मैंने सुना · I heard: “"));
    let at = 0;
    for (const sp of [...spans].sort((a, b) => a.start - b.start)) {
      if (sp.start < at) continue;
      t.append(document.createTextNode(text.slice(at, sp.start)), el("mark", "c-danger", text.slice(sp.start, sp.end)));
      at = sp.end;
    }
    t.append(document.createTextNode(`${text.slice(at)}”`));
    t.classList.add("is-final"); t.hidden = false;
  },

  transcript(text, final = false) { const t = $("transcript"); if (!t) return; t.textContent = text || ""; t.classList.toggle("is-final", final); t.hidden = !text; },

  /** "मिला · Mila" chips: what was understood (denied signs struck through). */
  mila(signs = [], denied = []) {
    const box = $("mila");
    box.replaceChildren();
    if (!signs.length && !denied.length) { box.hidden = true; return; }
    box.hidden = false;
    box.append(el("span", "c-mila__label", "मिला · Understood"));
    for (const c of signs) { const s = SIGN_BY_CODE[c]; box.append(el("span", "c-chip c-chip--sign", `${s?.icon ? iconFor(s.icon) + " " : ""}${s?.hi || c} · ${s?.en || c}`)); }
    for (const c of denied) { const s = SIGN_BY_CODE[c]; box.append(el("span", "c-chip c-chip--denied", `✕ ${s?.hi || c} नहीं · no ${s?.en || c}`)); }
  },

  /** Picture tiles. items: [{value, hi, en, icon, key}] — tap or press `key`. */
  tiles(items = []) {
    const box = $("tiles");
    box.replaceChildren();
    box.hidden = !items.length;
    if (items.length && document.body.dataset.simple === "1") box.append(el("p", "c-tiles__how", "🎤 बोलिए, या 👇 जवाब दबाइए · Speak, or tap an answer"));
    for (const it of items) {
      const b = el("button", `c-tile${it.tone ? " c-tile--" + it.tone : ""}`);
      b.type = "button";
      b.dataset.value = it.value;
      if (it.icon) b.append(el("span", "c-tile__icon", it.icon));
      b.append(el("span", "c-tile__hi", it.hi));
      b.append(el("span", "c-tile__en", it.en));
      if (it.key) b.append(el("span", "c-tile__key", it.key));
      b.addEventListener("click", () => { b.classList.add("is-picked"); emit({ kind: "tile", value: it.value }); });
      box.append(b);
    }
    // S1: the answers are brought into view and the focus goes to the GROUP, never to the first tile (that is "yes": a stray Enter must not answer)
    if (items.length) {
      try {
        box.tabIndex = -1;
        box.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
        const a = document.activeElement;
        if (!a || a === document.body || !(a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement)) box.focus({ preventScroll: true });
      } catch { /* focus is a help, never a dependency */ }
    }
  },

  /** S1: a pulsing ring on one action button ("tap this next"). Redrawing the actions clears it; call again after ui.actions(). */
  pulse(id, on = true) { const b = $(`btn-${id}`); if (b) b.classList.toggle("is-pulse", !!on); return !!b; },

  /** Action buttons. items: [{id, hi, en, tone:"primary"|"red"|"ghost"|"family", big}] */
  /**
   * The action buttons. An item with `more: true` goes under ONE collapsed "more" control (a <details>), so the urgent screens
   * show at most two actions (playbook 2.1.20). The buttons keep their ids and click handlers, so a collapsed action is still
   * one tap away; the open/closed state survives a redraw on the same screen.
   */
  actions(items = []) {
    const box = $("actions");
    const prev = box.querySelector("details.c-more");
    const keepOpen = !!prev?.open && prev.dataset.screen === document.body.dataset.screen;
    box.replaceChildren();
    const make = (it) => {
      const b = el("button", `c-btn c-btn--${it.tone || "ghost"}${it.big ? " c-btn--big" : ""}`);
      b.type = "button";
      b.id = `btn-${it.id}`;
      b.append(el("span", "c-btn__hi", it.hi));
      if (it.en) b.append(el("span", "c-btn__en", it.en));
      if (it.id === "call102") b.append(el("span", "c-demo102", DEMO_102));   // visible wherever a 102 action appears
      b.addEventListener("click", () => emit({ kind: "button", value: it.id }));
      return b;
    };
    const more = items.filter((it) => it.more);
    for (const it of items) if (!it.more) box.append(make(it));
    if (more.length) {
      const d = el("details", "c-more");
      d.dataset.screen = document.body.dataset.screen || "";
      d.open = keepOpen;
      const sum = el("summary", "c-more__sum");
      sum.append(el("span", "c-btn__hi", "⋯ और विकल्प"), el("span", "c-btn__en", "More"));
      d.append(sum, ...more.map(make));
      box.append(d);
    }
  },

  /** "Try saying" chips (judges without Hindi can tap them: they go through the same pipeline as speech). */
  chips(list = []) {
    const box = $("chips");
    box.replaceChildren();
    box.hidden = !list.length;
    if (!list.length) return;
    box.append(el("span", "c-chips__label", document.body.dataset.simple === "1" ? "ऐसे बोलकर देखिए · Say this (or tap it)" : "बोलकर देखिए · Try saying"));
    for (const c of list) {
      const b = el("button", "c-chip c-chip--try");
      b.type = "button";
      b.append(el("span", "c-chip__hi", c.hi));
      if (c.en) b.append(el("span", "c-chip__en", c.en));
      b.addEventListener("click", () => emit({ kind: "chip", value: c.hi }));
      box.append(b);
    }
  },

  banners(list = [], texts = {}) {
    const box = $("banners");
    box.replaceChildren();
    for (const id of list) {
      const t = texts[id];
      if (!t) continue;
      const d = el("div", `c-banner c-banner--${["offline", "mic_denied", "outbox_rejected", "storage_failed"].includes(id) ? "error" : "warn"}`);
      d.setAttribute("role", "status");
      d.append(el("span", "c-banner__hi", t.hi), el("span", "c-banner__en", t.en));
      box.append(d);
    }
  },

  speaker(who, ashaName = null) {
    const map = { saheli: ["सहेली बोल रही है", "Saheli is speaking"], mother: ["आप बोलिए", "Your turn to speak"], family: ["घर वालों के लिए", "For the family"], asha_voice: ashaName ? [`${ashaName} की आवाज़ (रिकॉर्डिंग)`, `${ashaName}'s recorded message`] : ["रेखा दीदी की आवाज़", "Rekha didi's own voice"], listening: ["सुन रही हूँ…", "Listening…"] };
    const [hi, en] = map[who] || map.saheli;
    if (who !== "listening") this.speakerNow = who;
    queueMicrotask(() => this.paintRole());
    const chip = $("speaker-chip");
    if (!chip) return;
    chip.dataset.who = who;
    chip.replaceChildren(el("span", "c-speaker__hi", hi), el("span", "c-speaker__en", en));
  },

  /**
   * The mother's status board (V4 R-17 / R-63). Each stage is {on, hi, en}. A stage is lit ONLY for what really happened:
   * "stored" = the server accepted the case; "seen" = her ASHA's app showed it; "acknowledged" = she pressed she has seen it.
   * Nothing here claims a phone call, SMS or push reached anyone: none exists in this build.
   */
  statusBoard(stages = null) {
    const ol = $("status-board"); if (!ol) return;
    ol.hidden = !stages;
    if (!stages) { ol.replaceChildren(); return; }
    ol.replaceChildren(...stages.map((s) => {
      const li = el("li", `c-sb__step${s.on ? " is-on" : ""}${s.warn ? " is-warn" : ""}`);
      li.dataset.stage = s.id;
      if (s.id === "arrived" && !s.on) { li.classList.add("is-tap"); li.tabIndex = 0; }   // the one line she may tap herself (her word, never a closure); no role=button: RED keeps at most two real actions (redscreen)
      li.append(el("span", "c-sb__mark", s.warn ? "⚠" : s.on ? "✓" : "○"), el("span", "c-sb__hi", s.hi), el("span", "c-sb__en", s.en));
      return li;
    }));
  },

  engine(label) { const e = $("engine-chip"); if (e) e.textContent = label; },
  sync(state) { const s = $("sync-dot"); if (s) { s.dataset.state = state; s.title = state === "ok" ? "Synced" : "Offline — will send later"; } },

  toast(hi, en) {
    const t = el("div", "c-toast");
    t.setAttribute("role", "status");
    t.append(el("span", "c-toast__hi", hi), el("span", "c-toast__en", en || ""));
    document.body.append(t);
    setTimeout(() => t.classList.add("is-out"), 2600);
    setTimeout(() => t.remove(), 3200);
  },

  /** C1: a short "noted, Undo" bar (8 s). onUndo runs if she taps Undo; close() removes it. Fixed bilingual strings only. */
  undoBar(hi, en, onUndo, ms = 8000) {
    document.querySelector(".c-undo")?.remove();
    const d = el("div", "c-toast c-undo");
    d.setAttribute("role", "status");
    const b = el("button", "c-btn c-btn--ghost c-undo__btn");
    b.type = "button"; b.id = "btn-undo";
    b.append(el("span", "c-btn__hi", "वापस"), el("span", "c-btn__en", "Undo"));
    let t = null;
    const close = () => { clearTimeout(t); d.remove(); };
    b.addEventListener("click", () => { close(); onUndo?.(); });
    d.append(el("span", "c-toast__hi", hi), el("span", "c-toast__en", en || ""), b);
    document.body.append(d);
    t = setTimeout(close, ms);
    return { close };
  },

  /** Progress bar for a playing clip (0..1). */
  progress(p) { this.paintRole(); const bar = $("clip-progress"); if (!bar) return; bar.hidden = p == null; if (p != null) bar.value = p; },
};

const ICONS = { "i-blood": "🩸", "i-head": "🤕", "i-fits": "⚡", "i-fever": "🌡️", "i-belly": "🤰", "i-water": "💧", "i-baby": "👶", "i-swelling": "🫳", "i-breath": "😮‍💨", "i-vomit": "🤢", "i-weak": "😵", "i-worry": "😟", "i-rupee": "💰", "i-vehicle": "🚗", "i-family": "👪", "i-house": "🏠", "i-fear": "😨" };
export const iconFor = (id) => ICONS[id] || "•";
