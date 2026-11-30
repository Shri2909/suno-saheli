// Suno Saheli — conversation engine: say / turn / ask with a retry ladder.
// Every voice turn races taps, keypad digits, typed text and "Try saying" chips — the first input wins.
// Voice failures (mic blocked, no speech engine, no internet) are SPOKEN, then the picture tiles take over.
import { say as ttsSay, cancel as ttsCancel } from "../voice/tts.js";
import { listen, supported as sttSupported, micLevel } from "../voice/stt.js";
import { earcon } from "../voice/earcons.js";
import { prompt, fill } from "../voice/prompts.js";
import { match, keypad } from "../shared/intents.js";
import { NO_WORDS } from "../shared/lexicon.js";
import { normalize } from "../shared/nlu.js";
import { ui } from "../ui.js";
import { C } from "../config.js";

let lastSaid = null;
let activeListen = null;
let epoch = 0; // bumped by stop(): any turn that was about to open the mic checks it and stands down
const NO_EXACT = new Set(NO_WORDS.map((w) => normalize(w).tokens.join(" ")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Voice errors that end voice input for this session, and the line that explains it. */
const FATAL = { mic_denied: "X_MIC_OFF", unsupported: "X_NO_STT" };

export const engine = {
  failures: 0,
  voiceOff: null, // null | "mic_denied" | "unsupported" | "network"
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
    ui.engine(r.tier === "synth" ? "🔊 हिंदी आवाज़" : r.tier === "mp3" ? "🔊 रिकॉर्डेड" : r.tier === "sarvam" ? "🔊 Sarvam" : "📝 text");
    ui.orb("idle");
    return r;
  },

  repeat() { return lastSaid ? this.say(lastSaid.id, lastSaid.slots, { speaker: lastSaid.speaker }) : null; },
  stop() { epoch++; ttsCancel(); activeListen?.cancel(); ui.orb("idle"); },

  /**
   * One user turn. Voice (if available) races every non-voice input.
   * @returns {Promise<{via:"speech"|"typed"|"chip"|"key"|"tile"|"button"|"orb"|"timeout", text?, alternatives?, confidence?, value?, error?}>}
   */
  async turn({ kinds = ["tile", "key", "typed", "chip", "button"], voice = true, timeoutMs = C.NO_SPEECH_MS, carry = null } = {}) {
    // the input waiter exists BEFORE any delay, so a tap is never lost between the question and the mic
    const inputs = carry || ui.input(kinds);
    const myEpoch = epoch;
    let sttHandle = null, meter = 0, orbWait = null;
    const racers = [inputs.promise.then((e) => (e.kind === "cancelled" ? new Promise(() => {}) : { via: e.kind, value: e.value, text: e.kind === "typed" || e.kind === "chip" ? e.value : undefined }))];
    if (voice && this.voiceOn()) {
      // "अब बोलिए" is SPOKEN on her first turn and on every family turn (an elder may not see the screen)
      if (!this.cuedOnce || ui.speakerNow === "family") { this.cuedOnce = true; await ttsSay("X_YOUR_TURN"); }
      if (myEpoch !== epoch) { inputs.cancel(); ui.orb("idle"); return { via: "cancelled" }; }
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
      const tick = () => { ui.meter(micLevel()); meter = requestAnimationFrame(tick); };
      meter = requestAnimationFrame(tick);
    } else {
      // no voice: wait for a tap (the tiles are already on screen); a long timeout keeps the ladder moving
      racers.push(new Promise((resolve) => setTimeout(() => resolve({ via: "timeout", error: "silence" }), Math.max(timeoutMs, 45000))));
    }
    const res = await Promise.race(racers);
    cancelAnimationFrame(meter);
    ui.meter(0);
    orbWait?.cancel();
    inputs.cancel();
    sttHandle?.cancel();
    activeListen = null;
    ui.orb("idle");
    if (res.via === "speech" && res.text) { ui.transcript(res.text, true); ui.heard(res.text); earcon("heard"); }
    if (res.via === "chip" || res.via === "typed") { ui.transcript(res.text, true); ui.heard(res.text); earcon("heard"); }
    if (res.via === "speech" && !res.text) {
      if (FATAL[res.error]) await this.disableVoice(res.error);
      else if (res.error === "network" && !sttSupported()) await this.disableVoice("network");
    }
    return res;
  },

  /**
   * Ask a closed question with the retry ladder:
   * prompt -> listen; no match / silence -> reask; after MAX_RETRIES -> tiles + keypad (X_TILES_HINT).
   * Without voice the tiles are shown from the first word.
   * @returns {Promise<{intent, slot, via, words, confidence, timedOut:boolean}>}
   */
  async ask(promptId, grammar, { slots = {}, tiles = [], reask = [], allowStop = true, readback = false, timeoutMs = C.NO_SPEECH_MS, speaker = "saheli", showTilesAtStart = false } = {}) {
    let fails = 0;
    if (showTilesAtStart || !this.voiceOn()) ui.tiles(tiles);
    // Barge-in by tap: taps, keys, chips, typing — and a tap on the orb — count from the first word of the question.
    const early = ui.input(["tile", "key", "typed", "chip", "button", "orb"]);
    const spoken = this.say(promptId, slots, { speaker }).then(() => null);
    const first = await Promise.race([early.promise, spoken]);
    let pre = null, carry = null;
    if (first) {
      this.stop(); // a tap while she speaks: stop her, then listen at once
      if (first.kind !== "orb") pre = { via: first.kind, value: first.value, text: first.kind === "typed" || first.kind === "chip" ? first.value : undefined };
      else early.cancel();
    } else {
      early.cancel();
    }
    while (true) {
      const r = pre || await this.turn({ timeoutMs, voice: true, carry });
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
      if (m?.intent === "REPEAT") { await this.repeat(); continue; }
      if (m?.intent === "STOP" && !allowStop) m = null;
      if (m?.intent) { ui.tiles([]); return { ...m, via: r.via, words: r.text || r.value || "", confidence: r.confidence ?? 1, timedOut: false }; }
      if (r.via === "speech" && this.voiceOff) { ui.tiles(tiles); continue; } // voice just failed: explained already, now wait for a tap
      fails++;
      if (fails > C.MAX_RETRIES) { ui.tiles([]); return { intent: null, slot: null, via: r.via, words: r.text || "", confidence: 0, timedOut: true }; }
      if (fails === C.MAX_RETRIES || !this.voiceOn()) {
        earcon("error");
        ui.tiles(tiles);
        await this.say("X_TILES_HINT");
      } else {
        await this.say(reask[fails - 1] || (r.error === "silence" || !r.text ? "X_REPEAT_HINT" : "X_NOISE"));
      }
    }
  },
};

function tileIntent(tiles, value) {
  const t = tiles.find((x) => x.value === value);
  return t ? { intent: t.intent, slot: t.slot ?? null } : null;
}
