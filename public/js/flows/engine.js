// Suno Saheli — conversation engine: say / turn / ask with a retry ladder.
// Every voice turn races taps, keypad digits, typed text and "Try saying" chips — the first input wins.
// Voice failures (mic blocked, no speech engine, no internet) are SPOKEN, then the picture tiles take over.
import { say as ttsSay, cancel as ttsCancel } from "../voice/tts.js";
import { noteSilence } from "../voice/silence.js";
import { listen, supported as sttSupported, micLevel, micLive } from "../voice/stt.js";
import { setRate } from "../voice/audio.js";
import { assess, command, lineFor, maxFails, T as VT } from "../shared/voicerepair.js";
import { earcon } from "../voice/earcons.js";
import { prompt, fill } from "../voice/prompts.js";
import { match, keypad } from "../shared/intents.js";
import { NO_WORDS } from "../shared/lexicon.js";
import { normalize } from "../shared/nlu.js";
import { ui } from "../ui.js";
import { C, flags, prefs } from "../config.js";
import { record, recordOutput, stepForPrompt, modeForVia } from "../voice-coverage.js";

let lastSaid = null;
let activeListen = null;
let epoch = 0; // bumped by stop(): any turn that was about to open the mic checks it and stands down
const NO_EXACT = new Set(NO_WORDS.map((w) => normalize(w).tokens.join(" ")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Coverage counting (HF2) is passive: it never changes a result, and an exception inside it can never break a turn. */
const safely = (fn) => { try { fn(); } catch { /* instrumentation only */ } };
/** RB4: ?voice=off or ?stt=off at load = voice input is off for this page (the tiles carry the whole flow). */
const killed = () => { try { const f = flags(); return f.voice === "off" || f.stt === "off"; } catch { return false; } };
/** HF4: an answer from a plugged-in recogniser that is flagged lowTrust never lets a NEGATIVE stand (a missed "no" is the dangerous error). */
const NEGATIVE = new Set(["NO", "NONE", "NOT_REACHED", "FAMILY_NO", "WHO_NOBODY"]);
const lowTrustNegative = (grammar, m) => (["G_YN", "G_GROUP"].includes(grammar) ? { ...m, intent: "UNSURE", slot: null, lowConfidence: true, lowTrust: true } : null);

/** V3: this device's own room noise floor (0..1), measured once in onboarding (device-local; it holds a number and a date, never audio). null = not measured. */
export const NOISE_KEY = "suno.noise.v1";
const noiseFloor = () => { const n = prefs.get(NOISE_KEY, null); return n && Number.isFinite(n.floor) ? n.floor : null; };
/** What Saheli just said (three scripts), so a transcript that is only her own voice coming back can be told apart (ECHO). */
const saidStrings = () => { try { if (!lastSaid || typeof lastSaid.id !== "string") return []; const f = fill(prompt(lastSaid.id), lastSaid.slots || {}); return [f.hi, f.ro, f.en].filter(Boolean); } catch { return []; } };
/** The level ring: shown strongly while a quiet or noisy voice is being coached (cleared when the question ends). */
const ring = (on) => safely(() => { if (on) document.body.dataset.ring = "1"; else delete document.body.dataset.ring; });

/** Voice errors that end voice input for this session, and the line that explains it. */
const FATAL = { mic_denied: "X_MIC_OFF", unsupported: "X_NO_STT" };

export const engine = {
  failures: 0,
  voiceOff: killed() ? "killswitch" : null, // null | "mic_denied" | "unsupported" | "network" | "killswitch" (?voice=off / ?stt=off)
  sttLang() { return ui.sttLang; },
  /** Can we listen right now? */
  voiceOn() { return !this.voiceOff && sttSupported(); },

  /** Turn voice off for the session (after it is explained once). */
  async disableVoice(reason) {
    if (this.voiceOff) return;
    this.voiceOff = reason;
    document.body.dataset.voice = "off";
    earcon("error");
    await this.say(FATAL[reason] || "X_NET");
  },

  /** Show + speak a prompt. Returns when speech ends (or at once if audio is locked). */
  async say(id, slots = {}, { speaker = "saheli" } = {}) {
    const p = typeof id === "string" ? prompt(id) : id;
    const text = typeof id === "string" ? fill(p, slots) : id;
    lastSaid = { id, slots, speaker };
    ui.speaker(speaker);
    ui.line(text);
    ui.orb("speaking");
    const r = await ttsSay(id, slots);
    safely(() => recordOutput(r.tier === "synth" ? "tts" : r.tier === "locked" ? "text" : r.tier, stepForPrompt(typeof id === "string" ? id : "")));
    ui.engine(r.tier === "synth" ? "🔊 हिंदी आवाज़" : r.tier === "mp3" ? "🔊 रिकॉर्डेड" : r.tier === "sarvam" ? "🔊 Sarvam" : "📝 text");
    ui.orb("idle");
    safely(() => noteSilence(r, typeof id === "string" ? id : null));   // S2: a line that could not be spoken at all says so, on screen
    return r;
  },

  repeat() { return lastSaid ? this.say(lastSaid.id, lastSaid.slots, { speaker: lastSaid.speaker }) : null; },
  /** "dheere": say the last line again, slowly (recorded clips play at a lower rate, the browser voice at a lower speed). The pace goes back to normal after. */
  async repeatSlower() {
    if (!lastSaid) return null;
    const keep = lastSaid;
    setRate(0.8);
    try { await this.say("V_SLOWER_ACK", {}, { speaker: keep.speaker }); lastSaid = keep; return await this.say(keep.id, keep.slots, { speaker: keep.speaker }); } finally { setRate(1); lastSaid = keep; }
  },
  /** V2: the corrective line for an unclear FREE-speech turn (the mother's own words, no grammar): classify, light the ring, return the prompt id to say. */
  repairLine(res, callerLine = null) {
    const a = assess({ text: res?.text, confidence: res?.confidence, error: res?.error, via: res?.via, level: res?.level ?? null, noiseFloor: noiseFloor(), grammar: null, said: saidStrings() });
    ring(a.repair.ring);
    return { id: lineFor(a.kind, { callerLine }), kind: a.kind };
  },
  stop() { epoch++; ttsCancel(); activeListen?.cancel(); ui.orb("idle"); },

  /**
   * One user turn. Voice (if available) races every non-voice input.
   * @returns {Promise<{via:"speech"|"typed"|"chip"|"key"|"tile"|"button"|"orb"|"timeout", text?, alternatives?, confidence?, value?, error?}>}
   */
  async turn({ kinds = ["tile", "key", "typed", "chip", "button"], voice = true, timeoutMs = C.NO_SPEECH_MS, carry = null, step = null, _inAsk = false } = {}) {
    const capable = !!(voice && this.voiceOn());
    // the input waiter exists BEFORE any delay, so a tap is never lost between the question and the mic
    const inputs = carry || ui.input(kinds);
    const myEpoch = epoch;
    let sttHandle = null, meter = 0, orbWait = null, peak = 0;
    const racers = [inputs.promise.then((e) => (e.kind === "cancelled" ? new Promise(() => {}) : { via: e.kind, value: e.value, text: e.kind === "typed" || e.kind === "chip" ? e.value : undefined }))];
    if (voice && this.voiceOn()) {
      ui.orb("thinking");
      await sleep(C.MIC_OPEN_DELAY_MS); // the tail of Saheli's voice dies away before the mic opens (no echo)
      if (myEpoch !== epoch) { inputs.cancel(); ui.orb("idle"); return { via: "cancelled" }; }
      sttHandle = listen({
        lang: this.sttLang(), noSpeechMs: timeoutMs, onInterim: (t) => ui.transcript(t),
        // the turn cue plays only when the mic is truly live, so her first word is never lost
        onStart: () => { ui.orb("listening"); ui.speaker("listening"); earcon("tick"); },
      });
      activeListen = sttHandle;
      racers.push(sttHandle.promise.then((r) => ({ via: "speech", ...r })));
      // a tap on the orb while she talks means "I'm done": end the turn now, with her words
      const watchOrb = () => { orbWait = ui.input(["orb"]); orbWait.promise.then((e) => { if (e.kind === "orb" && sttHandle) { sttHandle.stopNow(); watchOrb(); } }); };
      watchOrb();
      const tick = () => { const l = micLevel(); if (l > peak) peak = l; ui.meter(l); meter = requestAnimationFrame(tick); };
      meter = requestAnimationFrame(tick);
    } else {
      // no voice: wait for a tap (the tiles are already on screen); a long timeout keeps the ladder moving
      racers.push(new Promise((resolve) => setTimeout(() => resolve({ via: "timeout", error: "silence" }), Math.max(timeoutMs, 15000))));
    }
    const res = await Promise.race(racers);
    cancelAnimationFrame(meter);
    ui.meter(0);
    orbWait?.cancel();
    inputs.cancel();
    sttHandle?.cancel();
    activeListen = null;
    ui.orb("idle");
    if (res.via === "speech") res.level = micLive() ? peak : (Number.isFinite(res.level) ? res.level : null);   // V1: the loudest the room and her voice got during this turn (null = no meter on this phone)
    if (res.via === "speech" && res.text) { ui.transcript(res.text, true); ui.heard(res.text); earcon("heard"); }
    if (res.via === "chip" || res.via === "typed") { ui.transcript(res.text, true); ui.heard(res.text); earcon("heard"); }
    if (res.via === "speech" && !res.text) {
      if (FATAL[res.error]) await this.disableVoice(res.error);
      else if (res.error === "network" && !sttSupported()) await this.disableVoice("network");
    }
    // a direct turn (the mother's free speech, the RED choice) is counted here; a turn inside ask() is counted once, by ask()
    if (!_inAsk) safely(() => { const mode = modeForVia(res.via, { hasText: !!res.text }); if (mode) record(step || (kinds.includes("chip") ? "mother_speaks" : "red_choice"), mode, capable); });
    return res;
  },

  /**
   * Ask a closed question with the retry ladder:
   * prompt -> listen; no match / silence -> reask; after MAX_RETRIES -> tiles + keypad (X_TILES_HINT).
   * Without voice the tiles are shown from the first word.
   * @returns {Promise<{intent, slot, via, words, confidence, timedOut:boolean}>}
   */
  async ask(promptId, grammar, opts = {}) {
    const capable = !!this.voiceOn();
    const res = await this._ask(promptId, grammar, opts);
    // one count per answered question; the result is returned untouched
    safely(() => {
      const mode = res.timedOut || this.voiceOff === "demo" ? "auto" : modeForVia(res.via, { hasText: true });
      if (mode) record(stepForPrompt(promptId), mode, capable);
    });
    return res;
  },

  /** A first input that arrived outside ask()/turn() (e.g. a tap on a "try saying" chip on the home screen). Passive; safe to call from any flow. */
  noteInput(step, via) {
    safely(() => { const mode = modeForVia(via, { hasText: true }); if (mode) record(step, mode, this.voiceOn()); });
  },

  async _ask(promptId, grammar, { slots = {}, tiles = [], reask = [], allowStop = true, readback = false, timeoutMs = C.NO_SPEECH_MS, speaker = "saheli", showTilesAtStart = false, preInput = null, maxTries = null } = {}) {
    let fails = 0;
    ui.newQuestion();
    // One consistent screen for every question: the answers are on screen from the first second, and the mic
    // listens at the same time ("बोलिए, या दबाइए"). Nothing appears or switches mid-question.
    if (showTilesAtStart || !this.voiceOn() || document.body.dataset.simple === "1") ui.tiles(tiles);
    // Barge-in by tap: taps, keys, chips, typing — and a tap on the orb — count from the first word of the question.
    // S1: an answer that was already given during the narration before this question (family step) is the answer; the question is not asked again
    const early = preInput ? { promise: new Promise(() => {}), cancel() {} } : ui.input(["tile", "key", "typed", "chip", "button", "orb"]);
    const spoken = preInput ? Promise.resolve(null) : this.say(promptId, slots, { speaker }).then(() => null);
    const first = preInput ? { kind: preInput.via, value: preInput.value } : await Promise.race([early.promise, spoken]);
    let pre = null, carry = null;
    if (first) {
      if (!preInput) this.stop(); // a tap while she speaks: stop her, then listen at once
      if (first.kind !== "orb") pre = { via: first.kind, value: first.value, text: first.kind === "typed" || first.kind === "chip" ? first.value : undefined };
      else early.cancel();
    } else {
      early.cancel();
    }
    while (true) {
      const r = pre || await this.turn({ timeoutMs, voice: true, carry, _inAsk: true });
      pre = null; carry = null;
      if (r.via === "cancelled") continue;
      let m = null;
      if (r.via === "key") m = keypad(grammar, r.value);
      else if (r.via === "tile") m = tileIntent(tiles, r.value);
      else if (r.via === "button") m = r.value === "stop" ? { intent: "STOP" } : { intent: "BUTTON", slot: r.value };
      else if (r.text) {
        m = match(grammar, r.text, { confidence: r.confidence, readback });
        if (m.intent === "NO" && r.via === "speech" && r.confidence > 0 && r.confidence < C.CONF_MIN && !NO_EXACT.has(normalize(r.text).tokens.join(" "))) m = { ...m, intent: "UNSURE", lowConfidence: true };
      }
      // HF4 safety rule: a plugged-in, low-trust recogniser can never make a NO (or any negative) stand. Positive answers are unchanged.
      if (m && r.via === "speech" && r.lowTrust === true && NEGATIVE.has(m.intent)) m = lowTrustNegative(grammar, m);
      // V1/V2: classify an unclear spoken or typed turn, and vet the answer. A tile, key or button answer is never unclear and skips this.
      let a = null;
      if ((r.via === "speech" || r.via === "typed" || r.via === "chip") && !(m?.intent === "REPEAT")) {
        const cmd = command(r.text || "");
        if (cmd === "SLOWER") { await this.repeatSlower(); continue; }   // "dheere": the same line again, slowly (no try is used up)
        if (cmd === "REPEAT" && !m?.intent) { await this.repeat(); continue; }   // "dohraiye"
        a = assess({ text: r.text, confidence: r.confidence, error: r.error, via: r.via, level: r.level ?? null, noiseFloor: noiseFloor(), grammar, said: r.via === "speech" ? saidStrings() : [] });
        if (a.suppress) m = null;   // "haan... nahi": neither is taken, never a guessed yes
        else if (a.kind === "ECHO") m = null;   // her own voice coming back into the mic is not an answer
      }
      if (m?.intent === "REPEAT") { await this.repeat(); continue; }
      if (m?.intent === "STOP" && !allowStop) m = null;
      if (m?.intent) { ui.tiles([]); ring(false); return { ...m, via: r.via, words: r.text || r.value || "", confidence: r.confidence ?? 1, timedOut: false, repair: a?.kind && a.kind !== "NONE" ? a.kind : null }; }
      if (r.via === "speech" && this.voiceOff) { ui.tiles(tiles); continue; } // voice just failed: explained already, now wait for a tap
      fails++;
      const kind = a?.kind && a.kind !== "NONE" ? a.kind : r.via === "speech" ? "SILENT" : "UNINTELLIGIBLE";
      const rule = a?.repair || assess({ text: "", level: null }).repair;
      const family = grammar === "G_FAM";
      const limit = maxTries ?? maxFails(grammar, C.MAX_RETRIES + 1);   // the family step gives up after two unclear tries
      if (fails >= limit) { ui.tiles([]); ring(false); return { intent: null, slot: null, via: r.via, words: r.text || "", confidence: 0, timedOut: true, repair: kind, tries: fails }; }
      ring(rule.ring);
      if (rule.tiles) ui.tiles(tiles);   // noise / wrong language / contradiction: the big pictures at once
      if (!family && (fails === limit - 1 || !this.voiceOn())) {
        earcon("error");
        ui.tiles(tiles);
        await this.say("X_TILES_HINT");
      } else {
        if (rule.slower) setRate(0.8);
        try { await this.say(lineFor(kind, { callerLine: reask[fails - 1], family }), slots); } finally { setRate(1); }
      }
    }
  },
};

if (engine.voiceOff === "killswitch") safely(() => { document.body.dataset.voice = "off"; });

function tileIntent(tiles, value) {
  const t = tiles.find((x) => x.value === value);
  return t ? { intent: t.intent, slot: t.slot ?? null } : null;
}
