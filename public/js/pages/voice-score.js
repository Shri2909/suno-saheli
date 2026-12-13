// W2 voice scorecard (DRAFT): numbers measured on THIS device. Counts only: no words, no transcripts, no ids.
// Source 1: the mother window posts voice-coverage counts (sessionStorage of its own tab) to this page via postMessage; this page accepts them only from the popup it opened.
// Source 2: the rules' own evaluation time, measured here by running the same shared modules in this browser.
// NOT measured (said on the card): end-of-speech to verdict (needs a real microphone session), the ASHA role's voice share, noise floor.
// Playbook 1.2.17 "You're not building a voice AI research lab." This is a counter, not a benchmark.
import { runText } from "../shared/adversarial.js";
import { coverage, coverageLine } from "../voice-paths.js";
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

export function rulesLatencyMs(n = 40) {
  const phrases = ["khoon aa raha hai", "sir mein bahut dard aur dhundhla dikh raha hai", "sab theek hai bas thoda sa dard", "saans nahi aa rahi"];
  const t = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); runText(phrases[i % phrases.length], 8, null); t.push(performance.now() - a); }
  t.sort((x, y) => x - y); return { median: t[Math.floor(t.length / 2)], max: t[t.length - 1], n };
}
const pct = (a, b) => (b > 0 ? `${Math.round((100 * a) / b)}%` : "no data yet");

export function scorecard(getPopup) {
  const box = el("div"); box.id = "voice-score";
  const tbl = el("table", "dp-score"); const body = el("tbody"); tbl.append(body);
  const rows = {};
  const row = (id, label) => { const tr = el("tr"); tr.dataset.score = id; const v = el("td", null, "…"); tr.append(el("td", null, label), v); body.append(tr); rows[id] = v; };
  row("rules", "Rules evaluation time (this browser, the same shared code the app runs)");
  row("input", "Mother: answers by voice vs tap vs typed (voice share of voice-capable answers)");
  row("output", "Mother: spoken lines by tier (pre-rendered clip / browser voice / text only)");
  row("paths", "Core steps that accept voice input (a static map of the screens, checked against the source by tests/extra/voicepaths.mjs)");
  row("verdict", "End of speech to verdict");
  row("asha", "ASHA role voice share");
  row("noise", "Noise floor");
  const r = rulesLatencyMs();
  rows.rules.textContent = `median ${r.median.toFixed(2)} ms, worst ${r.max.toFixed(2)} ms over ${r.n} runs (rules only: the recogniser's own wait and network time are not in this number)`;
  { const c = coverage(); rows.paths.textContent = ["mother", "family", "asha"].map((r) => coverageLine(r, c)).join(" | "); }
  rows.verdict.textContent = "not measured: needs a real microphone session with Chrome's recogniser";
  rows.asha.textContent = "not measured: the ASHA window does not report counts";
  rows.noise.textContent = "not measured here";
  rows.input.textContent = "waiting for the mother window (start the demo, then answer one question)";
  rows.output.textContent = "waiting for the mother window";
  const note = el("p", "dp-note", "Counts come from the mother window of THIS demo only. A tap on a picture counts against the voice share on purpose. Pre-rendered clips are synthetic Hindi (not a human voice) except the one role-play recording.");
  window.addEventListener("message", (ev) => {
    const pop = typeof getPopup === "function" ? getPopup() : null;
    if (!pop || ev.source !== pop) return;
    const s = ev.data && ev.data.ssScore; if (!s || typeof s !== "object" || !s.input || !s.output) return;
    const i = s.input, o = s.output;
    rows.input.textContent = `voice ${i.voice}, tap ${i.tile}, typed ${i.typed}, no answer ${i.auto}, mic unavailable ${i.unavailable}: voice share ${i.pct == null ? "no data yet" : i.pct + "%"} of ${i.capable} voice-capable answers`;
    rows.output.textContent = `clip ${o.mp3}, other recogniser tier ${o.sarvam}, browser voice ${o.tts}, text only ${o.text}: spoken ${pct(o.spoken, o.total)} of ${o.total} lines`;
  });
  box.append(tbl, note); return box;
}
