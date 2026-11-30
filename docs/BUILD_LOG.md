# Suno Saheli: build journal

How this was built: we wrote the spec ourselves, starting from the Round 1 idea (problem, users, safety rules, scripts, golden cases). Then we built in small parts, with an AI coding assistant pairing on the code. Every part was reviewed against the spec and had to pass `npm test` before it went in. Each entry below gives the step, the result, what changed from the plan, and the next step.

## 27–29 Nov 2026: spec and scaffold
- Wrote the idea, user journeys, the Hindi script bible (135 lines) and 70 golden test cases. These are in the Round 2 planning folder, not in this repo.
- Scaffolded a zero-dependency server, a Docker setup that starts with no keys, the case logic and the demo seed. Tested `docker compose` in CI from the first commit.

## 30 Nov 2026
- **01:20 Server.** Two routes only (`/`, `/asha`), config, a 40-record demo seed, 5 seeded escalations, a closed set of facilities and levels, clock validation, and a 400 for bad bodies.
- **01:31 Understanding and triage.** Ids, the danger-sign lexicon, NLU, deterministic triage rules, closed-set intents, the 70-case golden suite and the test runner.
  `npm test`: golden 70/70 · false GREEN 0 · fuzz 5000/5000.
  What changed:
  * Dropped the generic "tabiyat kharab" from "unwell". A golden case showed it over-matched; "tabiyat theek nahi" is kept.
  * Added common verbs to the stoplist. "pad" also means sanitary pad, so it must never match fits.
  * A word that is an exact keyword of one sign is never fuzzy-matched to another (so blur ≠ blood).
- **01:50 Voice layer and mother screen.** Speech in and out, the conversation engine, the mother flow, the "Do Awaazein" family step and the outbox store. Added barge-in by tap after the end-to-end test caught taps lost during speech.
- **04:48 ASHA screen.** Live case arrival over SSE, escalation badges, barrier stats, the incentive estimate, +24 h demo clock, reset, the spoken morning round, and a close that needs a named facility.
  e2e: mother no-mic path, ASHA close and escalation, 0 console or CSP errors.
  What changed: the risk sort is unchanged, so the judge's own case is highlighted rather than moved to the top. Added a 400 ms tap guard after screen changes, so a double press never answers the next question.
- **04:54 Release basics.** README, MIT licence, CI (unit + golden + fuzz + smoke + headless e2e + a `docker compose up` gate on a clean runner).
- **05:01 Submission kit.** Deck, video kit and the insight-test protocol (with a kill rule written before any call), plus `render.yaml` for the live link. A code review found and fixed 3 issues: partial case updates, the SSE echo merge, and an endless upload after a 413.
- **05:13** English speech toggle for judges, prompt coverage tests, and a failure drill in e2e (no speech API, insecure LAN HTTP, mic denied → right banner + tap path).
- **10:00 Review round with a 10-reviewer checklist** (infra, voice, VC, design, clinical, code, video, deck, credibility, rural fit). Fixes follow below.
- **10:30 Hardening.** Every incoming field is now type-checked and length-capped, timestamps are clamped, orphan records are rejected, and only the server's own seed can mark records as demo. The escalation tick can no longer crash the server. Cross-site writes are refused. Demo controls can be locked with `DEMO_ADMIN=false`, the clock offset is capped, a corrupt `db.json` is kept as `db.json.bad`, and the client retries with a single timer and reconnects SSE. New smoke checks S14–S16.
