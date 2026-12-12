#!/usr/bin/env node
// HF3: a SIMULATED escalation ledger. For a RED case nobody has acknowledged, the ASHA's card (behind a collapsed "what next" control) and the pure
// function ledgerFor() show who would be told (the ANM) and at what time, labelled SIMULATED with "recorded; no SMS or call is sent". Nothing is sent.
// The rows come from the frozen computeEscalations() (read only), so the ledger cannot drift from the real rule.
// Own ports: 4026 (server), 9381 (Chrome). Playbook 1.2.25 "inversion question"; 1.2.18 "Honesty is rewarded."
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4026, DBG = 9381, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const H = 3600 * 1000;

// ---- pure part
const L = await import(path.join(ROOT, "public/js/flows/escalation-ledger.js"));
const CL = await import(path.join(ROOT, "public/js/shared/caselogic.js"));
const now = Date.UTC(2026, 11, 12, 6, 0, 0);
const red = { id: "c_t1", level: "RED", createdAt: now - 2 * H, ashaId: "asha_rekha" };
const rows = L.ledgerFor(red, now);
ok(rows.length === 2 && rows[0].step === "red_no_ack" && rows[1].step === "red_not_reached", "pure: a RED case with nobody acting has two ladder rows (2 h no answer, 6 h not at a facility)", rows.map((r) => r.step).join(","));
ok(rows[0].atMs === red.createdAt + 2 * H && rows[1].atMs === red.createdAt + 6 * H, "pure: the times are 2 h and 6 h after the case (from the frozen rule)");
ok(rows[0].state === "recorded" && rows[1].state === "scheduled", "pure: unacknowledged for 2 h: the 2 h row has come due, the 6 h row is still ahead");
ok(rows.every((r) => r.who === "ANM" && r.label === "SIMULATED" && r.note === "recorded; no SMS or call is sent"), "pure: every row names the ANM and carries SIMULATED and 'recorded; no SMS or call is sent'");
const ctx = (o) => ({ state: { actions: {}, followups: {}, barriers: {}, escalations: {}, ...o } });
ok(L.ledgerFor(red, now, ctx({ actions: { a1: { id: "a1", caseId: "c_t1", type: "asha_ack", at: now - H } } })).map((r) => r.step).join() === "red_not_reached", "pure: once she acknowledges, the 2 h row is gone and the 6 h row stays");
ok(L.ledgerFor(red, now, ctx({ followups: { f1: { id: "f1", caseId: "c_t1", reached: true, facility: "phc", at: now } } })).length === 0, "pure: closed at a named facility: nothing would escalate");
ok(L.ledgerFor({ ...red, level: "GREEN" }, now).length === 0, "pure: a GREEN case has no ladder");
ok(L.ledgerFor({ ...red, level: "YELLOW" }, now).map((r) => r.step).join() === "yellow_48h", "pure: a YELLOW case has the 48 h row");
ok(L.ledgerFor(red, now, ctx({ actions: { n1: { id: "n1", caseId: "c_t1", type: "family_no", at: now }, n2: { id: "n2", caseId: "c_t1", type: "family_no", at: now } } })).some((r) => r.step === "family_refused"), "pure: two family refusals add the immediate row");
const real = CL.computeEscalations({ cases: { c_t1: red }, followups: {}, barriers: {}, actions: {}, escalations: {} }, now);
ok(real.length === 1 && real[0].reason === "red_no_ack" && real[0].at === rows[0].atMs, "pure: the ledger's due row equals what the frozen rule really records at this time");

// ---- browser part: the ASHA's card, with the clock moved so Priya's RED case (seeded 1.5 h ago, not acknowledged) is 2 h old
const data = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-esc-")), "fresh");
const server = spawn(process.execPath, ["tools/judge-build.mjs", "--port", String(PORT), "--data", data, "--no-enrol"], { cwd: ROOT });
let out = ""; server.stdout.on("data", (b) => { out += b; }); server.stderr.on("data", (b) => { out += b; });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-esc-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=360,640", "about:blank"], { stdio: "ignore", detached: true });
const errors = []; let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(120); } return false; };
try {
  for (let i = 0; i < 300 && !/JUDGE_BUILD_READY/.test(out); i++) await sleep(100);
  const pin = /Rekha Devi PIN : (\d{6})/.exec(out)?.[1];
  ok(!!pin, "the judge build is up with a PIN for the fictional ASHA", out.slice(-200));
  let wsUrl = null; for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text)); });
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Network.enable"); await cdp("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  // the page's own clock runs 31 minutes ahead: Priya's case (seeded 1.5 h before the server started) is then 2 h old
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const n = Date.now.bind(Date); Date.now = () => n() + 31 * 60 * 1000; })();` });
  await cdp("Page.navigate", { url: `${BASE}/asha` });
  ok(await waitFor(`!!document.getElementById("gate")`, 20000), "the ASHA page asks her to sign in");
  await js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await js(`document.getElementById("gate-code").value = "${pin}"; document.getElementById("gate-go").click()`);
  ok(await waitFor(`!document.getElementById("gate") && !!document.querySelector("[data-case]")`, 20000), "she signs in and sees her cases");
  await sleep(1200);
  errors.length = 0;
  const card = `document.querySelector('details[data-ledger="c_seed01"]')`;   // the ledgers sit after the card list (ashaview P4-2 keeps the first screen to two cards)
  ok(await js(`!!${card}`), "the unacknowledged RED case has a 'what next' ledger control on the ASHA page");
  ok(await js(`${card}.open === false`), "the ledger is collapsed until she opens it");
  const view = JSON.parse(await js(`JSON.stringify({ n: document.querySelectorAll('details[data-ledger]').length, red: document.querySelectorAll('[data-case][data-level="RED"]').length })`));
  ok(view.n >= 1 && view.n <= view.red, `the ledger appears only on open RED cards (${view.n} of ${view.red} RED)`);
  ok(await js(`!!${card}.querySelector('li[data-step="red_no_ack"][data-state="recorded"]')`), "a RED case unacknowledged for 2 h shows the 2 h row as due (ANM)");
  ok(await js(`!!${card}.querySelector('li[data-step="red_not_reached"][data-state="scheduled"]')`), "and the 6 h row as still ahead");
  const txt = await js(`${card}.textContent`);
  ok(/SIMULATED/.test(txt), "the ledger carries the word SIMULATED");
  ok(txt.includes("recorded; no SMS or call is sent"), "the ledger says exactly 'recorded; no SMS or call is sent'");
  ok(/ANM/.test(txt) && /\d\d:\d\d IST/.test(txt), "it names who would be told (ANM) and a clock time");
  ok((await js(`${card}.querySelectorAll("li[data-step]").length`)) >= 2, "two rows are listed");
  const seenWords = await js(`document.body.innerText.includes("recorded; no SMS or call is sent")`);
  ok(seenWords === false, "collapsed: the long label does not add to the first view's reading load (the ashaview word guard still applies)");
  await js(`${card}.querySelector("summary").click()`);
  ok(await waitFor(`document.body.innerText.includes("recorded; no SMS or call is sent")`, 3000), "opened: the SIMULATED label is on screen");
  ok(await js(`${card}.querySelector("summary").getBoundingClientRect().height >= 48`), "the control is at least 48 px tall");
  ok(await js(`document.documentElement.scrollWidth <= innerWidth`), "no horizontal scroll at 360x640 with the ledger open");
  ok(errors.length === 0, "0 page exceptions", errors.join(" | ").slice(0, 200));
} finally {
  try { server.kill(); } catch { /* */ } try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* */ } }
  fs.rmSync(path.dirname(data), { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true });
}
console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
