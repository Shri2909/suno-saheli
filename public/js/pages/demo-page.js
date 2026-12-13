// /demo: the presenter's one page (A4). Preflight light, browser probes, ONE "Start demo" tap (ASHA sandbox + sized mother popup), numbered script with timer, fallback sentences.
// DRAFT wording; nothing here is spoken to a mother. Everything it shows is read from the server (/api/preflight) or measured in THIS browser; it invents nothing.
// Playbook 2.3.11 "too many entry points"; 1.2.19 "I have a backup in case my build doesn't work, because most demos don't work."
import { showRibbon } from "./secure.js";
import { otherPhoneUrl, onLoopback, copyText, OTHER_ADDRESS_HELP } from "./demolink.js";
import { scorecard } from "./voice-score.js";
import { FALLBACKS } from "./demo-copy.js";

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const root = document.getElementById("demo");
showRibbon();

export const SCRIPT = [
  { id: "s1", sec: 20, say: "2 am near Gaya: Sunita has a blinding headache. Play the night picture and the role-play recording.", cue: "Mother window: tap the night picture, then Be Sunita." },
  { id: "s2", sec: 25, say: "She speaks, or taps a try-saying chip. Say: tiles give the same verdict when speech fails.", cue: "Say or tap 'sir mein bahut dard aur dhundhla dikh raha hai'." },
  { id: "s3", sec: 20, say: "The phone asks one read-back question for a life-critical word. Then RED.", cue: "Answer the read-back by voice or tap." },
  { id: "s4", sec: 30, say: "RED: two actions only. Tap 'let the family hear'. The family hears her own ASHA's recorded voice.", cue: "Tap quickly: the safe default is to call 102 by itself after a while." },
  { id: "s5", sec: 30, say: "Family answers by tile. The 102 card is simulated; say so.", cue: "Tap yes on the family tile, then Continue on the 102 card." },
  { id: "s6", sec: 20, say: "ASHA window: the case appeared live, no reload. Tap 'seen'.", cue: "ASHA window: the new case is pinned first with a pulsing outline." },
  { id: "s7", sec: 25, say: "Mother: 'on our way' then 'we arrived' (the arrival tap is never a closure).", cue: "The dashed line on the status board is the arrival tap." },
  { id: "s8", sec: 30, say: "ASHA closes only with a named facility and a read-back. Try 'private' once: it is refused.", cue: "Facility tiles: PHC, CHC or district hospital." },
  { id: "s9", sec: 25, say: "'Kuch aur?' Then /depth (ours vs borrowed) and /safety (known wrong, Failure Lab).", cue: "Open /depth and /safety in new tabs." },
];

const probes = [];   // { id, label, status: ok|warn|block|wait, detail }
const setProbe = (id, label, status, detail) => { const p = probes.find((x) => x.id === id); if (p) Object.assign(p, { status, detail }); else probes.push({ id, label, status, detail }); paintProbes(); };
const state = { pre: null, cfg: null, code: null, popup: null, popupName: "ss-mother", t0: 0, step: 0, stepAt: 0, starting: false };
let probeBody, light, lightText, lightSub;

async function J(u, ms = 8000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { cache: "no-store", signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); } }
async function post(path, body) { try { const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); let j = null; try { j = await r.json(); } catch { /* none */ } return { ok: r.ok, status: r.status, json: j }; } catch { return { ok: false, status: 0, json: { message: "Cannot reach the server." } }; } }

function paintProbes() {
  if (!probeBody) return;
  probeBody.replaceChildren();
  for (const p of probes) {
    const tr = el("tr"); tr.dataset.probe = p.id; tr.dataset.status = p.status;
    tr.append(el("td", null, { ok: "✓", warn: "!", block: "✗", wait: "…" }[p.status] || "?"), el("td", null, p.label), el("td", null, p.detail));
    probeBody.append(tr);
  }
  const blockers = probes.filter((p) => p.status === "block"), waiting = probes.filter((p) => p.status === "wait"), warns = probes.filter((p) => p.status === "warn");
  const st = blockers.length ? "notready" : waiting.length ? "checking" : "ready";
  light.dataset.state = st;
  lightText.textContent = st === "ready" ? "READY" : st === "notready" ? "NOT READY" : "CHECKING…";
  lightSub.textContent = blockers.length ? `Fix first: ${blockers.map((b) => b.label).join(", ")}.` : st === "checking" ? "Running the checks…" : warns.length ? `${warns.length} warning${warns.length === 1 ? "" : "s"}: the demo still runs; read them.` : "No blockers and no warnings.";
}

async function runProbes() {
  const t0 = performance.now();
  const [pre, cfg] = await Promise.all([J("/api/preflight"), J("/api/config")]);
  const ms = Math.round(performance.now() - t0);
  state.pre = pre; state.cfg = cfg;
  if (!pre || !cfg) { setProbe("server", "Server", "block", "The server did not answer. Restart it (npm start) and reload this page."); }
  else {
    setProbe("server", "Server", "ok", `answered in ${ms} ms · version ${pre.build.version} · build ${pre.build.hash} (${pre.build.files} files hashed)`);
    setProbe("frozen", "Engine files unchanged", pre.frozen.match ? "ok" : "block", pre.frozen.match ? `all ${pre.frozen.files.length} frozen engine files are byte-identical to the baseline` : `DIFFERENT from the baseline: ${pre.frozen.files.filter((f) => !f.identical).map((f) => f.file).join(", ")}`);
    const killed = pre.features.killed;
    setProbe("kill", "Kill switches", killed.length ? "warn" : "ok", killed.length ? `switched OFF by the operator: ${killed.join(", ")}` : "none switched off");
    setProbe("mentor", "One-tap demo", pre.features.mentor ? "ok" : "block", pre.features.mentor ? "the demo sandbox is switched on (mentor build)" : "the demo sandbox is OFF on this server (start with SS_SECURE=1 SS_MENTOR=1, or node tools/mentor-build.mjs)");
    const pr = pre.proof;
    setProbe("proof", "Proof counts", !pr.present ? "warn" : pr.passed === pr.suites ? "ok" : "block", !pr.present ? "no proof.json: run node tools/build-proof.mjs" : `${pr.passed} of ${pr.suites} suites passed in the last generated proof (${String(pr.generated).slice(0, 16).replace("T", " ")} UTC, mode ${pr.mode}); a build-time file, not a live run`);
  }
  // browser probes (this window only)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  setProbe("secure", "Secure origin", window.isSecureContext ? "ok" : "warn", window.isSecureContext ? `${location.origin} can use the microphone` : `${location.origin} is not secure: the mic is off here. Use http://localhost:${location.port || 80} on this laptop; on a phone use the dictation key card.`);
  setProbe("speech", "Speech recognition", SR ? "ok" : "warn", SR ? "this browser has a speech recogniser (in Chrome the audio goes to Google, so it needs the network)" : "none in this browser: tiles and the typed box give the same verdict");
  let perm = "unknown"; try { perm = (await navigator.permissions.query({ name: "microphone" })).state; } catch { /* Firefox */ }
  setProbe("mic", "Microphone permission (this address)", perm === "granted" ? "ok" : perm === "denied" ? "warn" : "warn", `${perm} on ${location.host}. The mother window runs on the OTHER address (${onLoopback() ? (location.hostname === "localhost" ? "127.0.0.1" : "localhost") : "same address"}), so the browser asks once more there: allow it before you start.`);
  const net = navigator.onLine !== false; const n0 = performance.now(); const h = await J("/health", 5000);
  setProbe("net", "Network", net && h ? "ok" : "block", net && h ? `online; /health answered in ${Math.round(performance.now() - n0)} ms` : "offline or the server is not answering");
  const hi = await new Promise((resolve) => { if (!("speechSynthesis" in window)) return resolve(null); const chk = () => speechSynthesis.getVoices().some((v) => /^hi(-|_|$)/i.test(v.lang)); if (chk()) return resolve(true); const t = setTimeout(() => resolve(chk()), 1200); speechSynthesis.addEventListener?.("voiceschanged", () => { clearTimeout(t); resolve(chk()); }, { once: true }); });
  setProbe("voice", "Hindi voice", hi ? "ok" : "warn", hi === null ? "no speech synthesis: prompts use the pre-recorded clips or show text" : hi ? "a Hindi voice is installed" : "no Hindi voice on this computer: the recorded prompts still play; anything else is shown as text");
  setProbe("audio", "Audio unlocked", "warn", "not tested yet: tap 'Test sound' (browsers play sound only after a tap)");
  setProbe("width", "Window size", window.innerWidth >= 700 ? "ok" : "warn", `this window is ${window.innerWidth} px wide; the mother popup opens at 412 x 860`);
}

function testSound(btn) {
  btn.disabled = true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 660; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.25);
    setTimeout(() => { setProbe("audio", "Audio unlocked", ctx.state === "running" ? "ok" : "warn", ctx.state === "running" ? "the audio engine is running: you should have heard a short beep. If you did not, check the volume." : `the audio engine is ${ctx.state}`); btn.disabled = false; }, 350);
  } catch { setProbe("audio", "Audio unlocked", "warn", "no audio engine here: every line is also shown as text"); btn.disabled = false; }
}

// ---------- start demo / start over
function openMother(code) {
  const url = onLoopback() ? otherPhoneUrl(code, "mother") : null;
  return url;
}
async function startDemo(fresh) {
  if (state.starting) return; state.starting = true;
  // the popup MUST be opened inside the tap (popup blockers); it gets its address once the sandbox exists
  let pop = null;
  if (onLoopback()) { try { pop = window.open("about:blank", state.popupName, "popup,width=412,height=860"); } catch { pop = null; } }
  const r = await post("/api/try", { role: "asha", fresh: !!fresh });
  state.starting = false;
  if (!r.ok) { try { pop?.close(); } catch { /* ignore */ } setNote(r.json?.message || "Could not start the demo.", true); return; }
  state.code = r.json.sandbox.code; state.popup = pop; state.t0 = Date.now(); state.step = 0; state.stepAt = Date.now();
  try { sessionStorage.setItem("ssDemo", state.code); } catch { /* private mode */ }
  const url = openMother(state.code);
  if (pop && url) { try { pop.location.href = url; } catch { /* ignore */ } }
  paintRun(); paintSteps();
  if (!pop || !url) setNote(onLoopback() ? "The browser blocked the mother window. Allow pop-ups for this site, or open the link below." : OTHER_ADDRESS_HELP, true);
  else setNote("Mother window opened. Allow the microphone there once. This window is the ASHA's session; open the ASHA screen with the button.", false);
}
let noteEl, runBox, timerEl, stepsEl;
const setNote = (t, warn) => { noteEl.textContent = t; noteEl.className = warn ? "dp-warn" : "dp-note"; };
function paintRun() {
  runBox.replaceChildren();
  if (!state.code) { runBox.append(el("p", "dp-note", "No demo running. READY must be green first.")); return; }
  const c = el("div", "dp-code", state.code); c.id = "demo-code"; runBox.append(c);
  const row = el("div", "dp-row");
  const asha = el("a", "dp-btn", "Open the ASHA screen ▸"); asha.href = "/asha"; asha.target = "_blank"; asha.rel = "noopener"; asha.id = "demo-open-asha";
  const mother = el("a", "dp-btn", "Open the mother window again ▸"); mother.id = "demo-open-mother"; const mu = openMother(state.code) || `/try?join=${state.code}&as=mother`; mother.href = mu; mother.target = "_blank"; mother.rel = "noopener";
  const cp = el("button", "dp-btn", "Copy code"); cp.type = "button"; cp.addEventListener("click", async () => { cp.textContent = (await copyText(state.code)) ? "Copied" : "Select the code and copy it"; });
  let armed = false; const so = el("button", "dp-btn", "Start over (new demo)"); so.type = "button"; so.id = "demo-start-over";
  so.addEventListener("click", () => { if (!armed) { armed = true; so.textContent = "Tap again: ends this demo for ALL windows"; setTimeout(() => { armed = false; so.textContent = "Start over (new demo)"; }, 6000); return; } armed = false; startDemo(true); });
  row.append(asha, mother, cp, so); runBox.append(row);
}
function fmt(ms) { const s = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }
function paintSteps() {
  stepsEl.replaceChildren();
  SCRIPT.forEach((s, i) => {
    const li = el("li"); li.dataset.step = s.id; if (i === state.step) li.dataset.now = "1"; if (i < state.step) li.dataset.done = "1";
    const over = i === state.step && state.t0 && Date.now() - state.stepAt > s.sec * 1000; if (over) li.dataset.over = "1";
    li.append(el("b", null, `${i + 1}. ${s.say}`), el("span", "dp-cue", `${s.cue} · about ${s.sec} s`));
    stepsEl.append(li);
  });
}
setInterval(() => { if (!state.t0) return; timerEl.textContent = `${fmt(Date.now() - state.t0)} elapsed · step ${state.step + 1} of ${SCRIPT.length}: ${fmt(Date.now() - state.stepAt)} of about ${fmt(SCRIPT[Math.min(state.step, SCRIPT.length - 1)].sec * 1000)}`; paintSteps(); }, 1000);

function build() {
  root.replaceChildren();
  root.append(el("h1", null, "Demo control"));
  light = el("div", "dp-light"); light.id = "demo-light"; light.dataset.state = "checking"; light.append(el("span", "dp-light__dot"));
  const lt = el("div"); lightText = el("span", null, "CHECKING…"); lightText.id = "demo-light-text"; lightSub = el("small", null, "Running the checks…"); lt.append(lightText, lightSub); light.append(lt); root.append(light);
  const c1 = el("section", "dp-card"); c1.append(el("h2", null, "1 · Preflight"));
  const t = el("table", "dp-probes"); probeBody = el("tbody"); t.append(probeBody); c1.append(t);
  const r1 = el("div", "dp-row"); const snd = el("button", "dp-btn", "🔊 Test sound"); snd.type = "button"; snd.id = "demo-test-sound"; snd.addEventListener("click", () => testSound(snd));
  const again = el("button", "dp-btn", "Check again"); again.type = "button"; again.id = "demo-recheck"; again.addEventListener("click", () => { probes.length = 0; probes.push({ id: "server", label: "Server", status: "wait", detail: "checking…" }); paintProbes(); runProbes(); });
  r1.append(snd, again); c1.append(r1); root.append(c1);
  const c2 = el("section", "dp-card"); c2.append(el("h2", null, "2 · Start"));
  const go = el("button", "dp-btn dp-btn--go", "▶ Start demo"); go.type = "button"; go.id = "demo-start"; go.addEventListener("click", () => startDemo(false));
  noteEl = el("p", "dp-note", "One tap: creates the ASHA sandbox and opens the mother in a sized window, already joined. Everyone in it is fictional; the 102 call is simulated.");
  runBox = el("div"); runBox.id = "demo-run"; c2.append(go, noteEl, runBox); root.append(c2);
  const c3 = el("section", "dp-card"); c3.append(el("h2", null, "3 · Script"));
  timerEl = el("div", "dp-timer", "00:00 elapsed"); timerEl.id = "demo-timer";
  const nav = el("div", "dp-row"); const nx = el("button", "dp-btn", "Next step ▸"); nx.type = "button"; nx.id = "demo-next"; nx.addEventListener("click", () => { if (!state.t0) { state.t0 = Date.now(); state.stepAt = Date.now(); } else if (state.step < SCRIPT.length - 1) { state.step++; state.stepAt = Date.now(); } paintSteps(); });
  const pv = el("button", "dp-btn", "◂ Back"); pv.type = "button"; pv.id = "demo-prev"; pv.addEventListener("click", () => { if (state.step > 0) { state.step--; state.stepAt = Date.now(); paintSteps(); } });
  nav.append(pv, nx); stepsEl = el("ol", "dp-steps"); stepsEl.id = "demo-steps"; c3.append(timerEl, nav, stepsEl); root.append(c3);
  const c4 = el("section", "dp-card"); c4.append(el("h2", null, "4 · If something fails, say this (DRAFT lines)")); c4.id = "demo-fallbacks";
  const ul = el("ul", "dp-fb"); for (const f of FALLBACKS) ul.append(el("li", null, f)); c4.append(ul); root.append(c4);
  const c5 = el("section", "dp-card"); c5.id = "demo-score"; c5.append(el("h2", null, "5 · Voice scorecard (this device, this tab group)"));
  c5.append(scorecard(() => state.popup)); root.append(c5);
  const links = el("div", "dp-links"); for (const [h, l] of [["/mentor", "Mentor card"], ["/depth", "Depth"], ["/safety", "Safety Bench and Failure Lab"], ["/try", "Entry page"]]) { const a = el("a", null, l); a.href = h; links.append(a); } root.append(links);
  paintRun(); paintSteps();
}
build();
probes.push({ id: "server", label: "Server", status: "wait", detail: "checking…" }); paintProbes();
runProbes();
