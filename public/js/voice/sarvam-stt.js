// Suno Saheli — HF4 third-party speech rung, BROWSER side (lane V2, 2026-12-12). OPTIONAL and OFF by default.
// What it is: a recogniser that records the mother's turn with MediaRecorder, ends the turn by silence (a plain energy threshold, no model),
// sends the audio to OUR server (POST /api/voice/stt), which forwards it to Sarvam, and returns the words.
// It plugs into stt.js through registerEngine("sarvam", adapter) and is stamped lowTrust there: engine.ask() turns ANY negative answer from it into UNSURE.
// Inert unless ALL of these hold: /api/config says thirdPartyVoice:true, the URL has ?stt=sarvam (or localStorage ss.stt==="sarvam"), and this browser has
// MediaRecorder + getUserMedia. Importing this file changes nothing and never touches the microphone. The microphone is asked only on the user's tap.
// Hindi (hi-IN) and code-mixed Hindi-English only. Sarvam does not list Bhojpuri or Magahi (R2-018): no dialect recognition is claimed.
// AUDIO LEAVES THIS SERVER FOR SARVAM when this is on: the consent screen must say so before anyone turns it on (docs/THIRD_PARTY_VOICE.md).
// On any problem (mic denied, upload not 200, timeout, a recording that fails) the adapter returns an error result and UNREGISTERS itself, so the next
// turn uses the browser's own speech (Chrome Web Speech) and, if that is missing too, the picture tiles.

const MIME_PREFS = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
export const SARVAM_MAX_MS = 8000;          // hard cap for one turn
export const SARVAM_UPLOAD_TIMEOUT_MS = 12000;
const POLL_MS = 60;

/** true when the URL or localStorage asks for this engine. Pure: pass the search string and a storage-like object. */
export function requested(search = globalThis.location?.search || "", storage = safeStorage()) {
  try { if ((new URLSearchParams(search).get("stt") || "").toLowerCase() === "sarvam") return true; } catch { /* ignore */ }
  try { if (storage && storage.getItem("ss.stt") === "sarvam") return true; } catch { /* ignore */ }
  return false;
}
function safeStorage() { try { return globalThis.localStorage || null; } catch { return null; } }

/** Browser has what this engine needs (nothing here asks for the microphone). */
export function browserCapable(g = globalThis) {
  return typeof g.MediaRecorder === "function" && typeof g.navigator?.mediaDevices?.getUserMedia === "function";
}

/**
 * End-of-turn by silence. Feed it (level 0..1, time in ms) every poll; it answers "wait" | "end" | "silence".
 *   "end"     = she spoke, then was quiet for endMs (or maxMs ran out while she was speaking)
 *   "silence" = nobody spoke within noSpeechMs (nothing is uploaded)
 * The threshold adapts to the room: it is 2.5x the average level of the first 300 ms, but never below 0.02 nor above 0.06.
 */
export function createVad({ endMs = 1200, noSpeechMs = 6000, maxMs = SARVAM_MAX_MS, base = 0.02, ceil = 0.06 } = {}) {
  let t0 = null, lastLoud = null, heard = false, floorSum = 0, floorN = 0, thresh = base;
  return {
    get threshold() { return thresh; },
    get heard() { return heard; },
    feed(level, t) {
      if (t0 === null) t0 = t;
      const dt = t - t0;
      if (dt < 300 && !heard) { floorSum += level; floorN++; thresh = Math.min(ceil, Math.max(base, 2.5 * (floorSum / floorN))); }
      if (level > thresh) { heard = true; lastLoud = t; }
      if (heard && t - lastLoud >= endMs) return "end";
      if (dt >= maxMs) return heard ? "end" : "silence";
      if (!heard && dt >= noSpeechMs) return "silence";
      return "wait";
    },
  };
}

const empty = (extra) => ({ text: "", alternatives: [], confidence: 0, ...extra });

/**
 * Build the adapter. `env` is injectable so the decision logic can be unit-tested without a browser:
 *   { MediaRecorder, getUserMedia(constraints), AudioContext, fetch, now(), setInterval, clearInterval, onDead() }
 * Defaults are the browser's globals. Nothing runs until listen() or ensureMic() is called (the user's tap).
 */
export function createAdapter(env = {}) {
  const g = globalThis;
  const MR = env.MediaRecorder ?? g.MediaRecorder;
  const gum = env.getUserMedia ?? ((c) => g.navigator.mediaDevices.getUserMedia(c));
  const AC = env.AudioContext ?? g.AudioContext ?? g.webkitAudioContext;
  const doFetch = env.fetch ?? ((...a) => g.fetch(...a));
  const now = env.now ?? (() => Date.now());
  const setI = env.setInterval ?? ((...a) => g.setInterval(...a));
  const clearI = env.clearInterval ?? ((...a) => g.clearInterval(...a));
  let stream = null, ctx = null, dead = false;

  const capable = () => !dead && typeof MR === "function" && (typeof env.getUserMedia === "function" || typeof g.navigator?.mediaDevices?.getUserMedia === "function");
  const die = () => { dead = true; try { env.onDead?.(); } catch { /* ignore */ } };

  async function getStream() {
    if (stream && stream.getTracks().some((t) => t.readyState !== "ended")) return stream;
    stream = await gum({ audio: { echoCancellation: true, noiseSuppression: true } });
    return stream;
  }
  const mimeFor = () => (typeof MR.isTypeSupported === "function" ? MIME_PREFS.find((m) => MR.isTypeSupported(m)) : null) || "";
  const stopStream = () => { try { stream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ } stream = null; };

  return {
    name: "sarvam",
    supported: capable,
    /** Called on the user's FIRST tap (stt.ensureMic delegates here). Never before. */
    async ensureMic(audioCtx) {
      if (!capable()) return "unsupported";
      try { ctx = audioCtx || ctx; await getStream(); return "granted"; }
      catch (e) { return e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : "granted"; }
    },
    listen(opts = {}) {
      const maxMs = Math.min(opts.maxMs || SARVAM_MAX_MS, SARVAM_MAX_MS);
      let settle, finished = false, rec = null, poll = null, aborted = false, discard = false;
      const promise = new Promise((resolve) => { settle = resolve; });
      const done = (r) => { if (finished) return; finished = true; if (poll) clearI(poll); settle(r); };
      const fail = (error) => { die(); stopStream(); done(empty({ error })); };
      const stopRec = () => { try { if (rec && rec.state !== "inactive") rec.stop(); } catch { /* ignore */ } };

      (async () => {
        if (!capable()) return done(empty({ error: "unsupported" }));
        let s;
        try { s = await getStream(); }
        catch (e) { return done(empty({ error: e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "mic_denied" : "no_start" })); }
        if (aborted) return done(empty({ error: "aborted" }));
        const mime = mimeFor();
        const chunks = [];
        try { rec = mime ? new MR(s, { mimeType: mime }) : new MR(s); } catch { return fail("no_start"); }
        const vad = createVad({ endMs: opts.endMs || 1200, noSpeechMs: opts.noSpeechMs || 6000, maxMs });
        let analyser = null, buf = null;
        try {
          const c = ctx || (AC ? new AC() : null);
          ctx = c;
          if (c) { if (c.state === "suspended") c.resume?.().catch?.(() => {}); const src = c.createMediaStreamSource(s); analyser = c.createAnalyser(); analyser.fftSize = 512; buf = new Uint8Array(analyser.fftSize); src.connect(analyser); }
        } catch { analyser = null; }
        rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
        rec.onerror = () => { discard = true; fail("no_start"); };
        rec.onstop = async () => {
          if (finished) return;
          if (aborted || discard) return done(empty({ error: "aborted" }));
          if (!vad.heard) return done(empty({ error: "silence" }));          // nothing was said: nothing is uploaded
          const type = (rec.mimeType || mime || "audio/webm").split(";")[0];
          const blob = new Blob(chunks, { type });
          if (!blob.size) return done(empty({ error: "silence" }));
          try {
            const ac = new AbortController(); const to = setTimeout(() => ac.abort(), SARVAM_UPLOAD_TIMEOUT_MS);
            let r;
            try { r = await doFetch("/api/voice/stt", { method: "POST", headers: { "content-type": type }, body: blob, signal: ac.signal, cache: "no-store" }); }
            finally { clearTimeout(to); }
            if (!r || r.status !== 200) return fail("network");
            const j = await r.json();
            const text = typeof j?.transcript === "string" ? j.transcript.replace(/\s+/g, " ").trim() : "";
            if (!text) return done(empty({ error: "silence" }));
            // Sarvam gives no per-word confidence: 0 = unknown. stt.js stamps engine:"sarvam", lowTrust:true on top of this.
            done({ text, alternatives: [{ transcript: text, confidence: 0 }], confidence: 0 });
          } catch { fail("network"); }
        };
        try { rec.start(); } catch { return fail("no_start"); }
        try { opts.onStart?.(); } catch { /* ignore */ }
        const t0 = now();
        if (analyser) {
          poll = setI(() => {
            if (finished) return;
            analyser.getByteTimeDomainData(buf);
            let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
            const verdict = vad.feed(Math.sqrt(sum / buf.length), now());
            if (verdict !== "wait") { clearI(poll); poll = null; stopRec(); }
          }, POLL_MS);
        } else {
          // no way to measure the level: record a fixed 5 s turn (or until she taps the orb), and treat it as heard
          poll = setI(() => { if (now() - t0 >= Math.min(5000, maxMs)) { clearI(poll); poll = null; vad.feed(1, 0); vad.feed(1, 1); stopRec(); } }, 200);
        }
      })().catch(() => fail("no_start"));

      return {
        promise,
        cancel() { aborted = true; discard = true; stopRec(); done(empty({ error: "aborted" })); },
        stopNow() { if (rec && !finished) { stopRec(); } },
      };
    },
  };
}

/**
 * The ONE entry point. stt.js calls it (only when the URL asks for ?stt=sarvam): registers the engine if, and only if, the server says third-party voice
 * is on and this browser can record. Returns true when registered. Any problem returns false and changes nothing.
 * `stt` = { registerEngine, unregisterEngine } from ./stt.js. `deps` is for tests.
 */
export async function registerIfAllowed(stt, deps = {}) {
  try {
    const search = deps.search ?? globalThis.location?.search ?? "";
    const storage = deps.storage ?? safeStorage();
    if (!requested(search, storage)) return false;
    if ((new URLSearchParams(search).get("stt") || "").toLowerCase() === "off") return false;
    if (!(deps.browserCapable ?? browserCapable)()) return false;
    const cfg = deps.config ?? (await (await (deps.fetch ?? globalThis.fetch)("/api/config", { cache: "no-store" })).json());
    if (cfg?.thirdPartyVoice !== true) return false;
    if (!stt || typeof stt.registerEngine !== "function") return false;
    stt.registerEngine("sarvam", createAdapter({ onDead: () => { try { stt.unregisterEngine?.("sarvam"); } catch { /* ignore */ } }, ...(deps.env || {}) }));
    return true;
  } catch { return false; }
}
