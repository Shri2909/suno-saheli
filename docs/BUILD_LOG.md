# Suno Saheli — build log

Single writer: the main Claude Code session (plan: ~/.claude/plans/before-we-start-building-eager-harp.md).
Governing docs: round2/blueprint/BLUEPRINT.md (precedence: APPROVED_IDEA > requirements/faq > D12 > D00 > D09 > D03/D04/D05/D08 ...).
Every entry: step · result · deviations · next step.

## 2026-11-30
- 01:20 Phase A: project permission allowlist write was blocked by the safety classifier (self-granting permissions). Session runs in auto mode; user may add the allowlist manually. Not a blocker.
- 01:20 Phase A0 pending (user): ffmpeg install, close other session, re-login for docker group.
- NEXT: Phase B — server changes C-01, C-02(unsure, turns, msToVerdict), C-04, C-05, C-06, C-07, C-08, C-14..C-16; asha.html stub.
- 01:20 Phase B done: routes, config, seed 40, 5 escalations, C-07/C-14/C-15/C-16 verified by curl. Pushed.
- NEXT: Phase C — ids.js, verify lexicon.js/nlu.js vs D09 §2.2 + D12 §2, triage.js, intents.js.
- 01:31 Phase C+D done: ids, lexicon (D08 §10 + D12 §2), nlu (D08 §8–§9), triage (D12 §2.2 rules), intents (D00 §5.1), golden.js (70 cases), tests/run.mjs.
  npm test: PASS 57 checks · golden 70/70 · false GREEN 0 · fuzz 5000/5000 · smoke S1–S13 + S12 leak check · static S14.
  Deviations (logged, binding docs respected):
  * Dropped LEX generic "tabiyat"/"tabiyat kharab" from A14 unwell (golden g09 is binding; "tabiyat theek nahi" kept).
  * Added common verbs (gaya, hua, aya, pad, men…) to the stoplist; "pad" also means sanitary pad, never fits.
  * Exact-keyword claim: a token that is an exact keyword of any sign is never fuzzy-matched to another sign (blur≠blood).
  * Server readBody keeps draining after overflow so the 413 reply reaches the client (was a socket reset).
- NEXT: Phase E — config, capabilities, voice/audio, earcons, prompts (D05 §13), tts, stt, flows/engine.
- 01:50 Phase E+F done (voice layer, engine, mother M1–M8, family "Do Awaazein", store, app.css). Barge-in by tap added (e2e caught lost taps during speech).
- 04:48 Phase G done: /asha (A1 today, live SSE arrival, escalation badges, barrier stats, ₹ estimate, +24h, inline reset, A2 round, A3 voice/keypad close needing a facility).
  npm test PASS 57 · e2e PASS 19 (mother no-mic path + ASHA close + escalation, 0 console errors / CSP violations).
  Deviation: riskSort unchanged per D09 §10.4; the judge's case is highlighted (blue outline + ribbon) instead of sorted first.
  Added a 400 ms tap/key guard after screen changes (double-press must not answer the next question).
- NEXT: Phase H polish + Phase I0 quality gate, then Phase I (README, LICENSE, CI, Docker gate, tag).
- 04:54 Phase H polish + Phase I done: README (D11 §6 outline, runtime table), LICENSE (MIT), CI (npm test + e2e + docker compose gate), C-09.
  CI run 46323050115 GREEN on a clean ubuntu runner: docker compose up --build, /health, / and /asha show the app, /api/tts "key not set"; tests + e2e on Node 22.
  Local Docker still needs the user's re-login (CI is the gate evidence until then).
- NEXT: Phase K — deck (15 pages, D12 §8 + D11 §5) as HTML -> PDF; video kit (.srt + shot list); then version 1.0.0 + tag v-round2 at freeze.
- 05:01 Phase K artefacts: deck PDF (15 pages, 186 KB, all D11 §5 checks OK; only the YouTube link left), video kit
  (round2/video/subs.srt 34 cues / 168 s + RECORDING_GUIDE.md), round2/FORM_SHEET.md, docs/insight_test.md (kill rule committed before calls).
  render.yaml added for the optional live link. Names lint clean; no dial link; no secrets.
  I0 code review (low): 3 findings fixed — partial case update vs level check; SSE echo now merges by updatedAt; endless upload cut after 413.
  npm test PASS 57 · e2e PASS 20.
- NEXT (user): re-login for local Docker, Render sign-in, 2 user calls, Rekha's recording, video. Then version 1.0.0 + tag v-round2.
- 05:13 Remaining code finished: speech-language toggle (D00 X-34, en-IN for judges), prompt coverage tests (D05 §13.1),
  failure drill in e2e (no speech API / insecure LAN HTTP / mic denied -> correct banner + tap path). npm test PASS · e2e PASS 24.
