#!/usr/bin/env node
// TS1 (playbook 1.2.26 "closing open loops"): taste signals on the mother's screen: a loading state while the app starts, a tagline on the home screen, and "Kuch aur?" (M_MORE, DRAFT)
// as the closing line after a YELLOW or GREEN report. NEVER on RED. It must add no turn: it is the last line, it asks for nothing, and the number of answers needed to reach the
// 'sent' screen is exactly what it was (YELLOW 1, GREEN 10, counted below). Real headless Chrome against a secure-mode server, fictional mother, NOT a phone.
// Own ports: server 4022, Chrome 9377. SS_APP_ROOT=<dir> runs a mutated copy of the app (mutation check).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = process.env.SS_APP_ROOT ? path.resolve(process.env.SS_APP_ROOT) : ROOT;
const PORT = 4022, DBG = 9377, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-ts-"));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-ts-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: APP, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SS_SECURE: "1", SEED_DEMO: "true", SARVAM_API_KEY: "" } });
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=360,640", "about:blank"], { stdio: "ignore", detached: true });
const cleanup = () => { try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* gone */ } } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); try { server.kill(); } catch { /* gone */ } };
const tool = (script, args) => spawnSync(process.execPath, [script, ...args], { cwd: APP, env: { ...process.env, DATA_DIR: dataDir }, encoding: "utf8" });
let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(150); } return false; };
const key = (k) => js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`);
const vis = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility({ checkVisibilityCSS: true }); })()`);
const lines = async () => (await js(`JSON.parse(sessionStorage.getItem("__lines") || "[]")`)) || [];
const MORE = "कुछ और? कुछ और बताना हो";
// answer each NEW question once with the same key (2 = "none of these" / "no" / "nothing else") and count the answers, until the 'sent' screen
async function answerUntilSent(k, ms) {
  let last = null, presses = 0; const t = Date.now();
  while (Date.now() - t < ms) {
    if (await js(`document.body.dataset.screen === "sent"`)) return presses;
    const line = await js(`document.getElementById("line-hi").textContent`);
    if ((await js(`!!document.querySelector("#tiles .c-tile")`)) && line !== last) { await sleep(600); await key(k); presses++; last = line; }
    await sleep(200);
  }
  return -1;
}
const chip = (n) => js(`document.querySelectorAll(".c-chip--try")[${n}].click()`);
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  const pin = /: (\d{6})\b/.exec(tool("tools/provision.mjs", ["--user", "asha_rekha", "--role", "asha", "--name", "Rekha Devi"]).stdout)?.[1];
  const en = tool("tools/enrol.mjs", ["--server", BASE, "--asha", "asha_rekha", "--pin", pin, "--name", "Meena", "--village", "Bakraur", "--months", "8", "--share", "yes", "--speech", "yes", "--fictional", "yes"]);
  const code = /Pairing code: (\d{6})/.exec(en.stdout)?.[1];
  ok(!!code, "setup: a fictional mother is enrolled", en.stderr + en.stdout);
  let wsUrl = null; for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await cdp("Runtime.enable"); await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch (e) {}
    document.addEventListener("DOMContentLoaded", () => { const el = document.getElementById("line-hi"); if (!el) return;
      const push = () => { try { const a = JSON.parse(sessionStorage.getItem("__lines") || "[]"); a.push(el.textContent); sessionStorage.setItem("__lines", JSON.stringify(a.slice(-800))); } catch (e) {} };
      new MutationObserver(push).observe(el, { childList: true, characterData: true, subtree: true }); });` });
  await cdp("Page.navigate", { url: `${BASE}/` });
  ok(await waitFor(`!!document.getElementById("gate")`), "the unpaired phone shows the pairing screen");
  ok(await vis("#loading") && /तैयार हो रही/.test(await js(`document.getElementById("loading").textContent`)), "loading state: a 'getting ready' line is visible while the app has not started (boot screen)");
  await js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await js(`document.getElementById("gate-code").value = "${code}"; document.getElementById("gate-go").click()`);
  ok(await waitFor(`document.body.dataset.screen === "home" && document.body.dataset.product === "1"`, 20000), "paired: the product home screen opens");
  await sleep(2500);
  ok(!(await vis("#loading")), "loading state: gone once the app is ready");
  ok(await vis("#tagline") && /सुनती है/.test(await js(`document.getElementById("tagline").textContent`)), "tagline: visible on the home screen");

  console.log("YELLOW (swelling): 'Kuch aur?' closes the loop");
  await chip(2);
  const y = await answerUntilSent("2", 90000);
  ok(y === 1, "YELLOW needs exactly 1 answer after the first words (no turn added)", String(y));
  ok(await js(`document.body.dataset.level === "YELLOW"`), "the verdict was YELLOW");
  ok(await waitFor(`document.getElementById("line-hi").textContent.startsWith(${JSON.stringify(MORE)})`, 15000), "'Kuch aur?' is spoken and shown as the last line on the sent screen");
  ok(!(await vis("#tagline")), "tagline: not shown on the sent screen");
  ok(/कुछ और/.test(await js(`document.getElementById("btn-new").textContent`)), "the one button under it carries the same words (no new control)");
  await sleep(2500);
  ok(await js(`document.body.dataset.screen === "sent" && !document.querySelector("#tiles .c-tile") && document.getElementById("orb").dataset.state !== "listening"`), "it waits for nothing: still the sent screen, no question open, mic not listening");
  await js(`document.getElementById("btn-new").click()`);
  ok(await waitFor(`document.body.dataset.screen === "home"`, 8000), "the button starts a new conversation (one tap)");

  console.log("RED (bleeding): 'Kuch aur?' is never played");
  const before = (await lines()).length;
  await chip(0);
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 15000), "the verdict is RED");
  await sleep(1000); await key("3");   // 'we can't go' -> barrier
  ok(await waitFor(`document.body.dataset.screen === "barrier"`, 25000), "barrier question");
  const r = await answerUntilSent("1", 60000);
  ok(r >= 1, "RED reaches the sent screen", String(r));
  await sleep(14000);   // longer than the YELLOW wait for the same line, so a missing line is not just a slow one
  const redLines = (await lines()).slice(before);
  ok(!redLines.some((l) => l.startsWith(MORE)), "RED: 'Kuch aur?' was never spoken or shown", redLines.slice(-3).join(" | "));
  ok(!/कुछ और/.test(await js(`document.getElementById("btn-new").textContent`)), "RED: the button keeps its plain label (no chirpy closing)");
  await js(`document.getElementById("btn-new").click()`);
  ok(await waitFor(`document.body.dataset.screen === "home"`, 12000), "back home (the RED sent screen keeps 'new conversation' under 'more'; the journey taps it by id)");

  console.log("GREEN (all fine, 8 'no' and 'nothing else'): 'Kuch aur?' closes the loop");
  await chip(3);
  const g = await answerUntilSent("2", 150000);
  ok(g === 10, "GREEN needs exactly 10 answers (1 danger question + 8 checks + 'nothing else'): no turn added", String(g));
  ok(await js(`document.body.dataset.level === "GREEN"`), "the verdict was GREEN");
  ok(await waitFor(`document.getElementById("line-hi").textContent.startsWith(${JSON.stringify(MORE)})`, 15000), "'Kuch aur?' is the last line on the GREEN sent screen");
} catch (e) { failed++; console.log("  ✗ test crashed:", e.message); }
finally { cleanup(); }
console.log(failed ? `FAIL — ${failed} of ${passed + failed} checks failed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
