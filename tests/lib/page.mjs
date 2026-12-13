// Shared harness for lane-M browser tests: a server on its own port + one headless Chrome (CDP), the real page, a FAKE recogniser.
// Limits (said in every test header): desktop headless Chrome, not a phone; the recogniser is a fake; this proves the app's logic, not real speech.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function counter() {
  let passed = 0, failed = 0;
  const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } return !!c; };
  const done = () => { console.log(failed ? `FAIL — ${failed} failed, ${passed} passed` : `PASS — ${passed} checks passed, 0 failed`); return failed ? 1 : 0; };
  return { ok, done, get failed() { return failed; } };
}

/** Start server + Chrome. env = extra server env (e.g. SS_SECURE). Returns {js, waitFor, nav, key, click, errors, close, BASE, cdp}. */
export async function launch({ port, dbg, env = {}, width = 412, height = 915, before = "" }) {
  const BASE = `http://localhost:${port}`;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-m-"));
  const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, SEED_DEMO: "true", SARVAM_API_KEY: "", ...env }, stdio: "ignore" });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-m-chrome-"));
  const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", `--window-size=${width},${height}`, "about:blank"], { stdio: "ignore", detached: true });
  let ws, id = 0; const pending = new Map(); const errors = [];
  const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const waitFor = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(120); } return false; };
  const close = () => { try { process.kill(-chrome.pid); } catch { chrome.kill(); } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); server.kill(); try { fs.rmSync(profile, { recursive: true, force: true }); fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* */ } };
  process.on("exit", close);
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  let wsUrl = null;
  for (let i = 0; i < 150 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json()).find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* booting */ } if (!wsUrl) await sleep(200); }
  if (!wsUrl) { close(); throw new Error("chrome did not start"); }
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
  });
  await cdp("Runtime.enable"); await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
  if (before) await cdp("Page.addScriptToEvaluateOnNewDocument", { source: before });
  const nav = async (url, ready = `!!document.getElementById("orb")`) => { await cdp("Page.navigate", { url }); await sleep(300); return waitFor(`document.readyState === "complete" && ${ready}`); };
  const key = (k) => js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`);
  const click = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`);
  return { js, waitFor, nav, key, click, errors, close, BASE, cdp, dataDir };
}

/** Plug a fake recogniser into the page's own stt module. window.__replies is a queue of {text, confidence, error}; an empty queue never answers (a tap must win). window.__lastLevel feeds the mic meter peak. */
export const FAKE_STT = `(async () => {
  const stt = await import("/js/voice/stt.js"), eng = await import("/js/flows/engine.js");
  window.__stt = stt; window.__engine = eng.engine; window.__replies = []; window.__heard = 0;
  window.__calls = 0;
  stt.setEngine(() => new Promise((resolve) => { const my = ++window.__calls; const iv = setInterval(() => { if (my !== window.__calls) { clearInterval(iv); return; } const r = window.__replies.shift(); if (r) { clearInterval(iv); resolve({ alternatives: [], engine: "fake", ...r }); } }, 40); }));
  return true; })()`;
export const TILES = `[{ value: "yes", intent: "YES", hi: "हाँ", en: "Yes", key: "1" }, { value: "no", intent: "NO", hi: "नहीं", en: "No", key: "2" }, { value: "unsure", intent: "UNSURE", hi: "पता नहीं", en: "Not sure", key: "3" }]`;

/** Secure-mode setup: provision the ASHA, enrol a fictional mother, pair this browser through the real pairing screen. Returns {pin, code}. */
export async function pairMother(p, { fakeStt = true } = {}) {
  const tool = (script, args) => spawnSync(process.execPath, [script, ...args], { cwd: ROOT, env: { ...process.env, DATA_DIR: p.dataDir }, encoding: "utf8" });
  const pin = /: (\d{6})\b/.exec(tool("tools/provision.mjs", ["--user", "asha_rekha", "--role", "asha", "--name", "Rekha Devi"]).stdout)?.[1];
  const en = tool("tools/enrol.mjs", ["--server", p.BASE, "--asha", "asha_rekha", "--pin", pin, "--name", "Meena", "--village", "Bakraur", "--months", "8", "--share", "yes", "--speech", "yes", "--fictional", "yes"]);
  const code = /Pairing code: (\d{6})/.exec(en.stdout)?.[1];
  if (!code) throw new Error("no pairing code: " + en.stdout + en.stderr);
  await p.cdp("Page.navigate", { url: `${p.BASE}/` });
  await p.waitFor(`!!document.getElementById("gate")`, 20000);
  await p.js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await p.js(`document.getElementById("gate-code").value = "${code}"; document.getElementById("gate-go").click()`);
  const ok = await p.waitFor(`document.body.dataset.screen === "home" && document.body.dataset.product === "1"`, 25000);
  if (!ok) throw new Error("pairing did not reach the home screen");
  if (fakeStt) await p.js(FAKE_STT);
  return { pin, code };
}
