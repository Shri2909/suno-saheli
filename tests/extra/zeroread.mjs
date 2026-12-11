#!/usr/bin/env node
// V4 Phase 2.5 (R-95): zero-reading audit of the mother's screens at 360x640 in headless Chrome: no horizontal scroll, big targets, every control labelled, text-size control, no scaffolding words.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3986, DBG = 9362, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-zero-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SEED_DEMO: "true" } });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-zero-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=360,640", "about:blank"], { stdio: "ignore", detached: true });
const errors = []; let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(120); } return false; };
const typeAndGo = async (t) => { await js(`document.getElementById("break-input").value = ${JSON.stringify(t)}; document.getElementById("break-go").click()`); await sleep(250); return js(`document.getElementById("break-result").dataset.level`); };
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  let wsUrl = null; for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon/.test(m.params.entry.text)) errors.push("log: " + m.params.entry.text); });
  await cdp("Runtime.enable"); await cdp("Log.enable"); await cdp("Page.enable"); await cdp("Network.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });

  await cdp("Page.navigate", { url: `${BASE}/` });
  ok(await waitFor(`!!document.getElementById("btn-ear") || !!document.querySelector("#orb, .c-orb")`, 20000), "the mother's home loads");
  await sleep(800);
  const probe = await js(`(() => { const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    const btns = [...document.querySelectorAll("button, [role=button], a[href]")].filter(vis).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || "", cls: (e.className || "").toString().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), label: (e.textContent || e.getAttribute("aria-label") || e.title || "").trim().slice(0, 30), inTop: !!e.closest("header, .c-top") }; });
    return JSON.stringify({ btns, sw: document.documentElement.scrollWidth, iw: innerWidth }); })()`);
  const P = JSON.parse(probe);
  ok(P.sw <= P.iw, "no horizontal scroll at 360x640", `${P.sw} > ${P.iw}`);
  const unlabeled = P.btns.filter((b) => !b.label);
  ok(unlabeled.length === 0, "every visible control has a text or aria label", JSON.stringify(unlabeled));
  const small = P.btns.filter((b) => !b.inTop && !/c-skip/.test(b.cls) && (b.h < 48 || b.w < 48));
  ok(small.length === 0, "every control outside the top bar is at least 48 x 48 px", JSON.stringify(small.slice(0, 5)));
  const orb = P.btns.find((b) => /orb/.test(b.cls) || b.id === "orb" || b.id === "btn-orb");
  ok(!!orb && orb.w >= 96 && orb.h >= 96, "the speak circle is a big target (>= 96 px)", JSON.stringify(orb));
  ok(P.btns.some((b) => b.id === "btn-ear") || (await js(`!!document.getElementById("btn-ear")`)), "the replay (ear) control exists in the page");
  const topSmall = P.btns.filter((b) => b.inTop && b.h < 30);
  ok(topSmall.length === 0, "top-bar toggles are at least 30 px tall (known secondary controls, below the 56 px target)", JSON.stringify(topSmall));
  // text size control: three steps, remembered
  const f0 = await js(`parseFloat(getComputedStyle(document.body).fontSize)`);
  await js(`document.getElementById("size-toggle").click()`); const f1 = await js(`parseFloat(getComputedStyle(document.body).fontSize)`);
  await js(`document.getElementById("size-toggle").click()`); const f2 = await js(`parseFloat(getComputedStyle(document.body).fontSize)`);
  ok(f0 >= 17 && f1 > f0 && f2 > f1, `the text-size control grows body text in steps (${f0} -> ${f1} -> ${f2})`);
  ok(await js(`document.documentElement.scrollWidth <= window.innerWidth`), "still no horizontal scroll at the largest text size");
  await cdp("Page.reload"); await sleep(1200);
  ok((await js(`parseFloat(getComputedStyle(document.body).fontSize)`)) === f2, "the chosen text size is remembered after a reload");
  // she must never be shown jargon on the mother's first screen
  const txt = await js(`document.body.innerText`);
  ok(!/\b(triage|engine|golden|fuzz|false GREEN|lexicon)\b/i.test(txt), "no jargon (triage, engine, golden, lexicon) on the mother's first screen");
  ok(errors.length === 0, "0 console errors / CSP violations", errors.slice(0, 3).join(" | "));
} catch (e) { failed++; console.log("  ✗ zero-reading test crashed:", e.stack || e.message); }
finally { try { ws.close(); } catch { /* */ } try { server.kill(); } catch { /* */ } try { process.kill(-chrome.pid); } catch { chrome.kill(); } await sleep(1500); for (const d of [dataDir, profile]) fs.rmSync(d, { recursive: true, force: true }); console.log(`${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0); }
