// Suno Saheli — voice output chain (D08 §2): committed MP3 -> Sarvam (key set) -> speechSynthesis hi voice -> text + chime.
// say() ALWAYS resolves, within (maxSec + 1.5) s (watchdog). Text is always on screen (the caller shows it first).
import { prompt, fill } from "./prompts.js";
import { playUrl, isUnlocked, stop as stopAudio, getRate } from "./audio.js";
import { earcon, setDucked } from "./earcons.js";
import { C, config } from "../config.js";

let manifest = null; // which MP3s exist (avoids 404s for missing files)
let synthDead = false, stalls = 0;
let token = 0;

/** True if a committed /audio/ file exists (per manifest.json) — so a missing recording never causes a 404. */
export async function audioExists(url) {
  if (!url.startsWith("/audio/")) return true;
  await hasMp3("__load__");
  return manifest.has(url.slice("/audio/".length));
}

async function hasMp3(id) {
  if (!manifest) {
    try { manifest = new Set((await (await fetch("/audio/manifest.json", { cache: "no-store" })).json()).files || []); }
    catch { manifest = new Set(); }
  }
  return manifest.has(`${id}.mp3`);
}

function hiVoice() {
  if (!("speechSynthesis" in globalThis)) return null;
  const vs = speechSynthesis.getVoices();
  return vs.find((v) => /^hi(-|_|$)/i.test(v.lang) && /female|swara|kalpana|lekha|google/i.test(v.name)) ||
    vs.find((v) => /^hi(-|_|$)/i.test(v.lang)) || null;
}

/** S2: does this phone have a Hindi speech voice? (the sound check and the "not spoken" warning ask this) */
export const hasHindiVoice = () => !!hiVoice();

function synth(text, maxSec) {
  return new Promise((resolve) => {
    const v = hiVoice();
    if (!v || synthDead) return resolve(false);
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = v.lang; u.rate = C.TTS_RATE * getRate();
      let done = false;
      const end = (ok) => { if (done) return; done = true; clearTimeout(t); resolve(ok); };
      // Chrome sometimes never fires onend: the watchdog resolves and counts a stall.
      const budget = Math.max(maxSec, text.length * 0.11) / getRate() + C.TTS_WATCHDOG_EXTRA_S; // long lines get the time they need
      const t = setTimeout(() => { if (++stalls >= 3) synthDead = true; speechSynthesis.cancel(); end(true); }, budget * 1000);
      u.onend = () => { stalls = 0; end(true); };
      u.onerror = () => end(false);
      speechSynthesis.speak(u);
    } catch { resolve(false); }
  });
}

async function sarvam(text) {
  if (config()?.sarvam !== "set") return false;
  try {
    const r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    if (!r.ok) return false;
    const { audioBase64, mime } = await r.json();
    const res = await playUrl(`data:${mime};base64,${audioBase64}`);
    return res.ok;
  } catch { return false; }
}

/**
 * Speak a prompt id (with slots) or a raw {hi,ro,en} line. Returns {ok, tier, text}.
 * tier: "mp3" | "sarvam" | "synth" | "text" | "locked" | "cancelled"
 */
export async function say(idOrLine, slots = {}) {
  const my = ++token;
  const p = typeof idOrLine === "string" ? prompt(idOrLine) : { id: null, maxSec: 6, src: "tts", ...idOrLine };
  const text = typeof idOrLine === "string" ? fill(p, slots) : idOrLine;
  if (p.showOnly) return { ok: true, tier: "text", text };
  if (!isUnlocked()) return { ok: true, tier: "locked", text };
  setDucked(true);
  try {
    // tier 1: committed recording (fixed lines only; mp3+slot plays the fragment, 150 ms, then the line)
    if (p.id && (p.src === "mp3" || p.src === "mp3+slot") && await hasMp3(p.id)) {
      const frag = p.src === "mp3+slot" && slots.sign && await hasMp3(slots.sign) ? slots.sign : null;
      const fragFirst = p.hi.trim().startsWith("{S_"); // "{sign} — it is a danger sign" vs "pregnant, 8th month — {sign}"
      const gap = () => new Promise((r) => setTimeout(r, 150));
      if (frag && fragFirst) { await playUrl(`/audio/${frag}.mp3`, { timeoutMs: 4000 }); await gap(); }
      if (my !== token) return { ok: false, tier: "cancelled", text };
      // a recording ends on its own (onended); the timeout is only a guard against a stalled player
      const r = await playUrl(`/audio/${p.id}.mp3`, { timeoutMs: Math.max(p.maxSec + C.TTS_WATCHDOG_EXTRA_S, 12) * 1000 });
      if (frag && !fragFirst && r.ok && my === token) { await gap(); await playUrl(`/audio/${frag}.mp3`, { timeoutMs: 4000 }); }
      if (my !== token) return { ok: false, tier: "cancelled", text };
      if (r.ok) return { ok: true, tier: "mp3", text };
    }
    if (my !== token) return { ok: false, tier: "cancelled", text };
    // tier 2: Sarvam (only when the server reports the key is set)
    if (await sarvam(text.hi)) return { ok: true, tier: "sarvam", text };
    if (my !== token) return { ok: false, tier: "cancelled", text };
    // tier 3: browser Hindi voice
    if (await synth(text.hi, p.maxSec || 6)) return { ok: true, tier: "synth", text };
    // tier 4: text only (already on screen) + a soft chime. Hold the line for reading time, so it is never
    // skipped in 0 ms (a cancel — tap or barge-in — ends the wait at once).
    setDucked(false);
    earcon("heard");
    const readMs = Math.min(7000, Math.max(1800, 65 * (text.hi || "").length));
    const t0 = Date.now();
    while (Date.now() - t0 < readMs && my === token) await new Promise((r) => setTimeout(r, 100));
    if (my !== token) return { ok: false, tier: "cancelled", text };
    return { ok: true, tier: "text", text };
  } finally { setDucked(false); }
}

/** Stop whatever is speaking (barge-in by tap). */
export function cancel() {
  token++;
  try { speechSynthesis?.cancel(); } catch { /* ignore */ }
  stopAudio();
  setDucked(false);
}
