#!/usr/bin/env node
// V4 Phase 2: the one journey, in two real headless Chrome browsers (a mother's phone and her ASHA's phone) against a secure-mode server.
// It exercises the 13-step slice. IMPORTANT LIMITS: this is desktop headless Chrome with a phone-sized window, NOT a real phone; the
// offline step is DevTools network emulation, NOT the real-device airplane-mode test (AT-1..8); speech recognition is removed so the
// mother uses the picture/chip path; the family's answer is a key press. Everything is fictional. Additive: touches no pinned test.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3980, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = path.join(os.tmpdir(), "suno-journey"); fs.mkdirSync(SHOTS, { recursive: true });

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-journey-"));
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SS_SECURE: "1", SEED_DEMO: "true", SARVAM_API_KEY: "" } });
const slog = []; server.stdout.on("data", (b) => slog.push(String(b))); server.stderr.on("data", (b) => slog.push(String(b)));
const procs = [server]; const profiles = [];
async function browser(dbg, label) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `ss-chrome-${label}-`)); profiles.push(profile);
  const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--window-size=412,915", "about:blank"], { stdio: "ignore", detached: true });
  procs.push({ kill: () => { try { process.kill(-chrome.pid); } catch { chrome.kill(); } spawnSync("pkill", ["-f", `user-data-dir=${profile}`]); } });   // then anything Chrome re-parented, found by THIS run's unique profile folder   // the whole Chrome process group, so nothing is left running
  let wsUrl = null;
  for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  if (!wsUrl) throw new Error("chrome did not start");
  const ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map(); const b = { errors: [], label };
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") b.errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") b.errors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon/.test(m.params.entry.text)) b.errors.push("log: " + m.params.entry.text);
  });
  b.cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
  b.js = async (expr) => (await b.cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  b.waitFor = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await b.js(expr)) return true; await sleep(150); } return false; };
  b.key = (k) => b.js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`);
  b.pressUntil = async (k, cond, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await b.js(cond)) return true; await b.key(k); if (await b.waitFor(cond, 900)) return true; } return false; };
  b.shot = async (name) => { await sleep(500); const r = await b.cdp("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, `${label}-${name}.png`), Buffer.from(r.result.data, "base64")); };
  b.nav = (url) => b.cdp("Page.navigate", { url });
  await b.cdp("Runtime.enable"); await b.cdp("Log.enable"); await b.cdp("Page.enable"); await b.cdp("Network.enable");
  await b.cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  b.close = () => { try { ws.close(); } catch { /* */ } };
  return b;
}
const tool = (script, args) => spawnSync(process.execPath, [script, ...args], { cwd: ROOT, env: { ...process.env, DATA_DIR: dataDir }, encoding: "utf8" });
const prov = (id, name) => /: (\d{6})\b/.exec(tool("tools/provision.mjs", ["--user", id, "--role", "asha", "--name", name]).stdout)?.[1];
const api = async (cookie, p, init = {}) => (await fetch(BASE + p, { ...init, headers: { "content-type": "application/json", cookie, ...(init.headers || {}) } })).json();
const LABEL = "102 — DEMO ONLY — NO CALL IS PLACED";

let mom, asha;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  const pinR = prov("asha_rekha", "Rekha Devi"), pinS = prov("asha_sunaina", "Sunaina Kumari");
  asha = await browser(9342, "asha"); mom = await browser(9341, "mother");
  // no speech API (the chip path), and a recorder of EVERY line the mother's screen shows or speaks (checked at the end for names, places and promises)
  await mom.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch (e) {}
    document.addEventListener("DOMContentLoaded", () => { const el = document.getElementById("line-hi"); if (!el) return;
      const push = () => { try { const a = JSON.parse(sessionStorage.getItem("__lines") || "[]"); a.push(el.textContent); sessionStorage.setItem("__lines", JSON.stringify(a.slice(-600))); } catch (e) {} };
      new MutationObserver(push).observe(el, { childList: true, characterData: true, subtree: true }); });` });

  console.log("steps 1-4: ASHA logs in, a (fictional) mother is enrolled, her ASHA's own message is saved, a pairing code is made");
  await asha.nav(`${BASE}/asha`);
  ok(await asha.waitFor(`!!document.getElementById("gate")`), "1  the ASHA page shows the LOGIN screen to an unknown visitor (no cases are visible)");
  ok(!(await asha.js(`!!document.querySelector("[data-case]")`)), "1  no case is rendered before login");
  await asha.js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await asha.js(`document.getElementById("gate-code").value = "${pinR}"; document.getElementById("gate-go").click()`);
  ok(await asha.waitFor(`!document.getElementById("gate") && !!document.getElementById("mothers") && !!document.querySelector("[data-case]")`, 20000), "1  after login she sees her own cases and the 'your mothers' panel");
  asha.errors.length = 0;   // the 401 from the logged-out probe before login is expected; every error AFTER login counts
  ok(await asha.js(`[...document.querySelectorAll("[data-case]")].every((c) => ["c_seed01","c_seed02","c_seed03","c_seed04"].includes(c.dataset.case))`), "1  only her own 4 seeded cases are shown (scoped state)");
  ok(await asha.js(`!document.querySelector(".c-demotools") || document.querySelector(".c-demotools").hasAttribute("hidden")`), "1  the reset / +24h demo tools are hidden from an ASHA");
  const en = tool("tools/enrol.mjs", ["--server", BASE, "--asha", "asha_rekha", "--pin", pinR, "--name", "Meena", "--village", "Bakraur", "--months", "8", "--share", "yes", "--speech", "yes", "--fictional", "yes"]);
  ok(en.status === 0 && /Enrolled Meena/.test(en.stdout), "2  enrolment through the tool (consent recorded, names fictional)", en.stderr);
  const clip = tool("tools/add-clip.mjs", ["--server", BASE, "--asha", "asha_rekha", "--pin", pinR, "--file", path.join(ROOT, "public/audio/F_YES.mp3"), "--mime", "audio/mpeg"]);
  ok(clip.status === 0 && /Saved asha_rekha's message/.test(clip.stdout), "3  her own message is saved (a test audio file, uploaded as her, with her consent row)", clip.stderr + clip.stdout);
  await asha.nav(`${BASE}/asha`);
  ok(await asha.waitFor(`!!document.querySelector('[data-mother]')`, 15000), "4  her mothers are listed");
  await asha.js(`document.querySelector('[data-mother]').click()`);
  ok(await asha.waitFor(`/^\\d{6}$/.test(document.querySelector(".c-mothers__digits")?.textContent || "")`, 8000), "4  a one-time 6-digit pairing code is shown");
  const code = await asha.js(`document.querySelector(".c-mothers__digits").textContent`);
  await asha.shot("a1-mothers");

  console.log("step 5: the mother's phone is paired");
  await mom.nav(`${BASE}/`);
  ok(await mom.waitFor(`!!document.getElementById("gate")`), "5  an unpaired phone sees the PAIRING screen, not the demo story");
  await mom.js(`[...document.querySelectorAll(".c-gate__tile")].find((b) => b.textContent.includes("Rekha")).click()`);
  await mom.js(`document.getElementById("gate-code").value = "000000"; document.getElementById("gate-go").click()`);
  ok(await mom.waitFor(`!document.getElementById("gate-go")?.disabled && /not right|सही नहीं|not_right|code/i.test(document.querySelector(".c-gate__err")?.textContent || "") && !document.querySelector(".c-gate__err").hidden`, 8000), "5  a wrong code gives a clear message and stays on the pairing screen");
  await mom.js(`window.__marker = "same-page"; document.getElementById("gate-code").value = "${code}"; document.getElementById("gate-go").click()`);
  ok(await mom.waitFor(`document.body.dataset.screen === "home" && document.body.dataset.product === "1"`, 20000), "5  the right code pairs the phone and opens the product home screen");
  mom.errors.length = 0;    // as above: only errors after pairing count
  ok(await mom.js(`window.__marker === "same-page"`), "5  pairing did NOT reload the page (the browser still allows sound, so the first sound is not lost)");
  ok(await mom.waitFor(`document.body.dataset.greeted === "1"`, 8000), "5  the first-minute greeting is started at once after pairing");
  await sleep(1500);
  // the greeting is her ASHA's recorded REC2 when one is published (labelled role-play), otherwise Saheli's own text line: either way it must really happen
  const hasRec2 = await mom.js(`fetch("/audio/human/manifest.json", { cache: "no-store" }).then((r) => r.json()).then((m) => !!m.clips?.REC2?.file).catch(() => false)`);
  if (hasRec2) {
    ok(await mom.js(`performance.getEntriesByType("resource").some((e) => /\\/audio\\/human\\/REC2\\.mp3/.test(e.name))`), "5  the greeting is her ASHA's recorded clip (REC2, role-play): the phone asked for the file after pairing");
    ok(await mom.js(`fetch("/audio/human/REC2.mp3").then(async (r) => r.status === 200 && /audio\\/mpeg/.test(r.headers.get("content-type") || "") && (await r.arrayBuffer()).byteLength > 100000)`), "5  that clip is served as audio (200, audio/mpeg, a real file)");
  } else {
    ok(await mom.js(`/सहेली हूँ|आशा दीदी हूँ/.test((JSON.parse(sessionStorage.getItem("__lines") || "[]")).join(" "))`), "5  the greeting words were spoken and shown (Saheli's own line, since no recording is published)");
  }
  ok(await mom.js(`!document.getElementById("btn-ear").hidden && document.getElementById("btn-ear").getBoundingClientRect().height >= 56`), "5  the ear (hear again) button is always visible, 56 px or bigger");
  ok(await mom.js(`!!document.getElementById("demo-ribbon") && document.getElementById("demo102").textContent.trim() === ${JSON.stringify(LABEL)}`), "5  the DEMO ribbon and the exact 102 label are on screen");
  ok(await mom.js(`["#roles", "#loop-rail", "#asha-pane", ".c-hero"].every((s) => getComputedStyle(document.querySelector(s)).display === "none")`), "5  the judge furniture (role tabs, loop rail, ASHA pane, hero) is hidden in product mode");
  ok(await mom.js(`document.getElementById("intro").hidden === true`), "5  no intro story card for a real mother");
  await mom.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  ok(await mom.js(`document.documentElement.scrollWidth <= window.innerWidth`), "5  no horizontal scroll at 360x640");
  await mom.cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  await mom.shot("m1-home");

  console.log("steps 6-9: she reports a danger sign, the family hears HER ASHA's recorded voice, and answers");
  const t0 = Date.now();
  await mom.js(`document.querySelector(".c-chip--try").click()`);
  ok(await mom.waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 15000), "6  'bleeding' (a chip: no mic) -> RED verdict");
  ok(await mom.js(`[...document.querySelectorAll("[id='btn-call102']")].length > 0 && [...document.querySelectorAll("[id='btn-call102']")].every((b) => b.textContent.includes(${JSON.stringify(LABEL)}))`), "6  every 102 button on the RED screen carries the exact label (AC-60)");
  ok(await mom.js(`!/tel:/.test(document.documentElement.innerHTML)`), "6  no tel: link anywhere on the page");
  await mom.shot("m4-red");
  const stateA = async () => asha.js(`fetch("/api/state").then((r) => r.json())`);
  const live = Object.values((await stateA()).cases).find((c) => c.motherId);
  ok(!!live && live.level === "RED" && live.ashaId === "asha_rekha" && live.signs.includes("bleeding"), "7  the case is on the server, owned by HER ASHA, with the mother's id (not a demo mother)", JSON.stringify(live));
  ok(!Object.values((await stateA()).consents).some((c) => c.caseId === live?.id && c.simulated), "7  no simulated consent row was faked: consent came from enrolment");
  await mom.js(`document.getElementById("btn-family").click()`);
  ok(await mom.waitFor(`document.body.dataset.screen === "family"`), "8  the family step opens");
  ok(await mom.waitFor(`document.body.dataset.ashaVoice === "1"`, 90000), "8  HER ASHA's recorded voice is playing (clip fetched with the mother's own session)");
  ok(await mom.waitFor(`!!document.querySelector('.c-tile[data-value="yes"]')`, 90000), "8  then the yes / no tiles");
  if (await mom.js(`fetch("/audio/human/manifest.json", { cache: "no-store" }).then((r) => r.json()).then((m) => !!m.clips?.REC3?.file).catch(() => false)`))
    ok(await mom.js(`performance.getEntriesByType("resource").some((e) => /\\/audio\\/human\\/REC3\\.mp3/.test(e.name))`), "8  the family step starts with the recorded how-to clip (REC3, role-play): the phone asked for the file");
  await mom.shot("m6-family");
  ok(await mom.pressUntil("1", `document.body.dataset.screen === "sent" || document.body.dataset.screen === "handover"`, 40000), "9  the family says yes (key 1)");
  ok(await mom.waitFor(`document.body.dataset.screen === "sent"`, 120000), "9  the case reaches the 'sent' screen");
  const acts = Object.values((await stateA()).actions).filter((a) => a.caseId === live.id);
  ok(["family_yes", "asha_clip_played"].every((t) => acts.some((a) => a.type === t)) && acts.every((a) => a.by !== undefined), "9  family_yes and asha_clip_played are stored (the server accepted both: no false 'problem' warning)");
  ok(!acts.some((a) => a.by?.startsWith("asha_") && ["family_yes", "family_no"].includes(a.type)), "9  the mother's own actions are never attributed to an ASHA");

  console.log("steps 10-12: what the mother is told is only what happened");
  ok(await mom.waitFor(`document.querySelector('.c-sb__step[data-stage="stored"]')?.classList.contains("is-on")`, 15000), "10 status: 'reached the server' is lit once the server accepted the case");
  ok(await asha.waitFor(`document.querySelector('[data-case="${live.id}"]')?.dataset.level === "RED"`, 15000), "10 the case appears on HER ASHA's screen (live, scoped)");
  ok(await mom.waitFor(`document.querySelector('.c-sb__step[data-stage="seen"]')?.classList.contains("is-on")`, 15000), "10 status: 'shown on your ASHA's screen' lights only after her app showed it (notification_seen)");
  ok(!(await mom.js(`document.querySelector('.c-sb__step[data-stage="ack"]').classList.contains("is-on")`)), "10 'your ASHA has seen it' is NOT lit before she presses it");
  ok(!/delivered|भेज दिया गया/i.test(await mom.js(`document.body.innerText`)), "10 the word 'delivered' appears nowhere on the mother's screen");
  await asha.js(`document.querySelector('[data-case="${live.id}"] [data-act="ack"]').click()`);
  ok(await mom.waitFor(`document.querySelector('.c-sb__step[data-stage="ack"]')?.classList.contains("is-on")`, 15000), "11 she presses 'I have seen this case' -> the mother's board lights 'acknowledged'");
  await asha.js(`document.querySelector('[data-case="${live.id}"] [data-act="slip"]').click()`);
  const slipTxt = await asha.js(`document.getElementById("slip-overlay")?.innerText || ""`);
  ok(/DRAFT · not a medical record/.test(slipTxt) && /Rekha|Rinki|Sunita|Bakraur|\d/.test(slipTxt) && /Why this result/.test(slipTxt) && /Not confirmed yet/.test(slipTxt), "11b the ASHA can open a printable case slip: DRAFT footer, the rule that fired, and 'Not confirmed yet' before any read-back");
  await asha.js(`document.getElementById("slip-overlay").querySelector("button.c-btn--ghost").click()`);
  ok(await asha.js(`!document.getElementById("slip-overlay")`), "11b the slip closes");
  await mom.js(`document.getElementById("btn-departed").click()`);
  ok(await mom.waitFor(`!!document.getElementById("btn-arrived") && !document.getElementById("btn-departed")`, 8000), "12 'we are on our way' moves to ONE next button: 'we arrived'");
  await mom.js(`document.getElementById("btn-arrived").click()`);
  ok(await asha.waitFor(`document.querySelector('[data-case="${live.id}"]')?.textContent.includes("पुष्टि बाकी")`, 15000), "12 her ASHA sees 'mother says she arrived (not yet confirmed)'");
  ok((await asha.js(`document.querySelector('[data-case="${live.id}"]').dataset.status`)) !== "reached", "12 the mother's arrival tap did NOT close the case");

  console.log("step 13: the ASHA closes it only after a read-back");
  await mom.shot("m8-status");
  // the board reads itself aloud when tapped
  await mom.js(`document.getElementById("status-board").click()`);
  ok(await mom.waitFor(`/सर्वर तक पहुँच गई/.test(document.getElementById("line-hi").textContent) && /देख लिया है/.test(document.getElementById("line-hi").textContent)`, 8000), "12 tapping the status board SPEAKS where the report stands (reached the server; the ASHA has seen it)");
  await mom.js(`document.getElementById("btn-ear").click()`); await sleep(400);
  ok(await mom.js(`document.getElementById("line-hi").textContent.length > 5`), "12 the ear button repeats the last thing said");
  // P3-4 close guard: "pahunch gayi nahi" is heard as REACHED by the frozen grammar; the guard must not let it reach the facility question
  await asha.js(`document.querySelector('[data-case="${live.id}"] [data-act="close"]').click()`);
  const typeAsha = (t) => asha.js(`(() => { const i = document.getElementById("typed-input"); i.value = ${JSON.stringify(t)}; document.getElementById("typed").requestSubmit(); return true; })()`);
  ok(await asha.waitFor(`!!document.querySelector('.c-tile[data-value="reached"]')`, 30000), "13 guard: the close question is on screen");
  await typeAsha("pahunch gayi nahi");
  await sleep(4000);
  ok(!(await asha.js(`!!document.querySelector('.c-tile[data-value="phc"]')`)), "13 guard: typing 'pahunch gayi nahi' does NOT open the facility question (it is asked once more instead)");
  ok(await asha.waitFor(`!!document.querySelector('.c-tile[data-value="reached"]')`, 15000), "13 guard: the close question is asked again");
  await typeAsha("pahunch gayi nahi");
  await sleep(3000);
  ok(!(await asha.js(`!!document.querySelector('.c-tile[data-value="phc"]') || !!document.querySelector('.c-tile[data-value="yes"]')`)), "13 guard: said again, still no facility question and no read-back: the case stays open");
  ok(!Object.values((await stateA()).followups).some((f) => f.caseId === live.id), "13 guard: a negated 'reached' writes NO closure");
  await asha.js(`document.querySelector('[data-case="${live.id}"] [data-act="close"]').click()`);
  ok(await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="phc"]')`, 30000), "13 reached (key 1) asks where");
  ok(await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="yes"]') && !document.querySelector('.c-tile[data-value="phc"]')`, 30000), "13 PHC (key 1) asks the READ-BACK 'name, facility: correct?'");
  ok(!(await asha.js(`!!document.querySelector('.c-tile[data-value="other"]')`)), "13 the unnamed 'other facility' tile is not offered in product mode");
  await asha.shot("a3-readback");
  ok(await asha.pressUntil("3", `!document.querySelector('.c-tile[data-value="yes"]')`, 25000), "13 she answers 'not sure' (key 3) to the read-back");
  await sleep(1500);
  ok(!Object.values((await stateA()).followups).some((f) => f.caseId === live.id), "13 an unclear answer at the read-back writes NO closure (only a clear yes closes)");
  await asha.js(`document.querySelector('[data-case="${live.id}"] [data-act="close"]').click()`);
  await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="yes"]') && !document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  ok(await asha.pressUntil("2", `!document.querySelector('.c-tile[data-value="yes"]')`, 25000), "13 she answers NO to the read-back");
  await sleep(1500);
  ok(!Object.values((await stateA()).followups).some((f) => f.caseId === live.id), "13 a 'no' at the read-back writes NO closure");
  ok((await asha.js(`document.querySelector('[data-case="${live.id}"]').dataset.status`)) !== "reached", "13 the case stays open");
  // P3-6: the server REFUSES the closure (simulated in the page by answering that one request with a refusal; the server itself is not changed)
  await asha.js(`window.__realFetch = window.fetch; window.__refused = 0; window.fetch = (u, o) => { if (String(u).includes("/api/records") && String(o?.body || "").includes('"followups"') && !window.__refused) { window.__refused = 1; const id = JSON.parse(o.body).records.find((r) => r.kind === "followups").data.id; return Promise.resolve(new Response(JSON.stringify({ accepted: [], rejected: [{ id, reason: "simulated refusal" }] }), { status: 200, headers: { "content-type": "application/json" } })); } return window.__realFetch(u, o); }; true`);
  await asha.js(`document.querySelector('[data-case="${live.id}"] [data-act="close"]').click()`);
  await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="yes"]') && !document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  await asha.pressUntil("1", `window.__refused === 1`, 30000);
  ok(await asha.waitFor(`/नहीं माना/.test(document.getElementById("line-hi")?.textContent || "")`, 15000), "13 refused closure: the screen says NOT closed (the server did not accept it)");
  ok((await asha.js(`document.querySelector('[data-case="${live.id}"]').dataset.status`)) !== "reached", "13 refused closure: the case does NOT look closed on her screen");
  ok(!Object.values((await stateA()).followups).some((f) => f.caseId === live.id), "13 refused closure: the server holds no closure");
  ok(await asha.js(`!Object.keys(localStorage).some((k) => k.includes("outbox") && /followups/.test(localStorage.getItem(k) || ""))`), "13 refused closure: no refused closure is left in her phone's outbox (it cannot come back as 'closed' after a reload)");
  await asha.js(`window.fetch = window.__realFetch; true`);
  await asha.js(`document.querySelector('[data-case="${live.id}"] [data-act="close"]').click()`);
  await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  await asha.pressUntil("1", `!!document.querySelector('.c-tile[data-value="yes"]') && !document.querySelector('.c-tile[data-value="phc"]')`, 30000);
  ok(await asha.pressUntil("1", `document.querySelector('[data-case="${live.id}"]')?.dataset.status === "reached"`, 30000), "13 a 'yes' at the read-back closes it at PHC");
  const fu = Object.values((await stateA()).followups).filter((f) => f.caseId === live.id);
  ok(fu.length === 1 && fu[0].reached === true && fu[0].facility === "phc" && fu[0].by === "asha_rekha", "13 exactly one closure, by her, at PHC");
  ok(await mom.waitFor(`document.querySelector('.c-sb__step[data-stage="confirmed"]')?.classList.contains("is-on")`, 15000), "13 the mother's board lights 'your ASHA confirmed the facility'");
  await mom.shot("m8-confirmed");

  console.log("honest failures: offline (DevTools emulation, NOT the real-device test) and a refused report");
  await mom.js(`document.getElementById("btn-new").click()`);
  ok(await mom.waitFor(`document.body.dataset.screen === "home"`, 10000), "   back to the home screen");
  await mom.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  mom.errors.length = 0;
  await mom.js(`document.querySelector(".c-chip--try").click()`);
  ok(await mom.waitFor(`document.body.dataset.level === "RED"`, 15000), "   offline: the RED verdict still comes (triage runs in the browser)");
  await mom.js(`document.getElementById("btn-family").click()`);
  ok(await mom.waitFor(`document.getElementById("banners").textContent.includes("फ़ोन में सुरक्षित")`, 20000), "   offline: the banner says 'saved on this phone, will be sent when the network returns'");
  const pend = await mom.js(`Object.keys(localStorage).filter((k) => k.startsWith("suno.outbox.mother")).flatMap((k) => JSON.parse(localStorage.getItem(k) || "[]")).length`);
  ok(pend >= 1, "   offline: the case is in the phone's outbox", String(pend));
  await mom.cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  ok(await mom.waitFor(`!document.getElementById("banners").textContent.includes("फ़ोन में सुरक्षित")`, 30000), "   online again: the case is sent and the banner goes");
  const live2 = Object.values((await stateA()).cases).filter((c) => c.motherId);
  ok(live2.length === 2, "   the second case reached the server exactly once", String(live2.length));
  mom.errors.length = 0;
  // finish case 2 (two refusals -> barrier), then check ITS board is not polluted by case 1's history
  ok(await mom.pressUntil("2", `document.body.dataset.screen === "barrier"`, 90000), "   case 2: two refusals (key 2) reach the barrier question");
  ok(await mom.pressUntil("1", `document.body.dataset.screen === "sent"`, 40000), "   case 2: barrier answered, 'sent' screen");
  const c2 = live2.find((c) => c.id !== live.id);
  ok(await mom.js(`!!document.getElementById("btn-departed") && !document.getElementById("btn-arrived")?.classList.contains("c-btn--primary")`), "   case 2: it starts with its OWN 'we are on our way' button (case 1's departure and arrival do not carry over to the buttons either)");
  ok(await mom.waitFor(`document.querySelector('.c-sb__step[data-stage="stored"]')?.classList.contains("is-on")`, 15000), "   case 2: 'reached the server' lit");
  ok(await mom.js(`!document.querySelector('.c-sb__step[data-stage="ack"]').classList.contains("is-on") && !document.querySelector('.c-sb__step[data-stage="confirmed"]').classList.contains("is-on") && !document.querySelector('.c-sb__step[data-stage="arrived"]').classList.contains("is-on")`), "   case 2: case 1's 'acknowledged', 'arrived' and 'confirmed' do NOT carry over to case 2's board");
  await asha.js(`document.querySelector('[data-case="${c2.id}"] [data-act="close"]').click()`);
  ok(await asha.pressUntil("2", `!!document.querySelector('.c-tile[data-value="money"]')`, 30000), "   case 2: ASHA says 'not yet' and is asked why");
  await asha.pressUntil("1", `!document.querySelector('.c-tile[data-value="money"]')`, 30000);
  ok(await asha.waitFor(`document.querySelector('[data-case="${c2.id}"]')?.dataset.status !== "reached"`, 8000) && Object.values((await stateA()).followups).some((f) => f.caseId === c2.id && f.reached === false), "   case 2: a 'not yet' follow-up is stored and the case stays open");
  ok(!(await mom.js(`document.querySelector('.c-sb__step[data-stage="confirmed"]').classList.contains("is-on")`)), "   case 2: a 'not yet' follow-up does NOT light 'your ASHA confirmed the facility'");

  // a mother who declined sharing: the server refuses her case and she is TOLD (not "sent")
  const en2 = tool("tools/enrol.mjs", ["--server", BASE, "--asha", "asha_rekha", "--pin", pinR, "--name", "Geeta", "--village", "Bakraur", "--months", "6", "--share", "no", "--speech", "no", "--fictional", "yes"]);
  const code2 = /Pairing code: (\d{6})/.exec(en2.stdout)?.[1];
  ok(!!code2, "   a second (fictional) mother who declined sharing and speech is enrolled", en2.stderr);
  ok((await mom.js(`fetch("/api/pair/redeem", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ashaId: "asha_rekha", code: "${code2}" }) }).then((r) => r.status)`)) === 200, "   her phone is paired (replacing the first mother's session on this browser)");
  await mom.nav(`${BASE}/`);
  ok(await mom.waitFor(`document.body.dataset.screen === "home"`, 15000), "   she opens the app");
  ok(await mom.js(`document.body.dataset.voice === "off"`), "   she said no to speech: voice is OFF from the start (tiles and typing carry everything)");
  await mom.js(`document.getElementById("orb").click()`);
  await sleep(600);
  ok(await mom.js(`document.body.dataset.screen === "home"`), "   tapping the orb does not open the microphone");
  await mom.js(`document.querySelector(".c-chip--try").click()`);
  ok(await mom.waitFor(`document.body.dataset.level === "RED"`, 15000), "   her RED verdict still comes");
  await mom.js(`document.getElementById("btn-family").click()`);
  ok(await mom.waitFor(`document.getElementById("banners").textContent.includes("कुछ बात सर्वर ने नहीं ली")`, 25000), "   the server refused her case (no consent) and the banner TELLS her: 'the server did not accept your report'");
  ok(!(await mom.js(`document.getElementById("verdict-meta")?.textContent.includes("Saved on the server") || false`)), "   she is never told it was saved on the server");
  const sm = await mom.js(`Object.keys(localStorage).filter((k) => k.startsWith("suno.outbox.mother")).flatMap((k) => JSON.parse(localStorage.getItem(k) || "[]")).filter((x) => x.st === "rejected").length`);
  ok(sm >= 1, "   the refused case is still in her phone's outbox (it did not vanish)", String(sm));
  await mom.shot("m-rejected");

  console.log("reviewer findings: full storage, a revoked mother's queued case, and the re-pairing bar");
  const enrol = (n, m) => { const o = tool("tools/enrol.mjs", ["--server", BASE, "--asha", "asha_rekha", "--pin", pinR, "--name", n, "--village", "Bakraur", "--months", m, "--share", "yes", "--speech", "yes", "--fictional", "yes"]); return { code: /Pairing code: (\d{6})/.exec(o.stdout)?.[1], id: /\((m_[a-f0-9]{10})\)/.exec(o.stdout)?.[1] }; };
  const pairHere = async (code) => { await mom.js(`fetch("/api/pair/redeem", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ashaId: "asha_rekha", code: "${code}" }) }).then((r) => r.status)`); await mom.nav(`${BASE}/`); return mom.waitFor(`document.body.dataset.screen === "home"`, 15000); };
  const sita = enrol("Sita", "8");
  ok(await pairHere(sita.code), "   Sita's phone is paired");
  await mom.js(`Storage.prototype.setItem = function () { throw new DOMException("full", "QuotaExceededError"); }`);   // the phone's storage is full from now on
  await mom.js(`document.querySelector(".c-chip--try").click()`);
  ok(await mom.waitFor(`document.body.dataset.level === "RED"`, 15000), "   storage full: the RED verdict still comes");
  await mom.js(`document.getElementById("btn-family").click()`);
  ok(await mom.waitFor(`document.getElementById("banners").textContent.includes("सुरक्षित नहीं रख पा रहे")`, 15000), "   storage full: the banner tells her this phone cannot keep her report");
  let sitaCase = null; for (let i = 0; i < 60 && !sitaCase; i++) { sitaCase = Object.values((await stateA()).cases).find((c) => c.motherName === "Sita"); if (!sitaCase) await sleep(250); }
  ok(!!sitaCase && sitaCase.motherId === sita.id, "   storage full: her case STILL reaches the server and is hers (this was the critical defect: it was silently lost)");
  await mom.nav(`${BASE}/`); await mom.waitFor(`document.body.dataset.screen === "home"`, 15000);
  ok(await mom.waitFor(`document.querySelector('.c-sb__step[data-stage="stored"]')?.classList.contains("is-on")`, 15000), "   after a reload her last report's board is shown on the home screen (reload no longer erases it)");

  const lata = enrol("Lata", "7"), uma = enrol("Uma", "6");
  ok(await pairHere(lata.code), "   Lata's phone is paired");
  await mom.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await mom.js(`document.querySelector(".c-chip--try").click()`);
  ok(await mom.waitFor(`document.body.dataset.level === "RED"`, 15000), "   Lata, offline: RED verdict (her case is queued on the phone)");
  ok((await asha.js(`fetch("/api/pair/${lata.id}", { method: "DELETE" }).then((r) => r.status)`)) === 200, "   her ASHA revokes Lata's pairing while the case is queued");
  await mom.cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  ok(await mom.waitFor(`!!document.getElementById("reauth")`, 30000), "   back online: the phone shows a re-pairing BAR (not a blocking screen)");
  ok(await mom.js(`(() => { const b = document.getElementById("hdr-102").getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!e && (e.id === "hdr-102" || !!e.closest("#hdr-102")); })()`), "   the 102 button is still reachable (nothing covers it)");
  ok(await mom.js(`document.body.dataset.level === "RED" && !document.getElementById("gate")`), "   the RED verdict screen is still visible and usable");
  await mom.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  ok(await mom.js(`document.getElementById("reauth").getBoundingClientRect().height <= 110`), "   at 360x640 the re-pairing bar is compact (110 px or less), it does not push the RED screen away");
  await mom.cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  ok(await pairHere(uma.code), "   the SAME phone is now paired as Uma");
  await sleep(6000);
  const after = Object.values((await stateA()).cases);
  ok(!after.some((c) => c.motherName === "Lata"), "   Lata's queued case was NOT sent under Uma's session (no case named Lata exists on the server)");
  ok(!after.some((c) => c.motherId === uma.id), "   nothing was created for Uma from Lata's queue");
  ok(await mom.js(`Object.keys(localStorage).some((k) => k.startsWith("suno.outbox.mother.${lata.id}"))`), "   Lata's queued case is still kept on the phone under her own key (not deleted)");
  // an unsent report must not be thrown away by one careless tap on "delete my data"
  await mom.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await mom.js(`document.querySelector(".c-chip--try").click()`);
  await mom.waitFor(`document.body.dataset.level === "RED"`, 15000);
  await mom.js(`document.getElementById("btn-menu").click(); document.getElementById("btn-delete").click()`);
  await sleep(600);
  ok(await mom.js(`Object.keys(localStorage).some((k) => k.startsWith("suno.outbox.mother.${uma.id}")) && /नहीं गई/.test(document.body.innerText)`), "   'delete my data' with an UNSENT report: the first tap only warns (the report is still there)");
  await mom.cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // every line the mother saw or heard in PRODUCT mode: no demo name, no demo place, no promise, no unverified money claim
  const seenLines = (await mom.js(`JSON.parse(sessionStorage.getItem("__lines") || "[]")`)) || [];
  const bad = seenLines.filter((l) => /Sunita|सुनीता|Shiv|शिव मंदिर|आऊँगी|मिलेंगी|फ़ोन करेंगी|सरकार से पैसा|बीस-तीस|सात बजे/.test(l));
  ok(seenLines.length > 15 && bad.length === 0, `no line shown to a product-mode mother names the demo mother or place, or promises a visit, call, time or money (${seenLines.length} lines checked)`, bad.slice(0, 3).join(" | "));
  ok(mom.errors.filter((e) => !/Failed to load resource: the server responded with a status of 403|net::ERR_INTERNET_DISCONNECTED|net::ERR_FAILED|status of 401|QuotaExceeded/.test(e)).length === 0, "0 console errors / CSP violations on the mother's phone", mom.errors.slice(0, 4).join(" | "));
  ok(asha.errors.length === 0, "0 console errors / CSP violations on the ASHA's phone", asha.errors.slice(0, 4).join(" | "));
  const logs = slog.join("");
  ok(![pinR, pinS, code, code2].some((v) => v && logs.includes(v)), "no PIN or pairing code in the server log");
} catch (e) { failed++; console.log("  ✗ journey crashed:", e.stack || e.message); }
finally { mom?.close(); asha?.close(); for (const p of procs) { try { p.kill(); } catch { /* */ } } await sleep(1500); for (const d of [dataDir, ...profiles]) fs.rmSync(d, { recursive: true, force: true });   // each Chrome profile is ~200 MB: never leave them behind
  console.log(`\nscreenshots: ${SHOTS}\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0); }
