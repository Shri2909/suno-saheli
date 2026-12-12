# Suno Saheli — सुनो सहेली · *Uski awaaz, ilaaj tak* (Her voice, all the way to care)

[![CI](https://github.com/Shri2909/suno-saheli/actions/workflows/ci.yml/badge.svg)](https://github.com/Shri2909/suno-saheli/actions/workflows/ci.yml) ![golden 76/76](https://img.shields.io/badge/golden-76%2F76-2E7D32) ![false GREEN 0](https://img.shields.io/badge/false%20GREEN-0-2E7D32) ![no keys](https://img.shields.io/badge/keys-none%20needed-3949AB)

**The patient can't decide. We talk to the person who can.**

**▶ Demo video (2:37):** https://youtu.be/Q0dfq2VjlqA

A danger sign the mother speaks aloud becomes a case. Her ASHA closes it by voice, and **it closes only when she reaches care.**

> यह जाँच-सहायक है, इलाज नहीं · *A triage aid, not a diagnosis.* Demo: all people are fictional; the 102 call is simulated. Clinician review pending.

Theme: **Healthcare access** · Wispr Flow × Scaler "Build for Bharat" — Round 2 prototype.

---

## Quick start (no keys, no `.env`)

```bash
git clone https://github.com/Shri2909/suno-saheli.git
cd suno-saheli
docker compose up --build
```

Open **http://localhost:3000** in **Chrome or Edge** and allow the microphone.

- Port 3000 busy? `HOST_PORT=3001 docker compose up` → http://localhost:3001
- ASHA screen: **http://localhost:3000/asha**
- Reset the demo data: the "↺ डेमो रीसेट · Reset demo" button on `/asha`, or `curl -X POST localhost:3000/api/demo/seed`
- Without Docker: `node server/server.js` (Node ≥ 20, zero npm dependencies)

The app starts and works fully without any key. The optional Sarvam voice upgrade is off by default and its routes answer `503 {"error":"key not set"}`.

### Two-interface build (product mode: mother's phone and ASHA's phone)

The default above is the open judge demo (one page with a role strip, every case readable). To run the two-interface product instead, with PIN login, pairing codes and the demo reset routes closed, on a fresh data folder and fictional people:

```bash
node tools/judge-build.mjs            # prints the ASHA PINs once and a one-time pairing code; add --port 3001 if 3000 is busy
node tools/verify.mjs --quick         # one screen: npm test, claims lint, and the open-limit rehearsal (drop --quick to run every suite; needs Chrome)
```

On a real phone the microphone needs a secure context: use `adb reverse` (see `round3/baselines/G0_5_phone_check.md`); `http://<laptop-ip>` has no microphone. This has not been run on a phone yet.

## Judge path (2 minutes, no mic or Hindi needed)

Open **http://localhost:3000** on a laptop (sound on). A one-sentence card explains the night.

**Who is who, always on screen.** Three tabs: **🤰 होने वाली माँ** (the pregnant woman) and **👵 घर वाले** (the family member who decides) share *Sunita's phone*; **👩🏽 आशा दीदी** (the ASHA) is *Rekha's phone*. Saheli is the voice, not a person. The active tab follows the conversation, and a strip under it always says **who is talking to whom** and **who we are waiting for** (in Hindi, with English). Tapping another tab only peeks; it never changes the call. Then:

1. **▶ Watch the 2-minute story.** The whole loop plays through the real app, with an English caption on every beat and a 4-step rail at the top: ① Sunita speaks → ② Saheli decides (**RED in one turn, rules not AI**) → ③ the family decides: the danger in the Mamta card's words, **Rekha didi's own recorded voice**, the mother-in-law's *"we'll see in the morning"* answered → ④ **Rekha's phone slides in** with the case, in Sunita's own words. It ends on an impact card.
2. **🎤 Be Sunita.** Tap the big circle (Saheli explains the mic first), wait for the green circle and **"अब बोलिए"**, and say *"नीचे से ख़ून आ रहा है"*: or *"I am bleeding"* after switching ⚙ → English. Pause mid-sentence if you like: the turn ends 1.2 s after you stop. Tap the circle while you talk to finish at once.
3. On RED, say **"सास को सुनाओ"** (or tap 🔊), **"एम्बुलेंस"**, or **"कोई नहीं"**. Open **क्यों? · Why this verdict** to see your words highlighted and the rule that fired.
4. **⚙ → Try a scenario:** RED · Hinglish RED · Magahi YELLOW · unclear speech (never GREEN) · GREEN (only after 8 clear "no"s and an open last question). Each runs through the real pipeline.
5. **`/asha`:** Rekha's 10-second screen. 🎧 *आज की सूची सुनिए* reads open cases, riskiest first; **पहुँची? बताइए** closes a case **only with a named facility**; *Demo tools → +24 h* shows open cases escalating to the ANM.

`?full=1` shows the complete (expert) interface with every control; `?app=1` skips the intro card (as a real phone would).

## No mic, no Hindi, or Firefox

- **No mic / mic blocked:** every voice step also takes **picture tiles**, **number keys 1–5** and a **typed box**. After two misses the tiles come up by themselves.
- **No Hindi:** the "**Try saying**" chips type the Hindi for you and go through the same pipeline as speech; English captions are on by default (EN toggle, top right). To **speak English**, tap **🎤 हिं** (top right) — it switches speech input to English (`en-IN`); try "I am bleeding" or "I have a headache and blurry vision".
- **Firefox / Safari / plain HTTP on a LAN IP:** voice input needs Chrome/Edge on `localhost` or HTTPS — a bilingual banner says so and the tap/type path keeps working.
- **No Hindi voice installed on the computer:** the judge-path lines play from pre-rendered recordings in one consistent voice (see *Voice* below); any other line is shown as large text and held on screen long enough to read.

## The four questions from the brief

**1. Is the problem real and frequent? Does voice make it meaningfully better?**
In rural Bihar the help exists (free 102, free JSSK delivery, an ASHA in almost every village); the failure happens in the hours after a danger sign appears. Bihar's maternal mortality ratio is 104 (SRS 2021-23; India 88). At Patna Medical College, 81% of obstetric emergencies had at least one delay — reaching the facility (56%) and the decision to go (47%) were the most common, in one hospital's retrospective records. India's maternal death review (MDSR) looks into the delays once a woman has died. Only 49% of rural Bihar women own a phone and about 45% cannot read — so voice is not a feature here, it is the only interface: she can't read, the family listens rather than reads, and a known voice persuades.

**2. Design it voice-first.** RED in ≤ 3 turns (1 turn for a clear sign). The phone speaks to three people in three registers — gentle to the mother, firm to the family, brief to the ASHA. The signature moment, *Do Awaazein (Two Voices)*: at 2 am the family hears **their own ASHA's recorded voice**. Consent is taken in daylight at enrolment, never at 2 am. No voice "stop" in the family step, so nobody can mute the warning.

**3. Build one narrow use case that actually works.** Two screens, one loop: mother `/` (speak → verdict → 102 → family → barrier → sent) and ASHA `/asha` (live case → close only with a facility → +24 h escalation). Everything else is "not now, on purpose" (below).

**4. Test it: can real users finish the task unaided?** See *Real-user testing* below — reported honestly.

## Test results (generated by `node tests/run.mjs --table`)

| Dialect group | Cases | Pass |
|---|---|---|
| hindi | 25 | 25 |
| hinglish | 8 | 8 |
| magahi | 7 | 7 |
| bhojpuri | 7 | 7 |
| english | 7 | 7 |
| devanagari | 8 | 8 |
| noisy | 8 | 8 |
| **All** | **70** | **70** |

False GREEN: **0** · phrases known to the matcher: **916**

`npm test` runs: unit tests (case logic, store, ids, intents, prompt coverage), the 76 golden cases, a **5000-case safety fuzz** of the never-false-GREEN rules, a server smoke test (incl. a key-leak check) and a static scan (no inline scripts/styles, no real dial links). `node tests/e2e.mjs` drives headless Chrome through the full judge path (mother → family → barrier → ASHA close → +24 h) and a failure drill (no speech API, insecure HTTP on a LAN address, mic permission denied), checking for 0 console errors and 0 CSP violations.

## Safety

- **Built so unclear never means safe:** GREEN is possible only after "no" to the grouped danger question, "no" to all 8 screening questions (MCP card) and a clear "nothing" to an **open** last question ("और कोई तकलीफ़ है? जो भी हो, बताइए"), never a leading "no trouble, right?". 0 false GREEN in 76 golden cases + a 5000-case fuzz (our own tests, not clinical accuracy); three under-triage cases are still open and listed at `/safety`; clinician review pending. "पता नहीं", silence or low confidence → at least YELLOW. Enforced in code and by the fuzz test.
- **Rules, not an AI model, decide:** 15 antenatal danger signs (14 from LEX + "a hand, foot or cord showing") from the MCP card, ASHA Module 7, NHSRC CHO manual, PMSMA and WHO PCPNC; combinations (e.g. headache + blurred vision = RED); gestational-month modifiers. Clinician review pending.
- Dialect forms (Magahi, Bhojpuri, Maithili-influenced Hindi) are understood through the lexicon, but speech recognition is Chrome's Hindi (hi-IN) engine and the forms are **not yet checked with native speakers**.
- A clinical regression suite in `npm test` pins phrases a clinician review found misread (e.g. "खून नहीं रुक रहा" is bleeding, never "no bleeding"; "bleeding hai, pain nahi" stays bleeding; "I can't breathe" is RED).
- Positioned as an ASHA-facing protocol reminder and referral follow-through tool (regulatory class is **unresolved**: the CDSCO medical-device software guidance may place a triage tool with critical impact in a higher class than first assumed; a regulatory lawyer must decide).

## Privacy

- **In this demo, enrolment consent is simulated** and every such record is marked `simulated: true`. The design (Round 3) is a spoken daylight enrolment at the ASHA's home visit, with the family present.
- Consent scopes: `share_asha` (case reaches her ASHA), `voice_clip` (her recorded words), `asha_message` (the ASHA's family message). Clip uploads are refused without the matching consent.
- Stored: the case (signs, level, her words as text, turns, time to verdict), follow-ups, barriers, consents, actions — in a JSON file inside the container's `DATA_DIR` volume. No accounts, no cookies, no third-party scripts or fonts.
- **Chrome uses the internet (Google) to recognise speech.** The Sarvam key, if set, never reaches the browser.

## Limits (every number is a constant in `public/js/config.js`)

No-speech timeout 6 s · max speech 20 s · end of turn 1.2 s after her last word (2 s after a filler like "और"; desktop Chrome) · mic opens 150 ms after Saheli stops · confidence floor 0.6 (words Chrome never confirmed count as unsure) · 2 retries, then tiles + keypad · RED: one call-out after 10 s of silence, then the 102 card opens by itself · family answer window 8 s · barrier window 6 s · recording 12 s target / 15 s hard stop · TTS rate 0.85 · escalation: RED 2 h (no ASHA response) / 6 h (not at a facility), YELLOW due 24 h / escalated 48 h, family refused twice → immediately · body limits: records 64 KB, clips 1.5 MB · Sarvam (optional): 20 calls / 10 min / IP, 300 / day.

## Architecture

- **Zero-dependency Node 22 server** (`server/`): static files, a small records API, live updates over **Server-Sent Events**, a demo clock, consent-gated voice clips, and an optional Sarvam proxy. Strict CSP (`'self'` only).
- **Vanilla ES-module front end** (`public/js/`): `shared/` (lexicon, NLU, triage, intents, case logic — the same code runs in the browser, the server and the tests), `voice/` (speech input, voice output chain, earcons, prompts), `flows/` (engine, mother, family, ASHA round), `store.js` (outbox-first writes, SSE + polling fallback).
- **Voice output chain:** committed recording → Sarvam (if a key is set) → the browser's Hindi voice → text held for reading time. It always resolves, so a missing voice never blocks the flow.
- **Voice (honest):** the prompt recordings in `public/audio/` (one voice for every line Saheli speaks) are **synthetic** (Microsoft neural voice `hi-IN-SwaraNeural`, rendered once with `tools/render_prompts.py`; only the public prompt text was sent). Rekha didi's family message (`ASHA_REKHA_MSG.mp3`) and, when present, the story's Sunita and mother-in-law lines (`ROLE_*.mp3`) are **human role-play recordings**. Regenerate: `node tools/prompt-lines.mjs > lines.json && python tools/render_prompts.py lines.json public/audio`.

| Method + path | Purpose |
|---|---|
| `GET /`, `GET /asha` | The two screens |
| `GET /health` | Liveness + storage mode |
| `GET /api/config` | Version, key status (never the key), ASHAs, demo mother, active ASHA message |
| `GET /api/state` · `POST /api/records` | Snapshot · validated, merged writes |
| `GET /api/events` | SSE: `hello`, `record`, `clock`, `reset` |
| `POST /api/clock` | Demo clock skip (`{"skipHours":24}`) |
| `POST /api/demo/seed` · `/api/demo/reset` | Reload / wipe demo data |
| `GET·POST /api/clips/:id` | Consent-gated voice clips |
| `POST /api/stt`, `/api/tts` | Optional Sarvam proxy (`503 key not set` without a key) |

## Environment variables (all optional — see `.env.example`)

`PORT` (3000) · `HOST_PORT` (3000) · `DATA_DIR` (`/app/data`) · `SEED_DEMO` (`true`) · `SARVAM_API_KEY` (empty) · `SARVAM_STT_MODEL` (`saarika:v2.5`) · `SARVAM_TTS_MODEL` (`bulbul:v2`) · `SARVAM_TTS_SPEAKER` (`anushka`) · `SARVAM_DAILY_CAP` (300). The app starts without a `.env`.

## Limitations (honest)

- Speech recognition uses Chrome's online service; a fully on-device engine is Round 3 work.
- No real 102 call or SMS: the dialler is simulated and the case reaches the ASHA screen over the app's own sync.
- The danger-sign rules and dialect phrases await clinician and native-speaker review.
- Rekha didi's message is a role-played human recording in this demo; the app never synthesises her voice.
- "ANM escalation" is shown on the ASHA screen; no SMS or call reaches an ANM in Round 2.
- A RED case closes at any named facility; clinically, eclampsia and heavy bleeding need a first-referral unit, so Round 3 adds "reached PHC, referred onward" as a separate status.
- Antenatal only: postpartum signs (e.g. foul discharge with fever), self-harm thoughts and under-18 consent are Round 3.
- **Not now, on purpose (Round 3):** ASHA enrolment recording and on-screen self-check, the mother's own voice clip, a separate family page, the ANM dashboard, offline mode, IVR / feature-phone version, real SMS.

## Real-user testing

*[HYPOTHESIS]* — the insight and flows are built from published evidence and have not yet been tested with ASHAs or rural women. **Next step:** structured interviews and unaided-task tests with 10 ASHAs in Gaya (protocol ready; results will be reported here, never invented).

## Built during the hackathon

Built 27–30 Nov 2026: we wrote the spec (using **Wispr Flow** to dictate parts of it and of the deck text), then built it with Claude Code as a pair programmer — a zero-dependency Node server and vanilla JavaScript front end, about 6,800 lines of product code (11,000 with the lexicon and case-data files; tests are a further 1,800 lines; counted with `wc` on 2026-12-12).

## License

MIT — see [LICENSE](LICENSE).
