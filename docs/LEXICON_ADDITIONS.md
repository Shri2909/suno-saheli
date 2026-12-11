# Lexicon additions under FD-20 (additive, raise-only, sourced): 2026-12-09

Status: DRAFT. Every phrase below was written by the team (assumption, no native-speaker or clinician review: PENDING). `triage.js`, `nlu.js`, `intents.js`, `caselogic.js`, `lexicon-data.js` are byte-identical to the baseline (checked by `tests/extra/raise-only.mjs`). Only phrase lists in `public/js/shared/lexicon.js` and appended goldens changed.

## Why
The first run of the 92 adversarial cases (R-71) on the unchanged engine found **2 false GREENs and 4 under-triages** (team-written phrases, not real speech). Opening words can be lost when the lexicon lacks a common phrasing:
| Case | Phrase (SIMULATED) | Before | Cause |
|---|---|---|---|
| A-14 | I can't see properly and my head is splitting | **GREEN** | no phrase for "can't see properly", "splitting" not a severity word |
| A-51 | sab theek hai bas thoda sa dard | **GREEN** | "sab theek" counted as a clear answer; an unspecified little pain was ignored |
| A-05 | pet mein bachcha ghoom nahi raha | YELLOW (RED expected) | "ghoom" (turn) not a movement word |
| A-10 | dard har kuch minute mein uth raha hai | YELLOW (RED expected) | regular-interval pain not a labour phrase |
| A-17 | a strong pain in my stomach that does not stop | YELLOW (RED expected) | "strong", "does not stop" not severity markers |
| A-13 | I had a fit this morning | YELLOW (RED expected) | past-tense "had a fit" not a phrase |

## What was added (all in `lexicon.js`)
| Addition | Where | Source / assumption | Golden |
|---|---|---|---|
| "can't / cannot see properly", "can't see well" | blurred_vision phrases | assumption: colloquial English for blurred vision (MCP card "blurred vision"; PMSMA) | g71 |
| "head is splitting", "splitting headache", "head is pounding/bursting"; severity words splitting, pounding, bursting, unbearable | headache phrases + severity markers | assumption: colloquial severe headache (PMSMA "headache" urgent, R3-031) | g71 |
| "ghoom*" (movement word, still needs a marker such as nahi/kam) | reduced_movement keywords | assumption: "bachcha ghoom nahi raha" = baby not moving (MCP "reduced fetal movement", R3-029) | g73 |
| "dard har kuch minute", "har kuch minute mein dard", "pain(s) every few minutes" | labour_pain phrases | assumption: regular-interval pain = labour (MCP "labour pains") | g74 |
| severity markers strong, unbearable, does not stop, doesn't stop, not stopping, ruk nahi, nahi ruk | abdominal_pain severity | assumption: continuous severe belly pain (R3-030) | g75 |
| hedges "bas thoda sa", "thoda sa", "halka", "थोड़ा सा", "हल्का" | UNSURE_WORDS | assumption: an unspecific little pain must at least be YELLOW ("I don't know yet") | g76 |
| English "does not stop", "doesn't stop", "not stopping", "will not / won't / cannot / can't stop" | NEG_EXCEPTIONS | parallels the existing Hindi "nahi ruk raha": the negator describes the sign | (covered by g75 and the raise-only probes) |

## Proof that nothing got safer-looking (tests/extra/raise-only.mjs)
The test runs the unchanged baseline engine (snapshot in `tests/fixtures/baseline-engine/`) and the current engine over 4,705 phrases (all goldens, all adversarial cases, lexicon phrases and a seeded fuzz of fragment pairs) at three month settings (14,115 results): **0 results went down; 1,728 went up.** It also checks the five engine files are byte-identical and that goldens g01 to g70 are unchanged.
Two real mistakes of mine were caught by this test and removed before commit: (1) a hedge phrase containing "dard" swallowed the word a belly-pain rule needs and lowered a RED to YELLOW; (2) "had a fit" made its own denial ("had a fit nahi") lower a result.

## OPEN founder decision: strict raise-only versus coverage
Any phrase the app newly understands can also be **denied** ("had a fit nahi" = "I did not have a fit"). The app then reads a clear denial, exactly as it does for every existing sign, instead of "not understood, so YELLOW". So **strict raise-only cannot hold for every possible phrase**: the test passes today only because I withdrew the "had a fit" phrases and golden g72, leaving **A-13 an open under-triage** ("I had a fit this morning" ends YELLOW, not RED).
Options: (a) keep strict raise-only and A-13 stays a known gap, shown on the Safety Bench (current state, recommended); (b) you amend FD-20 in writing to allow "explicit denial of a newly understood sign" as the one permitted lowering, and I restore the three phrases and g72 with the test listing each denial case. I did NOT loosen the test myself.

## Not done / limits
Not reviewed by a native speaker or a clinician. Dialect (Magahi/Bhojpuri) phrases were not added: no source and no native reviewer. 92 team-written phrases are a probe, not accuracy: real speakers on real phones are not tested.

## Update 9 Dec 2026 (after the independent review)
- **Withdrawn:** "dard har kuch minute", "har kuch minute mein dard", "pain every few minutes", "pains every few minutes" (labour_pain). Their denials ("no pain every few minutes") lowered YELLOW to GREEN. Golden g74 is withdrawn; adversarial case A-10 is again an under-triage on the ledger. OPEN founder decision, same as A-13: keep strict raise-only (recommended) or amend FD-20.
- **Added to the negation exceptions:** "has not stopped", "hasn't stopped", "have not stopped", "haven't stopped", "not stopped", "nahi ruka", "nahi ruki", "ruka nahi", "ruki nahi" (the sign is being described, not denied). Golden g77. Source: assumption (team-written); native-speaker and clinician review PENDING.
- **Still open, not fixed (engine logic is frozen):** "vision is blurry", "my vision is blurred" and "aankhon me andhera, sab theek" end GREEN in the worst case. These are older than this phase.
- **Corrected claim:** the earlier text "no result goes down" is replaced by: no lowering found in about 6,200 probes x 3 month settings including denial wrappers; this is evidence, not a proof.
- **Added 9 Dec (second pass):** "is blurry", "is blurred", "are blurry", "are blurred" (blurred_vision phrases). Cause found: in the frozen matcher, "vision is blurry" was read as a negation, so it ended GREEN; a positive phrase match now wins. Golden g78. Hindi "aankhon me andhera" phrases were tried and REMOVED: their denial lowered a result (same class as D1). "aankhon me andhera, sab theek" therefore still ends GREEN: OPEN, clinician and founder decision.
