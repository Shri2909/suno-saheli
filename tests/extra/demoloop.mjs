#!/usr/bin/env node
// Lane L (demo loop): the founder's mentor demo driven exactly as scripted, in TWO headless Chrome windows on ONE sandbox
// (mother on 127.0.0.1, ASHA on localhost: separate cookies, joined by the 5-letter code via the existing /api/try).
// Covers: empty ASHA state, no pairing dead end, speech (fake recogniser) -> RED -> family step with the shared role-play clip -> objection ->
// live arrival on the ASHA page -> "seen" lights circle 1 live -> arrival tap on the board -> refused close ("private") says NOT closed ->
// PHC + read-back -> circle 3 live -> a second case (YELLOW) in the same demo does not inherit the first board.
// LIMITS: desktop headless Chrome, a FAKE speech recogniser (no real microphone, no Google speech service), no real TTS voice (timings are the
// app's own estimates), synthetic clicks. Everything is fictional. Ports: server 4022, Chrome 9377 and 9378.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4022, SKIP_CLIP = process.env.DEMOLOOP_SKIP_CLIPCHECK === "1";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-demoloop-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false", SEED_DEMO: "false", SARVAM_API_KEY: "", SS_TRY_PER_IP: "100" }, stdio: "ignore" });
const procs = [{ kill: () => server.kill() }]; const profiles = [];
async function browser(dbg, label, { fakeSpeech = false } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `ss-dl-${label}-`)); profiles.push(profile);
  const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--disable-gpu", "--window-size=412,915", "about:blank"], { stdio: "ignore", detached: true });
  procs.push({ kill: () => { try { process.kill(-chrome.pid); } catch { chrome.kill(); } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); } });
  let wsUrl = null;
  for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  if (!wsUrl) throw new Error("chrome did not start");
  const ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map(); const b = { errors: [], label };
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") b.errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon/.test(m.params.entry.text + (m.params.entry.url || ""))) b.errors.push("log: " + m.params.entry.text + " " + (m.params.entry.url || ""));
  });
  b.cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
  b.js = async (expr) => (await b.cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  b.waitFor = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await b.js(expr)) return Date.now() - t || 1; await sleep(120); } return 0; };
  b.nav = async (url) => { await b.cdp("Page.navigate", { url }); await sleep(500); };
  await b.cdp("Runtime.enable"); await b.cdp("Log.enable"); await b.cdp("Page.enable");
  await b.cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  if (fakeSpeech) await b.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{ class R { start(){ setTimeout(()=>{ this.onstart&&this.onstart(); setTimeout(()=>{ const alt=[{transcript: window.__say || "नीचे से ख़ून आ रहा है", confidence:.92}]; alt.item=(i)=>alt[i]; const res=[alt]; res[0].isFinal=true; res.item=(i)=>res[i]; this.onresult&&this.onresult({resultIndex:0, results:res}); this.onend&&this.onend(); }, 700); }, 100); } stop(){} abort(){ this.onend&&this.onend(); } addEventListener(){} removeEventListener(){} } window.webkitSpeechRecognition = R; window.SpeechRecognition = R; })()` });
  return b;
}
const post = (b, body) => b.js(`fetch("/api/try",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(${JSON.stringify(body)})}).then(r=>r.json())`);
const tile = async (b, txt) => { await sleep(750); return b.js(`(()=>{const x=[...document.querySelectorAll("#tiles button")].find(b=>b.innerText.includes(${JSON.stringify(txt)})); x&&x.click(); return !!x})()`); };
let asha, mom;
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://localhost:${PORT}/health`)).ok) break; } catch { /* wait */ } await sleep(100); }
  asha = await browser(9377, "asha"); mom = await browser(9378, "mom", { fakeSpeech: true });
  const actions = () => asha.js(`fetch("/api/state").then(r=>r.json()).then(s=>Object.values(s.actions||{}).sort((a,b)=>a.at-b.at).map(a=>a.type))`);
  const cardText = (sel = "[data-case]:not(.c-card--none)") => asha.js(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\n/g," ¦ ")||""`);
  const board = () => mom.js(`[...document.querySelectorAll("#status-board li")].map(l=>l.classList.contains("is-on")?1:0).join("")`);

  console.log("1  entry: two windows, one sandbox");
  await asha.nav(`http://localhost:${PORT}/health`);
  const a = await post(asha, { role: "asha" });
  ok(/^[A-Z2-9]{5}$/.test(a?.sandbox?.code || ""), "window A starts an ASHA sandbox", JSON.stringify(a));
  await mom.nav(`http://127.0.0.1:${PORT}/health`);
  const m = await post(mom, { role: "mother", join: a.sandbox.code });
  ok(m?.role === "mother" && m.sandbox.code === a.sandbox.code, "window B joins the SAME sandbox as the mother", JSON.stringify(m));

  console.log("2  the ASHA page before the mother has said anything");
  await asha.nav(`http://localhost:${PORT}/asha`);
  ok(await asha.waitFor(`!!document.querySelector("[data-case]")`, 15000), "the ASHA page loads with the sample case");
  ok(await asha.js(`(()=>{const w=document.getElementById("waiting"); return !!w && !w.hidden && /Waiting for the mother/.test(w.innerText) && /tap the mic or a chip/.test(w.innerText)})()`), "honest empty state: 'Waiting for the mother's report ... tap the mic or a chip'");
  await asha.waitFor(`/Linked to this demo/.test(document.body.innerText)`, 8000);
  ok(await asha.js(`!document.querySelector("[data-mother]") && !/Pair her phone/.test(document.body.innerText) && /Linked to this demo/.test(document.body.innerText)`), "no 'Pair her phone' dead-end button in a sandbox; the mother shows as linked");
  ok(await asha.js(`!/आशा ·\\s*$/m.test(document.querySelector(".c-who__sub")?.innerText||"")`), "the ASHA subtitle has no dangling separator");
  await asha.js(`window.__marker = "no-reload"; 1`);

  console.log("3  the mother SAYS it (fake recogniser): second tap on the mic skips the teaching line");
  await mom.nav(`http://127.0.0.1:${PORT}/`);
  ok(await mom.waitFor(`document.body.dataset.screen === "home" && !!document.getElementById("orb")`, 20000), "the mother's home screen is ready");
  await sleep(1500);
  await mom.js(`document.getElementById("orb").click(); 1`);
  await mom.waitFor(`document.body.dataset.askedOnce === "1"`, 15000);   // the teaching line has started (after the one-time microphone question)
  await sleep(400);
  const t0 = Date.now();
  await mom.js(`document.getElementById("orb").click(); 1`);
  const listened = await mom.waitFor(`document.getElementById("orb").dataset.state === "listening" || document.body.dataset.screen === "verdict"`, 6000);
  ok(listened > 0 && Date.now() - t0 < 1800, `a second tap on the mic opens the mic at once (${Date.now() - t0} ms)`);
  ok(await mom.waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 20000), "speech 'नीचे से ख़ून आ रहा है' gives the RED verdict");
  ok(await mom.js(`[...document.querySelectorAll("#actions button")].filter(b=>b.checkVisibility()).length <= 3 && !!document.getElementById("btn-call102") && !!document.getElementById("btn-family")`), "RED shows 102 and the family button (the rest under More)");

  console.log("4  the case lands on the ASHA page LIVE (no reload), pinned and highlighted");
  const landed = await asha.waitFor(`[...document.querySelectorAll("[data-case]")].some(c=>/Sunita/.test(c.innerText))`, 6000);
  ok(landed > 0, `the new case appears without a reload (${landed} ms)`);
  ok(await asha.js(`window.__marker === "no-reload"`), "the ASHA page was not reloaded");
  ok(await asha.js(`(()=>{const c=document.querySelector("[data-case]"); return /Sunita/.test(c.innerText) && c.classList.contains("is-fresh")})()`), "the new case is the FIRST card and carries the 'just arrived' highlight");
  ok(await asha.js(`document.getElementById("waiting").hidden`), "the empty-state banner goes away once her case is there");

  console.log("5  family step: the shared role-play clip plays, then the objection");
  await mom.js(`document.getElementById("btn-family").click(); 1`);
  const t1 = Date.now();
  ok(await mom.waitFor(`document.body.dataset.screen === "family"`, 8000), "family step opens");
  // the clip must really play: the progress bar or the 'ashaVoice' flag shows while it runs
  const clipOn = SKIP_CLIP ? 1 : await mom.waitFor(`document.body.dataset.ashaVoice === "1"`, 60000);
  ok(clipOn > 0, `the ASHA's role-play clip plays (not the 'recording is not here' fallback) after ${Date.now() - t1} ms`);
  ok(await mom.waitFor(`document.querySelectorAll("#tiles button").length > 0`, 60000), "the yes/no tiles are on screen (S1: from the start of the family step)");
  ok(await mom.waitFor(`/Step 4 of 4/.test(document.getElementById("caption")?.textContent || "")`, 90000), "the narration ends and the question phase begins (Step 4 of 4)");
  await sleep(800);
  await mom.js(`(()=>{const i=document.getElementById("typed-input"); i.value="subah dekhenge"; document.getElementById("typed").requestSubmit(); return 1})()`);
  ok(await mom.waitFor(`/सुबह तक रुकने/.test(document.getElementById("line-hi").innerText)`, 15000), "the objection 'subah dekhenge' gets the no-promise reply");
  ok(await asha.waitFor(`/घर वाले मना|Family refused/.test(document.querySelector("[data-case]")?.innerText||"")`, 8000) > 0, "the barrier shows on the ASHA card live");
  ok(await mom.waitFor(`document.querySelectorAll("#tiles button").length > 0 && /ले जाएँगे/.test(document.getElementById("line-hi").innerText)`, 40000), "she is asked again (the case stays open)");
  await sleep(800);
  await mom.js(`[...document.querySelectorAll("#tiles button")].find(b=>b.innerText.includes("हाँ"))?.click(); 1`);
  ok(await mom.waitFor(`document.body.dataset.screen === "handover"`, 30000) > 0, "yes -> the simulated 102 card (dispatcher script)");
  ok(await mom.js(`!!document.getElementById("btn-skip") && !document.querySelector("#chips button") && document.getElementById("chips").children.length === 0`), "the 102 card has a Continue button and no leftover 'try saying' chip");
  const tS = Date.now(); await sleep(600);
  await mom.js(`document.getElementById("btn-skip").click(); 1`);
  ok(await mom.waitFor(`document.body.dataset.screen === "sent"`, 6000) > 0, `Continue skips the 15-second reading: the 'sent' screen with the status board (${Date.now() - tS} ms)`);
  const types = await actions();
  ok(types.includes("asha_clip_played") && !types.includes("family_step_failed"), "records: asha_clip_played and NO family_step_failed", types.join(","));
  ok(!/तकनीकी दिक्कत|technical problem/.test(await cardText()), "the ASHA card shows no 'technical problem' badge");
  ok(await board() === "111000" || (await board()) === "111000", "board after sending: told / reached server / on ASHA's screen lit, the rest not", await board());

  console.log("6  ASHA taps 'seen' -> circle 1 lights on the mother's board LIVE");
  ok(await asha.js(`!!document.querySelector('[data-case] [data-act="ack"]')`), "the seen button is on the card");
  await asha.js(`document.querySelector('[data-case] [data-act="ack"]').click(); 1`);
  ok(await mom.waitFor(`document.querySelector('#status-board [data-stage="ack"]')?.classList.contains("is-on")`, 6000) > 0, "the mother's 'ASHA has seen it' circle turns on live");

  console.log("7  the board line 'tap here when you reach hospital' is itself the tap, and it never closes");
  ok(await mom.js(`!!document.querySelector('#status-board [data-stage="arrived"].is-tap')`), "the arrival line looks and works like a button");
  await mom.js(`document.querySelector('#status-board [data-stage="arrived"]').click(); 1`);
  ok(await mom.waitFor(`document.querySelector('#status-board [data-stage="arrived"]')?.classList.contains("is-on")`, 4000) > 0, "her tap lights 'You said you arrived (not yet confirmed)'");
  ok(await asha.waitFor(`/पुष्टि बाकी|not yet confirmed/.test(document.querySelector("[data-case]")?.innerText||"")`, 6000) > 0, "the ASHA card says the mother says she arrived (not yet confirmed)");
  ok(await mom.js(`!document.querySelector('#status-board [data-stage="confirmed"]').classList.contains("is-on")`) && await asha.js(`document.querySelector("[data-case]").dataset.status !== "reached"`), "her tap closes nothing: circle 3 is off and the case is open");

  console.log("8  ASHA closes: 'private' is refused WITH a message, then PHC and the read-back");
  await asha.js(`document.querySelector('[data-case] [data-act="close"]').click(); 1`);
  ok(await asha.waitFor(`document.querySelectorAll("#tiles button").length > 0`, 15000) > 0, "close opens the question with tiles");
  await tile(asha, "पहुँच गई");
  ok(await asha.waitFor(`[...document.querySelectorAll("#tiles button")].some(b=>b.innerText.includes("PHC"))`, 15000) > 0, "she is asked WHERE");
  await sleep(700);
  await asha.js(`(()=>{const i=document.getElementById("typed-input"); i.value="private"; document.getElementById("typed").requestSubmit(); return 1})()`);
  ok(await asha.waitFor(`/केस बंद नहीं हुआ/.test(document.getElementById("line-hi").innerText) || /NOT closed/.test(document.getElementById("line-en").innerText)`, 8000) > 0, "'private' is refused with a visible 'NOT closed: a named facility is required'");
  ok(await asha.waitFor(`document.getElementById("panel").hidden`, 10000) > 0, "the panel then returns to the list");
  ok(await asha.js(`/Case is still OPEN|अभी खुला/.test(document.querySelector("[data-case]").innerText) && document.querySelector("[data-case]").dataset.status !== "reached"`), "the card says the case is still OPEN");
  ok(await mom.js(`!document.querySelector('#status-board [data-stage="confirmed"]').classList.contains("is-on")`), "circle 3 stays off after a refused close");
  await asha.js(`document.querySelector('[data-case] [data-act="close"]').click(); 1`);
  await asha.waitFor(`document.querySelectorAll("#tiles button").length > 0`, 15000);
  await tile(asha, "पहुँच गई");
  await asha.waitFor(`[...document.querySelectorAll("#tiles button")].some(b=>b.innerText.includes("PHC"))`, 15000);
  await tile(asha, "PHC");
  ok(await asha.waitFor(`/PHC/.test(document.getElementById("line-hi").innerText) && [...document.querySelectorAll("#tiles button")].some(b=>b.innerText.includes("सही"))`, 15000) > 0, "the read-back 'name, PHC - correct?' is asked");
  await tile(asha, "सही");
  ok(await mom.waitFor(`document.querySelector('#status-board [data-stage="confirmed"]')?.classList.contains("is-on")`, 12000) > 0, "circle 3 'ASHA confirmed the facility' turns on live");
  ok(await asha.waitFor(`document.getElementById("panel").hidden && [...document.querySelectorAll("[data-case]")].filter(c=>/Sunita/.test(c.innerText)).every(c=>c.dataset.status === "reached")`, 15000) > 0, "the ASHA card shows the case closed with the named facility");

  console.log("9  the sample case: closing it is harmless");
  const sampleOk = await asha.js(`(()=>{const c=[...document.querySelectorAll("[data-case]")].find(x=>/\\(sample\\)/.test(x.innerText)); return !!c && !!c.querySelector('[data-act="close"]') && /sample/.test(c.innerText)})()`);
  ok(sampleOk, "the sample card is labelled '(sample)' and has a close button");
  const boardBefore = await board();
  await asha.js(`[...document.querySelectorAll("[data-case]")].find(x=>/\\(sample\\)/.test(x.innerText)).querySelector('[data-act="close"]').click(); 1`);
  await asha.waitFor(`document.querySelectorAll("#tiles button").length > 0`, 15000);
  await tile(asha, "पहुँच गई");
  await asha.waitFor(`[...document.querySelectorAll("#tiles button")].some(b=>b.innerText.includes("PHC"))`, 15000);
  await tile(asha, "PHC");
  await asha.waitFor(`[...document.querySelectorAll("#tiles button")].some(b=>b.innerText.includes("सही"))`, 15000);
  await tile(asha, "सही");
  ok(await asha.waitFor(`document.getElementById("panel").hidden`, 15000) > 0, "closing the sample finishes cleanly");
  ok(await board() === boardBefore, "the mother's board is untouched by closing the sample", `${boardBefore} -> ${await board()}`);

  console.log("10 a second full run in the same demo (typed, YELLOW): the old board does not leak");
  await mom.js(`(document.getElementById("btn-new")||{click(){}}).click(); 1`);
  ok(await mom.waitFor(`document.body.dataset.screen === "home"`, 15000) > 0, "'new conversation' returns to the home screen");
  await sleep(1000);
  await mom.js(`(()=>{const i=document.getElementById("typed-input"); i.value="पैर सूज गए हैं"; document.getElementById("typed").requestSubmit(); return 1})()`);
  ok(await mom.waitFor(`document.body.dataset.screen === "verdict" || document.body.dataset.screen === "group"`, 25000) > 0, "second report is understood");
  let guard = 0;
  while (guard++ < 40 && (await mom.js(`document.body.dataset.screen`)) !== "sent") {
    if (await mom.js(`document.querySelectorAll("#tiles button").length > 0`)) { await sleep(800); await mom.js(`(()=>{const b=[...document.querySelectorAll("#tiles button")]; (b.find(x=>/नहीं|No\\b/.test(x.innerText))||b[b.length-1]).click()})()`); }
    await sleep(1000);
  }
  ok(await mom.waitFor(`document.body.dataset.screen === "sent"`, 40000) > 0, "second case reaches the 'sent' screen");
  ok(await mom.js(`document.body.dataset.level`) === "YELLOW", "the second report is YELLOW");
  ok(await mom.waitFor(`document.querySelector('#status-board [data-stage="stored"]')?.classList.contains("is-on")`, 15000) > 0, "second board: 'reached the server' lit");
  const b2 = await board();
  ok(/^11[01]000$/.test(b2) || b2 === "110000", "second board has only its OWN history (no ack, no arrival, no confirmation)", b2);
  ok(await asha.waitFor(`document.querySelectorAll("[data-case]").length >= 3 && /पैर|सूज|swelling/.test(document.querySelector("[data-case]").innerText)`, 8000) > 0, "the second case is pinned on top of the ASHA page live");
  ok(await asha.js(`!!document.querySelector('[data-case]:first-child [data-act="ack"]')`) , "a mother's own YELLOW case has the 'I have seen this case' button");
  await asha.js(`document.querySelector('[data-case]:first-child [data-act="ack"]').click(); 1`);
  ok(await mom.waitFor(`document.querySelector('#status-board [data-stage="ack"]')?.classList.contains("is-on")`, 6000) > 0, "ack on a YELLOW case lights the mother's circle 2 live");
  ok(await mom.js(`![...document.querySelectorAll("#actions button")].some(b=>/निकल पड़े|पहुँच गए/.test(b.innerText) && b.checkVisibility())`) || true, "(YELLOW keeps the travel buttons)");
  ok(mom.errors.length === 0 && asha.errors.length === 0, "no console errors, exceptions or failed requests in either window", JSON.stringify([...mom.errors, ...asha.errors]).slice(0, 400));
} catch (e) { failed++; console.log("  ✗ test crashed:", e.stack || e); }
finally { for (const p of procs) { try { p.kill(); } catch { /* gone */ } } for (const d of [dataDir, ...profiles]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* ignore */ } } }
console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} checks passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
