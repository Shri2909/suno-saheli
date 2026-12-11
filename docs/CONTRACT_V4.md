# CONTRACT V4 (DL-01): the integration contract, a formal G0 gate

Status: **DRAFT, written 2026-12-08 (Phase 0); the secure-mode server part of items 1, 3, 4 and the pairing/mothers routes was built in Phase 1 behind `SS_SECURE=1` (default OFF; see section 11). Everything else here is not built.** Every item is tagged **CURRENT** (read in code today, file:line given) or **PROPOSED** (to be built in a later phase; nothing may be coded against it until a lane owner and V sign the change). Fixtures are in `docs/contract/*.json`; the contract test is `tests/extra/contract.mjs` (`node tests/extra/contract.mjs`). Source plan: `round3/FINAL_PRODUCT_PLAN_V4_DRAFT.md` section 6.2. Playbook basis: 2.2.12 line 143 ("Skipping the planning/brainstorm step before building"), 2.3.14 line 167 ("read the agent's summary of what it built against your spec").

Rule: a lane (L3/L4) starts no screen against an interface that is not listed here with a fixture and a passing contract test. A change here is a contract PR reviewed by the owner and V.

## 1. API shapes

| Route | Status | Shape |
|---|---|---|
| `GET /health` | CURRENT `server.js:156` | `{ok, version, uptimeSec, storage}` |
| `GET /api/config` | CURRENT `server.js:162` | `{version, sarvam, clockOffsetMs, serverNow, storage, ashas[], demoMother, ashaMessages}` |
| `GET /api/state` | CURRENT, **unscoped** `server.js:168` | whole store snapshot |
| `GET /api/events` | CURRENT, **unscoped** SSE `server.js:169` | every record to every client |
| `POST /api/records` | CURRENT `server.js:171` | request `{records:[{kind,data}]}` (max 200, 64 KB); response `{accepted:[id], rejected:[{id,reason}]}` (`db.js:161-176`). A re-sent child record is silently counted as accepted (first write wins), so a duplicate is **not distinguishable** today |
| `POST /api/records` | PROPOSED | response adds `duplicates:[id]`; idempotency key = record id |
| `GET/POST /api/clips/:id` | CURRENT `server.js:179-202` | POST needs a `voice_clip` consent row for the case; 409 if the clip exists; 415 bad mime |
| `POST /api/login`, `POST /api/logout`, `GET /api/me` | PROPOSED | PIN login returns a session cookie; `/api/me` returns `{role, ashaId?, motherId?, name}` |
| `POST/GET /api/mothers` | PROPOSED | ASHA-only; no surname, no phone number |
| `POST /api/pair/code`, `POST /api/pair/redeem`, `DELETE /api/pair/:motherId` | PROPOSED | see `pair_*.json`; 6 digits, 15 min, single use, 5 wrong attempts burn the code |
| `GET /api/state`, `/api/events` | PROPOSED | scoped by session (ASHA: own cases; ANM: own block; mother: own case) |
| `GET /api/me/asha-clip` | PROPOSED | metadata only, see `asha_clip_meta.json` |
| `POST /api/demo/reset`, `/api/demo/seed`, `/api/clock` | CURRENT `server.js:204-210` | return 403 when `DEMO_ADMIN=false` (default on in code; `render.yaml` now sets it false) |

## 2. DB records

CURRENT kinds (`db.js:8`): cases, followups, barriers, escalations, consents, actions, clips (whitelisted fields `db.js:13-23`; child records need a known case, except `scope:"asha_message"`; cases newest `updatedAt` wins; children first-write-wins; limits cases 500, clips 200 then `prune`).
PROPOSED kinds: `mothers` (id, ashaId, firstName, village, months or null, ageBand, consentRefs, createdAt), `notifications` (see item 6), `users` (**server-only**: id, role, name, pinHash, salt, lockUntil; never returned by any route). Idempotency key for every kind is `data.id` (`ID_RE` `db.js:10`). Tombstone shape (PROPOSED): `{id, kind, deletedAt}` with no content.

## 3. Auth and session (PROPOSED; CURRENT = none)

ASHA/ANM: 6-digit PIN, scrypt hash, 5 failures per 15 min then 429, HttpOnly SameSite=Strict cookie bound to a random 32-byte token stored hashed. Mother: cookie minted by pairing redemption, bound to one mother, never in a URL. Local http cannot set `Secure`; a public https deploy would (stated limit, no security claim). Session life about 90 days (policy, founder review). Logout and revoke delete the hashed token.

## 4. Role and ownership rules (PROPOSED; fixture `roles_matrix.json`)

`ashaId` is forced from the session, never trusted from the body. Closure (`followups.reached=true`) needs the owning ASHA, a listed facility, and `other` needs a typed name. A mother may write only her own case's actions (including `mother_arrived`, which **never closes** a case). ANM may write `anm_ack` and `anm_confirmed` for her block. `users` is unreachable over HTTP.

## 5. Lifecycle states and transitions (PROPOSED; fixture `lifecycle.json`; `caselogic.js` policy unchanged)

States: ENROLLED, LOCAL_ONLY, VERDICT, NOTIFIED, FAMILY_STEP, ESCALATED, EN_ROUTE, ARRIVED_REPORTED, ASHA_CLOSED, REFERRED_ONWARD, CONFIRMED, CLOSED_REFUSED, DUPLICATE, WITHDRAWN. Legal and illegal transitions are listed in the fixture. A transition never lowers a risk level. New action types: `family_conditional`, `family_nobody`, `family_step_failed`, `mother_departed`, `mother_arrived`, `anm_ack`, `anm_confirmed`, `referred_onward`, `duplicate_of`, `notification_seen`. Existing (read in code): `family_yes`, `family_no`, `family_no_answer`, `family_mode`, `handover_repeat`, `call_102_sim`, `asha_ack`, and the escalation reasons in `caselogic.js`.

## 6. Notification structures (PROPOSED; fixture `notification.json`)

`{id, caseId, ashaId, channel:"in_app", simulated:true, state, createdAt, seenAt, ackAt, dedupeKey}`. States, in order: `stored`, `pending`, `visible`, `acknowledged`. The word "delivered" is not a state in H1 (needs a provider receipt). The +15 min re-alert is a **second in-app row** with its own dedupeKey; nothing external is sent. No mother words in any body.

## 7. Audio upload, retrieval, caching

CURRENT: upload gated by consent, 1.5 MB, mime allow-list (`CLIP_EXT`), `Cache-Control: no-store` on GET (`server.js:186`). PROPOSED: clipId versioning (a new recording gets a new id; the old one is deleted after the new one verifies), ownership check on GET, the metadata call in item 1, IndexedDB cache key `ashaId:clipId` on the phone (P1), purge on 404/410.

## 8. Error responses

CURRENT: `{error:"..."}` with 400, 403, 404, 409, 413, 415, 429, 503. PROPOSED standard: `{error, message, retryable}`; 401 unauthenticated, 403 forbidden, 404, 409 conflict, 410 expired or used, 422 validation, 429 throttled. A replayed record returns 200 with `duplicates`, never an error.

## 9. Retry and outbox

CURRENT: outbox in `localStorage` key `suno.outbox.mother`, memory fallback if storage throws (`config.js`), flushed on init (`store.js:35`) and on `online` (`store.js:41`); after a failed fetch one single retry is scheduled 4 s later (`store.js:105`), it is not a polling loop. **Known defects** (to fix in R-19/R-70): `flush` removes rejected ids and returns `sent:true` (`store.js:99-102`). PROPOSED envelope: `queued -> sending -> accepted | rejected | failed`; rejected records are kept and shown; retry backoff capped; idempotent by id. Fixture `outbox_envelope.json`.

## 10. Ownership of shared interfaces

| Interface | Owner |
|---|---|
| Items 1, 3, 4, 8 | L1 Platform and identity |
| Items 2, 5, 6, 9 | L2 Data and lifecycle (and the client `store.js`) |
| Item 7 | L1 and L2 jointly |
| DOM and design tokens | L5 |
| Frozen (nobody edits) | `triage.js`, `lexicon*.js`, `golden.js`, `intents.js`, `caselogic.js` |

## 11. What Phase 1 actually built (2026-12-08 night; behind `SS_SECURE=1`, default OFF) and where it differs from the plan text above

Built and tested by `tests/extra/auth.mjs` (65 checks) and `tests/extra/auth_attack.mjs` (35 checks, one per defect an independent adversarial reviewer found): `server/auth.js`, `tools/provision.mjs`, the secure branch in `server/server.js`, and `motherId` added to the `cases` field whitelist in `server/db.js`. The existing web pages have **no login screen yet** (Phase 2), so with `SS_SECURE=1` they cannot work: secure mode is API-only today and is not demonstrable. With the flag off (the default) the server has the same routes and behaviour as before, except that `/api/config` gains a `mode` field, `db.js` whitelists `motherId` in legacy mode too, and under `TRUST_PROXY=1` the client IP is now the LAST `X-Forwarded-For` entry. The pinned suites pass unchanged.

Differences from the plan text, so nobody codes against the wrong thing:
1. **Mothers, users, sessions and pairing codes live in their own file `auth.json` (mode 0600), not in `db.json` kinds.** `KINDS` is unchanged. Writes go through a lock file and re-read the file first, so the provisioning tool and the server do not lose each other's changes. A corrupt `auth.json` is **never overwritten**: a `.bad.<time>` copy is kept, logins return 503 and the tool refuses to write until the file is repaired or moved aside.
2. **Consent scope in the code is `share_asha`** (not `asha_share`). `speech_processing` is stored on the mother's enrolment record, with `triage` and `share_asha` (a consent row needs a case, and enrolment happens before any case exists). An ASHA cannot attach a case to a mother who declined `share_asha`, nor to another ASHA's mother.
3. **Pairing redeem body is `{ashaId, code}`.** The mother's phone sends the id of the ASHA whose name tile was tapped, so wrong guesses are charged to that ASHA: 5 wrong codes burn her live codes (she re-issues; other ASHAs are unaffected) and 5 wrong codes per IP per 15 minutes answer 429. Used or expired codes answer 410 and are not charged. Residual risk, **not eliminated**: with 6 digits a guess succeeds with probability about 1 in 200,000 per issued code [E]; an attacker with many IPs can keep burning one named ASHA's codes (a nuisance, the ASHA re-issues each time).
4. `POST /api/records` in secure mode returns `{accepted, rejected}` (no `duplicates` yet). Limits: 150 records per session per 10 minutes (429 `rate_limited`); at most 50 mothers per ASHA; at most 20 cases per mother and 100 per ASHA **in total, counting all her mothers**; the store refuses new rows (`capacity`) once it holds 450 cases or 1,800 rows of any other kind, so `prune()` never has to evict anyone's real rows. A case's level cannot be lowered by a write, including inside one batch (found and fixed after independent review). A child record whose id was first written for another case is refused (`id taken`); re-sending the same id for the same case is accepted. `escalations` and `clips` cannot be written through this route.
5. Roles built: `asha`, `mother`, `admin` (demo controls only). `anm` can log in but reads and writes nothing yet.
6. Session cookie `ss_sess`: HttpOnly, SameSite=Strict, `Secure` only when https is detected (direct TLS, or `TRUST_PROXY=1` with `X-Forwarded-Proto: https`). Local http runs without `Secure` (stated limit, no transport-security claim). Two `ss_sess` cookies in one request are refused. Sessions survive a server restart; a PIN reset ends that user's sessions; revoking a mother's pairing ends her sessions and closes her live stream within 5 seconds (and no event is sent to it after revocation).
7. PIN: 6 digits, scrypt, 5 failures in 15 minutes lock that account for 15 minutes. A locked account answers exactly like a wrong PIN or an unknown id (nobody can learn whether an id exists). An attacker can still lock a known ASHA out; the recovery is `node tools/provision.mjs --reset <id>` (works while the server runs). Per-IP login limit: 20 per 10 minutes.
8. `/api/config` in secure mode lists ASHA names (needed for the pairing name tiles) but no demo mother and no clip ids.
9. Test-only settings: `SS_PAIR_TTL_MS`, `SS_SESSION_MS`.

Residual behaviour found by the second independent review and **accepted, not fixed** (nothing here is claimed secure):
- Pairing guesses are charged per ASHA and per IP: behind a shared mobile network address a mother can be blocked by someone else's 5 wrong codes for up to 15 minutes; an attacker can keep burning one named ASHA's live codes (she re-issues).
- Behind a multi-hop proxy the last `X-Forwarded-For` entry may be the proxy itself, which would make the per-IP limits global. Not verified on the real host.
- A crashed provisioning run can leave a lock file; until it is 10 seconds old, login and enrolment answer a retryable 503 and requests that need the lock wait up to 3 seconds.
- A failed write to `auth.json` returns 500/503 and rolls memory back to what is on disk.

Known and not fixed in Phase 1 (nothing here is claimed secure): pairing codes and mothers' first names and villages are stored in clear in `auth.json` (anyone who can read that file is already inside); first writer wins a case id; the state is single-process JSON files; no independent security review has passed; the `/tmp/suno-data` fallback directory is untested for planted files.

## 12. What Phase 2 built (2026-12-09; product mode = `SS_SECURE=1`, default still OFF) and its limits

Built, tested by `tests/extra/journey.mjs` (92 checks, two Chrome browsers), `tests/extra/store.mjs` (29), `tests/extra/status.mjs` (11) and the two auth suites:
- **Login and pairing screens** (`public/js/pages/secure.js`): an unknown visitor to `/asha` sees a login (ASHA name tile + 6-digit PIN), and to `/` a pairing screen (ASHA name tile + 6-digit code). Neither shows a case. The pairing screen sends `{ashaId, code}`. A later 401 shows the screen again and keeps what is queued on the phone.
- **Mother side** (`flows/mother.js`, `pages/mother.js`): identity, village and month come from her enrolment (`/api/me`), a null month stays null (the careful path); no simulated consent is written (consent was recorded at enrolment and the server refuses a case without it); if she declined speech at enrolment, voice is OFF from the start and tiles/typing carry the journey; a status board lights only what happened (told / reached the server / shown on her ASHA's screen / acknowledged / she says she arrived / her ASHA confirmed the facility); "we are on our way" then "we arrived" are her own reports and never close a case; the spoken line after sending promises nothing (DRAFT text lines, browser voice); GREEN reads "कोई निशान नहीं बताया … (पक्का नहीं)" (DRAFT, clinician review pending).
- **Honest outbox** (`store.js`, `config.js`, `capabilities.js`, `ui.js`): a refused record is kept and shown, `sent` is true only when the server accepted every record, banners say "saved on this phone" / "the server did not accept your report" / "this phone cannot keep your report"; a double tap queues a record once; a 401 keeps everything queued.
- **Family step** (`flows/family.js`): plays the newest recording of the ASHA the phone is paired with (`GET /api/me/asha-clip`, then the clip with the mother's own session); the seeded role-play clip shows its known words, a real recording shows whose voice and when; a generic honest fallback line replaces Rekha-named lines for other ASHAs; "yes, but …" is read back before it counts (`family_conditional`); nobody home (`family_nobody`) and a clip that will not play (`family_step_failed`, never a refusal) are recorded.
- **ASHA side** (`pages/asha.js`, `flows/round.js`): her own id and name (no hard-coded Rekha), demo tools hidden unless admin, "I have seen this case" (`asha_ack`), the app writes `notification_seen` once per case it shows, badges for what the mother and family reported themselves, a list of her mothers with a one-time pairing code, and a **read-back before any closure** ("name, facility: correct?"): anything but a clear yes leaves the case open and writes nothing; the unnamed "other facility" tile is not offered in product mode.
- **Labels**: the exact label "102 — DEMO ONLY — NO CALL IS PLACED" is on every 102 button, in a band under the header, and on the dialler card; a permanent "DEMO · all people are fictional" ribbon; the word "delivered" is banned by the wording test. Judge furniture is hidden in product mode.
- **Server**: `GET /api/me` returns a mother's own first name, village, month, consent choices and her ASHA's name; `GET /api/me/asha-clip`; `POST /api/clips/:id?scope=asha_message` (an ASHA, with her own consent row, no case needed; webm, ogg, mp4 or mp3); `asha_clip_played` is an allowed mother action; `/api/tts` and `/api/stt` answer 403 in secure mode. Tools: `tools/enrol.mjs` (enrol a fictional mother and print a pairing code, as the ASHA, with her PIN) and `tools/add-clip.mjs` (save an ASHA's own message).
- **Spoken lines switched to promise-free text lines** (no MP3): after-send lines, the YELLOW line, the money lines, and in product mode the "Sunita didi" reassurance. The old recorded lines still exist for the open demo's story; **re-rendering them is still pending** (needs the voice tool).

Not done, stated plainly: the enrolment wizard and the in-app recorder (an ASHA enrols and records through the two tools); the ANM page; the service worker and offline start-up (a cold start offline still fails); the real-device airplane-mode test (the offline step in `journey.mjs` is DevTools emulation, not a phone); real speech recognition in the journey test (it uses chips and key presses); the "other facility" typed name; "notifications" as separate rows (status is derived from `notification_seen` and `asha_ack` actions); the +15 min re-alert; withdrawal and deletion; Hindi lines are DRAFT and untested with native speakers; no usability session has happened. The seeded ASHA clip still contains the promise "मैं सुबह ख़ुद आऊँगी" until it is re-recorded.

### 12.1 Corrections after the independent Phase 2 review (found, fixed, and pinned by tests)

- **CRITICAL, fixed:** a phone whose storage was full or blocked **lost a RED case silently** and the screen said it had reached the server (`prefs.get` ignored the in-memory copy, so the flush sent nothing). Now the in-memory copy is used, the case is sent, and a banner says the phone cannot keep it. Pinned by `store.mjs` and by the journey (storage made to throw; the case still reaches the server).
- **Fixed:** one phone, two mothers. The outbox and the saved session are now per paired mother, so a revoked mother's queued case is never sent under the next mother's session (it stays on the phone under her own key, not deleted). "Delete my data" now clears memory as well as storage.
- **Fixed:** a revoked or ended pairing no longer covers the screen. It shows a top bar; the verdict, the 102 button and the family step keep working. The pairing and login screens now carry the plain-text instruction to dial 102 from her own phone.
- **Fixed:** a dispatcher script no longer invents a landmark ("Shiv mandir") or reads a blank month for a product-mode mother; an unknown month is simply not said.
- **Fixed:** after a reload her last report's status board is shown on the home screen (24 hours). Refusal banners no longer name Rekha, count only recent refusals (older ones stay stored), and a refused *detail* is reported as "some details were not accepted", not as the whole report refused.
- **Fixed:** barrier replies that promised contact ("Rekha didi will talk to you") or claimed a vehicle comes are replaced by promise-free text lines; the money line no longer says the government pays her.
- **Test gaps closed:** the status board is now a pure module (`flows/status.js`) with `status.mjs`; the journey checks a second case's board is not polluted by the first, a "not yet" follow-up does not light "confirmed", an unclear answer at the read-back closes nothing, a Sunaina mother is never offered Rekha's clip, and every line a product-mode mother saw during the whole journey contains no demo name, place or promise. Mutation checks: each of storage-ignored, board-ignores-case, any-follow-up-confirms, shared-outbox-key, any-ASHA-clip and unclear-closes makes a test fail.

Residual, stated plainly (not fixed in this phase):
- `G_CLOSE` (frozen `intents.js`) still hears "pahunch gayi nahi" as REACHED; the read-back is the only guard, and a tired ASHA could press yes. A `private` facility closes without a name.
- "102 रात में भी आती है" is still spoken in two recorded lines and one caption (a service-availability claim that is not measured); the seeded role-play clip still says "मैं सुबह ख़ुद आऊँगी"; the recorded F_FIRM/F_DANGER lines are unchanged. Re-rendering needs the voice tool.
- Reload on a *mid-journey* screen (verdict, family, handover) still returns to the home screen (simple mode never resumes); the case is on the server and the home screen now shows its board, but she is not put back into the family step.
- The offline step is DevTools emulation, not a phone. No service worker: a cold start offline fails. No usability session. All Hindi is DRAFT.

### 12.2 Second Phase 2 re-check (same reviewer): one more HIGH found in the critical fix, fixed

- **HIGH, fixed:** my first fix for the full-storage defect was incomplete. After a case was queued while storage still worked, a later failure of storage made the page keep returning the stale stored copy, so the family's answer and refusal records were silently dropped. This page's memory is now the authoritative copy (storage only seeds it after a reload, and a copy is returned). Pinned by `store.mjs`; mutation checked.
- **Fixed:** two tabs on one phone. A mother's case now carries the id of the mother it was composed for, and the server **refuses** (not re-labels) a case whose `motherId` is not the session's. "Delete my data" now needs a second tap within 8 seconds while a report is unsent (and says so). The re-pairing bar is compact at 360x640 (110 px or less).
- **Test gap closed:** the mother's own buttons (we left / we arrived) are checked per case; mutation checked.
- **Residual, not fixed:** a revoked mother's queued report stays on the phone under her own key and is sent only if she is paired again; there is no screen to send or discard it. A header-102 tap in the middle of a spoken family line reaching the dial card within 15 s was not verified. The 12-hour ageing of old refusals is pinned by `store.mjs` only (not in a browser).
