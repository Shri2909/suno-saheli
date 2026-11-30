// Suno Saheli — five WebAudio earcons (D00 §5.7). No files. Master gain 0.5; 250 ms debounce; ducked during speech.
import { context, isUnlocked } from "./audio.js";
import { C } from "../config.js";

const last = {};
let ducked = false;
let suppressListen = false;
export const setDucked = (v) => { ducked = v; };
/** Android Chrome beeps when recognition starts, so our `listen` earcon is suppressed there. */
export const setSuppressListen = (v) => { suppressListen = v; };

function tone(c, { type = "sine", freq, start, dur, gain = 1, freqEnd }) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (freqEnd) o.frequency.linearRampToValueAtTime(freqEnd, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(0.5 * gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(c.destination);
  o.start(start);
  o.stop(start + dur + 0.02);
}

const SOUNDS = {
  listen: (c, t) => { tone(c, { freq: 660, start: t, dur: 0.09 }); tone(c, { freq: 880, start: t + 0.11, dur: 0.09 }); },
  // "your turn": two short rising notes, used for nothing else (plays when the mic is truly live)
  tick: (c, t) => { tone(c, { freq: 880, start: t, dur: 0.06, gain: 0.45 }); tone(c, { freq: 1175, start: t + 0.07, dur: 0.07, gain: 0.45 }); },
  heard: (c, t) => tone(c, { freq: 1200, start: t, dur: 0.025, gain: 0.3 }),
  red: (c, t) => { for (let i = 0; i < 3; i++) tone(c, { type: "triangle", freq: 330, start: t + i * 0.28, dur: 0.16 }); },
  done: (c, t) => { tone(c, { freq: 523.25, start: t, dur: 0.25, gain: 0.6 }); tone(c, { freq: 659.25, start: t, dur: 0.25, gain: 0.6 }); },
  error: (c, t) => tone(c, { freq: 440, freqEnd: 330, start: t, dur: 0.3 }),
};

/** Play an earcon by name: listen | heard | red | done | error. */
export function earcon(name) {
  try {
    if (!SOUNDS[name] || !isUnlocked()) return;
    if (ducked && name !== "red") return;
    if ((name === "listen" || name === "tick") && suppressListen) return;
    const now = Date.now();
    if (now - (last[name] || 0) < C.EARCON_DEBOUNCE_MS) return;
    last[name] = now;
    const c = context();
    if (!c) return;
    SOUNDS[name](c, c.currentTime + 0.01);
    // a short haptic pulse on RED only, and only after a real tap (browsers block it otherwise)
    if (name === "red" && globalThis.navigator?.userActivation?.hasBeenActive) globalThis.navigator.vibrate?.([200, 100, 200]);
  } catch { /* audio is a bonus, never a blocker */ }
}
