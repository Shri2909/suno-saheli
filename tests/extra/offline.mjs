#!/usr/bin/env node
// HF5 offline shell (flagged off). Real headless Chrome against a real server. IMPORTANT LIMITS: this is desktop headless Chrome with a
// phone-sized window, NOT a real phone and NOT the airplane-mode test; "offline" here means the server process is STOPPED (so the worker
// cannot reach it) plus DevTools network emulation; speech recognition is removed (the mother uses the chip), because speech needs the
// network and this test does not claim otherwise. Everything is fictional. Additive: touches no existing test.
// Ports 4015 (server) and 9370 (Chrome DevTools). Run through the slot limiter: bash ../round3/agents/chrome-slot.sh node tests/extra/offline.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4015, DBG = 9370, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-offline-"));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-offline-"));
let server = null, chrome = null, ws = null;
const startServer = async () => {
  server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SEED_DEMO: "true", SARVAM_API_KEY: "" }, stdio: "ignore" });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + "/health")).ok) return true; } catch { /* wait */ } await sleep(100); }
  return false;
};
const stopServer = async () => { if (!server) return; const s = server; server = null; s.kill(); await new Promise((r) => { s.once("exit", r); setTimeout(r, 2000); }); };
const cleanup = () => {
  try { ws?.close(); } catch { /* */ }
  if (chrome) { try { process.kill(-chrome.pid); } catch { chrome.kill(); } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); }
  try { server?.kill(); } catch { /* */ }
  for (const d of [dataDir, profile]) fs.rmSync(d, { recursive: true, force: true });
};
process.on("exit", cleanup);

let id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(150); } return false; };
const nav = async (url) => { await cdp("Page.navigate", { url }); await sleep(300); };
// every Cache Storage entry this app owns, as pathnames, for the page's origin
const cacheKeys = `(async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) out.push([k, new URL(r.url).pathname]); } return JSON.stringify(out); })()`;
const keys = async () => JSON.parse((await js(cacheKeys)) || "[]");

try {
  ok(await startServer(), "server starts with no keys and no .env (SARVAM_API_KEY empty)");
  chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=412,915", "about:blank"], { stdio: "ignore", detached: true });
  let wsUrl = null;
  for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  if (!wsUrl) throw new Error("chrome did not start");
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Network.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  // no speech API: the chip path (speech needs the network; this test makes no speech claim)
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch (e) {}` });

  console.log("1. default: the flag is OFF, so nothing is registered, cached or linked");
  await nav(`${BASE}/?app=1`);
  ok(await waitFor(`!!document.querySelector(".c-chip--try")`), "1  the mother's page loads (flag off)");
  await sleep(1500);
  ok((await js(`navigator.serviceWorker.getRegistrations().then((r) => r.length)`)) === 0, "1  no service worker registered by default");
  ok((await keys()).length === 0, "1  Cache Storage is empty by default");
  ok(!(await js(`!!document.querySelector('link[rel="manifest"]')`)) && (await js(`localStorage.getItem("ss.sw")`)) === null, "1  no manifest link and no flag by default");

  console.log("2. opt in with ?sw=on: worker registers, shell and audio are stored");
  await nav(`${BASE}/?app=1&sw=on`);
  ok(await waitFor(`navigator.serviceWorker.getRegistration().then((r) => !!r && !!r.active && r.active.state === "activated")`, 30000), "2  the worker is registered and activated");
  ok((await js(`localStorage.getItem("ss.sw")`)) === "1", "2  the opt-in flag is stored (?sw=on)");
  ok(await js(`!location.search.includes("sw=")`), "2  the ?sw= parameter is removed from the address bar");
  ok(await js(`document.querySelector('link[rel="manifest"]')?.getAttribute("href") === "/manifest.webmanifest"`), "2  the manifest link is added only with the flag on");
  ok(await waitFor(`caches.keys().then((k) => k.some((n) => n.startsWith("ss-sw-audio-")))`, 20000), "2  the audio cache exists");
  await waitFor(`caches.open("ss-sw-audio-v1").then((c) => c.keys()).then((k) => k.length >= 100)`, 20000);
  let ks = await keys();
  const shell = ks.filter(([k]) => k.startsWith("ss-sw-shell-")).map(([, p]) => p), audio = ks.filter(([k]) => k.startsWith("ss-sw-audio-")).map(([, p]) => p);
  ok(["/", "/asha", "/js/pages/mother.js", "/js/flows/mother.js", "/js/shared/triage.js", "/css/app.css", "/icons/favicon.svg", "/manifest.webmanifest"].every((p) => shell.includes(p)), "2  the shell (pages, JS modules found by following imports, CSS, icon, manifest) is stored", `have ${shell.length}: missing ${["/", "/asha", "/js/pages/mother.js", "/js/flows/mother.js", "/js/shared/triage.js", "/css/app.css"].filter((p) => !shell.includes(p))}`);
  ok(audio.filter((p) => p.endsWith(".mp3")).length >= 100, `2  pre-rendered prompt audio is stored (${audio.filter((p) => p.endsWith(".mp3")).length} mp3 files)`);
  ok(await js(`navigator.serviceWorker.controller !== null`), "2  the worker controls the open page (clients.claim)");

  console.log("3. privacy: the mother sends a report online, and still nothing under /api/ is stored");
  await nav(`${BASE}/?app=1`);
  ok(await waitFor(`!!document.querySelector(".c-chip--try")`), "3  page loaded through the worker");
  await js(`document.querySelector(".c-chip--try").click()`);
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 15000), "3  online: bleeding chip -> RED verdict");
  const posted = await waitFor(`fetch("/api/state", { cache: "no-store" }).then((r) => r.json()).then((s) => Object.keys(s.cases || {}).length > 0)`, 10000);
  ok(posted, "3  the case reached the server (so there was real case data to leak)");
  ok(await js(`fetch("/api/config", { cache: "no-store" }).then((r) => r.ok)`), "3  /api/config answered through the page while the worker is on");
  ks = await keys();
  ok(ks.length > 0 && !ks.some(([, p]) => p.startsWith("/api")), `3  NO /api/ entry in any cache (${ks.length} entries checked)`, ks.filter(([, p]) => p.startsWith("/api")).map(([, p]) => p).join(","));
  const OK_PATH = /^\/(?:$|asha$|safety$|depth$|manifest\.webmanifest$|js\/.*\.js$|css\/.*\.css$|icons\/|audio\/)/;
  ok(ks.every(([, p]) => OK_PATH.test(p)), "3  every stored path is shell or /audio/ and nothing else", ks.filter(([, p]) => !OK_PATH.test(p)).map(([, p]) => p).join(","));

  console.log("4. staleness: an online page gets the NEW file, not the stored one");
  await js(`caches.open("ss-sw-shell-v1").then((c) => c.put("${BASE}/css/app.css", new Response("/* STALE */", { headers: { "content-type": "text/css" } })))`);
  const live = await js(`fetch("/css/app.css").then((r) => r.text()).then((t) => t.length > 500 && !t.includes("STALE"))`);
  ok(live, "4  with a planted stale copy in the cache, an online request still returns the server's file (network-first)");
  ok(await js(`caches.open("ss-sw-shell-v1").then((c) => c.match("${BASE}/css/app.css")).then((r) => r.text()).then((t) => !t.includes("STALE"))`), "4  and the stored copy is refreshed with it");

  console.log("5. OFFLINE: server stopped + network emulation; reload the mother's page");
  await stopServer();
  await cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  ok(await js(`fetch("/api/config", { cache: "no-store" }).then(() => false).catch(() => true)`), "5  the network really is gone: /api/config fails");
  await nav(`${BASE}/?app=1`);
  ok(await waitFor(`!!document.querySelector(".c-chip--try")`, 20000), "5  reload offline: the mother's main screen is shown (from the worker's stored shell)");
  ok(await js(`navigator.serviceWorker.controller !== null && document.title.includes("Suno Saheli")`), "5  the page was served by the worker (controller present, title right)");
  ok(await js(`getComputedStyle(document.querySelector(".c-chip--try")).display !== "none" && document.querySelector("#orb") !== null`), "5  the big circle and the example chips are on screen");
  await js(`document.querySelector(".c-chip--try").click()`);
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 15000), "5  offline: the bleeding tile gives the RED verdict (rules run on the phone)");
  ok(await js(`/102/.test(document.body.innerText)`), "5  the 102 button is still there offline");
  await nav(`${BASE}/?app=1`);
  ok(await waitFor(`!!document.querySelector(".c-chip--try")`, 20000), "5  a second offline reload still works");
  await js(`[...document.querySelectorAll(".c-chip--try")].find((c) => /सूजन|swelling/.test(c.textContent))?.click()`);
  ok(await waitFor(`document.body.dataset.screen !== "home" && document.body.dataset.screen !== "boot"`, 15000), "5  offline: a second, different tile also moves the flow on");
  ok(await js(`document.body.dataset.level !== "GREEN"`), "5  and a sign she reports is never answered GREEN");

  console.log("6. kill switch: ?sw=off removes the worker, the caches and the flag");
  await cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  ok(await startServer(), "6  server back");
  await nav(`${BASE}/?app=1&sw=off`);
  ok(await waitFor(`navigator.serviceWorker.getRegistrations().then((r) => r.length === 0)`, 15000), "6  every service worker registration is gone");
  ok(await waitFor(`caches.keys().then((k) => !k.some((n) => n.startsWith("ss-sw-")))`, 15000), "6  every ss-sw-* cache is deleted");
  ok((await js(`localStorage.getItem("ss.sw")`)) === null, "6  the flag is cleared");
  await nav(`${BASE}/?app=1`);
  ok(await waitFor(`!!document.querySelector(".c-chip--try")`), "6  the page loads normally after the kill");
  await sleep(1500);
  ok((await js(`navigator.serviceWorker.getRegistrations().then((r) => r.length)`)) === 0 && !(await js(`!!navigator.serviceWorker.controller`)), "6  and it stays off (no re-registration without the flag)");

  console.log("7. control: with the worker gone, the same offline reload FAILS (so step 5 was the worker, not the browser's own cache)");
  await stopServer();
  await cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await nav(`${BASE}/?app=1`);
  await sleep(2500);
  ok(!(await js(`!!document.querySelector(".c-chip--try")`)), "7  no worker, no network: the mother's page does NOT load (the browser's error page)");
} catch (e) {
  failed++; console.log("  ✗ test crashed: " + (e.stack || e.message));
} finally {
  cleanup();
}
console.log(failed ? `FAIL — ${failed} failed, ${passed} passed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
