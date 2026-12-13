#!/usr/bin/env node
// V4 Voice Repair Bench on /safety (lane P2): every failure kind, a synthetic signal run through the REAL voicerepair module in the browser, safe default shown.
// Playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice." Ports: server 4081, Chrome 9481.
// usage: bash ../round3/agents/chrome-slot.sh node tests/extra/repairbench.mjs
import fs from "node:fs"; import path from "node:path";
import { startRig, makeCheck, ROOT } from "./lib/pharness.mjs";
import { KINDS } from "../../public/js/shared/voicerepair.js";
const { ok, finish } = makeCheck("repairbench");
const rig = await startRig({ port: 4081, dbg: 9481 });
try {
  const t = await rig.openTab(`${rig.base}/safety`, { w: 900, h: 900, mobile: false });
  ok(await t.waitFor(`!!document.getElementById("repair-table")`, 20000), "/safety has the Voice Repair Bench");
  const want = KINDS.filter((k) => k !== "NONE");
  const rows = await t.js(`[...document.querySelectorAll("#repair-table tr[data-kind]")].map((r) => r.dataset.kind).join()`);
  ok(rows === want.join(), `one row per failure kind in voicerepair.js (${want.length})`, rows);
  ok(/SIMULATED/.test(await t.js(`document.getElementById("repair-bench").innerText`)) && /DRAFT/.test(await t.js(`document.getElementById("repair-bench").innerText`)), "the bench says SIMULATED and DRAFT");
  await t.click("#repair-run-all");
  const res = await t.js(`JSON.stringify(Object.fromEntries([...document.querySelectorAll("#repair-table tr[data-kind]")].map((r) => [r.dataset.kind, Object.fromEntries([...r.querySelectorAll("[data-part]")].map((p) => [p.dataset.part, p.textContent]))])))`);
  const R = JSON.parse(res);
  for (const k of want) {
    const r = R[k] || {};
    ok(r.kind === `Classified: ${k}`, `${k}: the real module classifies the synthetic signal as ${k}`, r.kind);
    ok(/Safe default if it stays unclear: UNSURE/.test(r.safe || "") && /escalates/.test(r.safe || ""), `${k}: the safe default is UNSURE (escalates), not a yes`, r.safe);
    ok(!/Answer taken: (YES|FAMILY_YES|REACHED)/.test(r.answer || ""), `${k}: no guessed yes`, r.answer);
    ok(/Corrective line|Picture tiles/.test((r.line || "") + (r.tiles || "")) && r.line.length > 20, `${k}: a corrective line (or the accepted-UNSURE note) is shown`, r.line);
  }
  ok(/Picture tiles: offered at once/.test(R.NOISY.tiles) && /Picture tiles: offered at once/.test(R.CONTRADICTION.tiles) && /Picture tiles: offered at once/.test(R.WRONG_SCRIPT.tiles), "NOISY, WRONG_SCRIPT and CONTRADICTION offer the picture tiles at once");
  ok(/Answer taken: none/.test(R.CONTRADICTION.answer), "CONTRADICTION: \"haan nahi\" takes no answer (never YES)", R.CONTRADICTION.answer);
  ok(/Answer taken: UNSURE/.test(R.AMBIGUOUS.answer), "AMBIGUOUS: accepted as UNSURE");
  const role = await t.js(`JSON.stringify([...document.querySelectorAll("[data-role]")].map((b) => [b.dataset.role, b.innerText]))`);
  const RP = Object.fromEntries(JSON.parse(role));
  ok(Object.keys(RP).join() === "ROLE_SAAS_NO,ROLE_SAAS_YES,TEXT_HAAN_NAHI", "three role-play examples are shown", Object.keys(RP).join());
  ok(/OBJ_MORNING/.test(RP.ROLE_SAAS_NO) && /refusal, never as a yes/.test(RP.ROLE_SAAS_NO), "the elder's 'subah dekhenge' objection reads as OBJ_MORNING (a refusal) through the real matcher");
  ok(/FAMILY_YES/.test(RP.ROLE_SAAS_YES), "the elder's agreement reads as FAMILY_YES");
  ok(/CONTRADICTION/.test(RP.TEXT_HAAN_NAHI) && /no answer taken/.test(RP.TEXT_HAAN_NAHI), "'haan nahi' on a danger question is a CONTRADICTION with no answer taken");
  ok(Object.values(RP).every((x) => /SIMULATED/.test(x)) && /ROLE-PLAY by relatives/.test(await t.js(`document.getElementById("repair-bench").innerText`)), "role-play is labelled SIMULATED / role-play, not real users");
  ok(await t.js(`!!document.getElementById("btn-selfcheck") && !!document.getElementById("failure-lab") && !!document.getElementById("break-input")`), "the original bench, Failure Lab and break-it box are still there");
  ok(await t.js(`document.documentElement.scrollWidth <= window.innerWidth`), "no horizontal scroll");
  const src = fs.readFileSync(path.join(ROOT, "public/js/pages/repair-bench.js"), "utf8");
  ok(!/style=|<style|<script|onclick=|tel:/.test(src), "no inline style, script, handler or tel: in the bench source");
  ok(t.errs.length === 0, "no script error", t.errs.join("|").slice(0, 200));
} finally { process.exitCode = finish() ? 1 : 0; await rig.done(); }
