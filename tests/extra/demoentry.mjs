#!/usr/bin/env node
// DEMO ENTRY (lane E, 2026-12-13). Drives the presenter's exact path in ONE headless Chrome (one cookie jar per address, like a normal laptop):
// window 1 on localhost starts as the ASHA; its "open the other phone" link opens 127.0.0.1 as the mother; both show the same code and the same sandbox;
// then the failure paths: wrong code, expired demo, tapping a role in the second window, same-address guard, reload, restart, Start over.
// Playbook 2.3.11 "He clicked the wrong flow in his own app; too many entry points"; 2.3.12 "no demo access code... straight-through, easy";
// 2.3.2 "If approvals aren't given, it should tell you what to do."
// Ports: server 3985-3989 range (3988, restart on 3989), Chrome 9345. usage (app root): bash ../round3/agents/chrome-slot.sh node tests/extra/demoentry.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3988, DBG = 9345; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-entry-")), profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-entrychrome-"));
const env = { ...process.env, PORT: String(PORT), DATA_DIR: dir, SARVAM_API_KEY: "", SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false", SEED_DEMO: "false", SS_TRY_PER_IP: "200" };
let srv = null;
const boot = async () => { srv = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env, stdio: "ignore" }); for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${PORT}/health`)).ok) return; } catch { await sleep(100); } } throw new Error("server did not start"); };
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=412,915", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore", detached: true });
const done = (code) => { try { srv?.kill(); } catch {} try { process.kill(-chrome.pid); } catch {} spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); for (const d of [dir, profile]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {} process.exit(code); };
process.on("SIGINT", () => done(130)); process.on("SIGTERM", () => done(143));
let fails = 0, checks = 0; const ok = (c, m) => { checks++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); if (!c) fails++; };
const EXPECT = process.env.DE_EXPECT_FAIL ? 1 : 0;   // mutation runs only

let bws = null, bid = 0; const bpend = new Map();
async function browserCdp(method, params = {}) {
  if (!bws) { const v = await (await fetch(`http://127.0.0.1:${DBG}/json/version`)).json(); bws = new WebSocket(v.webSocketDebuggerUrl); await new Promise((r) => bws.addEventListener("open", r, { once: true })); bws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && bpend.has(m.id)) { bpend.get(m.id)(m); bpend.delete(m.id); } }); }
  return new Promise((res) => { const i = ++bid; bpend.set(i, res); bws.send(JSON.stringify({ id: i, method, params })); });
}
// a PRIVATE window: its own cookie jar (what Ctrl+Shift+N gives the presenter)
async function openPrivate(url) {
  const ctx = (await browserCdp("Target.createBrowserContext")).result.browserContextId;
  const tid = (await browserCdp("Target.createTarget", { url, browserContextId: ctx })).result.targetId;
  return openTab(url, tid);
}
async function openTab(url, existing = null) {
  let r;
  if (existing) { for (let i = 0; i < 50 && !r; i++) { r = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((x) => x.id === existing); if (!r) await sleep(100); } }
  else r = await (await fetch(`http://127.0.0.1:${DBG}/json/new?${encodeURIComponent(url)}`, { method: "PUT" })).json();
  const ws = new WebSocket(r.webSocketDebuggerUrl); await new Promise((res) => ws.addEventListener("open", res, { once: true }));
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails?.exception?.description || "exception"); });
  const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const t = { id: r.id, errs, cdp, js: async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value };
  t.waitFor = async (e, ms = 15000) => { const s = Date.now(); while (Date.now() - s < ms) { if (await t.js(e)) return true; await sleep(100); } return false; };
  t.go = async (u) => { await cdp("Page.navigate", { url: u }); await sleep(300); };
  t.text = () => t.js("document.body.innerText");
  t.close = async () => { try { ws.close(); } catch {} try { await fetch(`http://127.0.0.1:${DBG}/json/close/${r.id}`); } catch {} };
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  return t;
}
const click = (t, sel) => t.js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`);
const codeOf = (t) => t.js(`(document.getElementById("try-bar-code") || document.getElementById("try-code") || {}).textContent || ""`);
const L = `http://localhost:${PORT}`, R = `http://127.0.0.1:${PORT}`;
const state = async (t) => JSON.parse(await t.js(`fetch("/api/state").then(r => r.ok ? r.text() : "{}")`) || "{}");

try {
  await boot();
  for (let i = 0; i < 150; i++) { try { await fetch(`http://127.0.0.1:${DBG}/json/version`); break; } catch { await sleep(100); } }

  // 1. /asha with no login: the redirect page says what to do next (failure 1)
  const w1 = await openTab(`${L}/asha`);
  ok(await w1.waitFor(`location.pathname === "/try" && !!document.getElementById("try-box1")`), "no login: /asha lands on the start page");
  const t1 = await w1.text();
  ok(/1\. Start here \(first window\)/.test(t1) && /2\. Join with a code \(second window\)/.test(t1), "start page names the two boxes: 'Start here (first window)' and 'Join with a code (second window)'");
  ok(/ASHA's phone/.test(t1), "the redirect from /asha says this window opens the ASHA's phone");

  // 2. start as ASHA; the code is large at the top of the ASHA page (failure 2)
  await click(w1, "#try-asha");
  ok(await w1.waitFor(`location.pathname === "/asha" && !!document.getElementById("try-bar-code")`, 20000), "tap 'I am the ASHA': ASHA page with the demo code in the bar");
  const code = await codeOf(w1);
  ok(/^[A-Z0-9]{5}$/.test(code), "the demo code is 5 letters: " + code);
  const geo = JSON.parse(await w1.js(`(() => { const c = document.getElementById("try-bar-code").getBoundingClientRect(), b = document.getElementById("try-bar").getBoundingClientRect(); return JSON.stringify({ top: Math.round(b.top), fs: parseFloat(getComputedStyle(document.getElementById("try-bar-code")).fontSize), w: c.width }); })()`));
  ok(geo.top < 120 && geo.fs >= 24, `the code is header-level and large (bar top ${geo.top}px, font ${geo.fs}px)`);
  ok(/ASHA's phone/.test(await w1.js(`document.title`)) && (await w1.js(`document.title`)).includes(code), "window title names the role and the code: " + (await w1.js(`document.title`)));
  const hasOther = await w1.js(`(() => { const a = document.getElementById("try-other"); return a ? a.getAttribute("href") + "|" + a.target : ""; })()`);
  ok(hasOther === `${R}/try?join=${code}&as=mother|_blank`, "ASHA page offers 'Open the mother's phone' to the OTHER loopback address as the mother: " + hasOther);
  const cpOk = await js2(w1);
  async function js2(t) { await click(t, "#try-copy"); return await t.waitFor(`document.getElementById("try-copy").textContent !== "Copy"`, 3000); }
  ok(cpOk, "the Copy button answers (Copied, or a plain fallback line)");

  // 3. the second window: follow the link (127.0.0.1), auto-joined as the mother in the SAME demo
  const w2 = await openTab(hasOther.split("|")[0]);
  ok(await w2.waitFor(`location.hostname === "127.0.0.1" && location.pathname === "/" && !!document.getElementById("try-bar-code")`, 20000), "the link auto-joins: mother's page on 127.0.0.1, no tap needed");
  ok((await codeOf(w2)) === code, "mother window shows the SAME code");
  ok(/Mother's phone/.test(await w2.js(`document.title`)), "mother's tab title says 'Mother's phone'");
  const meM = await w2.js(`fetch("/api/me").then(r => r.json()).then(j => j.role + ":" + j.sandbox.code)`);
  const meA = await w1.js(`fetch("/api/me").then(r => r.json()).then(j => j.role + ":" + j.sandbox.code)`);
  ok(meM === `mother:${code}` && meA === `asha:${code}`, `two logins, one demo: ${meA} / ${meM}`);
  // the mother raises a RED case; the ASHA page gets it
  await w2.js(`fetch("/api/records", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ records: [{ kind: "cases", data: { id: "c_entry_t1", createdAt: Date.now(), updatedAt: Date.now(), motherName: "Sunita", village: "Bakraur", months: 8, level: "RED", signs: ["bleeding"], denied: [], herWords: "khoon aa raha hai" } }] }) }).then(r => r.status)`);
  const seen = async () => Object.keys((await state(w1)).cases || {}).includes("c_entry_t1");
  let got = false; for (let i = 0; i < 40 && !got; i++) { got = await seen(); if (!got) await sleep(250); }
  ok(got, "the mother's RED case reached the ASHA window (same sandbox)");
  ok(await w1.waitFor(`/Sunita/.test(document.body.innerText)`, 15000), "and it is shown on the ASHA page");

  // 4. reload keeps the role and the code
  await w2.cdp("Page.reload"); ok(await w2.waitFor(`!!document.getElementById("try-bar-code")`, 15000) && (await codeOf(w2)) === code, "reload of the mother window: still the mother, same code");
  await w1.cdp("Page.reload"); ok(await w1.waitFor(`!!document.getElementById("try-bar-code")`, 15000) && (await codeOf(w1)) === code, "reload of the ASHA window: still the ASHA, same code");

  // 5. same-address guard: opening the join link on the SAME address must not silently turn the ASHA window into the mother
  const w3 = await openTab(`${L}/try?join=${code}&as=mother`);
  ok(await w3.waitFor(`!!document.getElementById("try-guard")`, 15000), "same address + join link: a plain warning, no silent switch");
  const meAfter = await w1.js(`fetch("/api/me").then(r => r.json()).then(j => j.role)`);
  ok(meAfter === "asha", "the ASHA window is still the ASHA");
  ok(!!(await w3.js(`document.getElementById("try-other") && document.getElementById("try-other").href`)), "the warning offers the other-address link");
  await w3.close();

  // 6. a PRIVATE window (no login) while a demo runs on this laptop: the start page offers to join it and warns before a NEW demo (failure 3)
  const w5 = await openPrivate(`${L}/`);
  ok(await w5.waitFor(`location.pathname === "/try" && !!document.getElementById("try-recent-join")`, 15000), "private window, no login, demo running: the page offers 'Join demo " + code + " as the mother'");
  ok(new RegExp(`Join demo ${code} as the mother`).test(await w5.text()), "the join button names the code and the role (from the / redirect)");
  await click(w5, "#try-mother");
  ok(/NEW demo/.test(await w5.text()) && (await w5.js(`location.pathname`)) === "/try", "tapping 'I am the mother' there first WARNS: this starts a NEW demo; nothing was created yet");
  await sleep(300);
  const n0 = Object.values(JSON.parse(fs.readFileSync(path.join(dir, "auth.json"), "utf8")).users).filter((u) => u.sandbox).length;
  ok(n0 === 1, "still exactly one demo on the server after the warning tap: " + n0);
  await click(w5, "#try-recent-join");
  ok(await w5.waitFor(`location.pathname === "/" && !!document.getElementById("try-bar-code")`, 15000) && (await codeOf(w5)) === code, "'Join demo' puts the private window in the same demo as the mother");
  await w5.close();
  // typing the code in box 2 works too, with the role chosen by the segmented buttons
  const w7 = await openPrivate(`${L}/try`);
  await w7.waitFor(`!!document.getElementById("try-join")`, 10000);
  await w7.js(`(() => { document.getElementById("try-join-asha").click(); const i = document.getElementById("try-join"); i.value = ${JSON.stringify(code.toLowerCase())}; document.getElementById("try-join-go").click(); })()`);
  ok(await w7.waitFor(`location.pathname === "/asha" && !!document.getElementById("try-bar-code")`, 15000) && (await codeOf(w7)) === code, "box 2: typed code + 'Join as the ASHA' lands on the ASHA page of the same demo");
  await w7.close();

  // 7. wrong code in the link, then a typed wrong code
  const w6 = await openPrivate(`${L}/try?join=ZZZZZ&as=mother`);
  ok(await w6.waitFor(`!!document.getElementById("try-join-failed")`, 15000), "wrong code in the link: a plain message");
  ok(/wrong|ended/.test(await w6.text()) && !!(await w6.js(`!!document.getElementById("try-new-demo")`)), "the message offers a one-tap 'Start a new demo'");
  await click(w6, "#try-new-demo");
  ok(await w6.waitFor(`location.pathname === "/" && !!document.getElementById("try-bar-code")`, 15000), "'Start a new demo' works in one tap");
  await w6.close();

  // 8. Start over from the ASHA window: new code; the OLD demo ends; the mother window is told, not left in a stale demo
  await click(w1, "#try-startover");
  ok(/Tap again/.test(await w1.js(`document.getElementById("try-startover").textContent`)), "Start over needs a second tap (safe)");
  ok((await codeOf(w1)) === code, "first tap changes nothing");
  await click(w1, "#try-startover");
  ok(await w1.waitFor(`location.pathname === "/asha" && !!document.getElementById("try-bar-code") && document.getElementById("try-bar-code").textContent !== ${JSON.stringify(code)}`, 20000), "second tap: ASHA page with a NEW code");
  const code2 = await codeOf(w1); ok(code2 !== code, "new code " + code2);
  const alive = await w2.js(`fetch("/api/me").then(r => r.status)`);
  ok(alive === 401, "the old mother window's demo is gone (401), so it will say 'ended' instead of showing a stale demo: " + alive);
  await w2.go(`${R}/`);
  ok(await w2.waitFor(`location.pathname === "/try" && !!document.getElementById("try-ended")`, 15000), "mother window after Start over: page says the demo ended and what to do");
  // reconnect the mother with the new link
  const link2 = await w1.js(`document.getElementById("try-other").href`);
  await w2.go(link2);
  ok(await w2.waitFor(`location.pathname === "/" && !!document.getElementById("try-bar-code")`, 20000) && (await codeOf(w2)) === code2, "'Open the mother's phone' again: connected to the new demo");

  // 9. the /try page of a window that holds a demo: big code, one link, no accidental new demo
  await w1.go(`${L}/try`);
  ok(await w1.waitFor(`!!document.getElementById("try-code")`), "/try in a window that holds a demo shows its code large");
  ok((await codeOf(w1)) === code2 && /ASHA's phone/.test(await w1.text()), "and says which phone this window is");
  ok(!!(await w1.js(`!!document.getElementById("try-continue") && !!document.getElementById("try-other")`)), "with 'Go to the ASHA's screen' and 'Open the mother's phone'");

  // 10. server restart: stale cookies end on a page that says so
  srv.kill(); await sleep(500); fs.rmSync(path.join(dir, "auth.json"), { force: true }); fs.rmSync(path.join(dir, "db.json"), { force: true });
  await boot();
  await w2.go(`${R}/`);
  ok(await w2.waitFor(`location.pathname === "/try" && !!document.getElementById("try-ended")`, 20000), "after a server restart (stale cookie): start page with 'your demo has ended' and the two boxes");
  ok(/1\. Start here/.test(await w2.text()), "and it still shows 'Start here' / 'Join with a code'");
  await w2.close(); await w1.close();
  ok([w1, w2].every((t) => t.errs.length === 0), "no uncaught page exception " + [w1, w2].flatMap((t) => t.errs).join(" | ").slice(0, 200));
} catch (e) { console.log("FAIL  " + e.stack); fails++; }
console.log(fails ? `FAIL — ${fails} of ${checks}` : `PASS — ${checks} checks`); done(fails ? 1 : 0);
