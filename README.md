# Suno Saheli — सुनो सहेली · *Uski awaaz, ilaaj tak* (Her voice, all the way to care)

**The patient can't decide. We talk to the person who can.**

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

## Judge path (about 90 seconds)

| # | Do this | You should see / hear |
|---|---|---|
| 1 | Open `/` | Home: the mic orb, "बताइए दीदी, क्या हो रहा है?" with English captions |
| 2 | Press the orb and say **"नीचे से ख़ून आ रहा है"** — or tap that "Try saying" chip | A full-screen **RED** verdict in one turn, "मिला · Understood: bleeding" |
| 3 | Press **📞 102** | A simulated dialler ("Demo — real call disabled") speaks what to tell the dispatcher: sign, village, landmark |
| 4 | Press **🔊 घर वालों को सुनाइए · Let the family hear** | **Do Awaazein:** "Who is home?" → the danger in the government's words → **Rekha didi's own voice** (or an honest fallback line) → a firm line → "Will you take her now?" |
| 5 | Answer **नहीं · No** twice (say it, tap ❌, or press **2**) | The family's refusal is recorded and the case is escalated to the ANM at once |
| 6 | Barrier: say "पैसे नहीं" or tap 💰 | "102 और इलाज मुफ़्त है" — the barrier is stored as data |
| 7 | Press **रेखा दीदी की स्क्रीन देखिए** | `/asha` opens with your case highlighted (blue outline + ribbon), live |
| 8 | On your case press **✔ बंद करें**, then **1** (reached) and **1** (PHC) | The card turns green ✅ — closed only because a facility was named |
| 9 | Press **⏩ +24 घंटे** | Open cases cross their deadlines and get **ANM को भेजा** badges with the reason |
| 10 | Press **🎧 आज की सूची सुनिए** | The eyes-free round: each open case, riskiest first, with her own words read back |

## No mic, no Hindi, or Firefox

- **No mic / mic blocked:** every voice step also takes **picture tiles**, **number keys 1–5** and a **typed box**. After two misses the tiles come up by themselves.
- **No Hindi:** the "**Try saying**" chips type the Hindi for you and go through the same pipeline as speech; English captions are on by default (EN toggle, top right). To **speak English**, tap **🎤 हिं** (top right) — it switches speech input to English (`en-IN`); try "I am bleeding" or "I have a headache and blurry vision".
- **Firefox / Safari / plain HTTP on a LAN IP:** voice input needs Chrome/Edge on `localhost` or HTTPS — a bilingual banner says so and the tap/type path keeps working.
- **No Hindi voice installed on the computer:** every line is always shown as large text, with a soft chime.

## The four questions from the brief

**1. Is the problem real and frequent? Does voice make it meaningfully better?**
In rural Bihar the help exists (free 102, free JSSK delivery, an ASHA in almost every village); the failure happens in the hours after a danger sign appears. Bihar's maternal mortality ratio is 104 (SRS 2021-23; India 88). At Patna Medical College, 81% of obstetric emergencies had at least one delay — most often the family's decision to seek care (47%). India records why a mother didn't go only after she dies (MDSR Form 5). Only 49% of rural Bihar women own a phone and about 45% cannot read — so voice is not a feature here, it is the only interface: she can't read, the family listens rather than reads, and a known voice persuades.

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

`npm test` runs: unit tests (case logic, store, ids, intents, prompt coverage), the 70 golden cases, a **5000-case safety fuzz** of the never-false-GREEN rules, a server smoke test (incl. a key-leak check) and a static scan (no inline scripts/styles, no real dial links). `node tests/e2e.mjs` drives headless Chrome through the full judge path (mother → family → barrier → ASHA close → +24 h) and a failure drill (no speech API, insecure HTTP on a LAN address, mic permission denied), checking for 0 console errors and 0 CSP violations.

## Safety

- **Never a false GREEN:** GREEN is possible only after "no" to the grouped danger question, "no" to all 8 screening questions (MCP card) and a read-back "yes" (`SCREEN_CLEAR`). "पता नहीं", silence or low confidence → at least YELLOW. Enforced in code and by the fuzz test.
- **Rules, not an AI model, decide:** 14 antenatal danger signs from the MCP card, ASHA Module 7, NHSRC CHO manual, PMSMA and WHO PCPNC; combinations (e.g. headache + blurred vision = RED); gestational-month modifiers. Clinician review pending.
- Dialect forms (Magahi, Bhojpuri, Maithili-influenced Hindi) are **not yet checked with native speakers**.
- Positioned as an ASHA-facing protocol reminder and referral follow-through tool (CDSCO software guidance, 21 Jul 2026: likely Class B — to be confirmed by a regulatory lawyer).

## Privacy

- Consent scopes: `share_asha` (case reaches her ASHA), `voice_clip` (her recorded words), `asha_message` (the ASHA's family message). Clip uploads are refused without the matching consent.
- Stored: the case (signs, level, her words as text, turns, time to verdict), follow-ups, barriers, consents, actions — in a JSON file inside the container's `DATA_DIR` volume. No accounts, no cookies, no third-party scripts or fonts.
- **Chrome uses the internet (Google) to recognise speech.** The Sarvam key, if set, never reaches the browser.

## Limits (every number is a constant in `public/js/config.js`)

No-speech timeout 5 s · max speech 15 s · end of turn 1.2 s · confidence floor 0.6 · 2 retries, then tiles + keypad · RED call-out after 10 s of silence (max 2) · family answer window 8 s · barrier window 6 s · recording 12 s target / 15 s hard stop · TTS rate 0.85 · escalation: RED 2 h (no ASHA response) / 6 h (not at a facility), YELLOW due 24 h / escalated 48 h, family refused twice → immediately · body limits: records 64 KB, clips 1.5 MB · Sarvam (optional): 20 calls / 10 min / IP, 300 / day.

## Architecture

- **Zero-dependency Node 22 server** (`server/`): static files, a small records API, live updates over **Server-Sent Events**, a demo clock, consent-gated voice clips, and an optional Sarvam proxy. Strict CSP (`'self'` only).
- **Vanilla ES-module front end** (`public/js/`): `shared/` (lexicon, NLU, triage, intents, case logic — the same code runs in the browser, the server and the tests), `voice/` (speech input, voice output chain, earcons, prompts), `flows/` (engine, mother, family, ASHA round), `store.js` (outbox-first writes, SSE + polling fallback).
- **Voice output chain:** committed recording → Sarvam (if a key is set) → the browser's Hindi voice → text + chime. It always resolves, so a missing voice never blocks the flow.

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
- Rekha didi's message plays from a committed recording when present; otherwise the app says honestly that the recording isn't available — it never fakes her voice.
- **Not now, on purpose (Round 3):** ASHA enrolment recording and on-screen self-check, the mother's own voice clip, a separate family page, the ANM dashboard, offline mode, IVR / feature-phone version, real SMS.

## Real-user testing

*[HYPOTHESIS]* — the insight and flows are built from published evidence and have not yet been tested with ASHAs or rural women. **Next step:** structured interviews and unaided-task tests with 10 ASHAs in Gaya (protocol ready; results will be reported here, never invented).

## Built during the hackathon

Built 27–30 Nov 2026 with Claude Code: a zero-dependency Node server and vanilla JavaScript front end, about 4,000 lines of our own code (excluding generated lexicon data).

## License

MIT — see [LICENSE](LICENSE).
