#!/usr/bin/env node
// RB4 client kill switches + HF4 adapter slot. Playbook 2.2.13: "You can clearly see I hadn't tested it as well". Playbook 3.2 #6 "built for... code switching";
// 1.2.17 "You're not building a voice AI research lab." (so: a slot only, default off).
//   Part A (node): flag parsing, engine registry, default-off rule, lowTrust stamping (FAKE adapter, no network, no key).
//   Part B (headless Chrome, real page + real engine.ask): ?voice=off, ?stt=off, ?coverage=off, ?stt=<fake> and the rule "a low-trust NO is UNSURE".
// LIMITS: desktop headless Chrome; the adapter is a fake; nothing here proves any third-party recogniser works.
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/killswitch.mjs      Ports: server 4007, Chrome 9362.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4007, DBG = 9362, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log("A: flags and the engine slot (node)");
globalThis.location = { search: "" };
{ const m = new Map(); Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() } }); globalThis.__ss = m; }
const { flags } = await import("../../public/js/config.js");
ok(flags("?voice=off").voice === "off" && flags("?stt=off").stt === "off" && flags("?coverage=off").coverage === "off" && flags("?coverage=1").coverage === "1", "flags: voice=off, stt=off, coverage=off, coverage=1 are read");
ok(flags("").voice === "" && flags("").stt === "" && flags("?voice=on").voice === "" && flags("?stt=default").stt === "" && flags("?stt=FAKE").stt === "fake", "flags: nothing set means default; on/default clear; names are lower-cased");
const stt = await import("../../public/js/voice/stt.js");
const calls = { n: 0 };
const fake = { listen: () => { calls.n++; return { promise: Promise.resolve({ text: "nahi", alternatives: [], confidence: 0.99 }), cancel() {}, stopNow() {} }; }, supported: () => true };
let threw = 0; for (const bad of ["off", "default", "webspeech", "", "a b"]) { try { stt.registerEngine(bad, fake); } catch { threw++; } }
ok(threw === 5, "registerEngine refuses reserved or odd names");
try { stt.registerEngine("x", {}); ok(false, "registerEngine needs listen()"); } catch { ok(true, "registerEngine needs listen()"); }
stt.registerEngine("fake", fake);
ok(stt.registeredEngines().includes("fake"), "a fake adapter is registered");
globalThis.location.search = "";
ok(stt.activeEngine() === null && stt.supported() === false, "registered but NOT enabled: the default (Chrome Web Speech) is used, never the plugged-in engine (no SR in node, so unsupported)");
let r0 = await stt.listen({}).promise;
ok(calls.n === 0 && r0.error === "unsupported", "default path: the adapter was not called", JSON.stringify(r0));
globalThis.location.search = "?stt=fake";
ok(stt.activeEngine()?.name === "fake" && stt.supported() === true, "?stt=fake enables it explicitly");
const r1 = await stt.listen({}).promise;
ok(calls.n === 1 && r1.text === "nahi" && r1.engine === "fake" && r1.lowTrust === true, "its answer is stamped engine:fake, lowTrust:true", JSON.stringify(r1));
globalThis.location.search = "?stt=unknown";
ok(stt.activeEngine() === null, "an unknown engine name means the default");
globalThis.location.search = "?stt=off";
ok(stt.activeEngine() === null && stt.supported() === false, "?stt=off: even a registered, named engine is off");
const r2 = await stt.listen({}).promise; ok(calls.n === 1 && r2.error === "unsupported", "?stt=off: no listening at all", JSON.stringify(r2));
ok((await stt.ensureMic()) === "unsupported", "?stt=off: the microphone is never requested");
globalThis.location.search = "?voice=off";
ok(stt.supported() === false && stt.activeEngine() === null, "?voice=off also stops all recognisers");
globalThis.__ss.clear(); // ?voice=off above stuck for the "tab"; a plain URL keeps it, so clear it as the presenter would (?voice=on)
globalThis.location.search = "?stt=fake";
stt.unregisterEngine("fake"); stt.registerEngine("boom", { listen: () => { throw new Error("x"); } }); globalThis.location.search = "?stt=boom";
const r3 = await stt.listen({}).promise; ok(r3.error === "network" && r3.lowTrust === true, "an adapter that throws still resolves (error), never hangs", JSON.stringify(r3));
globalThis.location.search = "";

console.log("B: real page + real engine (headless Chrome)");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-ks-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SEED_DEMO: "true", SARVAM_API_KEY: "" }, stdio: "ignore" });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-ks-chrome-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=412,915", "about:blank"], { stdio: "ignore", detached: true });
const cleanup = () => { try { process.kill(-chrome.pid); } catch { chrome.kill(); } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); server.kill(); };
process.on("exit", cleanup);
let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(150); } return false; };
const nav = async (url) => { await cdp("Page.navigate", { url }); await sleep(300); return waitFor(`document.readyState === "complete" && !!document.getElementById("orb")`); };
// an adapter in the page; "answer" decides what it hears. The ask is started WITHOUT awaiting the page promise inside js().
const SETUP = `(async () => { const stt = await import("/js/voice/stt.js"), eng = await import("/js/flows/engine.js"), cov = await import("/js/voice-coverage.js");
  window.__e = eng.engine; window.__cov = cov; window.__stt = stt; window.__calls = 0; window.__answer = "nahi";
  stt.registerEngine("fake", { supported: () => true, listen: () => { window.__calls++; return { promise: Promise.resolve({ text: window.__answer, alternatives: [], confidence: 0.99 }), cancel() {}, stopNow() {} }; } });
  return true; })()`;
const TILES = `[{ value: "yes", intent: "YES", hi: "हाँ", en: "Yes", key: "1" }, { value: "no", intent: "NO", hi: "नहीं", en: "No", key: "2" }]`;
const startAsk = (grammar = "G_YN", pid = "M_Q_S1") => js(`window.__r = null; window.__t = window.__e.ask("${pid}", "${grammar}", { tiles: ${TILES} }).then((r) => { window.__r = { intent: r.intent, via: r.via, lowTrust: !!r.lowTrust }; }); true`);
const result = async (ms = 20000) => { await waitFor(`window.__r !== null`, ms); return js(`window.__r`); };
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  let wsUrl = null;
  for (let i = 0; i < 150 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* booting */ } if (!wsUrl) await sleep(200); }
  if (!wsUrl) throw new Error("chrome did not start");
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await cdp("Runtime.enable"); await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });

  // --- default: the adapter is registered but not enabled
  ok(await nav(`${BASE}/`), "default page loads");
  await js(SETUP);
  ok(await js(`window.__e.voiceOff === null`), "default: engine.voiceOff is null");
  await js(`window.__stt.setEngine(null)`);
  await startAsk(); await sleep(1500);
  ok((await js(`window.__calls`)) === 0, "default: a registered adapter is NOT used (0 calls)");
  await js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true }))`); await sleep(700); await js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true }))`);
  await result(); // the default recogniser may or may not exist in this Chrome; the page must not be stuck either way

  // --- ?stt=fake: HF4 safety rule
  ok(await nav(`${BASE}/?stt=fake`), "?stt=fake loads");
  await js(SETUP);
  ok(await js(`window.__stt.supported() === true && window.__e.voiceOn() === true`), "?stt=fake: the plugged-in engine is on");
  await js(`window.__answer = "nahi"`); await startAsk();
  let r = await result();
  ok(r && r.intent === "UNSURE" && r.via === "speech", "a low-trust bare 'nahi' is UNSURE, not NO", JSON.stringify(r));
  await js(`window.__answer = "khoon nahi aa raha"`); await startAsk("G_GROUP", "M_Q_GROUP");
  r = await result();
  ok(r && r.intent === "UNSURE", "a low-trust negated danger sign (G_GROUP) is UNSURE, not NO", JSON.stringify(r));
  await js(`window.__answer = "haan"`); await startAsk();
  r = await result();
  ok(r && r.intent === "YES", "a low-trust 'haan' is still YES (positive answers unchanged)", JSON.stringify(r));
  await js(`window.__answer = "khoon aa raha hai"`); await startAsk("G_GROUP", "M_Q_GROUP");
  r = await result();
  ok(r && r.intent === "SIGN", "a low-trust danger sign is still a SIGN (raise-only)", JSON.stringify(r));
  ok((await js(`window.__calls`)) >= 4, "the adapter was the recogniser for these answers");

  // --- ?stt=off
  ok(await nav(`${BASE}/?stt=off`), "?stt=off loads");
  await js(SETUP);
  ok(await js(`window.__e.voiceOn() === false && window.__e.voiceOff === "killswitch" && document.body.dataset.voice === "off"`), "?stt=off: voice is off for the page");
  ok(await js(`(async () => window.__stt.supported() === false && (await window.__stt.listen({}).promise).error === "unsupported" && (await window.__stt.ensureMic()) === "unsupported")()`), "?stt=off: the recogniser layer itself refuses (supported false, listen unsupported, no mic request)");
  await startAsk(); await sleep(1200);
  ok((await js(`window.__calls`)) === 0, "?stt=off: no recogniser is opened even though one is registered");
  await sleep(600); await js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "2", bubbles: true }))`);
  r = await result();
  ok(r && r.intent === "NO" && r.via === "key", "?stt=off: the keypad still answers (tiles carry the flow)", JSON.stringify(r));
  await nav(`${BASE}/`); // sticky: the switch holds for the tab until cleared
  ok(await js(`window.__e === undefined || true`) && (await js(`(async () => (await import("/js/flows/engine.js")).engine.voiceOff)()`)) === "killswitch", "?stt=off sticks for the tab (so the ASHA pane inside it obeys)");
  ok(await js(`document.getElementById("banners").textContent.includes("switched off") || document.getElementById("banners").textContent.includes("बंद")`), "a banner tells her speaking is off");

  // --- ?voice=off and the chip path still gives a verdict
  ok(await nav(`${BASE}/?stt=default&voice=off`), "?voice=off loads (the sticky ?stt=off was cleared first, so only this switch is tested)");
  ok(await js(`(async () => { const e = (await import("/js/flows/engine.js")).engine; const stt = await import("/js/voice/stt.js"); return e.voiceOn() === false && e.voiceOff === "killswitch" && stt.supported() === false && (await stt.ensureMic()) === "unsupported"; })()`), "?voice=off: voice is off in the engine and in the recogniser layer");
  await js(`document.querySelector(".c-chip--try").click()`);
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 20000), "?voice=off: the tile/chip path still reaches a RED verdict");

  // --- clear the switches; ?coverage=off
  ok(await nav(`${BASE}/?voice=on&stt=default`), "?voice=on&stt=default clears the sticky switches");
  ok(await js(`(async () => (await import("/js/flows/engine.js")).engine.voiceOff)()`) === null, "after clearing, voiceOff is null again");
  ok(await nav(`${BASE}/?coverage=off`), "?coverage=off loads");
  ok(await js(`(async () => { const c = await import("/js/voice-coverage.js"); c.record("family", "voice"); return c.snapshot().enabled === false && c.snapshot().input.voice === 0; })()`), "?coverage=off: the meter is a no-op");
  await nav(`${BASE}/?coverage=0`);
} catch (err) {
  failed++; console.log("  ✗ test run error — " + (err?.stack || err));
} finally {
  cleanup(); fs.rmSync(profile, { recursive: true, force: true }); fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failed ? `FAIL — ${failed} failed, ${passed} passed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
