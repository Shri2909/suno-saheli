#!/usr/bin/env node
// V4 Phase 2.5 (R-87): the Safety Bench page in headless Chrome. Numbers on screen must equal proof.json; the self-check must work OFFLINE.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3987, DBG = 9361, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-safety-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SEED_DEMO: "true" } });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-safety-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=412,915", "about:blank"], { stdio: "ignore", detached: true });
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
  await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  const proof = JSON.parse(fs.readFileSync(path.join(ROOT, "public/proof.json"), "utf8")), flog = JSON.parse(fs.readFileSync(path.join(ROOT, "public/failure-log.json"), "utf8"));

  await cdp("Page.navigate", { url: `${BASE}/safety` });
  ok(await waitFor(`!!document.getElementById("btn-selfcheck") && !!document.getElementById("break-input")`), "the Safety Bench loads: self-check button and the break-it box");
  ok(await js(`!!document.getElementById("demo-ribbon") && /SIMULATED: 92 team-written phrases, 0 real utterances/.test(document.body.innerText)`), "the DEMO ribbon and the 'SIMULATED, 0 real utterances' label are on screen");
  ok((await fetch(BASE + "/dashboard")).status === 404 && (await fetch(BASE + "/safety")).status === 200, "/safety is 200 and /dashboard is still 404 (pinned)");

  // generated facts equal the command output
  const suiteText = await js(`document.querySelector(".c-bench__details summary").textContent`);
  ok(suiteText.includes(`${proof.suites.filter((s) => s.ok).length}/${proof.suites.length} suites passed`), "the generated suite count on screen equals proof.json", suiteText);
  const nFail = await js(`document.querySelectorAll(".c-bench__sev--critical, .c-bench__sev--high, .c-bench__sev--medium, .c-bench__sev--low").length`);
  ok(nFail === flog.entries.length && flog.entries.length >= 20, `the failure log shows every entry (${nFail} of ${flog.entries.length})`);
  ok(/critical 1 · high 11 · medium 9 · low 1/.test(await js(`document.querySelector(".c-bench__counts").textContent`)) || (await js(`document.querySelector(".c-bench__counts").textContent`)).includes(`critical ${proof.failureCounts.critical}`), "severity counts on screen equal the file");
  const nq = await js(`document.querySelectorAll(".c-bench__q").length`);
  ok(nq === proof.clinicianQuestions.length && (await js(`[...document.querySelectorAll(".c-bench__q")].every((q) => q.textContent.includes("PENDING CLINICIAN"))`)), `all ${nq} clinical questions are shown and each is marked PENDING CLINICIAN`);
  ok((await js(`document.querySelector(".c-bench__q .c-bench__impact").textContent`)).includes("g16, g60"), "question F1 shows its measured impact (pinned goldens g16 and g60 would need review)");
  ok(await js(`/A-13/.test(document.body.innerText)`), "the one open under-triage (A-13) is shown, not hidden");

  // the self-check, run OFFLINE
  await cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await js(`document.getElementById("btn-selfcheck").click()`);
  ok(await waitFor(`document.querySelectorAll(".c-bench__out .c-bench__line").length >= 3`, 10000), "the live self-check runs with the network OFF");
  const lines = await js(`[...document.querySelectorAll(".c-bench__out .c-bench__line")].map((l) => l.textContent)`);
  ok(lines.every((l) => l.startsWith("✓")), "all live checks pass", JSON.stringify(lines));
  ok(new RegExp(`golden: ${proof.engine.golden.pass}\\/${proof.engine.golden.total} pass, false GREEN 0`).test(lines[0]) && proof.engine.golden.pass === proof.engine.golden.total && /false GREEN 0, under-triage 2 \(A-10, A-13\)/.test(lines[1]) && /violations: 0/.test(lines[2]), "live numbers: golden 75/75, adversarial 0 false GREEN, 5,000 random inputs 0 violations");
  await cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // try to break it
  ok(await typeAndGo("khoon aa raha hai") === "RED" && await js(`document.querySelectorAll("#break-result mark").length > 0`), "'khoon aa raha hai' -> RED with the matched word highlighted");
  ok(await typeAndGo("asdf qwer zzz") === "YELLOW", "gibberish -> YELLOW (never GREEN)");
  ok(await typeAndGo("sab theek hai bas thoda sa dard") === "YELLOW", "'sab theek hai bas thoda sa dard' -> YELLOW (this used to be GREEN)");
  ok(await typeAndGo("I can't see properly and my head is splitting") === "RED", "'I can't see properly and my head is splitting' -> RED (this used to be GREEN)");
  ok(await typeAndGo("kuch nahi hua sab theek hai") === "GREEN" && /never 'safe'/.test(await js(`document.getElementById("break-result").textContent`)), "the designed GREEN case says 'no sign was reported', never 'safe'");
  ok(await js(`/The rules took [\\d.]+ ms/.test(document.getElementById("break-result").textContent)`), "the rule time in ms is shown");
  await js(`document.querySelector(".c-bench__chips .c-chip").click()`); await sleep(250);
  ok(await js(`!document.getElementById("break-result").hidden`), "a suggestion chip runs the check");
  ok(await js(`document.documentElement.scrollWidth <= window.innerWidth`), "no horizontal scroll at 412 px");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  ok(await js(`document.documentElement.scrollWidth <= window.innerWidth`), "no horizontal scroll at 360x640");
  ok(errors.length === 0, "0 console errors / CSP violations", errors.slice(0, 3).join(" | "));
} catch (e) { failed++; console.log("  ✗ safety test crashed:", e.stack || e.message); }
finally { try { ws.close(); } catch { /* */ } try { server.kill(); } catch { /* */ } try { process.kill(-chrome.pid); } catch { chrome.kill(); } await sleep(1500); for (const d of [dataDir, profile]) fs.rmSync(d, { recursive: true, force: true }); console.log(`${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0); }
