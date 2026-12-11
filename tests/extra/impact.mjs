#!/usr/bin/env node
// R-72: the impact simulator reports effects and leaves NOTHING changed (rules restored in memory, no file edited).
import fs from "node:fs";
import { simulate, PROPOSALS } from "../../tools/impact.mjs";
import { runAdversarial } from "../../public/js/shared/adversarial.js";
import { runGolden, GOLDEN } from "../../public/js/shared/golden.js";
import { parse } from "../../public/js/shared/nlu.js"; import { evaluate } from "../../public/js/shared/triage.js"; import { SCREENING } from "../../public/js/shared/lexicon.js";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sig = () => JSON.stringify([runAdversarial().rows.map((r) => r.level ?? r.intent), runGolden({ parse, evaluate, screening: SCREENING }).pass]);
const lexBefore = fs.readFileSync(new URL("../../public/js/shared/lexicon.js", import.meta.url));
const before = sig();
const f1 = simulate("F1");
ok(f1.goldenBroken.map((g) => g.id).sort().join() === "g16,g60", "F1 (swelling alone RED) would break exactly the pinned goldens g16 and g60", JSON.stringify(f1.goldenBroken.map((g) => g.id)));
ok(f1.changed.map((c) => c.id).sort().join() === "A-18,A-75" && f1.lowered.length === 0, "F1 changes exactly A-18 and A-75, both upward; nothing lowered");
const f5 = simulate("F5");
ok(f5.goldenBroken.map((g) => g.id).join() === "g20" && f5.changed.map((c) => c.id).sort().join() === "A-80,A-81", "F5 (movement at months 1-4 RED) breaks g20 and changes A-80, A-81");
for (const k of Object.keys(PROPOSALS)) simulate(k);
ok(sig() === before, "after running every proposal the engine behaves exactly as before (rules restored)");
ok(Buffer.compare(lexBefore, fs.readFileSync(new URL("../../public/js/shared/lexicon.js", import.meta.url))) === 0, "no file was modified");
ok(Object.values(PROPOSALS).every((p) => /\?$/.test(p.q)), "every proposal is phrased as a QUESTION for a clinician, not a recommendation");
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} impact-simulator checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
