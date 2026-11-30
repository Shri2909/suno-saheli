// Suno Saheli — speech input (D08 §1). Chrome Web Speech hi-IN (en-IN in English mode), 5 alternatives.
// listen() returns {promise, cancel}; the promise ALWAYS resolves:
//   {text, alternatives:[{transcript, confidence}], confidence, engine, error?}
//   error ∈ silence | mic_denied | network | unsupported | aborted | no_start
import { C } from "../config.js";

const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
let fakeEngine = null;
let srDead = false;
let networkErrors = 0;

/** Tests / demos can inject a fake engine: (opts) => Promise<result>. */
export function setEngine(fn) { fakeEngine = fn; }
export const supported = () => !!(fakeEngine || (SR && !srDead && globalThis.isSecureContext));

export function listen({ lang = "hi-IN", noSpeechMs = C.NO_SPEECH_MS, maxMs = C.MAX_SPEECH_MS, onInterim } = {}) {
  if (fakeEngine) { const p = fakeEngine({ lang }); return { promise: p, cancel() {} }; }
  if (!SR || srDead || !globalThis.isSecureContext) return { promise: Promise.resolve({ text: "", alternatives: [], confidence: 0, engine: "none", error: "unsupported" }), cancel() {} };

  let rec, finished = false, resolveFn;
  const promise = new Promise((resolve) => { resolveFn = resolve; });
  const timers = [];
  const finish = (r) => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    try { rec.onresult = rec.onerror = rec.onend = null; rec.abort(); } catch { /* ignore */ }
    resolveFn({ engine: "webspeech", text: "", alternatives: [], confidence: 0, ...r });
  };
  try {
    rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = false;
  } catch { return { promise: Promise.resolve({ text: "", alternatives: [], confidence: 0, engine: "none", error: "unsupported" }), cancel() {} }; }

  let started = false, lastInterim = "";
  rec.onstart = () => { started = true; };
  rec.onresult = (ev) => {
    const res = ev.results[ev.results.length - 1];
    if (!res.isFinal) {
      lastInterim = Array.from(ev.results).map((r) => r[0].transcript).join(" ");
      onInterim?.(lastInterim);
      clearTimeout(timers.silence);
      return;
    }
    const alternatives = Array.from(res).map((a) => ({ transcript: a.transcript, confidence: a.confidence || 0 }));
    networkErrors = 0;
    finish({ text: alternatives[0]?.transcript || "", alternatives, confidence: alternatives[0]?.confidence || 0 });
  };
  rec.onerror = (ev) => {
    // "audio-capture" = the mic is busy or briefly unavailable (common on Android): retry, it is not a denial.
    const map = { "no-speech": "silence", "not-allowed": "mic_denied", "service-not-allowed": "mic_denied", network: "network", aborted: "aborted", "audio-capture": "silence", "language-not-supported": "unsupported" };
    const error = map[ev.error] || "network";
    if (error === "network" && ++networkErrors >= 2) srDead = true;
    finish({ error, text: lastInterim, alternatives: lastInterim ? [{ transcript: lastInterim, confidence: 0 }] : [] });
  };
  rec.onend = () => finish(lastInterim ? { text: lastInterim, alternatives: [{ transcript: lastInterim, confidence: 0 }], final: false } : { error: "silence" });
  // mic permission is requested up front (ensureMic), so a slow start here is the engine, not the permission dialog
  timers.push(setTimeout(() => { if (!started) finish({ error: "no_start" }); }, 6000));
  timers.silence = setTimeout(() => { if (!lastInterim) finish({ error: "silence" }); }, noSpeechMs);
  timers.push(timers.silence);
  timers.push(setTimeout(() => { try { rec.stop(); } catch { /* ignore */ } }, maxMs));
  try { rec.start(); } catch { finish({ error: "no_start" }); }
  return { promise, cancel: () => finish({ error: "aborted" }) };
}

// ---------------------------------------------------------------- mic permission + live level
let micStream = null, analyser = null, levelBuf = null;

/**
 * Ask for the microphone on the user's first tap, BEFORE any speech plays, so the browser dialog never
 * races the recogniser. Keeps the stream open for the live level ring on the orb.
 * @returns {Promise<"granted"|"denied"|"unsupported">}
 */
export async function ensureMic(audioCtx) {
  if (fakeEngine) return "granted";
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
    return "granted";
  } catch (e) {
    return e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : "granted";
  }
}

/** Live input level 0..1 (0 when unavailable). */
export function micLevel() {
  if (!analyser) return 0;
  analyser.getByteTimeDomainData(levelBuf);
  let peak = 0;
  for (const v of levelBuf) peak = Math.max(peak, Math.abs(v - 128));
  return Math.min(1, peak / 64);
}
