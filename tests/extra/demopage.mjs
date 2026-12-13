#!/usr/bin/env node
// A4 (lane P): the /demo presenter page. Preflight endpoint, READY/NOT READY light, browser probes, Start demo (ASHA sandbox + mother popup inside the click),
// numbered script with timer, fallbacks, Start over through the sandbox endpoint (never /api/demo/reset), kill-switch states.
// Playbook 2.3.11 "too many entry points"; 1.2.19 "I have a backup in case my build doesn't work, because most demos don't work."
// Ports: server 4042 (4043 with SS_KILL), Chrome 9392. usage: bash ../round3/agents/chrome-slot.sh node tests/extra/demopage.mjs
import fs from "node:fs"; import path from "node:path";
import { startRig, makeCheck, sleep, ROOT } from "./lib/pharness.mjs";
const { ok, finish } = makeCheck("demopage");
const rig = await startRig({ port: 4042, dbg: 9392, env: { SS_KILL: "stt" } });
try {
  // 1. the endpoint
  const pre = await (await fetch(`${rig.base}/api/preflight`)).json();
  ok(/^[0-9a-f]{12}$/.test(pre.build?.hash) && pre.build.files > 50, "preflight: a 12-hex build hash over many files", JSON.stringify(pre.build));
  ok(pre.frozen?.match === true && pre.frozen.files.length === 5, "preflight: the 5 frozen engine files match the baseline");
  ok(pre.features?.mentor === true && pre.features.killed.join() === "stt", "preflight: kill-switch states are reported (stt is off here)");
  const proof = JSON.parse(fs.readFileSync(path.join(ROOT, "public/proof.json"), "utf8"));
  ok(pre.proof.suites === proof.suites.length && pre.proof.passed === proof.suites.filter((x) => x.ok).length, "preflight: proof counts equal proof.json", JSON.stringify(pre.proof));
  const r2 = await fetch(`${rig.base}/api/preflight`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  ok(r2.status !== 200, "preflight is read-only: POST is not accepted");
  const h1 = pre.build.hash, h2 = (await (await fetch(`${rig.base}/api/preflight`)).json()).build.hash;
  ok(h1 === h2, "the build hash is stable between calls");
  ok(!/secret|key|pin|token/i.test(JSON.stringify(pre).replace(/"thirdPartyVoice"/, "")), "preflight carries no secret, key, pin or token");

  // 2. the page
  const t = await rig.openTab(`${rig.base}/demo`, { w: 1100, h: 800, mobile: false });
  ok(await t.waitFor(`document.getElementById("demo-light") && document.getElementById("demo-light").dataset.state !== "checking"`, 20000), "the light leaves 'checking'");
  const state = await t.js(`document.getElementById("demo-light").dataset.state`);
  const expectBlock = proof.suites.some((x) => !x.ok);
  ok(state === (expectBlock ? "notready" : "ready"), `light is ${state} (proof ${expectBlock ? "has" : "has no"} failing suite)`);
  ok(/READY/.test(await t.js(`document.getElementById("demo-light-text").textContent`)), "the light says READY or NOT READY in words");
  const ids = (await t.js(`[...document.querySelectorAll("[data-probe]")].map((r) => r.dataset.probe).join()`)).split(",");
  for (const need of ["server", "frozen", "kill", "mentor", "proof", "secure", "speech", "mic", "net", "voice", "audio", "width"]) ok(ids.includes(need), `probe present: ${need}`);
  ok(await t.js(`document.querySelector('[data-probe=kill]').dataset.status === "warn" && /stt/.test(document.querySelector('[data-probe=kill]').innerText)`), "the kill probe warns and names stt");
  ok(await t.js(`document.querySelectorAll("#demo-steps li").length >= 8 && /\\d+ s/.test(document.getElementById("demo-steps").innerText)`), "a numbered script with a seconds cue per step");
  ok(await t.js(`document.querySelectorAll("#demo-fallbacks li").length === 3`), "three fallback sentences");
  ok(await t.js(`!!document.getElementById("demo-timer") && !!document.getElementById("demo-score")`), "timer and voice scorecard are on the page");
  ok(!(await t.js(`document.getElementById("demo-code")`)), "before the tap there is no demo code");

  // 3. Start demo: ASHA sandbox + the mother popup, from ONE real click
  await t.realClick("#demo-start");
  ok(await t.waitFor(`!!document.getElementById("demo-code")`, 20000), "Start demo creates the sandbox: a 5-letter code appears");
  const code = await t.js(`document.getElementById("demo-code").textContent`);
  ok(/^[A-Z0-9]{5}$/.test(code), "code looks right: " + code);
  const pop = await rig.attach((x) => x.url.startsWith(`http://127.0.0.1:${rig.port}/`), 20000);
  ok(!!pop, "the mother window opened on the other address (a pop-up, inside the click)");
  ok(pop && await pop.waitFor(`!!document.getElementById("try-bar-code") && document.getElementById("try-bar-code").textContent === ${JSON.stringify(code)}`, 20000), "the mother window is joined to the same demo code");
  const asha = await rig.openTab(`${rig.base}/asha`, { w: 1000, h: 800, mobile: false });
  ok(await asha.waitFor(`!!document.getElementById("try-bar-code") && document.getElementById("try-bar-code").textContent === ${JSON.stringify(code)}`, 20000), "this address is the ASHA of the same demo");
  // 4. the script timer runs and Next advances
  await t.js(`document.getElementById("demo-next").click(); true`); await sleep(1300);
  ok(await t.js(`/\\d\\d:\\d\\d elapsed/.test(document.getElementById("demo-timer").textContent)`), "the elapsed timer runs");
  ok(await t.js(`document.querySelector('#demo-steps li[data-now="1"]').dataset.step === "s2"`), "Next moves the highlighted step to 2");
  // 5. Start over: the sandbox endpoint, a new code, the popup follows; /api/demo/reset is never called
  await t.js(`window.__calls = []; const f = window.fetch; window.fetch = (u, o) => { window.__calls.push(String(u)); return f(u, o); }; true`);
  await t.realClick("#demo-start-over"); await sleep(200); await t.realClick("#demo-start-over");
  ok(await t.waitFor(`document.getElementById("demo-code") && document.getElementById("demo-code").textContent !== ${JSON.stringify(code)}`, 20000), "Start over gives a NEW code");
  const calls = await t.js(`JSON.stringify(window.__calls)`);
  ok(/\/api\/try/.test(calls) && !/api\/demo\/reset/.test(calls), "Start over used /api/try, not /api/demo/reset", calls);
  const code2 = await t.js(`document.getElementById("demo-code").textContent`);
  ok(await (pop ? pop.waitFor(`!!document.getElementById("try-bar-code") && document.getElementById("try-bar-code").textContent === ${JSON.stringify(code2)}`, 20000) : false), "the mother window moved to the new demo");
  ok(!/api\/demo\/reset/.test(fs.readFileSync(path.join(ROOT, "public/js/pages/demo-page.js"), "utf8").replace(/\/\/.*$/gm, "")), "demo-page.js never mentions the reset endpoint outside comments");
  ok(t.errs.length === 0, "no script error on /demo", t.errs.join(" | ").slice(0, 200));
} finally { process.exitCode = finish() ? 1 : 0; await rig.done(); }
