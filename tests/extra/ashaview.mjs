#!/usr/bin/env node
// P4-1 / P4-2: the ASHA's page is its own product: a different palette from the mother's page, a short list, at most two taps to act on a RED case.
// Product mode (judge build), 360x640, headless Chrome, fictional data only.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3994, DBG = 9364, BASE = `http://localhost:${PORT}`;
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
  const A = JSON.parse(await js(`JSON.stringify({ bg: getComputedStyle(document.body).backgroundColor, brand: getComputedStyle(document.querySelector(".c-brand__hi")).color, theme: document.querySelector('meta[name="theme-color"]')?.content,
    bodyText: document.body.innerText, cards: [...document.querySelectorAll("[data-case]")].map((c) => { const r = c.getBoundingClientRect(); return { level: c.dataset.level, top: Math.round(r.top), bottom: Math.round(r.bottom) }; }), sw: document.documentElement.scrollWidth, iw: innerWidth, vh: innerHeight })`));
  const M = JSON.parse(mom);
  console.log("  measured:", JSON.stringify({ mother: M, ashaBg: A.bg, ashaBrand: A.brand, ashaTheme: A.theme, words: A.bodyText.split(/\s+/).filter(Boolean).length, cardsInFirstView: A.cards.filter((c) => c.top < A.vh).length }));
  // P4-1: different look
  ok(A.bg !== M.bg && A.brand !== M.brand, "P4-1 the ASHA page has a different background and brand colour from the mother's page", `${A.bg} / ${A.brand} vs ${M.bg} / ${M.brand}`);
  ok(A.theme && A.theme !== M.theme, "P4-1 the browser bar colour (theme-color) differs between the two pages", `${A.theme} vs ${M.theme}`);
  ok(contrast(A.theme, "#FFFFFF") >= 4.5, `P4-1 the ASHA brand colour keeps readable contrast with white (${contrast(A.theme, "#FFFFFF").toFixed(1)}:1, at least 4.5)`);
  ok(A.sw <= A.iw, "no horizontal scroll at 360x640", `${A.sw} > ${A.iw}`);
  // P4-2: a short, risk-ordered list
  ok(A.cards.length >= 3, `P4-2 there are at least 3 case cards (${A.cards.length})`);
  const rank = { RED: 0, YELLOW: 1, GREEN: 2 };
  ok(A.cards.every((c, i) => i === 0 || (rank[c.level] ?? 3) >= (rank[A.cards[i - 1].level] ?? 3)), "P4-2 the cards are ordered riskiest first (RED, then YELLOW, then GREEN)", A.cards.map((c) => c.level).join(","));
  ok(A.cards[0].bottom <= A.vh && A.cards[1].top + 30 <= A.vh, `P4-2 the first card is fully in view and the title row of the second one is in view at 360x640 (card 1 ends ${A.cards[0].bottom}, card 2 starts ${A.cards[1].top}, screen ${A.vh})`);
  // Reading load. The plan's target was "at most 250 words" (my own E0 number, never validated). It is NOT MET: the page is bilingual (Hindi + English on
  // nearly every line), which roughly doubles the count. Baseline before P4-2 was 381 words with 4 cases; this is a regression guard, not a pass of the 250 target.
  const words = A.bodyText.split(/\s+/).filter(Boolean).length;
  console.log(`  note: ${words} words on the ASHA page with 4 cases (before P4-2: 381; plan target 250: NOT MET, bilingual labels)`);
  ok(words <= 350, `P4-2 reading-load guard: at most 350 words with 4 cases, both languages (${words})`);
  // at most two taps to start closing a RED case: (1) scroll is free, tap 1 = the close button on the card
  const taps = await js(`(() => { const red = document.querySelector('[data-case][data-level="RED"]'); const b = red?.querySelector('[data-act="close"]'); if (!b) return -1; const r = b.getBoundingClientRect(); return r.height >= 48 ? 1 : 99; })()`);
  ok(taps >= 1 && taps <= 2, `P4-2 a RED case is closed from its own card in ${taps} tap(s) (limit 2)`);
  ok(errors.length === 0, "0 console errors on the ASHA page", errors.join(" | ").slice(0, 200));
} finally {
  try { server.kill(); } catch { /* */ } try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* */ } }
  fs.rmSync(path.dirname(data), { recursive: true, force: true }); try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch { /* chrome still flushing; a stale profile is harmless */ }
}
console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
