// Suno Saheli — conversation engine (D09 §2.5): say / turn / ask with the D00 retry ladder.
// Every voice turn races taps, keypad digits, typed text and "Try saying" chips — the first input wins.
import { say as ttsSay, cancel as ttsCancel } from "../voice/tts.js";
import { listen, supported as sttSupported } from "../voice/stt.js";
import { earcon } from "../voice/earcons.js";
import { prompt, fill } from "../voice/prompts.js";
import { match, keypad } from "../shared/intents.js";
import { NO_WORDS } from "../shared/lexicon.js";
import { normalize } from "../shared/nlu.js";
import { ui } from "../ui.js";
import { C } from "../config.js";

let lastSaid = null;
let activeListen = null;
const NO_EXACT = new Set(NO_WORDS.map((w) => normalize(w).tokens.join(" ")));

export const engine = {
  failures: 0,
  sttLang() { return ui.captions === "en" && document.body.dataset.englishInput === "1" ? "en-IN" : "hi-IN"; },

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
  stop() { ttsCancel(); activeListen?.cancel(); ui.orb("idle"); },

  /**
   * One user turn. Voice (if supported) races every non-voice input.
   * @returns {Promise<{via:"speech"|"typed"|"chip"|"key"|"tile"|"button"|"orb", text?, alternatives?, confidence?, value?, error?}>}
   */
  async turn({ kinds = ["tile", "key", "typed", "chip", "button"], voice = true, timeoutMs = C.NO_SPEECH_MS } = {}) {
    const inputs = ui.input(kinds);
    let sttHandle = null;
    const racers = [inputs.promise.then((e) => ({ via: e.kind, value: e.value, text: e.kind === "typed" || e.kind === "chip" ? e.value : undefined }))];
    if (voice && sttSupported()) {
      ui.orb("listening");
      ui.speaker("listening");
      earcon("listen");
      sttHandle = listen({ lang: this.sttLang(), noSpeechMs: timeoutMs, onInterim: (t) => ui.transcript(t) });
      activeListen = sttHandle;
      racers.push(sttHandle.promise.then((r) => ({ via: "speech", ...r })));
    } else {
      racers.push(new Promise((resolve) => setTimeout(() => resolve({ via: "timeout", error: "silence" }), Math.max(timeoutMs, 30000))));
    }
    const res = await Promise.race(racers);
    inputs.cancel();
    sttHandle?.cancel();
    activeListen = null;
    ui.orb("idle");
    if (res.via === "speech" && res.text) { ui.transcript(res.text, true); earcon("heard"); }
    if (res.via === "chip" || res.via === "typed") { ui.transcript(res.text, true); earcon("heard"); }
    return res;
  },

  /**
   * Ask a closed question with the retry ladder (D00 §5.1, §5.9):
   * prompt -> listen; no match / silence -> reask (or X_REPEAT_HINT); after MAX_RETRIES -> tiles + keypad (X_TILES_HINT).
   * @returns {Promise<{intent, slot, via, words, confidence, timedOut:boolean}>}
   */
  async ask(promptId, grammar, { slots = {}, tiles = [], reask = [], allowStop = true, readback = false, timeoutMs = C.NO_SPEECH_MS, speaker = "saheli", showTilesAtStart = false } = {}) {
    let fails = 0;
    if (showTilesAtStart) ui.tiles(tiles);
    // Barge-in by tap: taps, keys, chips and typing count from the first word of the question.
    const early = ui.input(["tile", "key", "typed", "chip", "button"]);
    const spoken = this.say(promptId, slots, { speaker }).then(() => null);
    const first = await Promise.race([early.promise, spoken]);
    let pre = null;
    if (first) { this.stop(); pre = { via: first.kind, value: first.value, text: first.kind === "typed" || first.kind === "chip" ? first.value : undefined }; }
    else early.cancel();
    while (true) {
      const r = pre || await this.turn({ timeoutMs, voice: true });
      pre = null;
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
      fails++;
      if (fails > C.MAX_RETRIES) { ui.tiles([]); return { intent: null, slot: null, via: r.via, words: "", confidence: 0, timedOut: true }; }
      if (fails === C.MAX_RETRIES) {
        earcon("error");
        ui.tiles(tiles);
        await this.say("X_TILES_HINT");
      } else {
        await this.say(reask[fails - 1] || (r.error === "silence" ? "X_REPEAT_HINT" : "X_NOISE"));
      }
    }
  },
};

function tileIntent(tiles, value) {
  const t = tiles.find((x) => x.value === value);
  return t ? { intent: t.intent, slot: t.slot ?? null } : null;
}
