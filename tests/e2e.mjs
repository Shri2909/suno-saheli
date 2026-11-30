#!/usr/bin/env node
// Suno Saheli — end-to-end browser test (dev only; not in the Docker image).
// Zero dependencies: drives headless Google Chrome over the DevTools protocol with Node's built-in WebSocket.
// Paths: mother "no mic" judge path (chip -> RED -> family x2 refusals -> barrier -> sent) and the ASHA screen.
//   node tests/e2e.mjs [--shots=DIR] [--keep]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.argv.find((a) => a.startsWith("--shots="))?.split("=")[1] || path.join(os.tmpdir(), "suno-shots");
fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 3997, DBG = 9333, BASE = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0, passed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };

// ---- server
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "suno-e2e-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SEED_DEMO: "true", SARVAM_API_KEY: "" } });
await new Promise((res, rej) => { server.stdout.on("data", (d) => String(d).includes("Suno Saheli v") && res()); setTimeout(() => rej(new Error("server timeout")), 5000); });

// ---- chrome
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "suno-chrome-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=412,915", "about:blank"], { stdio: "ignore" });
let wsUrl = null;
for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* booting */ } await sleep(200); }
if (!wsUrl) throw new Error("chrome did not start");

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let msgId = 0;
const pending = new Map();
const errors = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon/.test(m.params.entry.text)) errors.push("log: " + m.params.entry.text);
});
const cdp = (method, params = {}) => new Promise((resolve) => { const id = ++msgId; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const shot = async (name) => { await sleep(700); const r = await cdp("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(r.result.data, "base64")); };
const waitFor = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(150); } return false; };
const key = (k) => js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`);
/** Press a key every 600 ms until the condition holds (the flow may still be speaking). */
const pressUntil = async (k, cond, ms = 20000) => {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await js(cond)) return true; await key(k); if (await waitFor(cond, 900)) return true; }
  return false;
};
const state = async () => (await fetch(`${BASE}/api/state`)).json();

await cdp("Runtime.enable"); await cdp("Log.enable"); await cdp("Page.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });

try {
  console.log("mother path (no mic: chip + keypad)");
  await cdp("Page.navigate", { url: `${BASE}/` });
  ok(await waitFor(`document.body.dataset.screen === "home"`), "home screen renders");
  await shot("m1-home");
  const t0 = Date.now();
  await js(`document.querySelector(".c-chip--try").click()`);
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`), "chip 'खून आ रहा है' -> RED verdict");
  const msVerdict = Date.now() - t0;
  ok(msVerdict < 10000, `RED in under 10 s (${msVerdict} ms)`);
  ok(await js(`[...document.querySelectorAll(".c-chip--sign")].some(c => c.textContent.includes("bleeding"))`), "'मिला · Understood' shows bleeding");
  // headless Chrome has no Hindi voice — exactly a judge's laptop: the recorded prompts must still speak
  ok(await waitFor(`document.getElementById("engine-chip").textContent.includes("रिकॉर्डेड")`, 20000), "RED line plays from the recorded prompts (no Hindi voice needed)", await js(`document.getElementById("engine-chip").textContent`));
  await shot("m4-red");
  let s = await state();
  const live = Object.values(s.cases).find((c) => !c.demo);
  ok(live && live.level === "RED" && live.signs.includes("bleeding") && live.turns === 1, "case written once: RED, bleeding, 1 turn", JSON.stringify(live && { level: live.level, signs: live.signs, turns: live.turns }));

  await js(`document.getElementById("btn-family").click()`);
  ok(await waitFor(`document.body.dataset.screen === "family"`), "family step opens");
  // simple mode never asks "who is home": the family hears the danger, Rekha's voice and the firm line, then yes/no
  ok(await waitFor(`document.body.dataset.screen === "family" && !!document.querySelector('.c-tile[data-value="yes"]')`, 60000), "family: danger + Rekha's voice + firm line -> yes/no tiles (no 'who is home' step)");
  await shot("m6-family");
  ok(await pressUntil("2", `document.body.dataset.screen === "barrier"`, 40000), "two refusals (key 2) -> barrier");
  s = await state();
  const fam = Object.values(s.actions).filter((a) => a.caseId === live.id && a.type === "family_no").length;
  ok(fam === 2, `two family_no actions (${fam})`);
  ok(!!s.escalations[`e_${live.id}_family_refused`], "server escalated family_refused to the ANM");
  await shot("m7-barrier");
  ok(await pressUntil("1", `document.body.dataset.screen === "sent"`, 20000), "barrier money (key 1) -> sent");
  await shot("m8-sent");
  s = await state();
  const bars = Object.values(s.barriers).filter((b) => b.caseId === live.id).map((b) => b.type).sort();
  ok(bars.join() === "family_refused,money", `barriers recorded (${bars})`);

  console.log("asha path");
  await cdp("Page.navigate", { url: `${BASE}/asha?c=${live.id}` });
  ok(await waitFor(`!!document.querySelector('[data-case="${live.id}"]')`, 10000), "the live case appears on /asha");
  // D09 §10.4: riskSort is NOT changed to newest-first; the judge's own case is highlighted (blue outline + ribbon) instead.
  ok(await waitFor(`document.querySelector('[data-case="${live.id}"]')?.classList.contains("is-mine") && !document.getElementById("ribbon").hidden`, 3000), "the judge's case is highlighted with the ribbon");
  await shot("a1-today");
  await js(`document.querySelector('[data-case="${live.id}"] [data-act="close"]').click()`);
  ok(await pressUntil("1", `!!document.querySelector('.c-tile[data-value="phc"]')`, 20000), "close: reached (key 1) asks where");
  ok(await pressUntil("1", `document.querySelector('[data-case="${live.id}"]')?.dataset.status === "reached"`, 20000), "facility PHC (key 1) -> case reached ✅");
  s = await state();
  ok(Object.values(s.followups).some((f) => f.caseId === live.id && f.reached === true && f.facility === "phc"), "followup reached at PHC stored");
  await js(`document.getElementById("btn-clock").click()`);
  ok(await waitFor(`[...document.querySelectorAll(".c-badge--esc")].length >= 3`, 8000), "+24h shows ANM escalation badges");
  await shot("a1-after-24h");
  console.log("failure drill (D07 F01–F05)");
  // F: no SpeechRecognition (Firefox-like) -> banner, and the chip/tile path still reaches RED
  const add = await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch (e) {}" });
  await js("localStorage.clear()");
  await cdp("Page.navigate", { url: `${BASE}/` });
  ok(await waitFor(`document.body.dataset.screen === "home" && document.getElementById("banners").textContent.includes("Chrome")`), "no speech API -> 'open in Chrome' banner");
  await shot("drill-no-stt");
  await js(`document.querySelector(".c-chip--try").click()`);
  ok(await waitFor(`document.body.dataset.level === "RED"`), "no speech API -> chip still reaches RED");
  await cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier: add.result.identifier });
  // F: plain HTTP on the LAN address (insecure context) -> mic needs localhost/https banner
  const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === "IPv4" && !i.internal)?.address;
  if (lan) {
    await js("localStorage.clear()");
    await cdp("Page.navigate", { url: `http://${lan}:${PORT}/` });
    ok(await waitFor(`document.getElementById("banners").textContent.includes("localhost or https")`), `insecure context (http://${lan}) -> 'needs localhost or https' banner`);
    await shot("drill-insecure");
  }
  // F: mic permission denied -> 'mic is blocked' banner
  const perm = await cdp("Browser.setPermission", { permission: { name: "microphone" }, setting: "denied", origin: BASE });
  if (perm.error) console.log("  (mic-denied drill skipped:", perm.error.message, ")");
  else {
    await js("localStorage.clear()");
    await cdp("Page.navigate", { url: `${BASE}/` });
    ok(await waitFor(`document.getElementById("banners").textContent.includes("blocked")`), "mic denied -> 'mic is blocked' banner");
    await shot("drill-mic-denied");
    await cdp("Browser.resetPermissions", {});
  }

  // desktop (judge laptop) captures
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: `${BASE}/asha` }); await waitFor(`!!document.querySelector(".c-card")`); await shot("desk-asha");
  await cdp("Page.navigate", { url: `${BASE}/` }); await waitFor(`!!document.body.dataset.screen`); await shot("desk-home");
  ok(await js(`document.documentElement.scrollWidth <= window.innerWidth`), "no horizontal scroll at 1280 px");
  ok(errors.length === 0, "0 console errors / CSP violations", errors.slice(0, 5).join(" | "));
} catch (e) {
  failed++; console.log("  ✗ e2e crashed:", e.message);
} finally {
  ws.close(); chrome.kill(); server.kill();
  console.log(`\nscreenshots: ${SHOTS}\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
