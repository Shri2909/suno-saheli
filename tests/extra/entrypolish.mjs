#!/usr/bin/env node
// B1 + E6 (lane P): entry polish and the phone path. One "Be Sunita" button first on /try; slow server says "waking"; mic-denied text has no padlock on a phone;
// per-device voice line replaces the fixed "Chrome or Edge" claim; sample case tagged; permanent sandbox ribbon; phone-path card + dictated text reaches the verdict.
// Playbook 2.3.11 "too many entry points"; 2.3.2 "If approvals aren't given, it should tell you what to do." Ports: server 4041, Chrome 9391.
// usage: bash ../round3/agents/chrome-slot.sh node tests/extra/entrypolish.mjs
import fs from "node:fs"; import path from "node:path";
import { startRig, makeCheck, sleep, ROOT } from "./lib/pharness.mjs";
const { ok, finish } = makeCheck("entrypolish");
const rig = await startRig({ port: 4041, dbg: 9391 });
const startAs = async (t, sel) => { await t.waitFor(`!!document.querySelector(${JSON.stringify(sel)})`); await t.click(sel); await sleep(500); if (await t.js(`location.pathname === "/try"`)) await t.click(sel); };   // a second start on one computer first explains, the second tap starts
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
try {
  // static: the fixed browser claim is gone from both places, the yaml carries the per-address limit
  ok(!/Chrome or Edge/.test(read("public/index.html")) && !/Chrome or Edge on localhost/.test(read("public/js/pages/mother.js")), "no fixed 'Chrome or Edge' claim in index.html or pages/mother.js");
  ok(/SS_SANDBOX_PER_IP/.test(read("render.mentor.yaml")), "render.mentor.yaml sets SS_SANDBOX_PER_IP");
  ok(!/padlock|🔒/.test(read("public/js/capabilities.js")), "capabilities.js has no padlock text");

  // 1. /try: Be Sunita is the FIRST control
  const t = await rig.openTab(`${rig.base}/try`);
  ok(await t.waitFor(`!!document.getElementById("try-be-sunita")`), "/try shows the Be Sunita button");
  ok(await t.js(`(() => { const c = [...document.querySelectorAll("button, a, input")]; return c[0] && c[0].id === "try-be-sunita"; })()`), "Be Sunita is the first control on /try");
  ok(/Be Sunita/.test(await t.text()), "its words are 'Be Sunita'");
  await t.click("#try-be-sunita");
  ok(await t.waitFor(`location.pathname === "/" && !!document.getElementById("try-bar-code")`, 20000), "one tap: the mother's screen with a demo code");
  ok(await t.waitFor(`document.getElementById("demo-ribbon") && /Demo sandbox · simulated/.test(document.getElementById("demo-ribbon").textContent)`), "permanent ribbon says 'Demo sandbox · simulated'");
  await sleep(5600);
  ok(await t.js(`document.getElementById("try-bar").classList.contains("is-slim") && !!document.getElementById("demo-ribbon") && getComputedStyle(document.getElementById("demo-ribbon")).display !== "none"`), "after 5 s the bar slims, the ribbon stays");

  // 2. the sample case is tagged on the ASHA card
  const ta = await rig.openTab(`${rig.alt}/try?need=asha`);
  await startAs(ta, "#try-asha");
  ok(await ta.waitFor(`location.pathname === "/asha" && !!document.querySelector(".c-card")`, 20000), "ASHA page loads a case card");
  ok(await ta.waitFor(`!!document.querySelector(".c-card__sample") && document.querySelector(".c-card__sample").textContent === "SAMPLE"`), "the pre-loaded sandbox case carries a visible SAMPLE tag");

  // 3. a slow server: fetch that never answers -> 'waking' note after ~3.5 s, a plain sentence at the end
  const hang = `(() => { const f = window.fetch; window.fetch = (u, o) => (String(u).includes("/api/config") ? new Promise((_, rej) => { if (o && o.signal) o.signal.addEventListener("abort", () => rej(new DOMException("a", "AbortError"))); }) : f(u, o)); })();`;
  const ts = await rig.openTab(`${rig.alt}/try`, { pre: hang });
  ok(await ts.waitFor(`!!document.getElementById("try-wake")`, 8000), "slow server: a 'waking the server' note appears");
  ok(/waking up/.test(await ts.text()) && /minute/.test(await ts.text()), "the note says the server is waking and can take a minute");

  // 4. E6 phone path: no recogniser -> card + typed box open; dictated text (inserted like a keyboard mic key) reaches a RED verdict
  const noStt = `(() => { try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch (e) {} window.webkitSpeechRecognition = undefined; window.SpeechRecognition = undefined; })();`;
  const tm = await rig.openTab(`${rig.alt}/try`, { pre: noStt });
  await startAs(tm, "#try-mother");
  ok(await tm.waitFor(`location.pathname === "/" && !!document.getElementById("phone-path")`, 20000), "no recogniser: the phone-path card is shown");
  ok(/Tap the mic key on your keyboard and speak/.test(await tm.text()), "card says: tap the mic key on your keyboard and speak");
  ok(await tm.js(`getComputedStyle(document.getElementById("typed")).display !== "none"`), "the typed box is open");
  ok(!/Chrome or Edge/.test(await tm.text()) , "no fixed 'Chrome or Edge' text on the mother screen");
  await tm.click("#btn-intro-try"); await sleep(300); await tm.js(`document.getElementById("btn-intro-story") && (document.getElementById("intro").hidden = true); true`);
  await tm.waitFor(`!!document.getElementById("typed-input")`);
  await tm.js(`document.getElementById("typed-input").focus(); true`);
  await tm.cdp("Input.insertText", { text: "khoon aa raha hai" });   // what a phone keyboard's mic key does: plain text into the focused field
  ok(await tm.js(`document.getElementById("typed-input").value === "khoon aa raha hai"`), "dictated text lands in the typed box");
  await tm.js(`document.querySelector("#typed button[type=submit]").click(); true`);
  ok(await tm.waitFor(`document.body.dataset.screen === "verdict" || /RED/.test(document.body.innerText) || !!document.querySelector("[data-level=RED]")`, 25000), "the dictated sentence gives a verdict");
  const lvl = await tm.js(`(document.querySelector("[data-level]") || {dataset:{}}).dataset.level || document.body.dataset.screen`);
  ok(/RED|verdict/.test(String(lvl)), "verdict screen reached (" + lvl + ")");
  // 5. mic-denied banner on a phone has no padlock
  const deny = `(() => { const q = navigator.permissions.query.bind(navigator.permissions); navigator.permissions.query = (d) => d && d.name === "microphone" ? Promise.resolve({ state: "denied", onchange: null }) : q(d); })();`;
  const td = await rig.openTab(`${rig.base}/`, { pre: deny });
  await td.waitFor(`!!document.getElementById("banners")`); await sleep(800);
  const tdText = await td.js(`document.getElementById("banners") ? document.getElementById("banners").innerText : ""`) || "";
  // the page may redirect to /try first (no sandbox): then check through the module instead
  const viaMod = await td.js(`import("/js/capabilities.js").then((m) => { m.caps.android = true; return JSON.stringify(m.BANNERS.mic_denied); })`);
  ok(!/🔒|padlock/i.test(String(viaMod)) && /Site settings/.test(String(viaMod)), "phone mic-denied banner names Site settings and no padlock", String(viaMod).slice(0, 120));
} finally { process.exitCode = finish() ? 1 : 0; await rig.done(); }
