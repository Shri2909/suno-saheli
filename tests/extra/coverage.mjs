#!/usr/bin/env node
// HF2 voice coverage meter. Playbook 1.1.1: "The tool must be voice-first, so end users give it input by voice."  Research R2-031: icons beat speech, so voice PLUS tiles.
//   Part A (node): the module's counting, shape, privacy and kill switch, against a fake sessionStorage.
//   Part B (headless Chrome, the real page and the real engine.ask with a FAKE recogniser): a spoken answer counts as voice, a tap and a typed answer do not,
//           the badge shows only with ?coverage=1, nothing the mother says is stored, and a broken sessionStorage cannot break a turn.
// IMPORTANT LIMITS: desktop headless Chrome, not a phone; the recogniser is a fake (no real speech is recognised); counts prove the counting, not that voice works for real mothers.
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/coverage.mjs        Ports: server 4005, Chrome 9360.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4005, DBG = 9360, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ Part A: the module in node
console.log("A: module (node, fake sessionStorage)");
const store = new Map();
globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.location = { search: "" };
const modUrl = new URL("../../public/js/voice-coverage.js", import.meta.url).href;
const M = await import(modUrl);
M.reset();
let s = M.snapshot();
ok(s.v === 1 && s.enabled === true && Array.isArray(s.steps) && s.steps.length === M.STEPS.length, "snapshot shape: v, enabled, steps[]");
ok(s.input.capable === 0 && s.input.pct === null && s.output.total === 0 && s.output.pctSpoken === null, "empty: no percentage invented (null), not 0 or 100");
ok(s.steps.every((r) => r.input && r.output && typeof r.label === "string" && ["input", "output"].includes(r.kind)), "every row has step, label, kind, input, output");
ok(["mother_speaks", "mother_questions", "readback", "verdict", "red_choice", "family", "barrier", "asha_close"].every((id) => s.steps.some((r) => r.step === id)), "the loop steps are all present");

for (const m of ["voice", "voice", "voice", "tile", "typed", "auto"]) M.record("mother_questions", m);
M.record("family", "voice", false);          // the mic was not available: apart from the denominator
M.record("family", "tile", false);
M.record("asha_close", "tile");
s = M.snapshot();
ok(s.input.voice === 3 && s.input.tile === 2 && s.input.typed === 1 && s.input.auto === 1 && s.input.unavailable === 2, "counts by mode", JSON.stringify(s.input));
ok(s.input.capable === 6 && s.input.pct === 50, "percentage = voice / voice-capable (3 of 6 = 50), auto and unavailable excluded", JSON.stringify(s.input));
ok(s.steps.find((r) => r.step === "mother_questions").input.pct === 60, "per-step percentage (3 of 5 = 60)");
ok(s.steps.find((r) => r.step === "family").input.capable === 0 && s.steps.find((r) => r.step === "family").input.pct === null, "a step with no voice-capable question has pct null");

M.record("mother_speaks", "dictation");      // unknown mode
M.record("not a step with some words", "voice");   // unknown step falls to "other"
M.recordOutput("mp3", "verdict"); M.recordOutput("mp3", "verdict"); M.recordOutput("tts", "family"); M.recordOutput("text", "asha_close"); M.recordOutput("laser");
s = M.snapshot();
ok(s.input.voice === 4 && s.steps.find((r) => r.step === "other").input.voice === 1, "unknown step is filed under 'other'; an unknown mode is ignored");
ok(s.output.total === 4 && s.output.spoken === 3 && s.output.pctSpoken === 75 && s.output.mp3 === 2, "output tiers counted apart (mp3, tts, text), unknown tier ignored", JSON.stringify(s.output));
ok(s.steps.find((r) => r.step === "verdict").output.mp3 === 2, "output is kept per step");

const raw = store.get(M.KEY) || "";
ok(M.KEY === "ss.coverage.v1" && raw.length > 10, "persisted in sessionStorage under ss.coverage.v1");
ok(!/some words|dictation|laser/.test(raw) && /^[\x20-\x7e]*$/.test(raw) && JSON.parse(raw).v === 1, "storage holds counts only: no free text ever reaches it");
const keysOk = (o) => Object.entries(o).every(([k, v]) => /^[a-z_0-9]+$/.test(k) && (typeof v === "number" || (typeof v === "object" && keysOk(v))));
ok(keysOk(JSON.parse(raw).in) && keysOk(JSON.parse(raw).out), "every stored key is a fixed step or mode name and every value a number");
const M2 = await import(modUrl + "?second");
ok(M2.snapshot().input.voice === 4, "a second page load reads the same counts back (session-wide)");
ok(M.stepForPrompt("M_Q_S1") === "mother_questions" && M.stepForPrompt("M_RED") === "verdict" && M.stepForPrompt("F_ASK") === "family" && M.stepForPrompt("A_CLOSE_ASK") === "asha_close" && M.stepForPrompt("M_BARRIER_Q") === "barrier" && M.stepForPrompt("M_READBACK_LIFE") === "readback" && M.stepForPrompt(undefined) === "other", "prompt id -> loop step");
ok(M.modeForVia("speech") === "voice" && M.modeForVia("speech", { hasText: false }) === null && M.modeForVia("key") === "tile" && M.modeForVia("tile") === "tile" && M.modeForVia("button") === "tile" && M.modeForVia("chip") === "tile" && M.modeForVia("typed") === "typed" && M.modeForVia("timeout") === "auto" && M.modeForVia("cancelled") === null, "recogniser 'via' -> mode (a tap is never voice)");
// the mutation this test exists to catch: counting everything as voice
M.reset(); M.record("mother_questions", "tile"); M.record("mother_questions", "typed");
ok(M.snapshot().input.voice === 0 && M.snapshot().input.pct === 0, "a tap and a typed answer are NOT counted as voice (0%)");

globalThis.location.search = "?coverage=off";
M.reset();
ok(M.record("mother_questions", "voice") === false && M.recordOutput("mp3", "verdict") === false, "?coverage=off: record and recordOutput are no-ops");
s = M.snapshot();
ok(s.enabled === false && s.input.capable === 0 && s.input.voice === 0 && !store.has(M.KEY), "?coverage=off: snapshot says enabled:false, zero counts, nothing stored");
globalThis.location.search = "";

// ------------------------------------------------------------------ Part B: the real page in headless Chrome
console.log("B: real page + real engine.ask + fake recogniser (headless Chrome)");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-cov-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SEED_DEMO: "true", SARVAM_API_KEY: "" }, stdio: "ignore" });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-cov-chrome-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=412,915", "about:blank"], { stdio: "ignore", detached: true });
const cleanup = () => { try { process.kill(-chrome.pid); } catch { chrome.kill(); } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); server.kill(); };
process.on("exit", cleanup);
let ws, id = 0; const pending = new Map(); const errors = [];
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(150); } return false; };
const nav = async (url) => { await cdp("Page.navigate", { url }); await sleep(300); return waitFor(`document.readyState === "complete" && !!document.getElementById("orb")`); };
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  let wsUrl = null;
  for (let i = 0; i < 150 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* booting */ } if (!wsUrl) await sleep(200); }
  if (!wsUrl) throw new Error("chrome did not start");
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
  });
  await cdp("Runtime.enable"); await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });

  // 1. no flag: no badge
  ok(await nav(`${BASE}/`), "the mother page loads");
  ok(!(await js(`!!document.getElementById("coverage-badge") || !!document.querySelector("link[data-coverage-css]")`)), "no ?coverage=1: no badge and no stylesheet is added");
  // 2. ?coverage=1: badge
  ok(await nav(`${BASE}/?coverage=1`), "?coverage=1 loads");
  ok(await waitFor(`!!document.getElementById("coverage-badge")`), "?coverage=1: the badge appears");
  ok(await js(`document.getElementById("coverage-badge").textContent.includes("no data yet")`), "the badge says 'no data yet' before any answer (no invented number)");
  ok(await js(`!document.querySelector("[style]") || !document.getElementById("coverage-badge").hasAttribute("style")`), "the badge is class-styled (no style attribute)");

  // 3. real engine.ask with a fake recogniser
  const setup = `(async () => {
    const stt = await import("/js/voice/stt.js"), eng = await import("/js/flows/engine.js"), cov = await import("/js/voice-coverage.js");
    window.__stt = stt; window.__engine = eng.engine; window.__cov = cov;
    window.__replies = [];
    stt.setEngine(() => new Promise((resolve) => { const r = window.__replies.shift(); if (r) resolve({ alternatives: [], engine: "fake", ...r }); /* else: never answers; a tap must win */ }));
    cov.reset();
    return true; })()`;
  ok(await js(setup), "the page's own engine, stt and coverage modules are reachable; a fake recogniser is plugged in");
  const TILES = `[{ value: "yes", intent: "YES", hi: "हाँ", en: "Yes", key: "1" }, { value: "no", intent: "NO", hi: "नहीं", en: "No", key: "2" }, { value: "unsure", intent: "UNSURE", hi: "पता नहीं", en: "Not sure", key: "3" }]`;
  // 3a. spoken
  await js(`window.__replies = [{ text: "haan dard ho raha hai", confidence: 0.92 }]`);
  const a = await js(`window.__engine.ask("M_Q_S1", "G_YN", { tiles: ${TILES} }).then((r) => ({ intent: r.intent, via: r.via }))`);
  ok(a && a.intent === "YES" && a.via === "speech", "a spoken answer through the real ask() still returns the same verdict", JSON.stringify(a));
  // 3b. tile tap (the recogniser never answers, so the tap must win)
  const pTile = js(`window.__engine.ask("M_Q_S2", "G_YN", { tiles: ${TILES}, showTilesAtStart: true }).then((r) => ({ intent: r.intent, via: r.via }))`);
  ok(await waitFor(`!!document.querySelector('.c-tile[data-value="no"]')`), "the tiles are on screen");
  await sleep(600); // the app ignores a tap or key within 400 ms of a new question (a double-press must not answer the next one)
  await js(`document.querySelector('.c-tile[data-value="no"]').click()`);
  const b = await pTile;
  ok(b && b.intent === "NO" && b.via === "tile", "a tap returns NO via tile", JSON.stringify(b));
  // 3c. keypad
  const pKey = js(`window.__engine.ask("M_Q_S3", "G_YN", { tiles: ${TILES}, showTilesAtStart: true }).then((r) => ({ intent: r.intent, via: r.via }))`);
  await waitFor(`!!document.querySelector('.c-tile[data-value="yes"]')`); await sleep(600);
  await js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true }))`);
  const c = await pKey;
  ok(c && c.intent === "YES" && c.via === "key", "a keypad digit returns YES via key", JSON.stringify(c));
  // 3d. typed
  const pTyped = js(`window.__engine.ask("M_Q_S4", "G_YN", { tiles: ${TILES}, showTilesAtStart: true }).then((r) => ({ intent: r.intent, via: r.via }))`);
  await waitFor(`!!document.querySelector('.c-tile[data-value="yes"]')`);
  await js(`document.getElementById("typed-input").value = "nahi"; document.getElementById("typed").requestSubmit()`);
  const d = await pTyped;
  ok(d && d.intent === "NO" && d.via === "typed", "typed text returns NO via typed", JSON.stringify(d));

  const snap = await js(`window.__cov.snapshot()`);
  const mq = snap.steps.find((r) => r.step === "mother_questions").input;
  ok(mq.voice === 1 && mq.tile === 2 && mq.typed === 1 && mq.capable === 4 && mq.pct === 25, "mother_questions: 1 voice, 2 tile (tap and key), 1 typed = 25 % (a tap is not voice)", JSON.stringify(mq));
  ok(snap.output.total >= 4, "spoken lines were counted by tier", JSON.stringify(snap.output));
  ok(await js(`document.getElementById("coverage-badge").textContent.includes("Voice input ${snap.input.pct}%")`) && snap.input.pct !== null, "the badge shows the live number (the same figure snapshot() reports; the home screen also counts the typed answer, so this is not a fixed 25)", await js(`document.getElementById("coverage-badge").textContent`));
  const rawB = await js(`sessionStorage.getItem("ss.coverage.v1")`);
  ok(typeof rawB === "string" && !/haan|nahi|dard|ho raha/i.test(rawB), "what she said is never stored: no transcript in ss.coverage.v1", rawB);

  // 3e. no-op when the mic was not available (consent declined): counted as unavailable, not in the denominator
  await js(`window.__engine.voiceOff = "declined"`);
  const pDecl = js(`window.__engine.ask("M_Q_S5", "G_YN", { tiles: ${TILES} }).then((r) => r.via)`);
  await waitFor(`!!document.querySelector('.c-tile[data-value="yes"]')`); await sleep(600);
  await js(`document.querySelector('.c-tile[data-value="yes"]').click()`);
  await pDecl; await js(`window.__engine.voiceOff = null`);
  const snap2 = await js(`window.__cov.snapshot()`);
  const mq2 = snap2.steps.find((r) => r.step === "mother_questions").input;   // (the page's own home flow also hears the typed answer, so the whole-page total is not asserted)
  ok(mq2.unavailable === 1 && mq2.capable === 4 && mq2.pct === 25, "a tap while voice was declined is 'unavailable', outside the denominator", JSON.stringify(mq2));

  // 3f. instrumentation can never break a turn: sessionStorage throws on every access
  await js(`Object.defineProperty(window, "sessionStorage", { configurable: true, get() { throw new Error("storage blocked"); } })`);
  await js(`window.__r6 = null; window.__engine.ask("M_Q_S6", "G_YN", { tiles: ${TILES}, showTilesAtStart: true }).then((r) => { window.__r6 = { intent: r.intent, via: r.via }; }, (err) => { window.__r6 = { error: String(err) }; }); true`);
  await sleep(900);   // (the page's own home flow shares the fake recogniser, so this one is answered by the keypad)
  await js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "2", bubbles: true }))`);
  await waitFor(`window.__r6 !== null`, 20000);
  const e = await js(`window.__r6`);
  ok(e && !e.error && e.intent === "NO" && e.via === "key", "with sessionStorage throwing on every access, ask() still returns the right answer", JSON.stringify(e));

  // 4. ?coverage=off through the real page: no badge, no counts, the flow still answers
  ok(await nav(`${BASE}/?coverage=off`), "?coverage=off loads");
  ok(!(await js(`!!document.getElementById("coverage-badge")`)), "?coverage=off: no badge");
  await js(`(async () => { const stt = await import("/js/voice/stt.js"), eng = await import("/js/flows/engine.js"), cov = await import("/js/voice-coverage.js"); window.__cov = cov; window.__engine = eng.engine; stt.setEngine(() => Promise.resolve({ text: "haan", confidence: 0.9, alternatives: [], engine: "fake" })); return true; })()`);
  const off = await js(`window.__engine.ask("M_Q_S1", "G_YN", { tiles: ${TILES} }).then((r) => r.intent)`);
  ok(off === "YES", "?coverage=off: the answer still comes back (YES)");
  ok(await js(`(() => { const before = sessionStorage.getItem("ss.coverage.v1"); const r = window.__cov.record("family", "voice"); return r === false && window.__cov.snapshot().enabled === false && window.__cov.snapshot().input.capable === 0 && sessionStorage.getItem("ss.coverage.v1") === before; })()`), "?coverage=off: nothing counted, snapshot says enabled:false, the stored counts are untouched");
  await nav(`${BASE}/?coverage=0`); // clear the tab's switch
  ok(errors.length === 0, "no uncaught page exception during the run", errors.join(" | "));
} catch (err) {
  failed++; console.log("  ✗ test run error — " + (err?.stack || err));
} finally {
  cleanup();
  fs.rmSync(profile, { recursive: true, force: true }); fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failed ? `FAIL — ${failed} failed, ${passed} passed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
