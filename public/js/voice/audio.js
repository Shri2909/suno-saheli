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
  unlocked = true;
}

let current = null;
/** Play a URL. Resolves {ok, completed} — never rejects; stops after timeoutMs. onProgress(0..1). */
export function playUrl(url, { timeoutMs = 20000, onProgress } = {}) {
  stop();
  return new Promise((resolve) => {
    const a = new Audio(url);
    current = a;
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
