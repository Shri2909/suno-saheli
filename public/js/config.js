// Suno Saheli — constants (D00 §5.9; every number is listed in the README "Limits" section).
export const C = Object.freeze({
  NO_SPEECH_MS: 5000,
  MAX_SPEECH_MS: 15000,
  END_OF_TURN_MS: 1200,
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
  get(key, dflt) { try { const v = localStorage.getItem(key); return v == null ? dflt : JSON.parse(v); } catch { return mem[key] ?? dflt; } },
  set(key, val) { mem[key] = val; try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* memory only */ } },
  del(key) { delete mem[key]; try { localStorage.removeItem(key); } catch { /* ignore */ } },
};
