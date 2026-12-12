#!/usr/bin/env node
// P3-4: the close guard. A negated "reached" must never be trusted as a close. UI-only: no triage rule, grammar or golden is touched.
import { negatedReach, namedFacility, NEEDS_NAME } from "../../public/js/shared/closeguard.js";
import { match } from "../../public/js/shared/intents.js";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };

// 1. the documented hole: these are heard as REACHED by the frozen grammar, and the guard must flag every one of them
const HOLE = ["pahunch gayi nahi", "haan par pahunchi nahi", "abhi pahunch nahi gayi", "nahi pahunchi", "पहुँच गई नहीं", "नहीं पहुँची", "pahunch nahin payi", "not reached", "admit nahi hui", "bharti nahi", "reached nahi hui", "she did not reach", "pahunch gayi na"];
for (const t of HOLE) ok(negatedReach(t), `flagged: "${t}"`);
// 2. a clean "reached" is not slowed down
const CLEAN = ["pahunch gayi", "PHC pahunch gayi", "haan pahunch gayi sadar hospital", "reached", "पहुँच गई", "bharti ho gayi", "admit ho gayi", "haan", "sadar hospital mein bharti", "pahunch gayi, ab theek hai"];
for (const t of CLEAN) ok(!negatedReach(t), `not flagged: "${t}"`);
// 3. over-flagging is accepted and documented: it costs one more tap
ok(negatedReach("pahunch gayi, dikkat nahi"), "'reached, no trouble' is flagged: she is asked once more (documented over-flag)");
ok(!negatedReach("pahunch gayi, koi dikkat nahi"), "the same with one more word in between is four words apart and is not flagged (window = 3)");
// 4. taps and silence carry no words
ok(!negatedReach("") && !negatedReach(undefined) && !negatedReach(null), "empty words (a tap, silence): nothing to flag");
// 5. far-apart words are not linked
ok(!negatedReach("pahunch gayi aur wahan sab log theek hain aur koi nahi roka"), "a negation more than three words away is not linked to the reach word");
// 6. tie the guard to the frozen grammar: every phrase it must catch is one the grammar can really hear as REACHED, so the guard is not guarding a ghost
const heard = HOLE.filter((t) => match("G_CLOSE", t)?.intent === "REACHED");
ok(heard.length >= 3, `the frozen G_CLOSE grammar still hears at least 3 negated phrases as REACHED (it hears ${heard.length}): the guard has a job`, heard.join(" | "));
ok(heard.every((t) => negatedReach(t)), "every negated phrase the grammar hears as REACHED is flagged by the guard", heard.filter((t) => !negatedReach(t)).join(" | "));
// 7. the clean phrases are still REACHED with a slot where one is said, and are never flagged
for (const t of ["PHC pahunch gayi", "haan pahunch gayi sadar hospital"]) ok(match("G_CLOSE", t)?.intent === "REACHED" && !negatedReach(t), `"${t}": REACHED and not flagged`);
// 8. facility names: "private" and "other" said aloud have no name and cannot close
ok(NEEDS_NAME.has("private") && NEEDS_NAME.has("other"), "private and other need a name");
ok(namedFacility("private") === null && namedFacility("other") === null && namedFacility(undefined) === null && namedFacility("") === null, "unnamed facilities return null: she is asked to pick a named one");
ok(["phc", "chc", "sdh", "district_hospital", "medical_college"].every((s) => namedFacility(s) === s), "named facilities pass through unchanged");
ok(match("G_CLOSE", "private hospital pahunch gayi")?.slot === "private" && namedFacility(match("G_CLOSE", "private hospital pahunch gayi").slot) === null, "'private hospital pahunch gayi' is heard as REACHED + private by the grammar, and the guard refuses it as a closing name");
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} close-guard checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
