#!/usr/bin/env node
// FIRST USE (rubric E1-b / E1-d, lane C). A first-time mentor, cold start, no help, mentor build (SS_SECURE=1 SS_MENTOR=1 DEMO_ADMIN=false, no keys):
// opens /try, taps "mother", and reaches a verdict by TAP on the mother's page. EXPECTED (written before the run): verdict within 60 s and within
// MAX_TAPS taps; the first screen says who she is for (Hindi or English text mentioning mother/गर्भवती/माँ/ASHA) and shows a visible tappable start control.
// Measured figures are printed; assertions = measured value + stated headroom (see MAX_TAPS, MAX_MS). Limits: headless desktop Chrome, scripted taps
// (a human reads and hesitates, so real time is longer); fictional data only.
// usage (app root): bash ../round3/agents/chrome-slot.sh node tests/extra/firstuse.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3999, DBG = 9359, MAX_TAPS = 6, MAX_MS = 60000; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-first-")), profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-firstchrome-"));
const srv = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: "", SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false", SEED_DEMO: "true" }, stdio: "ignore" });
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=412,915", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore", detached: true });
const done = (code) => { try { srv.kill(); } catch {} try { process.kill(-chrome.pid); } catch {} spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); for (const d of [dir, profile]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {} process.exit(code); };
let fails = 0; const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"}  ${m}`); if (!c) fails++; };
try {
  let tgt = null; for (let i = 0; i < 150 && !tgt; i++) { try { tgt = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((x) => x.type === "page"); } catch { await sleep(100); } }
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${PORT}/health`)).ok) break; } catch { await sleep(100); } }
  const ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true })); let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails?.exception?.description || "exception"); });
  const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const waitFor = async (e, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(100); } return false; };
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `window.__taps=0; try{ const t=+(sessionStorage.getItem("__taps")||0); window.__taps=t; }catch(e){} document.addEventListener("click",()=>{ window.__taps++; try{sessionStorage.setItem("__taps",window.__taps);}catch(e){} },true);` });
  const t0 = Date.now(); await cdp("Page.navigate", { url: `http://localhost:${PORT}/try` });
  ok(await waitFor(`!!document.getElementById("try-mother")`, 15000), "first screen (/try) shows a visible start control for the mother");
  const first = await js(`document.body.innerText`); ok(/mother|माँ|माता|गर्भवती|pregnan/i.test(first) && /ASHA|आशा/i.test(first), "first screen says who the product is for (mother and ASHA named) [E1-d]: " + JSON.stringify(first.replace(/\s+/g, " ").slice(0, 110)));
  await js(`document.getElementById("try-mother").click(); true`);
  ok(await waitFor(`document.body.dataset.screen === "home"`, 20000), "mother's home reached after one tap"); const tHome = Date.now() - t0;
  ok(await waitFor(`!!document.querySelector(".c-chip--try")`, 5000), "a tappable example (picture chip) is visible without typing");
  await js(`document.querySelector(".c-chip--try").click(); true`);
  const got = await waitFor(`document.body.dataset.screen === "verdict"`, 30000); const ms = Date.now() - t0; const taps = await js(`window.__taps`); const level = await js(`document.body.dataset.level`);
  console.log(`MEASURED cold start -> verdict by tap: ${ms} ms (home at ${tHome} ms), taps ${taps}, level ${level}`);
  ok(got && level === "RED", "verdict reached by tap and it is RED for the chip's danger sign"); ok(ms <= MAX_MS, `verdict within ${MAX_MS / 1000} s (measured ${ms} ms)`); ok(taps <= MAX_TAPS, `at most ${MAX_TAPS} taps (measured ${taps}; headroom over measured)`);
  ok(errs.length === 0, "no uncaught page exception " + (errs[0] || ""));
} catch (e) { console.log("FAIL  " + e.message); fails++; }
console.log(fails ? `FAIL — ${fails}` : "DONE — first use passed"); done(fails ? 1 : 0);
