// Suno Saheli — constants (D00 §5.9; every number is listed in the README "Limits" section).
export const C = Object.freeze({
  NO_SPEECH_MS: 6000,
  MAX_SPEECH_MS: 20000,
  END_OF_TURN_MS: 1200, // the turn ends this long after her words stop (desktop)
  END_OF_TURN_FILLER_MS: 2000, // ...or this long after a filler word like "और"
  STT_CONTINUOUS: true, // kill switch: false = single-shot recognition (Chrome decides the end)
  STT_MAX_RESTARTS: 3,
  STT_ENGINE: "", // "" = Chrome Web Speech (the default). A name registered with stt.registerEngine() is used ONLY if set here or by ?stt=<name>
  MIC_OPEN_DELAY_MS: 150,
  CONF_MIN: 0.6,
  MAX_RETRIES: 2,
  RED_TURNS_MAX: 3,
  VERDICT_TARGET_MS: 800,
  THINK_MIN_MS: 250,
  THINK_MAX_MS: 1500,
  RED_CALLOUT_SILENCE_MS: 10000,
  RED_CALLOUTS_MAX: 2,
  FAMILY_LISTEN_MS: 8000,
  REFUSALS_TO_ESCALATE: 2,
  BARRIER_LISTEN_MS: 6000,
  REC_TARGET_MS: 12000,
  REC_MAX_MS: 15000,
  TTS_RATE: 0.85,
  TTS_WATCHDOG_EXTRA_S: 1.5,
  CLIP_FAIL_MS: 300,
  EARCON_DEBOUNCE_MS: 250,
  POLL_MS: 5000,
  CLOCK_SKIP_HOURS: 24,
  DEFAULT_MONTHS: 8,
});

let cfg = null;
/** Server config (once): version, sarvam "set"/"not set", ashas, demoMother, ashaMessages, clock offset. */
export async function loadConfig() {
  if (cfg) return cfg;
  try {
    const r = await fetch("/api/config", { cache: "no-store" });
    cfg = await r.json();
  } catch {
    cfg = { version: "?", sarvam: "not set", ashas: [], demoMother: null, ashaMessages: {}, clockOffsetMs: 0, offline: true };
  }
  return cfg;
}
export const config = () => cfg;

// Per-viewer preference (captions language). localStorage may throw: always fall back to memory.
const mem = {};
export const prefs = {
  /** This page's memory is the authoritative copy: every set() lands in it first, so it is never older than storage. Storage only seeds it
   *  (first read after a reload). A phone whose storage fills up mid-journey therefore still sends every record that is waiting.
   *  A copy is returned, so a caller can never change the memory by accident. */
  get(key, dflt) {
    if (Object.hasOwn(mem, key)) return JSON.parse(JSON.stringify(mem[key]));
    try { const v = localStorage.getItem(key); if (v != null) { mem[key] = JSON.parse(v); return JSON.parse(v); } } catch { /* blocked */ }
    return dflt;
  },
  /** Returns true when the value reached localStorage; false = memory only (it is lost if the page closes). */
  set(key, val) { mem[key] = val; try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch { return false; } },
  del(key) { delete mem[key]; try { localStorage.removeItem(key); } catch { /* ignore */ } },
  /** Forget everything this app keeps on the phone (memory AND storage) whose key starts with the prefix. */
  clearAll(prefix) {
    for (const k of Object.keys(mem)) if (k.startsWith(prefix)) delete mem[k];
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k); } catch { /* blocked */ }
  },
};

// ---------------------------------------------------------------- client switches (RB4, see docs/KILL_SWITCHES.md)
// Read from the URL of THIS page: ?voice=off  ?stt=off | ?stt=<engine name>  ?coverage=off | ?coverage=1
// The three safe switches (voice=off, stt=off, coverage=off, coverage=1) stick for this browser tab (sessionStorage), so the family step and the
// ASHA pane inside the same tab obey them too. "?voice=on", "?stt=default", "?coverage=0" clear them. An engine name never sticks.
const FLAGS_KEY = "ss.flags.v1";
const FLAG_NAMES = ["voice", "stt", "coverage"];
const FLAG_CLEAR = new Set(["", "on", "default", "0", "auto"]);
const FLAG_STICKY = { voice: (v) => v === "off", stt: (v) => v === "off", coverage: (v) => v === "off" || v === "1" };
export function flags(search) {
  const out = { voice: "", stt: "", coverage: "" };
  let q, stored = {};
  try { q = new URLSearchParams(search ?? globalThis.location?.search ?? ""); } catch { q = new URLSearchParams(""); }
  const useStore = search === undefined;
  if (useStore) { try { stored = JSON.parse(globalThis.sessionStorage?.getItem(FLAGS_KEY) || "{}") || {}; } catch { stored = {}; } }
  let dirty = false;
  for (const k of FLAG_NAMES) {
    if (q.has(k)) {
      const raw = String(q.get(k) ?? "").trim().toLowerCase().slice(0, 24);
      out[k] = FLAG_CLEAR.has(raw) ? "" : raw;
      if (out[k] && FLAG_STICKY[k](out[k])) { if (stored[k] !== out[k]) { stored[k] = out[k]; dirty = true; } }
      else if (k in stored) { delete stored[k]; dirty = true; }
    } else out[k] = typeof stored[k] === "string" ? stored[k] : "";
  }
  if (useStore && dirty) { try { globalThis.sessionStorage?.setItem(FLAGS_KEY, JSON.stringify(stored)); } catch { /* storage blocked: the URL still works for this page */ } }
  return out;
}
