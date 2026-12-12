#!/usr/bin/env node
// UX3: a closure made while the phone is offline is only QUEUED. The ASHA's screen must say "saved on this phone, NOT yet sent", must not look closed,
// and must turn into the normal confirmed close only after the server accepted it. A closure the server refuses later is "NOT closed", never "reached".
// Product mode (judge build), 360x640, headless Chrome, DevTools network emulation (NOT a real phone's airplane mode), fictional data only.
// Own ports: 4025 (server), 9380 (Chrome). Playbook 2.2.17 "Overclaiming offline / diagnosis / privacy".
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4025, DBG = 9380, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- pure part: closureState derives the label from outbox rows only
const { closureState, CLOSURE_TEXT } = await import(path.join(ROOT, "public/js/flows/status.js"));
const fu = (id, caseId, extra = {}) => ({ kind: "followups", data: { id, caseId, reached: true, facility: "phc", ...extra } });
ok(closureState([], "c1") === null, "pure: an empty outbox means nothing is waiting");
ok(closureState([fu("f1", "c1")], "c1") === "queued", "pure: a waiting reached-followup is 'queued'");
ok(closureState([fu("f1", "c2")], "c1") === null, "pure: another case's closure does not count");
ok(closureState([{ kind: "followups", data: { id: "f2", caseId: "c1", reached: false } }], "c1") === null, "pure: a 'not yet' followup is not a closure");
ok(closureState([{ ...fu("f1", "c1"), st: "rejected" }], "c1", { followups: {} }) === "rejected", "pure: a refused closure is 'rejected'");
ok(closureState([{ ...fu("f1", "c1"), st: "rejected" }], "c1", { followups: { f9: { id: "f9", caseId: "c1", reached: true } } }) === null, "pure: an old refusal is cleared once the server holds a different closure");
ok(/NOT yet sent/.test(CLOSURE_TEXT.queued.en) && !/\bclosed\b/i.test(CLOSURE_TEXT.queued.en.replace(/is not closed|NOT closed/gi, "")), "pure: the queued wording says NOT yet sent and never claims 'closed'");

const data = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-cl-")), "fresh");
const server = spawn(process.execPath, ["tools/judge-build.mjs", "--port", String(PORT), "--data", data, "--no-enrol"], { cwd: ROOT });
let out = ""; server.stdout.on("data", (b) => { out += b; }); server.stderr.on("data", (b) => { out += b; });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-cl-"));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=360,640", "about:blank"], { stdio: "ignore", detached: true });
const errors = []; let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(120); } return false; };
const key = (k) => js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`);
const pressUntil = async (k, cond, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(cond)) return true; await key(k); if (await waitFor(cond, 900)) return true; } return false; };
const net = (offline) => cdp("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
const card = (cid, expr) => js(`(() => { const c = document.querySelector('[data-case="${cid}"]'); return ${expr}; })()`);
const serverFollowups = (cid) => js(`fetch("/api/state", { cache: "no-store" }).then((r) => r.json()).then((s) => Object.values(s.followups || {}).filter((f) => f.caseId === "${cid}" && f.reached === true).length)`);
async function closeAtPhc(cid) {
  await js(`document.querySelector('[data-case="${cid}"] [data-act="close"]').click()`);
  await pressUntil("1", `!!document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  await pressUntil("1", `!!document.querySelector('.c-tile[data-value="yes"]') && !document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  await pressUntil("1", `!document.querySelector('.c-tile[data-value="yes"]')`, 30000);
}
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
  await cdp("Page.navigate", { url: `${BASE}/asha` });
  ok(await waitFor(`!!document.getElementById("gate")`, 20000), "the ASHA page asks her to sign in");
  await js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await js(`document.getElementById("gate-code").value = "${pin}"; document.getElementById("gate-go").click()`);
  ok(await waitFor(`!document.getElementById("gate") && !!document.querySelector("[data-case]")`, 20000), "she signs in and sees her cases");
  await sleep(1200);
  errors.length = 0;
  const reds = JSON.parse(await js(`JSON.stringify([...document.querySelectorAll('[data-case][data-level="RED"]')].filter((c) => c.querySelector('[data-act="close"]')).map((c) => c.dataset.case))`));
  ok(reds.length >= 2, `two open RED cases to close (${reds.join(", ")})`);
  const [A, B] = reds;
  const closedBefore = await js(`document.querySelector(".c-kpi--ok .c-kpi__n").textContent`);

  // ---- case A: offline close, then the network returns
  await net(true);
  await closeAtPhc(A);
  ok(await waitFor(`document.getElementById("line-en")?.textContent.includes("NOT yet sent")`, 20000), "offline: the line says it is saved on this phone and NOT yet sent");
  ok(await waitFor(`document.querySelector('[data-case="${A}"]')?.dataset.status === "close_queued"`, 8000), "offline: the case is 'close_queued', not 'reached'");
  ok(await card(A, `c.textContent.includes("अभी भेजा नहीं गया") && c.textContent.includes("NOT yet sent")`), "offline: the card carries the 'not yet sent' badge in Hindi and English");
  ok(await card(A, `!c.textContent.includes("✅ पहुँच गई")`), "offline: the card does NOT show the confirmed 'Reached' badge");
  ok((await js(`document.querySelector(".c-kpi--ok .c-kpi__n").textContent`)) === closedBefore, "offline: the 'reached care (closed)' count did not go up");
  ok(!(await js(`/बंद।/.test(document.getElementById("line-hi")?.textContent || "") && !/नहीं/.test(document.getElementById("line-hi")?.textContent || "")`)), "offline: the plain announcement 'closed' was NOT shown");
  ok(await card(A, `!c.querySelector('[data-act="close"]')`), "offline: no second close button on a closure that is already waiting");
  ok(await js(`Object.keys(localStorage).some((k) => k.includes("outbox") && /followups/.test(localStorage.getItem(k) || ""))`), "offline: the closure sits in this phone's outbox");
  await net(false);
  ok(await waitFor(`document.querySelector('[data-case="${A}"]')?.dataset.status === "reached"`, 40000), "online again: after the server accepted it the case is 'reached' (the normal close)");
  ok(await card(A, `!c.textContent.includes("NOT yet sent") && c.textContent.includes("✅ पहुँच गई")`), "online again: the 'not yet sent' badge is gone and the confirmed 'Reached' badge shows");
  ok((await serverFollowups(A)) === 1, "online again: the server holds exactly one closure for it");
  ok(!(await js(`Object.keys(localStorage).some((k) => k.includes("outbox") && /followups/.test(localStorage.getItem(k) || ""))`)), "online again: the outbox is empty");

  // ---- case B: queued offline, then the server REFUSES it when the network returns: never 'reached'
  await net(true);
  await closeAtPhc(B);
  ok(await waitFor(`document.querySelector('[data-case="${B}"]')?.dataset.status === "close_queued"`, 20000), "case B offline: queued");
  await js(`window.__realFetch = window.fetch; window.fetch = (u, o) => (String(u).includes("/api/records") && o?.method === "POST")
    ? Promise.resolve(new Response(JSON.stringify({ accepted: [], rejected: JSON.parse(o.body).records.map((r) => ({ id: r.data.id, reason: "test_refusal" })) }), { status: 200, headers: { "content-type": "application/json" } }))
    : window.__realFetch(u, o); true`);
  await net(false);
  ok(await waitFor(`document.querySelector('[data-case="${B}"]')?.dataset.status === "close_rejected"`, 40000), "case B: the server refused the queued closure, so it is 'close_rejected', not 'reached'");
  ok(await card(B, `c.textContent.includes("NOT closed") && !c.textContent.includes("✅ पहुँच गई")`), "case B: the card says NOT closed and shows no confirmed badge");
  ok(await card(B, `!!c.querySelector('[data-act="close"]')`), "case B: she can try to close it again");
  ok((await serverFollowups(B)) === 0, "case B: the server holds no closure");
  ok(errors.length === 0, "0 page exceptions", errors.join(" | ").slice(0, 200));
} finally {
  try { server.kill(); } catch { /* */ } try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* */ } }
  try { fs.rmSync(path.dirname(data), { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true }); } catch { /* chrome may still hold files */ }
}
console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
