# Third-party speech rung (HF4): optional, OFF by default

Status: built behind a flag, tested only against a MOCK Sarvam server [S]. No Sarvam key exists, nothing was spent (Rs 0), no real Sarvam call was ever made. Not tested with a real Sarvam answer, a real phone microphone or any real speaker.

## How to switch it on (operator, on your own machine)
1. Server: start with `SS_THIRD_PARTY_VOICE=1` and `SARVAM_API_KEY=<your key>` (optional `SARVAM_DAILY_CAP`, default 300 calls a day; 20 calls per 10 minutes per IP, from `server/sarvam.js`).
2. Browser: open the page with `?stt=sarvam`. `/api/config` must say `thirdPartyVoice:true`, and the browser needs MediaRecorder and a microphone.
3. Off again: remove the variable, or `SS_KILL=stt` on the server, or `?stt=off` in the browser. With no flag or no key, `POST /api/voice/stt` answers 404 and `/api/config` says `thirdPartyVoice:false` [V, tests/extra/sarvam.mjs].
Wiring still needed from the Orchestrator: one line in `public/js/voice/stt.js` (see lane report V2) that loads `./sarvam-stt.js` only when the URL has `?stt=sarvam`. Until it is added the adapter is never loaded.

## What it does
Records one turn (MediaRecorder, ends after about 1.2 s of quiet, at most 8 s), sends the audio to our server `/api/voice/stt`, which forwards it to Sarvam (Hindi, hi-IN) and returns `{transcript, engine:"sarvam"}`. Any failure (mic denied, non-200, timeout) returns an error, the adapter removes itself, and the browser's own speech or the picture tiles carry on [V, tests].

## Safety rules that stay on
- A "no" (or any negative answer) from this engine becomes UNSURE in `engine.ask()`, because Sarvam gives no confidence and a missed "no" is the dangerous error. Positive answers are unchanged [V, sarvam.mjs checks "real engine.ask in real Chrome"].
- It never makes a verdict less severe; the triage code is untouched. No LLM.
- Secure mode: only a mother session whose `speech_processing` consent is true (a mentor-sandbox mother has a fictional consent). `/api/stt` and `/api/tts` stay 403 in secure mode (pinned AC-58e).
- The server never logs or stores audio or transcript, never returns the key; failures give a fixed 502 body [V, sarvam.mjs (c)].

## Privacy fact (must be said before anyone turns it on)
When this is on, the mother's AUDIO leaves our server and goes to Sarvam AI, a third party. Our server keeps nothing; what Sarvam keeps is [U] unverified.
DRAFT consent sentence (not read by a native speaker, not reviewed by a lawyer): "जब आप बोलेंगी, आपकी आवाज़ हमारे सर्वर से होकर Sarvam कंपनी को भेजी जाएगी ताकि वह लिखी जा सके। हम उसे रखते नहीं। आप चाहें तो तस्वीर दबा सकती हैं।" / English gloss: "When you speak, your voice goes through our server to the company Sarvam to be turned into text. We do not keep it. You can tap a picture instead." `docs/CONSENT_TEXT_DRAFT.md` currently says Sarvam stays off; amend it before enabling.

## Cost per case
Only if switched on: about Rs 0.48 per RED case with GST, on an ASSUMED 50 s of speech at Rs 0.49 per minute [E; price [V] R1-034, 50 s is an assumption]; Rs 0.58 at 1 minute, Rs 1.16 at 2 minutes, Rs 1.73 at 3 minutes (docs/cost-inputs.json O3_STT_GST, O7_STT_*). GST 18% is assumed. Not a quote.

## Where it is OFF
It is off in the locked judge, mentor and hosted builds (no `SS_THIRD_PARTY_VOICE`, no billed key on a public deploy). Switching it on for those is an operator decision and needs the consent line above.

## What we will not claim
Sarvam does not list Bhojpuri or Magahi (R2-018): we do not claim Magahi or Bhojpuri recognition, nor offline speech, nor better accuracy than Chrome. Hindi and code-mixed Hindi-English only. Accuracy of this rung is UNMEASURED [U].
