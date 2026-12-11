# Consent and speech-processing text (R-58): DRAFT, requires legal review

Status: **DRAFT written 2026-12-08 (V4 Phase 1). Not reviewed by a lawyer, a clinician or a native Hindi speaker. Not shown to any user. The legal basis, the wording and whether a separate speech-processing consent is required are all UNRESOLVED (founder decision FD-11, externally gated). Nothing here is a legal conclusion.** Version tag stored with every enrolment: `v0-DRAFT-not-legally-reviewed`.

Playbook basis: 1.2.20 line 64 "Please, if you're taking people's voice, get their consent. Make sure you're sending it to a safe and secure server."; 4 #22 line 253 "Chrome STT sends audio to Google, state it."

## Scopes (as stored on the mother's enrolment record; code names in `server/auth.js`)

| Scope | Meaning | If she says no |
|---|---|---|
| `share_asha` | Her report may be saved on the server and shown to her own ASHA | No case is saved on the server (`no consent` is returned); the verdict, the 102 card and the family step still work on the phone |
| `speech_processing` | Speech recognition may send her voice over the internet (the browser vendor, probably Google) | Speech is turned off for that phone; picture tiles and the typed box stay as the primary path; nothing else changes |
| `triage` | The rule-based check may run on what she says or taps | The app offers only the 102 card and the ASHA's number to ask |
| `voice_clip` | **Not used**: no mother audio is ever uploaded. Reserved, deferred | n/a |
| `asha_message` | The ASHA's own consent to record her message for families (her scope, not the mother's) | No recording is saved |

## What the ASHA says at enrolment (Hindi DRAFT, Roman, English gloss)

1. **Speech.** "जब आप बोलेंगी, आपकी आवाज़ इंटरनेट पर भेजकर लिखी जाती है, शायद Google को। हम आपकी आवाज़ रखते नहीं, सिर्फ़ लिखे हुए शब्द रखते हैं। आप चाहें तो बोलने की जगह तस्वीर दबा सकती हैं। क्या आप बोलकर बताना चाहेंगी? हाँ या नहीं।"
   *Jab aap bolengi, aapki awaaz internet par bhejkar likhi jaati hai, shayad Google ko. Hum aapki awaaz rakhte nahin, sirf likhe hue shabd rakhte hain. Aap chahein to bolne ki jagah tasveer daba sakti hain. Kya aap bolkar batana chahengi? Haan ya nahin.*
   *When you speak, your voice is sent over the internet to be turned into text, probably to Google. We do not keep your voice, only the written words. If you like you can tap a picture instead of speaking. Would you like to speak? Yes or no.*
2. **Sharing.** "अगर आपको कोई ख़तरे का निशान दिखे और आप बताएँ, तो क्या आपकी आशा दीदी उसे देख सकती हैं? हाँ या नहीं। नहीं कहने पर भी फ़ोन आपको बताएगा कि क्या करना है।" 
3. **Not a doctor.** "यह फ़ोन जाँच में मदद करता है, इलाज नहीं करता।"
4. **Fictional rule (build in E0 to E2).** The ASHA ticks "all names here are fictional" before saving; real data is not accepted until the Horizon-2 gates pass (plan §4.B).

## What is retained (code facts, [V] read this session)
- Her words as text, up to 500 characters, with the case (`herWords`); her first name, village and month on her enrolment record; no surname, no phone number, no Aadhaar, no address.
- No mother audio is stored by us (no recorder, no clip upload for mothers). What the browser vendor keeps is **[U] unverified** and is why the line says "शायद".
- The optional Sarvam proxy stays **off** in E1 and E2 unless this text is amended to name it (plan AC-58e: no case word or name goes to any speech or text-to-speech provider).

## Withdrawal
Planned behaviour is in the plan (§4.D): local data is cleared at once, a server deletion request is queued, and the phone says "pending" until the server confirms. Not built in Phase 1.

## Open questions for counsel (none answered here)
Is a separate speech-processing consent needed or sufficient; the minor (under 18) route; retention versus deletion; whether the medical-emergency ground applies; the notice language; the CDSCO class.
