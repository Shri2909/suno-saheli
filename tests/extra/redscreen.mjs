#!/usr/bin/env node
// UX1 (playbook 2.1.20 "voice for coaching/urgent guidance, text for information"): the mother's RED screens show at most TWO actions at 360x640,
// each at least 48 px, with larger type on RED; every other action sits under ONE "more" control and stays reachable. The 102 label never changes.
// Real headless Chrome against a secure-mode server (fictional mother, desktop Chrome with a phone-sized window, NOT a phone).
// Own ports: server 4020, Chrome 9375. SS_APP_ROOT=<dir> runs the server from a mutated copy of the app (used for the mutation check).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = process.env.SS_APP_ROOT ? path.resolve(process.env.SS_APP_ROOT) : ROOT;
const PORT = 4020, DBG = 9375, BASE = `http://localhost:${PORT}`;
const LABEL = "102 — DEMO ONLY — NO CALL IS PLACED";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-red-"));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-red-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: APP, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SS_SECURE: "1", SEED_DEMO: "true", SARVAM_API_KEY: "" } });
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=360,640", "about:blank"], { stdio: "ignore", detached: true });
const cleanup = () => { try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* gone */ } } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); try { server.kill(); } catch { /* gone */ } };
const tool = (script, args) => spawnSync(process.execPath, [script, ...args], { cwd: APP, env: { ...process.env, DATA_DIR: dataDir }, encoding: "utf8" });
let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(150); } return false; };
const key = (k) => js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`);
const pressUntil = async (k, cond, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(cond)) return true; await key(k); if (await waitFor(cond, 900)) return true; } return false; };
// every control a person could tap, outside the top bar and the footer: size, label, and whether it lives in the action area
const PROBE = `(() => { const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && e.checkVisibility({ checkVisibilityCSS: true }); };   // checkVisibility: a child of a closed <details> is NOT visible
  const all = [...document.querySelectorAll("button, a[href], summary, input, [role=button]")].filter((e) => vis(e) && !e.closest("header, .c-top, footer, .c-foot, #menu") && !e.matches(".c-skip"))
    .map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || "", tag: e.tagName, w: Math.round(r.width), h: Math.round(r.height), inActions: !!e.closest("#actions"), info: !!e.closest("#why"), toggle: e.tagName === "SUMMARY", label: (e.textContent || "").trim().slice(0, 40) }; });
  const fs = parseFloat(getComputedStyle(document.querySelector(".c-say__hi")).fontSize);
  return JSON.stringify({ all, actions: all.filter((x) => x.inActions), hiPx: fs, sw: document.documentElement.scrollWidth, iw: innerWidth, screen: document.body.dataset.screen, level: document.body.dataset.level }); })()`;
const probe = async () => JSON.parse(await js(PROBE));
const check = (P, name) => {
  const buttons = P.actions.filter((x) => !x.toggle), toggles = P.actions.filter((x) => x.toggle);
  ok(buttons.length <= 2, `${name}: at most 2 visible action buttons`, `${buttons.length}: ${buttons.map((b) => b.id || b.label).join(", ")}`);
  ok(buttons.length + toggles.length <= 2, `${name}: even counting the "more" control, at most 2 controls in the action area`, `${buttons.length}+${toggles.length}`);
  ok(P.actions.every((x) => x.h >= 48 && x.w >= 48), `${name}: every visible action is at least 48 px`, P.actions.map((x) => `${x.id || x.label}:${x.w}x${x.h}`).join(" "));
  const other = P.all.filter((x) => !x.inActions && !x.info);   // the "why this verdict" disclosure is information, not an action: it only has to be big enough to tap
  ok(other.length === 0, `${name}: no other tappable control sits outside the action area`, JSON.stringify(other));
  ok(P.all.filter((x) => x.info).every((x) => x.h >= 48), `${name}: the 'why this verdict' disclosure is at least 48 px`, JSON.stringify(P.all.filter((x) => x.info)));
  ok(P.sw <= P.iw, `${name}: no horizontal scroll`, `${P.sw} > ${P.iw}`);
};
const l102 = () => js(`[...document.querySelectorAll("[id='btn-call102']")].every((b) => b.textContent.includes(${JSON.stringify(LABEL)})) && document.getElementById("demo102").textContent.trim() === ${JSON.stringify(LABEL)}`);
const startRed = async () => { await js(`document.querySelector(".c-chip--try").click()`); return waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 15000); };
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  const pin = /: (\d{6})\b/.exec(tool("tools/provision.mjs", ["--user", "asha_rekha", "--role", "asha", "--name", "Rekha Devi"]).stdout)?.[1];
  const en = tool("tools/enrol.mjs", ["--server", BASE, "--asha", "asha_rekha", "--pin", pin, "--name", "Meena", "--village", "Bakraur", "--months", "8", "--share", "yes", "--speech", "yes", "--fictional", "yes"]);
  const code = /Pairing code: (\d{6})/.exec(en.stdout)?.[1];
  ok(!!code, "setup: a fictional mother is enrolled and a pairing code exists", en.stderr + en.stdout);
  let wsUrl = null; for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await cdp("Runtime.enable"); await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch (e) {}` });   // no speech: the chip path
  await cdp("Page.navigate", { url: `${BASE}/` });
  ok(await waitFor(`!!document.getElementById("gate")`), "the unpaired phone shows the pairing screen");
  await js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await js(`document.getElementById("gate-code").value = "${code}"; document.getElementById("gate-go").click()`);
  ok(await waitFor(`document.body.dataset.screen === "home" && document.body.dataset.product === "1"`, 20000), "paired: the product home screen opens (product mode, simple mode)");
  ok(await js(`document.body.dataset.simple === "1"`), "product mode runs in simple mode (data-simple=1)");
  await sleep(1500);
  const homePx = (await probe()).hiPx;

  console.log("RED verdict screen");
  ok(await startRed(), "a bleeding chip gives the RED verdict");
  await sleep(600);
  let P = await probe();
  check(P, "RED verdict");
  ok(P.actions.some((x) => x.id === "btn-family"), "RED verdict: 'let the family hear' is one of the visible actions");
  ok(P.hiPx >= homePx * 1.1, `RED verdict: larger line type via body[data-level=RED] (${P.hiPx.toFixed(1)} px vs ${homePx.toFixed(1)} px on the home screen)`, String(P.hiPx));
  ok(await l102(), "102 label unchanged on the RED verdict (button text and band)");
  ok(await js(`!!document.getElementById("btn-cant") && !!document.getElementById("btn-call102")`), "'we can't go' and 102 still exist as actions (reachable by key or under 'more')");

  console.log("RED sent screen, family step not yet agreed (worst case: 102 + next step + extras)");
  await key("3");   // 'we can't go' (key 3 on the RED screen) -> barrier question
  ok(await waitFor(`document.body.dataset.screen === "barrier"`, 25000), "key 3 ('we can't go') reaches the barrier question");
  ok(await pressUntil("1", `document.body.dataset.screen === "sent"`, 40000), "a barrier answer reaches the 'sent' screen");
  await sleep(700);
  P = await probe();
  check(P, "RED sent (no family yes)");
  ok(P.actions.some((x) => x.id === "btn-departed"), "RED sent: the one next step ('we are on our way') is visible");
  ok(await js(`!!document.querySelector("#actions details.c-more") && !!document.getElementById("btn-new") && !!document.getElementById("btn-arrived")`), "the quiet 'we arrived' and 'new conversation' sit under ONE 'more' control");
  ok(await l102(), "102 label unchanged on the sent screen");
  ok(await js(`!document.getElementById("btn-new").checkVisibility() && !document.getElementById("btn-arrived").checkVisibility()`), "collapsed: 'new conversation' and the quiet 'we arrived' are NOT visible until 'more' is tapped");
  // two taps reach 'new conversation': open "more", then it is visible and big enough
  await js(`document.querySelector("#actions details.c-more > summary").click()`); await sleep(250);
  const nb = JSON.parse(await js(`(() => { const e = document.getElementById("btn-new"); const r = e.getBoundingClientRect(); return JSON.stringify({ w: r.width, h: r.height }); })()`));
  ok(await js(`document.getElementById("btn-new").checkVisibility()`) && nb.h >= 48 && nb.w >= 48, "tap 1 ('more') shows 'new conversation' at 48 px or more", JSON.stringify(nb));
  await js(`document.getElementById("btn-departed").click()`); await sleep(500);
  ok(await js(`!!document.querySelector("#actions details.c-more")?.open`), "the 'more' control stays open when the screen redraws (a store update does not close it under her finger)");
  await js(`document.getElementById("btn-new").click()`);
  ok(await waitFor(`document.body.dataset.screen === "home"`, 8000), "tap 2 ('new conversation') returns home");

  console.log("RED sent screen, family said yes (the usual path)");
  ok(await startRed(), "a second RED verdict");
  await js(`document.getElementById("btn-family").click()`);
  ok(await waitFor(`document.body.dataset.screen === "family"`, 10000), "the family step opens");
  ok(await pressUntil("1", `document.body.dataset.screen === "sent" || document.body.dataset.screen === "handover"`, 120000), "the family says yes (key 1)");
  ok(await waitFor(`document.body.dataset.screen === "sent"`, 120000), "the 'sent' screen appears");
  await sleep(700);
  P = await probe();
  check(P, "RED sent (family yes)");
  ok(P.hiPx >= homePx * 1.1, `RED sent: larger line type (${P.hiPx.toFixed(1)} px vs ${homePx.toFixed(1)} px)`, String(P.hiPx));
  await js(`document.getElementById("btn-departed").click()`);
  ok(await waitFor(`!!document.getElementById("btn-arrived") && !document.getElementById("btn-departed")`, 8000), "'we are on our way' still moves to ONE next button: 'we arrived' (journey step 12 unchanged)");
  P = await probe();
  check(P, "RED sent (after departed)");
} catch (e) { failed++; console.log("  ✗ test crashed:", e.message); }
finally { cleanup(); }
console.log(failed ? `FAIL — ${failed} of ${passed + failed} checks failed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
