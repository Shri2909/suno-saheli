#!/usr/bin/env node
// Verifier X MEDIUM-2: a key held from the greeting must not answer the family question before the family has heard the danger.
import { launch, pairMother, FAKE_STT, sleep } from "../lib/page.mjs";
const REC = `try { document.addEventListener("DOMContentLoaded", () => { const el = document.getElementById("line-hi"); window.__lines = []; if (!el) return; new MutationObserver(() => window.__lines.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); }); } catch (e) {}`;
let passed = 0, failed = 0;
const ok = (c, n) => { if (c) passed++; else { failed++; console.log("  ✗ " + n); } };
const p = await launch({ port: 4071, dbg: 9431, env: { SS_SECURE: "1" }, before: REC });
const { js, waitFor } = p;
const reply = (r) => js(`window.__replies.push(${JSON.stringify(r)}); true`);
const acts = () => js(`(async () => { const { store } = await import("/js/store.js"); return Object.values(store.state.actions).map((a) => a.type); })()`);
try {
  await pairMother(p);
  await js(`document.getElementById("orb").click(); true`);
  await sleep(1200); await reply({ text: "khoon aa raha hai", confidence: 0.92 });
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 40000), "RED reached");
  await sleep(1200); await reply({ text: "ghar walon ko sunao", confidence: 0.9 });
  ok(await waitFor(`document.body.dataset.screen === "family"`, 30000), "family step opens");
  await waitFor(`!!document.querySelector('.c-tile')`, 15000); await sleep(800);
  await p.key("1");   // who = saas
  await sleep(700);
  await p.key("1");   // stray second press during the greeting
  await sleep(2500);
  ok(!(await acts()).includes("family_yes"), "a stray key held during the greeting is NOT recorded as family_yes");
  ok((await js(`document.body.dataset.screen`)) === "family", "the family step still waits for a real answer");
} finally { p.close(); }
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
