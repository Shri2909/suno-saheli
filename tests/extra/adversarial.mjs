#!/usr/bin/env node
// V4 Phase 2.5 (R-71): the 92 SIMULATED adversarial cases through the UNCHANGED engine. A false GREEN is a stop-ship failure.
// Known under-triage cases are a LEDGER: the test fails if a NEW one appears OR if a known one disappears (so the ledger is always true).
import { runAdversarial, LABEL } from "../../public/js/shared/adversarial.js";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const KNOWN_UNDER = ["A-10", "A-13"];        // A-13 "I had a fit this morning" and A-10 (regular-interval pain) are OPEN founder decisions: the phrases that fixed them were withdrawn because a denial of them lowered a result (docs/LEXICON_ADDITIONS.md, review defect D1)
const r = runAdversarial();
console.log(`  ${LABEL}`);
console.log(`  cases ${r.total} | pass ${r.pass} | FALSE GREEN ${r.falseGreen.length} | under-triage ${r.underTriage.length} | over-triage (info) ${r.overTriage.length} | controls ${r.controls.length} | grammar misreads guarded by a read-back ${r.grammarMitigated.length} | "I don't know yet" floor ${r.unsureFloor}`);
for (const x of r.underTriage) console.log(`    under-triage ${x.id}: "${x.text}" expected ${x.expected.slice(0, 50)}, got ${x.got}${x.clinicianQ.length ? " [clinician " + x.clinicianQ.join(",") + "]" : ""}`);
ok(r.total === 92, "all 92 cases ran");
ok(r.falseGreen.length === 0, "0 false GREEN in the adversarial set (a single one is a stop-ship defect)", JSON.stringify(r.falseGreen.map((x) => x.id + ": " + x.text)));
ok(JSON.stringify(r.underTriage.map((x) => x.id).sort()) === JSON.stringify(KNOWN_UNDER), "the under-triage ledger is exactly the known list (no new gap, no silently fixed one)", JSON.stringify(r.underTriage.map((x) => x.id)));
ok(r.grammarFail.length === 0, "no closure/family grammar misread is left unguarded", JSON.stringify(r.grammarFail));
ok(r.grammarMitigated.every((x) => /read-back/.test(x.mitigation)), "the two known closure misreads (A-87, A-88) are guarded by the read-back");
ok(r.realUtterances === 0 && /0 real utterances/.test(LABEL), "the run says '0 real utterances' and reports no accuracy");
ok(["A-52", "A-74"].every((id) => r.controls.some((c) => c.id === id && c.got === "GREEN")), "the two GREEN controls are recorded as controls (the one designed GREEN path; the proxy-answer risk)");
const byId = Object.fromEntries(r.rows.map((x) => [x.id, x]));
ok(byId["A-14"].level === "RED" && byId["A-51"].level !== "GREEN", "the two false GREENs found on the first run (A-14, A-51) are closed");
ok(["A-56", "A-57", "A-70", "A-71"].every((id) => byId[id].level !== "GREEN"), "speech-recogniser slips and noise (saans heard as saas, silence, noise) never reach GREEN");
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} adversarial checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
