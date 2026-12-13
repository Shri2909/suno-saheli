// Suno Saheli — single AudioContext, unlocked on the first user gesture; clip playback with progress.
let ctx = null;
let unlocked = false;
export const isUnlocked = () => unlocked;

export function context() {
  if (!ctx) { const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (AC) ctx = new AC(); }
  return ctx;
}

/** Call from a click/keydown handler. Resumes audio and warms up speech synthesis. */
export function unlock() {
  try {
    const c = context();
    if (c && c.state === "suspended") c.resume();
    if (!unlocked && "speechSynthesis" in globalThis) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      speechSynthesis.speak(u);
    }
  } catch { /* ignore */ }
  if (!unlocked) { try { globalThis.dispatchEvent?.(new Event("ss-unlocked")); } catch { /* old browser */ } }   // S2: the first unlock starts the pre-warm
  unlocked = true;
}

let current = null;
let rate = 1;
/** V2 "dheere": every clip played from now on is slower (0.5..1). setRate(1) restores. */
export const setRate = (r) => { rate = Math.min(1, Math.max(0.5, Number(r) || 1)); };
export const getRate = () => rate;
/** Play a URL. Resolves {ok, completed} — never rejects; stops after timeoutMs. onProgress(0..1). */
export function playUrl(url, { timeoutMs = 20000, onProgress } = {}) {
  stop();
  return new Promise((resolve) => {
    const a = new Audio(url);
    current = a;
    try { a.playbackRate = rate; a.preservesPitch = true; } catch { /* old browser */ }
    let done = false;
    const finish = (ok, completed) => { if (done) return; done = true; clearTimeout(t); a.onended = a.onerror = a.ontimeupdate = null; if (current === a) current = null; resolve({ ok, completed }); };
    const t = setTimeout(() => { a.pause(); finish(true, false); }, timeoutMs);
    a.onended = () => finish(true, true);
    a.onerror = () => finish(false, false);
    a.ontimeupdate = () => { if (onProgress && a.duration) onProgress(Math.min(1, a.currentTime / a.duration)); };
    a.play().catch(() => finish(false, false));
  });
}
export function stop() { if (current) { try { current.pause(); } catch { /* ignore */ } current.onended?.(); current = null; } }
export const playing = () => !!current;
