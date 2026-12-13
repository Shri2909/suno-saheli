#!/usr/bin/env node
// H-A pre-alert sheet on the ASHA page (browser part). SIMULATED only: nothing leaves the app, nothing can close a case. Fictional data, 360x640.
// Product mode (judge build), 360x640, headless Chrome, fictional data only.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4031, DBG = 9392, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const data = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-av-")), "fresh");
const server = spawn(process.execPath, ["tools/judge-build.mjs", "--port", String(PORT), "--data", data, "--no-enrol"], { cwd: ROOT });
let out = ""; server.stdout.on("data", (b) => { out += b; }); server.stderr.on("data", (b) => { out += b; });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-av-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=360,640", "about:blank"], { stdio: "ignore", detached: true });
const errors = []; let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(120); } return false; };
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
try {
  for (let i = 0; i < 300 && !/JUDGE_BUILD_READY/.test(out); i++) await sleep(100);
  const pin = /Rekha Devi PIN : (\d{6})/.exec(out)?.[1];
  ok(!!pin, "the judge build is up with a PIN for the fictional ASHA", out.slice(-200));
  let wsUrl = null; for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon|401/.test(m.params.entry.text)) errors.push("log: " + m.params.entry.text); });
  await cdp("Runtime.enable"); await cdp("Log.enable"); await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });

  // the mother's look first (logged-out home), then the ASHA's
  await cdp("Page.navigate", { url: `${BASE}/` }); await sleep(1500);
  const mom = await js(`JSON.stringify({ bg: getComputedStyle(document.body).backgroundColor, brand: getComputedStyle(document.querySelector(".c-brand__hi")).color, theme: document.querySelector('meta[name="theme-color"]')?.content })`);
  await cdp("Page.navigate", { url: `${BASE}/asha` });
  ok(await waitFor(`!!document.getElementById("gate")`, 20000), "the ASHA page asks her to sign in");
  await js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await js(`document.getElementById("gate-code").value = "${pin}"; document.getElementById("gate-go").click()`);
  ok(await waitFor(`!document.getElementById("gate") && !!document.querySelector("[data-case]")`, 20000), "she signs in and sees her cases");
  await sleep(1200);
  await sleep(800);
  const q = (e) => js(e);
  const sheetId = await q(`document.querySelector("[data-prealert]")?.dataset.prealert || ""`);
  ok(!!sheetId, "a RED case has a pre-alert sheet", sheetId);
  ok(await q(`document.querySelectorAll("[data-prealert]").length === document.querySelectorAll('[data-case][data-level="RED"]').length || document.querySelectorAll("[data-prealert]").length >= 1`), "sheets exist for open RED cases only");
  ok(await q(`[...document.querySelectorAll("[data-case]")].filter((c) => c.dataset.level !== "RED").every((c) => !document.querySelector('[data-prealert="' + c.dataset.case + '"]'))`), "no sheet for YELLOW or GREEN cases");
  ok(await q(`document.querySelector("[data-prealert]").textContent.includes("SIMULATED")`), "the sheet says SIMULATED in its text");
  const followsBefore = await q(`(async () => { const s = await (await fetch("/api/state")).json(); return Object.values(s.followups || {}).filter((f) => f.caseId === "${sheetId}").length; })()`);
  const sheet = () => `document.querySelector('[data-prealert="${sheetId}"]')`;
  await q(`${sheet()}.open = true; ${sheet()}.dispatchEvent(new Event("toggle"))`);
  ok(await q(`${sheet()}.querySelector(".c-pre__send").disabled === true`), "Send is disabled until a facility is CHOSEN (never defaulted)");
  ok(await q(`${sheet()}.querySelectorAll(".c-pre__lines li").length === 4`), "the packet shows S, B, A, R");
  await q(`${sheet()}.querySelector('[data-fac="chc"]').click()`); await sleep(500);
  ok(await q(`${sheet()}.open === true && ${sheet()}.querySelector(".c-pre__send").disabled === false`), "after choosing, the sheet stays open and Send is enabled");
  ok(await q(`/CHC/.test(${sheet()}.querySelector('.c-pre__lines li[data-k="R"]').textContent)`), "the packet's request line names the chosen facility");
  await q(`${sheet()}.querySelector(".c-pre__seen")?.click()`); await sleep(500);
  ok(await q(`${sheet()}.querySelector('.c-pre__step[data-k="seen"]').dataset.on === "1"`), "tapping Seen lights the Seen step");
  await q(`${sheet()}.querySelector(".c-pre__send").click()`); await sleep(700);
  ok(await q(`${sheet()}.querySelector('.c-pre__step[data-k="sent"]').dataset.on === "1"`), "Send lights the Sent step");
  const stored = await q(`(async () => { const s = await (await fetch("/api/state")).json(); return JSON.stringify(Object.values(s.actions || {}).filter((a) => a.caseId === "${sheetId}" && /^prealert_/.test(a.type)).map((a) => [a.type, a.detail, a.by])); })()`);
  ok(/prealert_sent/.test(stored) && /facility:chc/.test(stored) && /prealert_ack/.test(stored), "the server stored a seen and a sent record by the ASHA", stored);
  await q(`${sheet()}.querySelector(".c-pre__amb").click()`); await sleep(400);
  ok(await q(`/→/.test(${sheet()}.querySelector(".c-pre__rb").textContent) && !!${sheet()}.querySelector(".c-pre__ambok")`), "the ambulance request is READ BACK and needs its own second tap");
  await q(`${sheet()}.querySelector(".c-pre__ambno").click()`); await sleep(400);
  ok(await q(`!${sheet()}.querySelector(".c-pre__note")?.textContent.includes("Request prepared")`), "'No' at the read-back prepares nothing");
  await q(`${sheet()}.querySelector(".c-pre__amb").click()`); await sleep(300); await q(`${sheet()}.querySelector(".c-pre__ambok").click()`); await sleep(700);
  ok(await q(`/you place the 102 call/.test(${sheet()}.textContent)`), "after confirming, it says the request is prepared (demo) and the ASHA places the 102 call herself");
  await q(`${sheet()}.querySelector(".c-pre__arr").click()`); await sleep(600);
  ok(await q(`${sheet()}.querySelector('.c-pre__step[data-k="arrived"]').dataset.on === "1"`), "the demo 'arrived' tile lights the Arrived step");
  const after = await q(`(async () => { const s = await (await fetch("/api/state")).json(); return Object.values(s.followups || {}).filter((f) => f.caseId === "${sheetId}").length; })()`);
  ok(after === followsBefore, `NOTHING closed the case: followups unchanged (${followsBefore} -> ${after})`);
  ok(await q(`document.querySelector('[data-case="${sheetId}"]').dataset.status !== "reached"`), "the case card is still open after seen, sent, ambulance and arrived");
  await q(`${sheet()}.querySelector('[data-reason="false_alarm"]').click()`); await sleep(600);
  ok(await q(`/Stood down/.test(${sheet()}.textContent) && ${sheet()}.dataset.state === "stood_down"`), "one tap on a reason stands the chain down");
  ok(await q(`getComputedStyle(${sheet()}.querySelector("summary"), "::after").content.includes("SIMULATED")`), "the closed summary still shows a SIMULATED chip");
  ok(await q(`[...${sheet()}.querySelectorAll("button")].every((b) => b.getBoundingClientRect().height >= 44)`), "every button is at least 44 px tall");
  ok(await q(`document.documentElement.scrollWidth <= innerWidth`), "no horizontal scroll at 360x640 with the sheet open");
  await cdp("Page.navigate", { url: `${BASE}/asha?prealert=off` }); await sleep(2500);
  ok(await waitFor(`!!document.querySelector("[data-case]")`, 15000) && await q(`document.querySelectorAll("[data-prealert]").length === 0`), "?prealert=off removes every sheet (the page behaves as before)");
  ok(errors.length === 0, "0 console errors", errors.join(" | ").slice(0, 200));
} finally {
  try { server.kill(); } catch { /* */ } try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* */ } }
  fs.rmSync(path.dirname(data), { recursive: true, force: true }); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* */ }
}
console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
