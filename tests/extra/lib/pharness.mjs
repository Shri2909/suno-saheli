// Lane P test harness (not a test): one server + one headless Chrome + CDP tabs. Used by entrypolish, demopage, labtest, pagescards, voicepaths.
// usage: const rig = await startRig({ port, dbg, env }); const t = await rig.openTab(url); ...; await rig.done();  (run suites through ../round3/agents/chrome-slot.sh)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function makeCheck(label) {
  let passed = 0, failed = 0;
  const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
  const finish = () => { console.log(`${failed ? "FAIL" : "PASS"} — ${label}: ${passed} checks passed, ${failed} failed`); return failed; };
  return { ok, finish };
}
export async function startRig({ port, dbg, env = {}, mentor = true, width = 412, height = 915 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-p-")), profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-pchrome-"));
  const e = { ...process.env, PORT: String(port), DATA_DIR: dir, SARVAM_API_KEY: "", DEMO_ADMIN: "false", SEED_DEMO: "false", SS_TRY_PER_IP: "300", ...(mentor ? { SS_SECURE: "1", SS_MENTOR: "1" } : {}), ...env };
  const srv = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: e, stdio: "ignore" });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch { await sleep(100); } }
  const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", `--window-size=${width},${height}`, "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 150; i++) { try { await fetch(`http://127.0.0.1:${dbg}/json/version`); break; } catch { await sleep(100); } }
  const tabs = [];
  async function openTab(url, o = {}) {
    const r = await (await fetch(`http://127.0.0.1:${dbg}/json/new?${encodeURIComponent("about:blank")}`, { method: "PUT" })).json();
    return wire(r, url, o);
  }
  /** Attach to a target the page opened itself (a popup): pass a predicate over /json/list entries. */
  async function attach(pred, ms = 15000) {
    const s0 = Date.now();
    while (Date.now() - s0 < ms) { const r = (await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json()).find((x) => x.type === "page" && pred(x)); if (r) return wire(r, null, { mobile: false }); await sleep(150); }
    return null;
  }
  async function wire(r, url, { w = width, h = height, mobile = true, pre = null } = {}) {
    const ws = new WebSocket(r.webSocketDebuggerUrl); await new Promise((res) => ws.addEventListener("open", res, { once: true }));
    let id = 0; const pend = new Map(); const errs = [];
    ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails?.exception?.description || "exception"); });
    const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    const t = { id: r.id, errs, cdp, js: async (x) => (await cdp("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value };
    t.waitFor = async (x, ms = 15000) => { const s = Date.now(); while (Date.now() - s < ms) { if (await t.js(x)) return true; await sleep(100); } return false; };
    t.go = async (u) => { await cdp("Page.navigate", { url: u }); await sleep(300); };
    t.text = () => t.js("document.body.innerText");
    t.realClick = async (sel) => { const b = await t.js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block:"center"}); const r = e.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); })()`); if (!b) return false; const { x, y } = JSON.parse(b); for (const type of ["mousePressed", "mouseReleased"]) await cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); return true; };   // a REAL click: counts as a user gesture (pop-ups)
    t.click = (sel) => t.js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`);
    t.close = async () => { try { ws.close(); } catch {} try { await fetch(`http://127.0.0.1:${dbg}/json/close/${r.id}`); } catch {} };
    await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    if (pre) await cdp("Page.addScriptToEvaluateOnNewDocument", { source: pre });
    if (url) await t.go(url);
    tabs.push(t); return t;
  }
  const done = async (code = 0) => {
    for (const t of tabs) await t.close();
    try { srv.kill(); } catch {} try { process.kill(-chrome.pid); } catch {} spawnSync("pkill", ["-f", `user-data-dir=${profile}`]);
    for (const d of [dir, profile]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
    return code;
  };
  return { openTab, attach, done, port, dir, base: `http://localhost:${port}`, alt: `http://127.0.0.1:${port}` };
}
