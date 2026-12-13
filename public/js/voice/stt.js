// Suno Saheli — speech input (D08 §1). Chrome Web Speech hi-IN (en-IN in English mode), 5 alternatives.
// listen() returns {promise, cancel}; the promise ALWAYS resolves:
//   {text, alternatives:[{transcript, confidence}], confidence, engine, error?}
//   error ∈ silence | mic_denied | network | unsupported | aborted | no_start
import { C, flags } from "../config.js";

const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
let fakeEngine = null;
let srDead = false;
let networkErrors = 0;

/** Tests / demos can inject a fake engine: (opts) => Promise<result>. */
export function setEngine(fn) { fakeEngine = fn; }

// ---------------------------------------------------------------- engine slot (HF4 adapter registry) and the ?stt=off kill switch (RB4)
// Default = Chrome Web Speech, exactly as before. A second recogniser can be PLUGGED IN with registerEngine(name, adapter), but it is used ONLY when
// explicitly enabled: URL ?stt=<name> or config C.STT_ENGINE. Never by default. ?stt=off disables ALL speech (default and plugged-in).
// adapter = { listen(opts) -> {promise, cancel?, stopNow?}, supported?() -> bool, ensureMic?(audioCtx) -> Promise<"granted"|"denied"|"unsupported"> }
//   listen() has the same contract as the default: the promise resolves {text, alternatives, confidence, engine?, error?}.
// Every result from a plugged-in engine is stamped engine:<name> and lowTrust:true. engine.ask() treats ANY negative answer with lowTrust as UNSURE.
const registry = new Map();
const RESERVED = new Set(["off", "default", "webspeech", "on", "auto", ""]);
export function registerEngine(name, adapter) {
  const n = String(name || "").trim().toLowerCase();
  if (RESERVED.has(n) || !/^[a-z0-9_-]{1,24}$/.test(n)) throw new Error(`stt engine name not allowed: ${name}`);
  if (!adapter || typeof adapter.listen !== "function") throw new Error("stt adapter needs listen()");
  registry.set(n, adapter);
}
export function unregisterEngine(name) { registry.delete(String(name || "").trim().toLowerCase()); }
export const registeredEngines = () => [...registry.keys()];
/** true when ?stt=off (or ?voice=off) is in force: no recogniser of any kind is used. */
export const sttOff = () => { const f = flags(); return f.stt === "off" || f.voice === "off"; };
/** The explicitly enabled non-default engine, or null (= use Chrome Web Speech). An unknown name also means the default. */
export function activeEngine() {
  if (sttOff()) return null;
  const name = String(flags().stt || C.STT_ENGINE || "").toLowerCase();
  const adapter = name && registry.get(name);
  return adapter ? { name, adapter } : null;
}
export const supported = () => {
  if (sttOff()) return false;
  if (fakeEngine) return true;
  const a = activeEngine();
  if (a) { try { return a.adapter.supported ? !!a.adapter.supported() : true; } catch { return false; } }
  return !!(SR && !srDead && globalThis.isSecureContext);
};

function listenVia(sel, opts) {
  const end = (extra) => ({ text: "", alternatives: [], confidence: 0, ...extra, engine: sel.name, lowTrust: true });
  let handle = null, timer = null, settle;
  const promise = new Promise((resolve) => { settle = resolve; });
  try { handle = sel.adapter.listen(opts); } catch { settle(end({ error: "network" })); }
  if (handle) {
    timer = setTimeout(() => settle(end({ error: "silence" })), (opts.maxMs ?? C.MAX_SPEECH_MS) + 3000); // an adapter that never answers cannot hang a turn
    Promise.resolve(handle.promise).then((r) => settle(end(r && typeof r === "object" ? r : { error: "network" })), () => settle(end({ error: "network" })));
  }
  const done = promise.then((r) => { clearTimeout(timer); return r; });
  return {
    promise: done,
    cancel: () => { try { handle?.cancel?.(); } catch { /* ignore */ } settle(end({ error: "aborted" })); },
    stopNow: () => { try { handle?.stopNow?.(); } catch { /* ignore */ } },
  };
}

const ANDROID = /Android/i.test(globalThis.navigator?.userAgent || "");
const FILLERS = new Set(["और", "फिर", "मतलब", "वो", "तो", "कि", "aur", "phir", "matlab", "wo", "to", "ki", "and", "um"]);

/**
 * One listening turn. Desktop: continuous recognition with our own end-of-turn timer, so a pause mid-sentence
 * does not cut her off (the turn ends END_OF_TURN_MS after her words stop; longer after a filler like "और").
 * Chrome's random stops with nothing heard restart silently. Android keeps single-shot recognition.
 * Returns {promise, cancel, stopNow}; the promise ALWAYS resolves.
 */
export function listen({ lang = "hi-IN", noSpeechMs = C.NO_SPEECH_MS, maxMs = C.MAX_SPEECH_MS, endMs = C.END_OF_TURN_MS, onInterim, onStart } = {}) {
  if (sttOff()) return { promise: Promise.resolve({ text: "", alternatives: [], confidence: 0, engine: "none", error: "unsupported" }), cancel() {}, stopNow() {} };
  if (fakeEngine) { const p = fakeEngine({ lang, onInterim, onStart }); return { promise: p, cancel() {}, stopNow() {} }; }
  const sel = activeEngine();
  if (sel) return listenVia(sel, { lang, noSpeechMs, maxMs, endMs, onInterim, onStart });
  if (!SR || srDead || !globalThis.isSecureContext) return { promise: Promise.resolve({ text: "", alternatives: [], confidence: 0, engine: "none", error: "unsupported" }), cancel() {}, stopNow() {} };

  const continuous = C.STT_CONTINUOUS && !ANDROID;
  let rec, finished = false, stopping = false, started = false, heard = false, restarts = 0, startedAt = 0, resolveFn;
  const finals = []; // one entry per final segment: [{transcript, confidence}] (up to 5 alternatives)
  let interim = "";
  const timers = {};
  const promise = new Promise((resolve) => { resolveFn = resolve; });
  const full = () => [...finals.map((f) => f[0].transcript), interim].join(" ").replace(/\s+/g, " ").trim();

  function build() {
    const top = full();
    if (!top) return { error: "silence" };
    const last = finals.at(-1), prefix = finals.slice(0, -1).map((f) => f[0].transcript).join(" ");
    const alternatives = last && !interim
      ? last.map((a) => ({ transcript: `${prefix} ${a.transcript}`.trim(), confidence: a.confidence }))
      : [{ transcript: top, confidence: 0 }];
    const confs = finals.map((f) => f[0].confidence).filter((c) => c > 0);
    // Words Chrome never confirmed get a confidence just under the floor, so a bare unconfirmed "नहीं" to a danger
    // question is treated as unsure (this can only raise caution, never lower it).
    const confidence = interim || !confs.length ? C.CONF_MIN - 0.01 : Math.min(...confs);
    return { text: top, alternatives, confidence };
  }
  function finish(r) {
    if (finished) return;
    finished = true;
    Object.values(timers).forEach(clearTimeout);
    try { rec.onresult = rec.onerror = rec.onend = rec.onstart = null; rec.abort(); } catch { /* ignore */ }
    resolveFn({ engine: "webspeech", text: "", alternatives: [], confidence: 0, ...r });
  }
  const endTurn = () => {
    if (stopping || finished) return;
    stopping = true;
    try { rec.stop(); } catch { /* ignore */ }
    timers.guard = setTimeout(() => finish(build()), 700); // Chrome sometimes never sends the last final
  };
  const armEnd = () => {
    clearTimeout(timers.end);
    const lastTok = full().split(" ").at(-1)?.toLowerCase();
    timers.end = setTimeout(endTurn, FILLERS.has(lastTok) ? C.END_OF_TURN_FILLER_MS : endMs);
  };
  const deadline = Date.now() + noSpeechMs;

  function make() {
    rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = continuous;
    rec.onstart = () => { if (!started) onStart?.(); started = true; startedAt = Date.now(); };
    rec.onresult = (ev) => {
      interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) finals.push(Array.from(r).map((a) => ({ transcript: a.transcript.trim(), confidence: a.confidence || 0 })));
        else interim += r[0].transcript;
      }
      const t = full();
      if (!t) return;
      heard = true;
      networkErrors = 0;
      clearTimeout(timers.silence);
      onInterim?.(t);
      if (stopping) return;
      if (!continuous && finals.length) { finish(build()); return; } // single-shot: Chrome decided the end
      armEnd();
    };
    rec.onerror = (ev) => {
      const e = ev.error;
      if (e === "no-speech" || (e === "audio-capture" && restarts < 1)) return; // onend decides whether to restart
      if (e === "aborted" && (stopping || finished)) return;
      const map = { "not-allowed": "mic_denied", "service-not-allowed": "mic_denied", network: "network", aborted: "aborted", "audio-capture": "silence", "language-not-supported": "unsupported" };
      const error = map[e] || "network";
      if (error === "network" && ++networkErrors >= 2) srDead = true;
      finish(heard ? build() : { error }); // never throw away words she already said
    };
    rec.onend = () => {
      if (finished) return;
      if (stopping || heard) return finish(build());
      // ended with nothing heard (Chrome stops by itself): restart silently while there is time
      if (restarts < C.STT_MAX_RESTARTS && deadline - Date.now() > 1200 && Date.now() - startedAt > 800) {
        restarts++;
        timers.restart = setTimeout(() => { if (finished) return; make(); try { rec.start(); } catch { finish({ error: "no_start" }); } }, 120);
      } else finish({ error: "silence" });
    };
  }

  make();
  timers.silence = setTimeout(() => { if (!heard) finish({ error: "silence" }); }, noSpeechMs);
  timers.cap = setTimeout(endTurn, maxMs);
  // the mic permission is asked up front (ensureMic), so a slow start here is the engine, not the permission dialog
  timers.start = setTimeout(() => { if (!started) finish({ error: "no_start" }); }, 6000);
  try { rec.start(); } catch { finish({ error: "no_start" }); }
  return { promise, cancel: () => finish({ error: "aborted" }), stopNow: () => (heard ? endTurn() : null) };
}

// ---------------------------------------------------------------- mic permission + live level
let micStream = null, analyser = null, levelBuf = null;

/**
 * Ask for the microphone on the user's first tap, BEFORE any speech plays, so the browser dialog never
 * races the recogniser. Keeps the stream open for the live level ring on the orb.
 * @returns {Promise<"granted"|"denied"|"unsupported">}
 */
export async function ensureMic(audioCtx) {
  if (sttOff()) return "unsupported"; // kill switch: the browser never asks for the microphone
  if (fakeEngine) return "granted";
  const sel = activeEngine();
  if (sel) { try { return sel.adapter.ensureMic ? await sel.adapter.ensureMic(audioCtx) : "granted"; } catch { return "denied"; } }
  if (!SR || !globalThis.isSecureContext) return "unsupported";
  if (micStream) return "granted";
  if (!navigator.mediaDevices?.getUserMedia) return "granted"; // let the recogniser ask by itself
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    try {
      if (audioCtx) {
        const src = audioCtx.createMediaStreamSource(micStream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        levelBuf = new Uint8Array(analyser.fftSize);
        src.connect(analyser);
      }
    } catch { /* level ring is optional */ }
    if (ANDROID) { micStream.getTracks().forEach((t) => t.stop()); analyser = null; } // Android: a held stream blocks the recogniser
    return "granted";
  } catch (e) {
    return e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : "granted";
  }
}

/** True when this phone gives us a live level meter (V1: with no meter, a quiet turn is "silent", not "too quiet"). */
export const micLive = () => !!analyser;

/** Live input level 0..1 (0 when unavailable). */
export function micLevel() {
  if (!analyser) return 0;
  analyser.getByteTimeDomainData(levelBuf);
  let peak = 0;
  for (const v of levelBuf) peak = Math.max(peak, Math.abs(v - 128));
  return Math.min(1, peak / 64);
}
// HF4 (flagged, default off): a third-party recogniser is loaded only when the page URL asks for it (?stt=sarvam); it registers itself only if the server flag, a key and her speech consent allow it.
if (/[?&]stt=sarvam\b/.test(globalThis.location?.search || "")) import("./sarvam-stt.js").then((m) => m.registerIfAllowed({ registerEngine, unregisterEngine })).catch(() => {});
