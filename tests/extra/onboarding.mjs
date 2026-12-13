#!/usr/bin/env node
// P2 spoken onboarding + V3 calibration (FINALE_PLAN_V8 Tier P, Tier V). Playbook 2.3.2 "If approvals aren't given, it should tell you what to do." and 1.1.1 "The tool must be voice-first, so end users give it input by voice."
// Headless Chrome, the real mother page with ?onboard=1, a FAKE recogniser. Each step is reached by voice AND by pictures alone; a reload resumes; Skip works and is remembered; onboarding writes NOTHING to the server.
// IMPORTANT LIMITS: desktop headless Chrome, not a phone; fake recogniser; the REC2 greeting is a role-play recording; consent here is SIMULATED (no real enrolment); calibration is tested with an injected meter [S].
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/onboarding.mjs        Ports: server 4064, Chrome 9424.
import { counter, launch, FAKE_STT, sleep } from "../lib/page.mjs";
const { ok, done } = counter();
const { PROMPTS } = await import(new URL("../../public/js/voice/prompts.js", import.meta.url).href);
const { STEPS } = await import(new URL("../../public/js/flows/onboarding.js", import.meta.url).href).catch(() => ({ STEPS: null }));
const REC = `try { document.addEventListener("DOMContentLoaded", () => { const el = document.getElementById("line-hi"); window.__lines = []; if (!el) return; new MutationObserver(() => window.__lines.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
  window.__posts = []; const f = window.fetch; window.fetch = (u, o) => { if (o && o.method && o.method !== "GET" && String(u).includes("/api/")) window.__posts.push(o.method + " " + u); return f(u, o); }; } catch (e) {}`;
const p = await launch({ port: 4064, dbg: 9424, before: REC });
const { js, waitFor, nav } = p;
const line = (id) => JSON.stringify(PROMPTS[id].hi);
const seen = (id, ms = 30000) => waitFor(`window.__lines.includes(${line(id)})`, ms);
const state = () => js(`JSON.parse(localStorage.getItem("suno.onboard.v1") || "null")`);
const tile = async (v) => { await waitFor(`!!document.querySelector('.c-tile[data-value="${v}"]')`, 15000); await sleep(600); await js(`document.querySelector('.c-tile[data-value="${v}"]').click(); true`); };
try {
  ok(Array.isArray(STEPS) && STEPS.join() === "greet,sound,language,consent,howto,practice,done", "the steps are: greet, sound check, language, consent, how-to, practice, done");

  // ---- A: voice for the practice, pictures for the rest
  ok(await nav(`${p.BASE}/?onboard=1`), "A the mother page loads with ?onboard=1");
  await js(FAKE_STT);
  ok(await seen("O_HELLO"), "A step 1: Saheli greets her (after her ASHA's role-play recording, if it plays)");
  ok(await js(`document.body.dataset.screen === "onboard"`) && await js(`!!document.getElementById("btn-skip")`), "A the onboarding screen has a Skip button");
  ok(await seen("O_SOUND_ASK"), "A step 2: 'can you hear me?'");
  await tile("yes");
  ok(await seen("O_LANG_ASK"), "A step 3: language, by pictures");
  ok(await js(`!!document.querySelector('.c-tile[data-value="hi"]') && !!document.querySelector('.c-tile[data-value="en"]')`), "A Hindi and English pictures are on screen");
  await tile("hi");
  ok(await seen("O_LANG_NOTE"), "A Bhojpuri / Magahi honesty note: 'use Hindi words, the pictures always work'");
  ok(await seen("O_CONSENT_EXPLAIN"), "A step 4: consent explained in plain words");
  ok(await js(`document.getElementById("verdict-meta").textContent.includes("SIMULATED")`), "A in the demo the consent is labelled SIMULATED on screen");
  ok(await seen("O_CONSENT_ASK"), "A consent question");
  await tile("yes");
  ok(await seen("O_HOWTO"), "A step 5: 'press the big circle, speak after the tone'");
  ok(await seen("O_PRACTICE"), "A step 6: 'say haan'");
  await sleep(500); await js(`window.__replies.push({ text: "haan", confidence: 0.9 }); true`);
  ok(await seen("O_PRACTICE_OK"), "A the spoken 'haan' proves the mic works (O_PRACTICE_OK)");
  ok(await seen("O_DONE"), "A step 7: 'you are ready'");
  ok(await waitFor(`document.body.dataset.screen === "home"`, 20000), "A then the normal home screen");
  let st = await state();
  ok(st && st.done === true && st.lang === "hi" && st.consent === "yes" && st.consentSimulated === true && st.practice === "voice" && st.soundOk === true, "A the saved state: done, Hindi, consent yes (simulated), practice by voice", JSON.stringify(st));
  ok(st.calibrated === false, "A no mic meter in this browser: nothing was measured and nothing is claimed (calibrated:false)");
  ok((await js(`window.__posts.length`)) === 0, "A onboarding wrote NOTHING to the server (no POST/PUT to /api)", await js(`window.__posts.join()`));

  // ---- B: pictures only (voice off), practice by tap
  await js(`localStorage.removeItem("suno.onboard.v1"); true`);
  ok(await nav(`${p.BASE}/?onboard=1&stt=off&voice=off`), "B pictures only: ?stt=off");
  ok(await seen("O_HELLO"), "B greeting (text on screen, no voice needed)");
  await tile("yes"); await tile("hi"); await tile("yes");
  ok(await seen("O_PRACTICE"), "B practice is asked even with voice off");
  await tile("yes");
  ok(await seen("O_PRACTICE_TAP"), "B a tap answers the practice: 'no problem, tap the picture, that works too'");
  ok(await waitFor(`document.body.dataset.screen === "home"`, 20000), "B every step is reachable by pictures alone");
  st = await state();
  ok(st.done === true && st.practice === "tap", "B state: done, practice by tap", JSON.stringify(st));

  // ---- C: a reload mid-way resumes at the step, not at the greeting
  await js(`localStorage.removeItem("suno.onboard.v1"); true`);
  ok(await nav(`${p.BASE}/?onboard=1&stt=off&voice=off`), "C start again");
  await seen("O_HELLO"); await tile("yes"); await tile("hi");
  ok(await waitFor(`JSON.parse(localStorage.getItem("suno.onboard.v1") || "{}").step >= 3`, 20000), "C the language step is saved (step 3 reached)");
  ok(await nav(`${p.BASE}/?onboard=1&stt=off&voice=off`), "C the page is reloaded");
  ok(await seen("O_CONSENT_EXPLAIN", 20000), "C it resumes at the consent step");
  ok(!(await js(`window.__lines.includes(${line("O_HELLO")})`)), "C and does not greet her again");

  // ---- D: skip is one tap and is remembered
  await js(`localStorage.removeItem("suno.onboard.v1"); true`);
  ok(await nav(`${p.BASE}/?onboard=1&stt=off&voice=off`), "D start again");
  await seen("O_HELLO");
  await js(`document.getElementById("btn-skip").click(); true`);
  ok(await waitFor(`document.body.dataset.screen === "home"`, 15000), "D Skip goes straight to the home screen");
  st = await state();
  ok(st && st.skipped === true, "D skipping is remembered");
  ok(await nav(`${p.BASE}/?onboard=1&stt=off&voice=off`) && await waitFor(`document.body.dataset.screen === "home"`, 15000) && !(await js(`window.__lines.includes(${line("O_HELLO")})`)), "D after a skip, a reload does not start it again");

  // ---- E: V3 calibration with an injected meter
  await js(`localStorage.clear(); true`);
  ok(await nav(`${p.BASE}/?voice=on&stt=on`), "E a normal page (voice switched back on for the tab)");
  await js(FAKE_STT);
  const cal = await js(`(async () => { const o = await import("/js/flows/onboarding.js"); const r = await o.calibrate({ sample: () => 0.3, live: () => true, ms: 200, voiceMs: 200, say: false }); return { r, stored: JSON.parse(localStorage.getItem("suno.noise.v1")) }; })()`);
  ok(cal.r.measured === true && cal.r.noisy === true && cal.r.floor === 0.3 && cal.stored?.floor === 0.3 && typeof cal.stored.at === "number", "E a loud room (floor 0.3) is measured, flagged noisy and stored on this phone", JSON.stringify(cal));
  ok(!JSON.stringify(cal.stored).match(/audio|blob|data:/), "E the stored record is numbers and a date only (no audio)");
  const calNo = await js(`(async () => { const o = await import("/js/flows/onboarding.js"); return o.calibrate({ sample: () => 0.3, live: () => false, say: false }); })()`);
  ok(calNo.measured === false, "E no meter: nothing is measured or claimed");
  // the floor changes how the same turn is read: a level of 0.2 with no words is NOISY in a quiet room but TOO_QUIET where the floor is 0.3
  await js(`(async () => { (await import("/js/config.js")).prefs.del("suno.noise.v1"); })(); window.__replies.length = 0; window.__lines = []; window.__r = null; window.__engine.ask("M_Q_S1", "G_YN", { tiles: [] }).then((r) => { window.__r = r.intent; }); true`);
  await sleep(500); await js(`window.__replies.push({ text: "", error: "silence", confidence: 0, level: 0.2 }); true`);
  ok(await seen("V_NOISY", 15000), "E without a floor, a 0.2 level with no words is read as NOISY");
  await js(`window.__replies.push({ text: "haan", confidence: 0.9 }); true`); await waitFor(`window.__r !== null`);
  await js(`(async () => { (await import("/js/config.js")).prefs.set("suno.noise.v1", { floor: 0.3, at: Date.now() }); })(); window.__replies.length = 0; window.__lines = []; window.__r = null; window.__engine.ask("M_Q_S2", "G_YN", { tiles: [] }).then((r) => { window.__r = r.intent; }); true`);
  await sleep(500); await js(`window.__replies.push({ text: "", error: "silence", confidence: 0, level: 0.2 }); true`);
  ok(await seen("V_TOO_QUIET", 15000), "E with a noisy-room floor of 0.3 the same 0.2 level is TOO_QUIET (the threshold moved)");
  await js(`window.__replies.push({ text: "haan", confidence: 0.9 }); true`); await waitFor(`window.__r !== null`);
  ok(p.errors.length === 0, "no uncaught page exception", p.errors.join(" | "));
} catch (e) { ok(false, "test run error: " + (e?.stack || e)); }
finally { p.close(); }
process.exit(done());
