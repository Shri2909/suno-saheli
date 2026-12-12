// Suno Saheli — HF2 voice coverage meter. COUNTS ONLY: no words, no transcripts, no ids, no personal data.
// Playbook 1.1.1: "The tool must be voice-first, so end users give it input by voice."  Research R2-031: icons beat speech, so it is voice PLUS tiles.
//
// WHAT IS COUNTED
//   INPUT  one count per answered question or answered listening turn, by HOW it was answered:
//            voice  spoken (the recogniser returned words)        tile  a tap: picture tile, keypad digit, button, "try saying" chip
//            typed  typed text                                    auto  nobody answered (time-out) or the scripted demo ran by itself
//          The percentage denominator is VOICE-CAPABLE questions only: voice + tile + typed asked while the microphone was available.
//          Questions asked while voice was unavailable (no mic, consent declined, ?voice=off, ?stt=off) are counted apart as "unavailable".
//          "auto" never enters the denominator. A tap on a tile counts AGAINST the percentage on purpose: the number is honest, not flattering.
//   OUTPUT one count per spoken line, by tier that played it: mp3 (recording) | sarvam | tts (browser voice) | text (shown only, no sound).
//
// STORAGE  sessionStorage key "ss.coverage.v1" (this tab only). Disabled entirely by ?coverage=off (every call becomes a no-op).
// BADGE    a small live number, shown ONLY when the URL has ?coverage=1 (class-based CSS in /css/coverage.css, loaded from here).
//
// STABLE SHAPE of snapshot() (the /depth page imports this; do not rename fields):
//   {
//     v: 1, enabled: boolean,                       // enabled=false when ?coverage=off (all counts are then 0)
//     input: { voice, tile, typed, auto, unavailable, capable, pct },   // capable = voice + tile + typed ; pct = round(100 * voice / capable) or null
//     steps: [ { step, label, kind: "input" | "output", input: {voice, tile, typed, auto, unavailable, capable, pct},
//                output: { mp3, sarvam, tts, text, total } } ... ],       // loop order, see STEPS
//     output: { mp3, sarvam, tts, text, total, spoken, pctSpoken }       // spoken = mp3 + sarvam + tts ; pctSpoken = round(100 * spoken / total) or null
//   }
// record(step, mode, capable = true)  step in STEPS (unknown -> "other"), mode in voice|tile|typed|auto (anything else is ignored).
// recordOutput(tier, step?)           tier in mp3|sarvam|tts|text.
// Other exports: STEPS, KEY, snapshot, reset, enabled, badgeEnabled, mountBadge, stepForPrompt, modeForVia.
import { flags } from "./config.js";

export const KEY = "ss.coverage.v1";
export const MODES = ["voice", "tile", "typed", "auto"];
export const TIERS = ["mp3", "sarvam", "tts", "text"];
/** The loop, in order: mother speaks -> her questions -> read-back -> verdict -> RED choice -> family step -> barrier -> ASHA closes. */
export const STEPS = [
  { step: "mother_speaks", label: "Mother says what is happening", kind: "input" },
  { step: "mother_questions", label: "Saheli's danger questions", kind: "input" },
  { step: "readback", label: "Read-back of a danger word", kind: "input" },
  { step: "verdict", label: "Verdict spoken to her", kind: "output" },
  { step: "red_choice", label: "RED screen: ambulance or family", kind: "input" },
  { step: "family", label: "Do Awaazein: the family answers", kind: "input" },
  { step: "barrier", label: "What stops her from going", kind: "input" },
  { step: "asha_close", label: "ASHA closes on a named facility", kind: "input" },
  { step: "other", label: "Other lines", kind: "output" },
];
const STEP_IDS = new Set(STEPS.map((s) => s.step));

/** Which loop step a prompt id belongs to. Pure and total: unknown ids -> "other". */
export function stepForPrompt(id) {
  const s = typeof id === "string" ? id : "";
  if (s.startsWith("M_READBACK")) return "readback";
  if (/^M_(RED|YELLOW|GREEN|SENT)(_SOS|_REASSURE|_FAMILY|_HOLD|_LISTEN|_FITS|_GO|_CALLOUT|_SAFE|_PENDING|_SAVED|_RED|_YELLOW|_GENERIC)*$/.test(s) || s === "M_END") return "verdict";
  if (s.startsWith("M_Q_") || s.startsWith("M_GREEN") || s.startsWith("M_YN_") || s === "M_SCREEN_INTRO") return "mother_questions";
  if (s.startsWith("M_BARRIER") || s.startsWith("M_BAR_")) return "barrier";
  if (s.startsWith("M_HOME") || s.startsWith("M_INTAKE")) return "mother_speaks";
  if (s.startsWith("F_")) return "family";
  if (s.startsWith("A_")) return "asha_close";
  return "other";
}
/** The recogniser's `via` to a coverage mode. null = not an answer (cancelled, or the mic heard nothing). */
export function modeForVia(via, { hasText = true } = {}) {
  if (via === "speech") return hasText ? "voice" : null;
  if (via === "typed") return "typed";
  if (via === "tile" || via === "key" || via === "button" || via === "chip") return "tile";
  if (via === "timeout") return "auto";
  return null;
}

const blankIn = () => ({ voice: 0, tile: 0, typed: 0, auto: 0, unavailable: 0 });
const blankOut = () => ({ mp3: 0, sarvam: 0, tts: 0, text: 0 });
const blank = () => ({ v: 1, in: Object.fromEntries(STEPS.map((s) => [s.step, blankIn()])), out: Object.fromEntries(STEPS.map((s) => [s.step, blankOut()])) });

export const enabled = () => { try { return flags().coverage !== "off"; } catch { return true; } };
export const badgeEnabled = () => { try { return flags().coverage === "1"; } catch { return false; } };

let memory = null; // fallback when sessionStorage is blocked
function load() {
  try {
    const raw = globalThis.sessionStorage?.getItem(KEY);
    if (raw) { const o = JSON.parse(raw); if (o && o.v === 1 && o.in && o.out) return o; }
  } catch { /* storage blocked or damaged: start again */ }
  return memory || blank();
}
function save(o) {
  memory = o;
  try { globalThis.sessionStorage?.setItem(KEY, JSON.stringify(o)); } catch { /* counts stay in memory for this page */ }
}
const num = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const pct = (a, b) => (b > 0 ? Math.round((100 * a) / b) : null);

export function record(step, mode, capable = true) {
  if (!enabled() || !MODES.includes(mode)) return false;
  const st = STEP_IDS.has(step) ? step : "other";
  const o = load();
  const row = (o.in[st] ||= blankIn());
  if (mode === "auto") row.auto++;
  else if (capable === false) row.unavailable++; // the mic was not available: never part of the denominator
  else row[mode]++;
  save(o);
  paint();
  return true;
}
export function recordOutput(tier, step = "other") {
  if (!enabled() || !TIERS.includes(tier)) return false;
  const st = STEP_IDS.has(step) ? step : "other";
  const o = load();
  (o.out[st] ||= blankOut())[tier]++;
  save(o);
  paint();
  return true;
}
export function reset() { memory = blank(); try { globalThis.sessionStorage?.removeItem(KEY); } catch { /* ignore */ } paint(); }

function inputRow(r = blankIn()) {
  const voice = num(r.voice), tile = num(r.tile), typed = num(r.typed), auto = num(r.auto), unavailable = num(r.unavailable);
  const capable = voice + tile + typed;
  return { voice, tile, typed, auto, unavailable, capable, pct: pct(voice, capable) };
}
function outputRow(r = blankOut()) {
  const mp3 = num(r.mp3), sarvam = num(r.sarvam), tts = num(r.tts), text = num(r.text);
  return { mp3, sarvam, tts, text, total: mp3 + sarvam + tts + text };
}
export function snapshot() {
  const on = enabled();
  const o = on ? load() : blank();
  const steps = STEPS.map((s) => ({ step: s.step, label: s.label, kind: s.kind, input: inputRow(o.in[s.step]), output: outputRow(o.out[s.step]) }));
  const sum = (f) => steps.reduce((a, s) => a + f(s), 0);
  const input = inputRow({ voice: sum((s) => s.input.voice), tile: sum((s) => s.input.tile), typed: sum((s) => s.input.typed), auto: sum((s) => s.input.auto), unavailable: sum((s) => s.input.unavailable) });
  const out = outputRow({ mp3: sum((s) => s.output.mp3), sarvam: sum((s) => s.output.sarvam), tts: sum((s) => s.output.tts), text: sum((s) => s.output.text) });
  const spoken = out.mp3 + out.sarvam + out.tts;
  return { v: 1, enabled: on, input, steps, output: { ...out, spoken, pctSpoken: pct(spoken, out.total) } };
}

// ---------------------------------------------------------------- the badge (only with ?coverage=1)
let badge = null;
export function badgeText(s = snapshot()) {
  const i = s.input;
  const head = i.capable ? `Voice input ${i.pct}% (${i.voice} of ${i.capable})` : "Voice input: no data yet";
  const o = s.output;
  return `${head} · Spoken lines ${o.total ? `${o.pctSpoken}% (${o.spoken} of ${o.total})` : "no data yet"}`;
}
function paint() {
  try { if (badge && badge.isConnected) badge.textContent = badgeText(); } catch { /* the badge is only a display */ }
}
export function mountBadge() {
  try {
    if (badge || !badgeEnabled() || !enabled() || typeof document === "undefined" || !document.body) return null;
    if (!document.querySelector("link[data-coverage-css]")) {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.href = new URL("../css/coverage.css", import.meta.url).href; l.dataset.coverageCss = "1";
      document.head.append(l);
    }
    badge = document.createElement("div");
    badge.className = "cv-badge";
    badge.id = "coverage-badge";
    badge.setAttribute("role", "status");
    badge.setAttribute("aria-live", "off");
    document.body.append(badge);
    paint();
    return badge;
  } catch { return null; }
}
try {
  if (typeof document !== "undefined" && badgeEnabled()) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountBadge, { once: true });
    else mountBadge();
  }
} catch { /* never break a page */ }
