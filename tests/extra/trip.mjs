#!/usr/bin/env node
// C1 (VC1) voice close-out + C2 voice Continue (FINALE_PLAN_V8 Tier 2). Playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."
// Secure server, a fictional enrolled mother paired through the real pairing screen, a FAKE recogniser. RED -> family (answered by picture during the narration, S1) -> 102 card ("aage" by voice, C2)
// -> sent -> Saheli asks "have you set out?" -> "haan" -> Undo bar -> (Undo: nothing is written) -> asked again -> "haan" -> mother_departed is written -> "have you reached?" -> mother_arrived.
// INVARIANTS tested: a spoken yes writes only the same ACTIONS the buttons write, NEVER a closure (no followup, case never "reached"); no extra tappable tiles on the RED screen; Undo before 8 s writes nothing.
// IMPORTANT LIMITS: desktop headless Chrome, fake recogniser, shortened timers (__ssTripDelayMs, __ssUndoMs) so the test is fast; real wait is 90 s / 8 s [S].
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/trip.mjs        Ports: server 4066, Chrome 9426.
import { counter, launch, pairMother, FAKE_STT, sleep } from "../lib/page.mjs";
const { ok, done } = counter();
const { PROMPTS } = await import(new URL("../../public/js/voice/prompts.js", import.meta.url).href);
const REC = `try { document.addEventListener("DOMContentLoaded", () => { const el = document.getElementById("line-hi"); window.__lines = []; if (!el) return; new MutationObserver(() => window.__lines.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); }); } catch (e) {}`;
const p = await launch({ port: 4066, dbg: 9426, env: { SS_SECURE: "1" }, before: REC });
const { js, waitFor, sleep: _s } = p;
const seen = (id, ms = 30000) => waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS[id].hi)})`, ms);
const reply = (r) => js(`window.__replies.push(${JSON.stringify(r)}); true`);
const acts = () => js(`(async () => { const { store } = await import("/js/store.js"); return Object.values(store.state.actions).map((a) => a.type + ":" + (a.via || "")); })()`);
const fups = () => js(`(async () => { const { store } = await import("/js/store.js"); return Object.values(store.state.followups || {}).length; })()`);
try {
  await pairMother(p);
  ok(true, "setup: a fictional mother is enrolled and this phone is paired");
  await js(`window.__ssTripDelayMs = 1500; window.__ssUndoMs = 3500; true`);
  // RED by a spoken danger sign (fake recogniser): home -> tap the circle
  await js(`document.getElementById("orb").click(); true`);
  await sleep(1200); await reply({ text: "khoon aa raha hai", confidence: 0.92 });
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 40000), "RED by voice");
  ok(await js(`!!document.getElementById("btn-family")?.classList.contains("is-pulse")`), "S1 the family button glows on the RED screen");
  await sleep(1200); await reply({ text: "ghar walon ko sunao", confidence: 0.9 });
  ok(await waitFor(`document.body.dataset.screen === "family"`, 30000), "RED by voice: 'ghar walon ko sunao' opens the family step");
  ok(await waitFor(`!document.getElementById("tiles").hidden && !!document.querySelector('.c-tile[data-value="yes"]')`, 20000), "S1 the family's yes/no pictures are on screen during the narration");
  ok(await js(`document.getElementById("caption").textContent.includes("Step")`), "S1 the 'Step i of 4' strip is up");
  ok(await waitFor(`document.getElementById("caption").textContent.includes("Step 2")`, 40000), "the danger line has started (an answer is accepted only from here: verifier X MEDIUM-2)");
  await sleep(800); await js(`document.querySelector('.c-tile[data-value="yes"]').click(); true`);
  ok(await waitFor(`document.body.dataset.screen === "handover"`, 30000), "a picture tap during the narration is the family's answer (yes): the 102 card opens");
  ok(await js(`!!document.getElementById("btn-skip")?.classList.contains("is-pulse")`), "S1 'Continue' glows on the 102 card");
  await sleep(1000); await reply({ text: "aage", confidence: 0.9 });
  ok(await waitFor(`document.body.dataset.screen === "sent"`, 30000), "C2 'aage' by voice continues from the 102 card");
  // C1
  ok(await seen("M_TRIP_ASK", 40000), "C1 Saheli asks by voice: 'have you set out for the hospital?'");
  ok(await js(`document.getElementById("tiles").hidden`), "C1 no extra tiles on the RED screen (it keeps 102 and one next step only)");
  await sleep(700); await reply({ text: "haan", confidence: 0.9 });
  ok(await waitFor(`!!document.getElementById("btn-undo")`, 15000), "C1 a spoken yes shows a 'Noted' bar with Undo");
  await js(`document.getElementById("btn-undo").click(); true`);
  await sleep(4500);
  ok(!(await acts()).some((a) => a.startsWith("mother_departed")), "C1 Undo before the time is up: nothing was written", (await acts()).join());
  ok(await seen("M_TRIP_ASK", 20000) && await waitFor(`window.__lines.filter((l) => l === ${JSON.stringify(PROMPTS.M_TRIP_ASK.hi)}).length >= 2`, 20000), "C1 she is asked again after the pause");
  await sleep(700); await reply({ text: "haan", confidence: 0.9 });
  ok(await waitFor(`!!document.getElementById("btn-undo")`, 15000), "C1 the second yes shows the bar again");
  ok(await waitFor(`(async () => { const { store } = await import("/js/store.js"); return Object.values(store.state.actions).some((a) => a.type === "mother_departed"); })()`, 15000), "C1 after the time passes, mother_departed is written (the same action the button writes)");
  ok((await acts()).some((a) => a === "mother_departed:voice"), "C1 and it says it came by voice");
  ok(await seen("M_ARRIVED_ASK", 30000), "C1 later: 'have you reached the hospital?'");
  await sleep(700); await reply({ text: "haan", confidence: 0.9 });
  ok(await waitFor(`(async () => { const { store } = await import("/js/store.js"); return Object.values(store.state.actions).some((a) => a.type === "mother_arrived"); })()`, 15000), "C1 'haan' -> mother_arrived is written");
  ok((await fups()) === 0, "C1 INVARIANT: no followup (closure) was written by any spoken yes");
  const st = await js(`(async () => { const { store } = await import("/js/store.js"); const c = Object.values(store.state.cases)[0]; return { n: Object.keys(store.state.cases).length, closed: !!c.closedAt || c.status === "reached" }; })()`);
  ok(st.n >= 1 && st.closed === false, "C1 INVARIANT: the case is still open (only the ASHA's read-back closes it)", JSON.stringify(st));
  ok(p.errors.length === 0, "no uncaught page exception", p.errors.join(" | "));
} catch (e) { ok(false, "test run error: " + (e?.stack || e)); }
finally { p.close(); }
process.exit(done());
