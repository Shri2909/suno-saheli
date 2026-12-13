// Suno Saheli — mother screen `/` state machine M1–M8 (D09 §3.1, D03).
// One narrow loop: speak -> verdict (RED in <=3 turns) -> simulated 102 -> "Do Awaazein" family step -> barrier -> sent.
// Invariants: no transition lowers a level; GREEN only via SCREEN_CLEAR (triage.js); the case is written exactly once.
import { engine } from "./engine.js";
import { runFamily } from "./family.js";
import { parseAlternatives } from "../shared/nlu.js";
import { prompt, fill } from "../voice/prompts.js";
import { evaluate, isRedNow } from "../shared/triage.js";
import { SCREENING } from "../shared/lexicon.js";
import { newId } from "../shared/ids.js";
import { earcon } from "../voice/earcons.js";
import { unlock, context } from "../voice/audio.js";
import { ensureMic } from "../voice/stt.js";
import { caps } from "../capabilities.js";
import { match } from "../shared/intents.js";
import { parse } from "../shared/nlu.js";
import { store } from "../store.js";
import { ui, iconFor } from "../ui.js";
import { C, prefs } from "../config.js";
import { boardStages, boardSpeech } from "./status.js";
import { playHuman } from "../voice/human.js";
import { needsReadback, resolveReadback } from "../shared/readback.js";
import { shouldRun as onboardingDue, runOnboarding } from "./onboarding.js";
import { pairDue, runPairPractice } from "./pairpractice.js";
import { viewFor as prealertView, MOTHER_LINE } from "../shared/prealert.js";

const LEGACY_SESSION_KEY = "suno.session.mother";
/** Words that mean "nothing is wrong / just asking": a clear answer, never treated as unclear speech. */
const FINE = ["सब ठीक", "ठीक हूँ", "ठीक हूं", "बस पूछ", "कुछ नहीं हो", "कोई तकलीफ़ नहीं", "कोई तकलीफ नहीं", "चेकअप", "sab theek", "sab thik", "theek hoon", "bas pooch", "bas puch", "checkup", "check up", "koi takleef nahi", "all fine", "i am fine", "i'm fine", "just asking", "nothing wrong"];
const SLOT = { bleeding: "S_BLEEDING", headache: "S_HEADACHE", blurred_vision: "S_BLURRED", fits: "S_FITS", leaking: "S_LEAKING", reduced_movement: "S_MOVE", labour_pain: "S_LABOUR" };

/** The sign fragment spoken in M_RED / M_102_SAY / F_DANGER. */
export function signSlot(signs, reasons = []) {
  const s = new Set(signs);
  if (s.has("headache") && s.has("blurred_vision")) return "S_HEAD_BLUR";
  if (s.has("headache") && s.has("swelling")) return "S_HEAD_SWELL";
  if (s.has("headache") && s.has("abdominal_pain")) return "S_HEAD_BELLY";
  if (reasons.includes("C2_two_yellow")) return "S_TWO_SIGNS";
  for (const c of signs) if (SLOT[c]) return SLOT[c];
  return "S_GENERIC";
}

const CHIPS = [
  { hi: "नीचे से ख़ून आ रहा है", en: "bleeding from below" },
  { hi: "सिर में बहुत दर्द और धुंधला दिख रहा है", en: "bad headache, blurry vision" },
  { hi: "पैरों में थोड़ी सूजन है", en: "a little swelling in the feet" },
  { hi: "सब ठीक है, बस पूछना था", en: "all fine, just asking" },
];
const GROUP_TILES = [
  { value: "bleeding", intent: "SIGN", slot: "bleeding", hi: "ख़ून", en: "Bleeding", icon: iconFor("i-blood"), key: "" },
  { value: "headache", intent: "SIGN", slot: "headache", hi: "तेज़ सिर दर्द", en: "Severe headache", icon: iconFor("i-head") },
  { value: "fits", intent: "SIGN", slot: "fits", hi: "झटके", en: "Fits", icon: iconFor("i-fits") },
  { value: "reduced_movement", intent: "SIGN", slot: "reduced_movement", hi: "बच्चा न हिलना", en: "Baby not moving", icon: iconFor("i-baby") },
  { value: "yes", intent: "YES", hi: "हाँ, कुछ है", en: "Yes, something", icon: "⚠️", key: "1" },
  { value: "no", intent: "NO", hi: "इनमें से कुछ नहीं", en: "None of these", icon: "🙂", key: "2" },
  { value: "unsure", intent: "UNSURE", hi: "पता नहीं", en: "Not sure", icon: "🤷", key: "3" },
];
const YN_TILES = [
  { value: "yes", intent: "YES", hi: "हाँ", en: "Yes", icon: "✅", key: "1", tone: "go" },
  { value: "no", intent: "NO", hi: "नहीं", en: "No", icon: "❌", key: "2" },
  { value: "unsure", intent: "UNSURE", hi: "पता नहीं", en: "Not sure", icon: "🤷", key: "3" },
];
const BARRIER_TILES = [
  { value: "money", intent: "BARRIER", slot: "money", hi: "पैसे नहीं", en: "No money", icon: iconFor("i-rupee"), key: "1" },
  { value: "transport", intent: "BARRIER", slot: "transport", hi: "गाड़ी नहीं", en: "No vehicle", icon: iconFor("i-vehicle"), key: "2" },
  { value: "family_refused", intent: "BARRIER", slot: "family_refused", hi: "घर वाले मना कर रहे", en: "Family says no", icon: iconFor("i-family"), key: "3" },
  { value: "no_one_home", intent: "BARRIER", slot: "no_one_home", hi: "घर पर कोई नहीं", en: "No one at home", icon: iconFor("i-house"), key: "4" },
  { value: "fear", intent: "BARRIER", slot: "fear", hi: "डर लग रहा है", en: "Afraid", icon: iconFor("i-fear"), key: "5" },
];
// replies promise nothing and name nobody ("Rekha didi will talk to you" was a promise of contact and the wrong name for any other ASHA)
const BAR_REPLY = { money: "M_BAR_MONEY_SAFE", transport: "M_BAR_TRANSPORT_SAFE", family_refused: "M_BAR_FAMILY_SAFE", no_one_home: "M_BAR_NOONE_SAFE", fear: "M_BAR_FEAR_SAFE" };   // UX2: M_BAR_FEAR ("102 comes at night too") is no longer played

/**
 * Speak while ALREADY listening for taps (barge-in by tap): a button press during speech cancels the speech and wins.
 * After the speech ends, keep waiting (optionally with a timeout -> {kind:"timeout"}).
 */
async function speakThenWait(sayFn, kinds = ["button"], timeoutMs = null) {
  const w = ui.input(kinds);
  const spoken = sayFn().then(() => ({ kind: "spoken" }));
  let ev = await Promise.race([w.promise, spoken]);
  if (ev.kind !== "spoken") { engine.stop(); return ev; }
  if (timeoutMs == null) return w.promise;
  ev = await Promise.race([w.promise, new Promise((r) => setTimeout(() => r({ kind: "timeout" }), timeoutMs))]);
  if (ev.kind === "timeout") w.cancel();
  return ev;
}

const MONTHS = ["", "पहला|pehla|first", "दूसरा|doosra|second", "तीसरा|teesra|third", "चौथा|chautha|fourth", "पाँचवाँ|paanchvaan|fifth", "छठा|chhatha|sixth", "सातवाँ|saatvaan|seventh", "आठवाँ|aathvaan|eighth", "नौवाँ|nauvaan|ninth"];
/** {hi, ro, en} ordinal for the gestational month (slot for the 102 handover). */
export function monthWord(m) {
  const [hi, ro, en] = (MONTHS[m] || "||").split("|");
  return hi ? { hi, ro, en } : { hi: "", ro: "", en: "" };
}

/** C2: what a short spoken phrase means on a "Continue" screen. Frozen grammars are called only through match(). "102 / ambulance" calls the (simulated) 102 card; a bare "haan" does NOT. */
const AMBULANCE_ONLY = /(ambulance|ambulence|embulance|102|ek sau do|एम्बुलेंस|एंबुलेंस|१०२|एक सौ दो)/i;
export function voiceChoice(text) {
  const t = String(text || "");
  if (!t.trim()) return null;
  if (match("G_ROUND", t).intent === "NEXT") return "next";
  if (match("G_RED", t).intent === "REPEAT") return "repeat";
  const r = match("G_RED", t).intent;
  if (r === "AMBULANCE" && AMBULANCE_ONLY.test(t)) return "call102";
  if (r === "FAMILY") return "family";
  if (r === "CANT") return "cant";
  return null;
}

export function createMother(cfg) {
  const mom = cfg?.demoMother || { name: "Sunita Devi", village: "Bakraur", landmark: "शिव मंदिर के पास", months: C.DEFAULT_MONTHS, ashaId: "asha_rekha" };
  const secure = cfg?.mode === "secure";      // product mode: identity and consent come from enrolment, not from the demo
  let statusOff = null;
  let greeted = false;
  // one saved session per paired mother (a second mother on the same phone never resumes the first one's case)
  const SESSION_KEY = secure && cfg.me?.motherId ? `${LEGACY_SESSION_KEY}.${cfg.me.motherId}` : LEGACY_SESSION_KEY;
  let session = prefs.get(SESSION_KEY, null) || fresh();
  let input = blankInput();
  let t0 = 0, turns = 0;
  let cueOn = false;   // S1: true while a "tap this" caption is up
  // C1 (VC1): her spoken "yes, we have set out / reached" is held for up to 8 s with an Undo, then written as the SAME action the buttons write
  // (mother_departed / mother_arrived: her own word, NEVER a closure). A page that is closing flushes it at once.
  let pendingTrip = null;
  const commitTrip = () => {
    if (!pendingTrip) return Promise.resolve();
    const t = pendingTrip; pendingTrip = null; clearTimeout(t.timer); t.bar?.close();
    return session.caseId ? store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: session.caseId, at: store.now(), type: t.type, by: "mother", via: "voice" } }]) : Promise.resolve();
  };
  globalThis.addEventListener?.("pagehide", () => { commitTrip(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) commitTrip(); });
  const stageTrip = (type, onUndo) => {
    commitTrip();
    const undoMs = globalThis.__ssUndoMs ?? 8000;
    const t = { type, timer: setTimeout(() => commitTrip(), undoMs), bar: null };
    t.bar = ui.undoBar(type === "mother_departed" ? "लिख लिया: आप निकल पड़े" : "लिख लिया: आप पहुँच गए", type === "mother_departed" ? "Noted: you are on your way" : "Noted: you have arrived", () => { if (pendingTrip === t) { pendingTrip = null; clearTimeout(t.timer); onUndo?.(); } }, undoMs);
    pendingTrip = t;
  };

  function fresh() { return { state: "home", sub: null, caseId: null, turn: 0, retries: 0, refusals: 0, level: null, enteredAt: Date.now(), signs: [], reasons: [] }; }
  function blankInput() { return { signs: [], denied: [], unsure: [], hedged: false, severe: [], months: mom.months === null ? null : (mom.months ?? C.DEFAULT_MONTHS), group: null, groupSign: null, screen: {}, confirm: null, unclearTwice: false }; }
  const save = () => prefs.set(SESSION_KEY, session);
  const go = (state, sub = null) => {
    session.state = state; session.sub = sub; session.enteredAt = Date.now(); save(); ui.screen(state);
    ui.transcript(""); // "मैंने सुना" lives for one moment, never across screens
    if (state !== "verdict" && state !== "sent") ui.meta("");
    if (state !== "verdict") { ui.why({}); ui.result({}); }
    if (state !== "sent") delete document.body.dataset.refused;
    delete document.body.dataset.ring;   // V2: the coaching ring belongs to one question
    if (cueOn) { cueOn = false; ui.caption(null); }   // S1: a cue caption lives on one screen only
    if (state !== "sent" && state !== "home") { statusOff?.(); statusOff = null; ui.statusBoard(null); }
    delete document.body.dataset.answer;
  };
  const caseRow = () => store.state.cases[session.caseId];

  // a woman who cannot read must be able to HEAR where her report stands: tap the board and it speaks the facts (pure: status.js boardSpeech)
  const boardTap = (ev) => {
    const li = document.querySelectorAll("#status-board .c-sb__step"); if (!li.length) return;
    const recent = session.caseId ? store.state.cases[session.caseId] : Object.values(store.state.cases).filter((c) => c.motherId === cfg.me?.motherId).sort((x, y) => y.createdAt - x.createdAt)[0];
    if (!recent) return;
    unlock();
    // the line that says "tap here when you reach the hospital" must DO that (her own word: an action, never a closure); every other line reads the board aloud
    const tapLine = ev.target?.closest?.("#status-board .c-sb__step.is-tap");
    if (tapLine) {
      if (!Object.values(store.state.actions).some((a) => a.caseId === recent.id && a.type === "mother_arrived")) {
        store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: recent.id, at: store.now(), type: "mother_arrived", by: "mother" } }]);
        ui.toast("आपने बताया कि आप पहुँच गए। आशा दीदी की पुष्टि बाकी है।", "You said you arrived. Your ASHA still has to confirm.");
      }
      return;
    }
    engine.say(boardSpeech(boardStages({ caseId: recent.id, state: store.state, outbox: store.outbox(), ashaName: mom.ashaName || "आशा दीदी" }).stages, mom.ashaName || "आशा दीदी"), {}, { speaker: "saheli" });
  };
  document.getElementById("status-board")?.addEventListener("click", boardTap);
  document.getElementById("status-board")?.addEventListener("keydown", (ev) => { if ((ev.key === "Enter" || ev.key === " ") && ev.target?.closest?.(".is-tap")) { ev.preventDefault(); boardTap(ev); } });
  /** After a reload (or a new conversation) the board of her most recent report (last 24 h) stays visible on the home screen. */
  function showLastReport() {
    statusOff?.(); statusOff = null; ui.statusBoard(null);
    if (!secure || !cfg.me?.motherId) return;
    const recent = Object.values(store.state.cases).filter((c) => c.motherId === cfg.me.motherId && store.now() - (c.createdAt || 0) < 24 * 3600 * 1000).sort((x, y) => y.createdAt - x.createdAt)[0];
    if (!recent) return;
    const ashaName = mom.ashaName || "रेखा दीदी";
    // H-A safe default (SIMULATED chain): if nobody on her side acted within the DRAFT time, SHE is told to call 102 herself. Only a line on the board; no new button.
    const draw = () => { if (document.body.dataset.screen === "home") { const stages = boardStages({ caseId: recent.id, state: store.state, outbox: store.outbox(), ashaName }).stages; if (!new URLSearchParams(location.search).has("prealert") && prealertView(recent, store.now(), store.state)?.motherNotice) stages.push({ id: "call102", warn: true, hi: MOTHER_LINE.hi, en: MOTHER_LINE.en }); ui.statusBoard(stages); ui.meta("आपकी पिछली बात का हाल · where your last report stands"); } };
    draw();
    const off = store.on(draw), iv = setInterval(draw, 20000);   // the clock moves without a store event
    statusOff = () => { off(); clearInterval(iv); };
  }

  // ------------------------------------------------------------- M1 home
  async function home() {
    session = fresh(); input = blankInput(); t0 = 0; turns = 0; save();
    go("home");
    ui.level(null); ui.mila([]); ui.tiles([]); ui.transcript(""); ui.progress(null);
    // V8 P1: ?pairpractice=1 (sandbox only): the big-digit practice pairing comes first, then the onboarding below (pairing -> greeting -> sound check -> language -> consent -> how-to -> practice)
    if (pairDue(cfg)) { const r = await runPairPractice(cfg); if (r === "paired") cfg.onboard = true; go("home"); ui.level(null); ui.mila([]); ui.tiles([]); ui.transcript(""); ui.progress(null); }
    // P2: a new mother's first run (or a half-finished one, or ?onboard=1): spoken onboarding, skippable, resumable. Writes nothing to the server.
    if (onboardingDue(cfg)) { await runOnboarding(cfg); document.body.dataset.onboarded = "1"; go("home"); ui.level(null); ui.mila([]); ui.tiles([]); ui.transcript(""); ui.progress(null); }
    ui.chips(CHIPS);
    ui.actions([{ id: "call102", hi: "📞 102 — मुफ़्त एम्बुलेंस", en: "Free ambulance", tone: "red" }]);
    ui.line(engineLine("M_HOME_PROMPT"));
    ui.orb("idle");
    ui.speaker("mother");
    showLastReport();
    if (secure && cfg.justPaired && !greeted && !document.body.dataset.onboarded) {
      greeted = true; document.body.dataset.greeted = "1";
      // her ASHA's recorded greeting if there is one (REC2, role-play, labelled); otherwise Saheli says it. Not awaited: a tap is never held up.
      playHuman("REC2").then((r) => { if (!r.ok) engine.say("X_GREET_PAIRED", {}, { speaker: "saheli" }); });
    }
    while (true) {
      const ev = await ui.input(["orb", "chip", "typed", "button"]).promise;
      unlock();
      if (!t0) t0 = Date.now();
      if (ev.kind === "button" && ev.value === "call102") { await handover(); return; }
      if (ev.kind === "orb" && engine.voiceOff === "declined") { ui.toast("बोलना बंद है — तस्वीर दबाइए", "Speech is off: tap a picture"); continue; }   // she said no to speech processing
      if (ev.kind === "orb") {
        // First tap: explain in her own language WHY the browser is about to ask, then ask (playbook P0, F2).
        // Asked before the conversation starts, so the dialog never races the recogniser.
        if (caps.micPerm !== "granted" && engine.voiceOn()) await engine.say("X_MIC_ASK");
        const mic = await ensureMic(context());
        caps.micPerm = mic === "granted" ? "granted" : caps.micPerm;
        if (mic === "denied" || mic === "unsupported") {
          const said = engine.disableVoice(mic === "denied" ? "mic_denied" : "unsupported");   // NOT awaited: a phrase she types while the explanation is spoken must not be dropped (campaign D01/D02); voiceOff is set before the first await
          ui.chips(CHIPS);
          said.then(() => { if (document.body.dataset.screen === "home") ui.line(engineLine("M_HOME_PROMPT")); }).catch(() => {});   // the explanation stays on screen until it has been said; then the usual prompt, only if she is still on the home screen
          continue; // chips, the typed box and 102 keep working
        }
        return listening(null, { fresh: true });
      }
      if (ev.kind === "chip" || ev.kind === "typed") { engine.noteInput("mother_speaks", ev.kind); return listening({ via: ev.kind, text: ev.value, alternatives: [{ transcript: ev.value, confidence: 1 }] }); }
    }
  }
  const engineLine = (id) => fill(prompt(id));

  // ------------------------------------------------------------- M2 listening (free speech)
  async function listening(preset, { fresh = false } = {}) {
    go("listening");
    ui.chips([]);
    ui.actions([{ id: "call102", hi: "📞 102", en: "Free ambulance", tone: "red" }]);
    let fails = 0;
    let res = preset;
    while (true) {
      if (!res) {
        // first tap: ONE line asks and teaches the cue ("…क्या हो रहा है? टन के बाद बोलिए"); a re-ask is the short prompt
        if (fresh && document.body.dataset.simple === "1") {
          // the teaching line is said once per page load; a second tap on the mic (she is ready) cuts it short and opens the mic at once
          if (document.body.dataset.askedOnce !== "1") {
            document.body.dataset.askedOnce = "1";
            const tap = ui.input(["orb"]);
            const first = await Promise.race([tap.promise, engine.say("M_HOME_ASK", {}, { speaker: "saheli" }).then(() => null)]);
            if (first) engine.stop(); else tap.cancel();
          }
        }
        else if (!fresh) await engine.say("M_HOME_PROMPT", {}, { speaker: "saheli" });
        fresh = false;
        ui.chips(CHIPS);
        res = await engine.turn({ kinds: ["chip", "typed", "button", "tile", "key"] });
      }
      if (res.via === "button" && res.value === "call102") return handover();
      if (res.via === "button" && res.value === "stop") return home();
      if ((res.via === "typed" || res.via === "chip") && res.text) ui.heard(res.text); // L07: typed words are shown back so she sees they were received
      const alts = res.alternatives?.length ? res.alternatives : res.text ? [{ transcript: res.text, confidence: res.confidence ?? 1 }] : [];
      const p = alts.length ? parseAlternatives(alts, { months: input.months }) : null;
      if (p?.command === "STOP") return home();
      // READ-BACK of life-critical words (R-76): ask back when the recogniser was unsure, the sign came from a later alternative, or the word is a known
      // confusion ("saas" for "saans"). Yes keeps it; no never deletes a danger word (it becomes "unsure", YELLOW at least); silence keeps it.
      const rb = p && needsReadback({ via: res.via, confidence: res.confidence, alternatives: alts, parsed: p, confMin: C.CONF_MIN });
      if (rb) {
        const slotId = rb.kind === "confusion" ? null : signSlot(rb.signs, []);
        const a = await engine.ask(rb.kind === "confusion" ? "M_READBACK_CONFUSION" : "M_READBACK_LIFE", "G_YN", { slots: slotId ? { sign: slotId } : {}, tiles: YN_TILES, timeoutMs: 6000, allowStop: false, reask: [] });
        const done = resolveReadback(p, rb, a.intent === "YES" || a.intent === "NO" || a.intent === "UNSURE" ? a.intent : null);
        p.signs = done.signs; p.unsure = done.unsure; p.hedged = done.hedged;
        document.body.dataset.readback = rb.kind;
      }
      if (p && (p.signs.length || p.unsure.length || p.hedged)) {
        turns++;
        Object.assign(input, { signs: p.signs, denied: p.negated, unsure: p.unsure, hedged: p.hedged, severe: p.severe });
        session.herWords = alts[0]?.transcript || "";
        ui.mila(p.signs, p.negated);
        ui.chips([]);
        // a short "I heard you" beat: her words + what was understood stay on screen before the colour changes
        ui.orb("thinking"); await new Promise((r) => setTimeout(r, 900));
        if (isRedNow(p.signs, input.months, p.severe)) return verdict();
        return group();
      }
      // A clear "nothing is wrong" ("सब ठीक है", "बस पूछना था", "khoon nahi aa raha") is an ANSWER, not noise:
      // go straight to the danger question and the 8 checks. GREEN still needs every check to be a clear "no".
      const said = (alts[0]?.transcript || "").toLowerCase();
      if (p && (p.negated.length || FINE.some((w) => said.includes(w)))) {
        turns++;
        Object.assign(input, { denied: p.negated });
        session.herWords = alts[0]?.transcript || "";
        ui.mila([], p.negated);
        ui.chips([]);
        return group();
      }
      fails++;
      turns++;
      if (fails >= C.MAX_RETRIES) { input.unclearTwice = true; earcon("error"); return group(true); }
      await engine.say(engine.repairLine(res, "M_INTAKE_REASK1").id);   // V2: the line fits what went wrong (quiet, loud, noise, wrong language, ...), not one generic re-ask
      res = await engine.turn({ kinds: ["chip", "typed", "button", "tile", "key"] });
    }
  }

  // ------------------------------------------------------------- M3 group (danger question, then screening)
  async function group(tilesFirst = false) {
    go("group", "danger");
    ui.chips([]);
    ui.actions([{ id: "call102", hi: "📞 102", en: "Free ambulance", tone: "red" }]);
    const g = await engine.ask("M_Q_GROUP", "G_GROUP", { tiles: document.body.dataset.simple === "1" ? GROUP_TILES.filter((t) => t.value !== "yes") : GROUP_TILES, reask: ["M_Q_GROUP_REASK1"], showTilesAtStart: tilesFirst });
    turns++;
    if (g.intent === "BUTTON" && g.slot === "call102") return handover();
    if (g.intent === "STOP") return home();
    if (g.intent === "SIGN") { input.group = "YES"; input.groupSign = g.slot; return verdict(); }
    if (g.intent === "YES") { input.group = "YES"; return verdict(); }
    if (g.intent === "UNSURE" || !g.intent) { input.group = "UNSURE"; return verdict(); }
    input.group = "NO";
    if (input.signs.length) return verdict(); // a YELLOW sign + no hidden RED
    return screen();
  }

  async function screen() {
    go("group", "screen");
    await engine.say("M_SCREEN_INTRO");
    for (const q of SCREENING) {
      if (q.onlyIf && !q.onlyIf(input.months)) continue;
      session.sub = q.id; save();
      const a = await engine.ask(q.prompt, "G_YN", { tiles: YN_TILES, reask: [`${q.prompt}_R1`, "M_YN_TAP"] });
      if (a.intent === "BUTTON" && a.slot === "call102") return handover();
      if (a.intent === "STOP") return home();
      const ans = a.intent === "YES" ? "YES" : a.intent === "NO" ? "NO" : "UNSURE";
      input.screen[q.id] = ans;
      if (ans !== "NO") return verdict();
    }
    session.sub = "confirm"; save();
    input.confirm = await greenCheck();
    return verdict();
  }

  /**
   * The last check before GREEN is OPEN, never a leading "no trouble, right?": "any other trouble? tell me".
   * Only a clear "nothing" gives GREEN. Any new sign is triaged; anything else (words we don't know, silence,
   * "yes, something") stays YELLOW. Returns the confirm value triage expects: "YES" (= nothing else) | "UNSURE".
   */
  async function greenCheck() {
    const NOTHING = ["कुछ नहीं", "कोई नहीं", "नहीं", "कोई तकलीफ़ नहीं", "सब ठीक", "सब ठीक है", "kuch nahi", "koi nahi", "nahi", "nahin", "sab theek", "sab theek hai", "nothing", "no", "none", "all fine"];
    const isNothing = (txt) => { const n = parse(txt); if (n.signs.length || n.unsure.length) return false; return match("G_YN", txt).intent === "NO" || NOTHING.some((w) => txt.trim().toLowerCase() === w); };
    const tiles = [
      { value: "nothing", intent: "NOTHING", hi: "कुछ नहीं", en: "Nothing else", icon: "🙂", key: "2" },
      { value: "something", intent: "SOMETHING", hi: "हाँ, कुछ है", en: "Yes, something", icon: "⚠️", key: "1" },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      ui.newQuestion();
      ui.tiles(tiles);
      const id = attempt === 0 ? "M_GREEN_CONFIRM" : "M_GREEN_MORE";
      // answers count from the first word of the question (a tap while Saheli speaks is never lost)
      const early = ui.input(["tile", "key", "typed", "chip", "button"]);
      const first = await Promise.race([early.promise, engine.say(id).then(() => null)]);
      if (first) engine.stop(); else early.cancel();
      const r = first ? { via: first.kind, value: first.value, text: first.kind === "typed" || first.kind === "chip" ? first.value : undefined } : await engine.turn({ kinds: ["tile", "key", "typed", "chip", "button"] });
      ui.tiles([]);
      if (r.via === "button" && r.value === "call102") { await handover(); return "UNSURE"; }
      if (r.via === "tile" || r.via === "key") {
        const v = r.via === "key" ? ({ 1: "something", 2: "nothing" })[r.value] : r.value;
        if (v === "nothing") return "YES";
        if (v === "something") continue; // ask her to say what it is
        continue;
      }
      const txt = r.text || "";
      if (!txt) return "UNSURE"; // silence never means safe
      const p = parseAlternatives(r.alternatives?.length ? r.alternatives : [{ transcript: txt, confidence: r.confidence ?? 1 }], { months: input.months });
      if (p.signs.length || p.unsure.length) {
        input.signs = [...new Set([...input.signs, ...p.signs])];
        input.unsure = [...new Set([...input.unsure, ...p.unsure])];
        input.severe = [...new Set([...input.severe, ...p.severe])];
        session.herWords = [session.herWords, txt].filter(Boolean).join(" · ");
        ui.mila(input.signs, input.denied);
        return "UNSURE";
      }
      if (isNothing(txt)) return "YES";
      if (match("G_YN", txt).intent === "YES") continue; // "haan" = there is something: ask once more
      return "UNSURE"; // words we could not place: YELLOW, never GREEN
    }
    return "UNSURE";
  }

  // ------------------------------------------------------------- M4 verdict (writes the case exactly once)
  async function verdict() {
    const r = evaluate(input);
    const level = r.level || "YELLOW";
    const signs = [...new Set([...input.signs, ...(input.groupSign ? [input.groupSign] : []), ...SCREENING.filter((q) => input.screen[q.id] === "YES").flatMap((q) => q.signs)])];
    session.level = level; session.signs = signs; session.reasons = r.reasons;
    go("verdict", level);
    ui.level(level);
    ui.tiles([]);
    ui.mila(signs, input.denied);
    if (!session.caseId) {
      const now = store.now();
      const caseId = newId("c", now);
      session.caseId = caseId; save();
      const myCases = [caseId, ...prefs.get("suno.myCases", [])].slice(0, 5);
      prefs.set("suno.myCases", myCases);
      await store.putMany([
        // Consent is designed as a spoken daylight enrolment with the family. In the open demo it is SIMULATED and labelled so;
        // in product mode it was recorded at enrolment (the server refuses a case without it), so nothing is faked here.
        ...(secure ? [] : [{ kind: "consents", data: { id: newId("k", now), caseId, at: now, scope: "share_asha", granted: true, simulated: true, words: "demo: enrolment simulated" } }]),
        { kind: "cases", data: {
          id: caseId, createdAt: now, updatedAt: now, motherName: mom.name, village: mom.village, months: input.months, ...(secure && cfg.me?.motherId ? { motherId: cfg.me.motherId } : {}),
          ashaId: mom.ashaId || "asha_rekha", level, signs, denied: input.denied, unsure: input.unsure, reasons: r.reasons,
          herWords: session.herWords || "", lang: "hi-IN", engine: "webspeech", turns, msToVerdict: t0 ? Date.now() - t0 : null,
        } },
      ]);
    }
    const row = caseRow();
    // time from her tap to the verdict; a tapped chip has no speaking time, so no number is shown for it
    const secs = row?.msToVerdict != null && row.msToVerdict >= 500 ? (row.msToVerdict / 1000).toFixed(1) : null;
    const LABEL = { RED: "ख़तरा · RED", YELLOW: "आज जाँच · YELLOW", GREEN: "कोई निशान नहीं बताया · GREEN (पक्का नहीं · not a guarantee)" };   // DRAFT wording (clinician review pending): "no sign was reported", never "no danger"
    ui.meta([LABEL[level], secs && `${secs} s`, row?.turns && `${row.turns} ${row.turns === 1 ? "turn" : "turns"}`, "rules, not AI"].filter(Boolean).join("  ·  "));
    ui.paneNotify(session.caseId);
    const hw = session.herWords || "";
    ui.why({ words: hw, spans: hw ? parse(hw.split(" · ")[0]).spans : [], reasons: r.reasons, signs, level, turns: row?.turns, ms: row?.msToVerdict });
    ui.result({ level, words: hw, signs });
    const slot = signSlot(signs, r.reasons);
    if (level === "RED") return redScreen(slot);
    ui.actions([{ id: "call102", hi: "📞 102 — मुफ़्त एम्बुलेंस", en: "Free ambulance", tone: "red" }, { id: "next", hi: "आगे", en: "Continue", tone: "primary" }]);
    ui.pulse("next");   // S1: the glowing "Continue" says what to tap
    const listenNow = engine.voiceOn();
    let ev = await speakThenWait(async () => {
      await engine.say(level === "YELLOW" ? "M_YELLOW_SAFE" : "M_GREEN");   // no promise that anyone will visit
      await engine.say(level === "YELLOW" ? "M_YELLOW_SOS" : "M_GREEN_SOS");
    }, ["button"], listenNow ? 0 : 6000);
    // C2: she can say "aage" (continue) or "102" instead of tapping; anything else changes nothing (the screen carries on by itself as before)
    if (ev.kind === "timeout" && listenNow) {
      const r = await engine.turn({ kinds: ["button"], timeoutMs: 6000, step: "verdict" });
      if (r.via === "button") ev = { kind: "button", value: r.value };
      else { const c = voiceChoice(r.text); if (c === "call102") ev = { kind: "button", value: "call102" }; }
    }
    if (ev.kind === "button" && ev.value === "call102") return handover(slot);
    if (level === "YELLOW" && document.body.dataset.simple !== "1") return barrier();
    return sent();
  }

  async function redScreen(slot) {
    ui.actions([
      { id: "call102", hi: "📞 102 — मुफ़्त एम्बुलेंस", en: "Call free ambulance (demo)", tone: "red", big: true },
      { id: "family", hi: "🔊 घर वालों को सुनाइए", en: "Let the family hear", tone: "family", big: true },
      { id: "cant", hi: "नहीं जा सकते", en: "We can't go", tone: "ghost", more: true },   // UX1: 102 and the family in view; "we can't go" under "more" (key 3 still works)
    ]);
    // S1: the one next step glows and says so, in words a bystander can read (the silence escalation below is untouched)
    ui.pulse("family"); cueOn = true; ui.caption("Tap **Let the family hear**: an elder will listen. **102** is always one tap away.");
    earcon("red");
    try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([300, 120, 300]); } catch { /* not supported */ }
    let callouts = 0;
    const simple = document.body.dataset.simple === "1";
    // the danger, then at once the next step: get the person who decides (simple mode)
    // calm -> the fact -> the path -> who is with you
    // the recorded M_RED_REASSURE says "Sunita didi": right only for the demo mother, so product mode uses a name-free line
    let say = async () => { if (simple) await engine.say(secure ? "M_RED_REASSURE_GENERIC" : "M_RED_REASSURE"); await engine.say("M_RED", { sign: slot }); if (simple) await engine.say("M_RED_FAMILY"); };
    const KEYS = { 1: "call102", 2: "family", 3: "cant" };
    const VOICE = { AMBULANCE: "call102", FAMILY: "family", CANT: "cant" };
    const ADDR = { WHO_SAAS: "F_ADDR_SAAS", WHO_PATI: "F_ADDR_PATI", WHO_SASUR: "F_ADDR_SASUR", WHO_OTHER: "F_ADDR_FAMILY" };
    let addr = null;
    while (true) {
      // voice-first: after the line, LISTEN ("ambulance" / "let the family hear"); buttons and keys always work too
      const listenNow = engine.voiceOn() && callouts <= C.RED_CALLOUTS_MAX;
      const ev = await speakThenWait(say, ["button", "key"], listenNow ? 0 : C.RED_CALLOUT_SILENCE_MS);
      let v = ev.kind === "key" ? KEYS[ev.value] : ev.kind === "button" ? ev.value : null;
      if (v) engine.noteInput("red_choice", ev.kind);
      if (!v && listenNow) {
        const r = await engine.turn({ kinds: ["button", "key"], timeoutMs: C.RED_CALLOUT_SILENCE_MS });
        if (r.via === "button") v = r.value;
        else if (r.via === "key") v = KEYS[r.value];
        else if (r.text) {
          // "सास हैं" / "अम्मा जी" / "पति" names who will hear; "कोई नहीं" means she is alone
          const who = match("G_WHO", r.text).intent;
          if (who === "WHO_NOBODY") {
            await engine.say("M_BAR_NOONE");
            if (session.caseId) await store.putMany([
              { kind: "barriers", data: { id: newId("b", store.now()), caseId: session.caseId, at: store.now(), type: "no_one_home", by: "mother", words: r.text } },
              { kind: "actions", data: { id: newId("a", store.now()), caseId: session.caseId, at: store.now(), type: "family_nobody", by: "mother" } },
            ]);
            return handover(slot, { then: "sent" });
          }
          if (ADDR[who]) { addr = ADDR[who]; v = "family"; }
          else v = VOICE[match("G_RED", r.text).intent];
          if (!v) { say = () => engine.say("M_RED_LISTEN"); continue; }
        }
      }
      if (!v) {
        // silence on RED: call out to anyone in the room; still nothing -> open the (simulated) 102 card herself
        if (callouts < 1) { callouts++; earcon("red"); say = () => engine.say("M_RED_CALLOUT"); continue; }
        if (simple) { await engine.say("M_RED_GO"); return handover(slot, { then: "sent" }); }
        if (callouts < C.RED_CALLOUTS_MAX) { callouts++; earcon("red"); say = () => engine.say("M_RED_CALLOUT"); }
        else { callouts++; say = async () => {}; }
        continue;
      }
      if (v === "call102") return handover(slot);
      if (v === "family") return family(slot, addr);
      if (v === "cant") return barrier();
    }
  }

  // ------------------------------------------------------------- M5 handover (simulated dialler, never a real call)
  async function handover(slot = signSlot(session.signs || [], session.reasons || []), { then = null } = {}) {
    go("handover");
    ui.chips([]); ui.tiles([]);   // nothing left over from the home screen (the "try saying" chip) on the 102 card
    if (session.caseId) store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: session.caseId, at: store.now(), type: "call_102_sim", by: "mother" } }]);
    document.body.dataset.dialler = "1";
    ui.actions([
      { id: "repeat", hi: "🔁 दोबारा सुनिए", en: "Hear it again", tone: "ghost" },
      ...(session.level === "RED" ? [{ id: "family", hi: "🔊 घर वालों को सुनाइए", en: "Let the family hear", tone: "family", big: true }] : []),
      ...(session.caseId ? [{ id: "cant", hi: "नहीं जा सकते", en: "We can't go", tone: "ghost" }] : []),
      { id: "close", hi: "बंद करें", en: "Close", tone: "ghost" },
    ]);
    // the dispatcher needs HER month and HER place (from the enrolment profile), never a fixed demo string
    // (the demo mother has a landmark; a product-mode mother has none yet, so nothing is invented for the dispatcher)
    const place = { village: mom.village, landmark: mom.landmark ? { hi: mom.landmark, ro: mom.landmarkRo || "Shiv mandir ke paas", en: mom.landmarkEn || "near the Shiv temple" } : { hi: "", ro: "", en: "" } };
    const simple = document.body.dataset.simple === "1";
    const speak = async () => {
      if (simple) await engine.say("M_102_INTRO");
      await engine.say(input.months ? "M_102_SAY" : "M_102_SAY_NOMONTH", { sign: slot, month: monthWord(input.months) });   // an unknown month is not spoken as a blank
      await engine.say(mom.landmark ? "M_102_PLACE" : "M_102_PLACE_VILLAGE", place);
      if (session.level === "RED" && !simple) await engine.say("M_102_AFTER");
    };
    if (then === "sent") {
      // the family is on its way (or she is alone): read the dispatcher script once, then Rekha is told. No taps.
      // "Continue" skips the reading of the dispatcher script (she can always hear it again): a 15-second wait with only one button was a dead stretch
      ui.actions([{ id: "skip", hi: "आगे ▶", en: "Continue", tone: "primary" }, { id: "repeat", hi: "🔁 दोबारा सुनिए", en: "Hear it again", tone: "ghost" }]);
      ui.pulse("skip");   // S1: the glowing "Continue" says what to tap while the dispatcher script is read
      let ev = await speakThenWait(speak, ["button"], engine.voiceOn() ? 0 : 2500);
      if (ev.kind === "timeout" && engine.voiceOn()) {
        // C2: "aage" / "dobara" by voice (2.5 s, then it carries on as before)
        const r = await engine.turn({ kinds: ["button"], timeoutMs: 2500, step: "handover" });
        if (r.via === "button") ev = { kind: "button", value: r.value };
        else if (voiceChoice(r.text) === "repeat") ev = { kind: "button", value: "repeat" };
      }
      delete document.body.dataset.dialler;
      if (ev.kind === "button" && ev.value === "repeat") return handover(slot, { then });
      return sent();
    }
    let next = speak;
    while (true) {
      let ev = await speakThenWait(next, ["button"], engine.voiceOn() ? 0 : null);
      next = async () => {};
      if (ev.kind === "timeout") {
        // C2: while the 102 card waits, "ghar wale" / "dobara" / "nahi ja sakte" by voice do what the buttons do (never a call, never a closure)
        const r = await engine.turn({ kinds: ["button"], timeoutMs: 15000, step: "handover" });
        if (r.via === "button") ev = { kind: "button", value: r.value };
        else { const c = voiceChoice(r.text); const ok = c === "repeat" || (c === "family" && session.level === "RED") || (c === "cant" && !!session.caseId); ev = ok ? { kind: "button", value: c } : { kind: "timeout" }; }
        if (ev.kind === "timeout") continue;
      }
      if (ev.value === "repeat") { if (session.caseId) store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: session.caseId, at: store.now(), type: "handover_repeat", by: "mother" } }]); next = speak; continue; }
      delete document.body.dataset.dialler;
      if (ev.value === "family") return family(slot);
      if (ev.value === "cant") return barrier();
      if (ev.value === "close") return session.caseId ? verdict() : home();
    }
  }

  // ------------------------------------------------------------- M6 family ("Do Awaazein")
  async function family(slot, addr = null) {
    if (document.body.dataset.simple === "1") await engine.say("M_TO_FAMILY"); // the handoff, said once, to her
    go("family");
    if (session.caseId) store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: session.caseId, at: store.now(), type: "family_mode", by: "mother" } }]);
    const out = await runFamily({ caseId: session.caseId, signSlot: slot, cfg, session, save, addr });
    session.familyOut = out; save();
    ui.speaker("mother");
    if (out === "call102") return handover(slot);
    const simple = document.body.dataset.simple === "1";
    if (simple && (out === "yes" || out === "silent" || out === "nobody")) return handover(slot, { then: "sent" });
    if (out === "yes") return sent();
    if (simple && out === "refused" && !session.needBarrier) return sent(); // the reason was already heard and saved
    return barrier();
  }

  // ------------------------------------------------------------- M7 barrier
  async function barrier() {
    go("barrier");
    ui.actions([{ id: "call102", hi: "📞 102", en: "Free ambulance", tone: "red" }, { id: "skip", hi: "आगे", en: "Skip", tone: "ghost" }]);
    const b = await engine.ask("M_BARRIER_Q", "G_BAR", { tiles: BARRIER_TILES, showTilesAtStart: true, timeoutMs: C.BARRIER_LISTEN_MS, reask: ["M_BARRIER_Q_MORE"] });
    if (b.intent === "BUTTON" && b.slot === "call102") return handover();
    if (b.intent === "BARRIER" && session.caseId) {
      await store.putMany([{ kind: "barriers", data: { id: newId("b", store.now()), caseId: session.caseId, at: store.now(), type: b.slot, by: "mother", words: b.words || "" } }]);
      await engine.say(BAR_REPLY[b.slot]);
    } else if (session.caseId && b.intent !== "BUTTON") {
      // no clear reason: never a dead end; Rekha will ask in person (saved, so the ASHA sees it)
      await store.putMany([{ kind: "barriers", data: { id: newId("b", store.now()), caseId: session.caseId, at: store.now(), type: "other", by: "mother", words: b.words || "" } }]);
      await engine.say("M_BAR_UNSURE_SAFE");
    }
    return sent();
  }

  // ------------------------------------------------------------- M8 sent (what really happened to her report; V4 R-17 / R-18 / R-63)
  async function sent() {
    go("sent");
    ui.tiles([]);
    earcon("done");
    await store.flush();
    const ashaName = mom.ashaName || "रेखा दीदी";
    const facts = () => boardStages({ caseId: session.caseId, state: store.state, outbox: store.outbox(), ashaName });
    const has = (t) => Object.values(store.state.actions).some((a) => a.caseId === session.caseId && a.type === t);
    const rejected = () => facts().status === "rejected";
    const synced = () => facts().status === "ok";
    ui.sync(synced() ? "ok" : "pending");
    if (session.level === "RED" && (session.familyOut === "refused" || session.familyOut === "silent")) document.body.dataset.refused = "1";
    // Words are chosen by what is TRUE: stored on the phone / reached the server / shown on her ASHA's screen / acknowledged. Never a claim that anyone was reached.
    const paint = () => {
      const f = facts();
      ui.meta(f.status === "rejected" ? "⚠ भेजने में दिक्कत · The server did not accept your report. Tell your ASHA, or use 102 (demo)."
        : f.status === "ok" ? "✓ सर्वर तक पहुँचा · Saved on the server"
        : f.status === "partial" ? "✓ सर्वर तक पहुँचा; कुछ नई जानकारी नेटवर्क का इंतज़ार कर रही है · Saved on the server; a few updates are waiting for the network"
        : "फ़ोन में सुरक्षित, नेटवर्क आते ही जाएगा · Saved on the phone, will send when online");
      if (secure) ui.statusBoard(f.stages);
    };
    const buttons = () => {
      const dep = has("mother_departed"), arr = has("mother_arrived");
      // a RED case that is not on its way to care keeps 102 in front of her (always, if the server refused the report)
      const call = session.level === "RED" && (session.familyOut !== "yes" || rejected()) ? [{ id: "call102", hi: "📞 102 — मुफ़्त एम्बुलेंस", en: "Call free ambulance (demo)", tone: "red", big: true }] : [];
      // one next step at a time: leaving, then arriving; the other stays a quiet button (a wrong tap is never the only way)
      const noTrip = session.level === "GREEN";   // GREEN: nobody told her to travel, so no "we are on our way" buttons
      const next = secure && !arr && !noTrip ? [{ id: dep ? "arrived" : "departed", hi: dep ? "पहुँच गए" : "निकल पड़े", en: dep ? "We arrived" : "We are on our way", tone: "primary", big: true }] : [];
      const quiet = secure && !arr && !dep && !noTrip ? [{ id: "arrived", hi: "पहुँच गए", en: "We arrived", tone: "ghost" }] : [];
      const asha = secure ? [] : [{ id: "asha", hi: "रेखा दीदी की स्क्रीन देखिए", en: "See Rekha didi's screen (ASHA view)", tone: "primary" }];
      // TS1: after a YELLOW or GREEN report the same button closes the loop ("Kuch aur?"); the id and the tap count are unchanged
      const fresh = session.level === "RED" ? { id: "new", hi: "नई बात शुरू करें", en: "New conversation", tone: "ghost" } : { id: "new", hi: "कुछ और? नई बात बताइए", en: "Anything else? Tell a new thing", tone: "ghost" };
      if (session.level === "RED") {
        // UX1 (playbook 2.1.20): on RED at most two actions in view (102 and the one next step); the quiet duplicate and "new conversation"
        // sit under one "more" control. They keep their ids, so each is still one tap (or two) away.
        const main = [...call, ...next, ...asha];
        return main.length ? [...main, ...quiet.map((q) => ({ ...q, more: true })), { ...fresh, more: true }] : [...quiet, fresh];
      }
      return [...call, ...next, ...quiet, ...asha, fresh];
    };
    paint();
    ui.paneNotify(session.caseId);
    ui.actions(buttons());
    if (secure) statusOff = store.on(() => { if (document.body.dataset.screen === "sent") { paint(); ui.actions(buttons()); } });
    // the spoken line promises nothing: no time, no call, no visit (DRAFT lines, browser voice or text)
    const sentLine = rejected() ? null : !synced() ? "M_SENT_PENDING" : session.level === "RED" ? "M_SENT_SAVED_RED" : session.level === "YELLOW" ? "M_SENT_SAVED_YELLOW" : "M_SENT_SAVED";
    // TS1: "Kuch aur?" closes the loop on YELLOW and GREEN only (never RED), once the report is saved, as the LAST line: it asks for nothing and waits for nothing, so it adds no turn
    const closeLoop = (session.level === "YELLOW" || session.level === "GREEN") && sentLine && synced();
    let next = async () => { if (sentLine) await engine.say(sentLine); if (closeLoop) await engine.say("M_MORE"); };
    // C1: on RED, once the report is saved, Saheli asks by voice "have you set out?" and later "have you reached?" (voice only: RED keeps at most two actions on screen,
    // so no tiles are added here; the one big button below is the picture path). At most 2 listens each, at most 3 asks, then she stops asking.
    const tripDelay = globalThis.__ssTripDelayMs ?? 90000;
    let trip = secure && session.level === "RED" && engine.voiceOn() && sentLine && synced() && !has("mother_arrived") ? { asks: 0, wait: 0 } : null;
    const tripTurn = async () => {
      const arrivedNow = has("mother_arrived") || pendingTrip?.type === "mother_arrived";
      if (!trip || arrivedNow || trip.asks >= 3) { trip = null; return null; }
      const left = has("mother_departed") || pendingTrip?.type === "mother_departed";
      trip.asks++;
      const a = await engine.ask(left ? "M_ARRIVED_ASK" : "M_TRIP_ASK", "G_YN", { tiles: [], allowStop: false, maxTries: 2, timeoutMs: 7000, reask: [] });
      trip.wait = tripDelay;
      if (a.intent === "BUTTON") return { kind: "button", value: a.slot };
      if (a.intent === "YES") { stageTrip(left ? "mother_arrived" : "mother_departed", () => { if (trip) trip.wait = tripDelay; }); if (left) trip = null; await engine.say("M_TRIP_NOTED"); }
      return null;
    };
    while (true) {
      let ev = await speakThenWait(next, ["button"], trip ? trip.wait : null);
      next = async () => {};
      if (ev.kind === "timeout" && trip) { const r = await tripTurn(); if (!r) continue; ev = r; }
      if (ev.value === "new" || ev.value === "call102" || ev.value === "asha") await commitTrip();
      if (ev.value === "asha") {
        if (ui.paneOn()) ui.paneNotify(session.caseId); // already live on the right
        else window.open(`/asha?c=${encodeURIComponent(session.caseId || "")}`, "_blank", "noopener");
        continue;
      }
      if (ev.value === "departed" || ev.value === "arrived") {
        await commitTrip();
        // her own report of where she is: an action, never a closure (only the ASHA's read-back closes a case)
        if (session.caseId) await store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: session.caseId, at: store.now(), type: ev.value === "departed" ? "mother_departed" : "mother_arrived", by: "mother" } }]);
        paint(); ui.actions(buttons());
        continue;
      }
      if (ev.value === "new") { prefs.del(SESSION_KEY); return home(); }
      if (ev.value === "call102") return handover();
    }
  }

  /** Boot: resume a written case (T2) without auto-audio, else start fresh (T1). */
  async function start() {
    const s = prefs.get(SESSION_KEY, null);
    // resume only a recent emergency (a reload mid-call); an old or finished session starts fresh
    // simple mode always starts fresh (a "continue where we were" screen confused testers); full mode resumes a recent call
    const fresh30 = document.body.dataset.simple !== "1" && s && Date.now() - (s.enteredAt || 0) < 30 * 60 * 1000 && s.state !== "sent";
    if (s && s.caseId && fresh30 && ["verdict", "handover", "family", "barrier"].includes(s.state) && store.state.cases[s.caseId]) {
      session = s;
      const c = store.state.cases[s.caseId];
      ui.level(c.level);
      ui.mila(c.signs || []);
      ui.screen("resume");
      ui.line({ hi: "वहीं से आगे चलते हैं।", ro: "Wahin se aage chalte hain.", en: "Let's continue from where we were." });
      ui.actions([{ id: "resume", hi: "▶ जारी रखिए", en: "Continue", tone: "primary", big: true }, { id: "new", hi: "नया", en: "Start again", tone: "ghost" }]);
      const ev = await ui.input(["button"]).promise;
      unlock();
      if (ev.value === "new") { prefs.del(SESSION_KEY); return home(); }
      input.signs = c.signs || [];
      session.level = c.level; session.signs = c.signs || []; session.reasons = c.reasons || [];
      if (s.state === "verdict" && c.level === "RED") { ui.screen("verdict"); return redScreen(signSlot(c.signs || [], c.reasons || [])); }
      if (s.state === "family") return family(signSlot(c.signs || [], c.reasons || []));
      if (s.state === "handover") return handover();
      if (s.state === "barrier") return barrier();
      return sent();
    }
    return home();
  }

  // she said no to speech processing at enrolment: speech stays off, tiles and typing carry the whole journey
  if (secure && mom.speechOk === false) { engine.voiceOff = "declined"; document.body.dataset.voice = "off"; }

  return { start, home };
}
