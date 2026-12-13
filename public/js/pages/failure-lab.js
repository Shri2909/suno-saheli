// Failure Lab (H5, lane P): four switches that SIMULATE a failure in THIS tab only, then run the product's real rules and real prompt lines to show the fallback and that a verdict is still reached.
// Nothing is sent to a server, nothing is stored, no real microphone or speaker is touched. The network step is a real request through a tab-local wrapper that delays or refuses it.
// DRAFT wording. Playbook 1.2.19 "I have a backup in case my build doesn't work, because most demos don't work."
import { runText } from "../shared/adversarial.js";
import { prompt } from "../voice/prompts.js";
import { BANNERS } from "../capabilities.js";

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
export const SLOW_MS = 3000;
export const SWITCHES = [
  ["speech", "Speech off", "Like ?stt=off: the recogniser is not available."],
  ["sound", "No sound", "The speaker is silent: every spoken line must be readable."],
  ["slow", "Slow server", `The server answers after ${SLOW_MS / 1000} s.`],
  ["offline", "Offline", "The network refuses every request."],
];

/** A tab-local fetch wrapper: never touches window.fetch. */
export function labFetch(sw) {
  return async (url) => {
    if (sw.offline) throw new TypeError("Failed to fetch (simulated offline)");
    if (sw.slow) await new Promise((r) => setTimeout(r, SLOW_MS));
    return fetch(url, { cache: "no-store" });
  };
}

export function failureLab(mount) {
  const s = el("section", "c-bench__sec"); s.id = "failure-lab";
  s.append(el("h2", "c-bench__h", "Failure Lab: break the conditions, watch the fallback"));
  s.append(el("p", "c-bench__label", "SIMULATED failure, this tab only. Nothing is sent or saved. The rules and the spoken lines are the real ones; no microphone or speaker is used."));
  const sw = { speech: false, sound: false, slow: false, offline: false };
  const row = el("div", "c-bench__chips");
  for (const [id, label, hint] of SWITCHES) {
    const b = el("button", "c-chip c-chip--try", `${label}: off`); b.type = "button"; b.id = `lab-sw-${id}`; b.title = hint; b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => { sw[id] = !sw[id]; b.setAttribute("aria-pressed", String(sw[id])); b.textContent = `${label}: ${sw[id] ? "ON" : "off"}`; });
    row.append(b);
  }
  const form = el("div", "c-bench__form");
  const input = el("input", "c-bench__input"); input.id = "lab-phrase"; input.value = "khoon aa raha hai"; input.setAttribute("aria-label", "Phrase for the lab");
  const run = el("button", "c-btn c-btn--primary", "Run with these failures"); run.type = "button"; run.id = "lab-run";
  form.append(input, run);
  const out = el("div", "c-bench__out"); out.id = "lab-result"; out.setAttribute("aria-live", "polite");
  s.append(row, form, out); mount.append(s);
  const line = (id, ok, text) => { const p = el("p", `c-bench__line ${ok ? "is-ok" : "is-bad"}`, `${ok ? "✓" : "!"} ${text}`); p.dataset.lab = id; out.append(p); return p; };
  run.addEventListener("click", async () => {
    run.disabled = true; out.replaceChildren();
    const on = Object.entries(sw).filter(([, v]) => v).map(([k]) => k);
    // 1. the verdict does not wait for speech, sound or network: it is computed first, in this browser
    const phrase = input.value.trim() || "khoon aa raha hai";
    const r = runText(phrase, 8, null);
    line("verdict", r.level !== "GREEN" || r.reasons.includes("SCREEN_CLEAR"), `Verdict ${r.level} reached in ${r.ms.toFixed(2)} ms from the typed phrase, before any speech, sound or network step. Rules: ${r.reasons.join(", ") || "none"}.`);
    // 2. speech
    if (sw.speech) { const b = BANNERS.voice_off; line("speech", true, `Speech is off. The app's own banner says: "${b.en}" The typed box and the picture tiles carry the same phrase to the same rules.`); }
    else line("speech", true, "Speech is on (the lab does not open a microphone). With it off the typed box and tiles give the same verdict: switch it to see the banner.");
    // 3. sound
    const red = prompt("M_RED"), saved = prompt("M_SENT_SAVED_RED");
    if (sw.sound) line("sound", true, `No sound. The line is shown as text: "${r.level === "RED" ? red.en.replace("{sign}", "This") : saved.en}" (Hindi: ${r.level === "RED" ? red.hi.replace("{S_…}", "यह") : saved.hi}).`);
    else line("sound", true, `Sound on (nothing is played here). The same line is also written: "${saved.en}"`);
    // 4. network
    const t0 = performance.now(); const f = labFetch(sw);
    const net = line("network", true, sw.slow ? `Waiting for the slow server (${SLOW_MS / 1000} s)…` : "Asking the server…");
    try { const resp = await f("/health"); const ms = Math.round(performance.now() - t0); net.textContent = `✓ Server answered (${resp.status}) after ${ms} ms${sw.slow ? ". The verdict above did not wait for it." : "."}`; }
    catch { net.className = "c-bench__line is-bad"; net.textContent = `! The server could not be reached (simulated). The real app keeps the report in its outbox on the phone and says: "${saved.en}" It is shown as sent only after the server confirms.`; }
    const sum = el("p", "c-bench__sub", `SIMULATED, this tab only. Failures on: ${on.length ? on.join(", ") : "none"}. Verdict reached: ${r.level}. Reached with the fallback shown above.`); sum.id = "lab-summary"; out.append(sum);
    run.disabled = false;
  });
  return s;
}
