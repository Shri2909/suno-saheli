#!/usr/bin/env node
// UX4 (playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."): the mother's home in the product (judge/mentor) build is calm:
// at most 110 visible words in the first view at 360x640, no language toggle or English-caption toggle on the page itself (both sit behind the gear),
// English captions off until someone turns them on in the gear, controls at least 48 px, no scaffolding words. Zeroread-style, own suite (zeroread.mjs untouched).
// The mentor bar (.c-try-bar, data-mentor-bar) is excluded from the word count. Own ports: server 4021, Chrome 9376. SS_APP_ROOT=<dir> runs a mutated copy.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = process.env.SS_APP_ROOT ? path.resolve(process.env.SS_APP_ROOT) : ROOT;
const PORT = 4021, DBG = 9376, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-home-"));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-home-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: APP, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SS_SECURE: "1", SEED_DEMO: "true", SARVAM_API_KEY: "" } });
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=360,640", "about:blank"], { stdio: "ignore", detached: true });
const cleanup = () => { try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* gone */ } } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); try { server.kill(); } catch { /* gone */ } };
const tool = (script, args) => spawnSync(process.execPath, [script, ...args], { cwd: APP, env: { ...process.env, DATA_DIR: dataDir }, encoding: "utf8" });
let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(150); } return false; };
const VIS = `const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && e.checkVisibility({ checkVisibilityCSS: true }); };`;
// words a person sees in the first screenful: visible text nodes whose box starts inside the 640 px window; the mentor bar is not counted
const WORDS = `(() => { ${VIS} let n = 0; const seen = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) { const p = t.parentElement; const s = t.textContent.trim(); if (!s || !p || p.closest("script, style, noscript, .c-try-bar, [data-mentor-bar], .c-skip") || !vis(p)) continue;
    const r = document.createRange(); r.selectNodeContents(t); const b = r.getBoundingClientRect(); if (b.width === 0 || b.height === 0 || b.top >= innerHeight || b.bottom <= 0) continue;
    const c = s.split(/\\s+/).filter(Boolean).length; n += c; seen.push(c + ":" + s.slice(0, 30)); }
  return JSON.stringify({ n, seen }); })()`;
const CONTROLS = `(() => { ${VIS} return JSON.stringify([...document.querySelectorAll("button, a[href], summary, input, [role=button]")].filter((e) => vis(e) && !e.closest(".c-try-bar, [data-mentor-bar], .c-skip")).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.className.toString().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height), label: (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 24) }; })); })()`;
const visible = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== "none" && e.checkVisibility({ checkVisibilityCSS: true }); })()`);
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
  await cdp("Page.navigate", { url: `${BASE}/` });
  ok(await waitFor(`!!document.getElementById("gate")`), "the unpaired phone shows the pairing screen");
  await js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await js(`document.getElementById("gate-code").value = "${code}"; document.getElementById("gate-go").click()`);
  ok(await waitFor(`document.body.dataset.screen === "home" && document.body.dataset.product === "1"`, 20000), "paired: the product home screen opens");
  await sleep(2500);   // the first-minute greeting runs; the home layout is settled

  const W = JSON.parse(await js(WORDS));
  ok(W.n <= 110, `the first view has at most 110 visible words (${W.n})`, W.seen.join(" | "));
  ok(!(await visible("#lang-toggle")) && !(await visible("#captions-toggle")), "no language toggle and no captions toggle on the page itself");
  ok(await js(`document.body.dataset.captions === "off"`) && !(await visible("#line-en")), "English captions are off by default in the product build");
  const C = JSON.parse(await js(CONTROLS));
  ok(C.every((c) => c.w >= 48 && c.h >= 48), "every visible control is at least 48 px", C.filter((c) => c.w < 48 || c.h < 48).map((c) => `${c.id}:${c.w}x${c.h}`).join(" "));
  ok(await js(`!/\\b(engine|triage|golden|lexicon)\\b/i.test(document.body.innerText)`), "no scaffolding words (engine, triage, golden, lexicon) on the page");
  ok(await js(`document.documentElement.scrollWidth <= innerWidth`), "no horizontal scroll");

  console.log("behind the gear");
  await js(`document.getElementById("btn-menu").click()`); await sleep(300);
  ok(await visible("#menu") && await visible("#menu-lang") && await visible("#menu-captions"), "the gear opens a menu with the speech language and the English-captions switch");
  const mc = JSON.parse(await js(`(() => { const r = document.getElementById("menu-captions").getBoundingClientRect(); return JSON.stringify({ w: r.width, h: r.height }); })()`));
  ok(mc.h >= 48 && mc.w >= 48, "the captions switch is at least 48 px", JSON.stringify(mc));
  await js(`document.getElementById("menu-captions").click()`); await sleep(300);
  ok(await js(`document.body.dataset.captions === "en"`) && await visible("#line-en"), "tapping it turns English captions on (the line's English appears)");
  await js(`document.getElementById("menu-captions").click()`); await sleep(300);
  ok(await js(`document.body.dataset.captions === "off"`) && !(await visible("#line-en")), "tapping again turns them off");
  await js(`document.getElementById("btn-menu").click()`);

  console.log("full mode (?full=1) keeps the toggles off the mother's page too");
  await cdp("Page.navigate", { url: `${BASE}/?full=1&app=1` });
  ok(await waitFor(`document.body.dataset.screen === "home"`, 20000), "the full-mode home opens");
  await sleep(1000);
  ok(!(await visible("#lang-toggle")) && !(await visible("#captions-toggle")), "full mode: no language toggle and no captions toggle on the mother's page");
} catch (e) { failed++; console.log("  ✗ test crashed:", e.message); }
finally { cleanup(); }
console.log(failed ? `FAIL — ${failed} of ${passed + failed} checks failed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
