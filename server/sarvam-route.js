// HF4 third-party speech rung, SERVER side (lane V2, 2026-12-12). POST /api/voice/stt. OFF unless the operator switches it on.
// Contract (server.js): sttRoute({ req, res, sess, auth, ip, readBody, err, sendJson, sarvam, killed, secure }) -> Promise<true>  (always answers)
//   - 404 unless SS_THIRD_PARTY_VOICE=1 AND SARVAM_API_KEY is set AND not killed (SS_KILL=stt). Nothing else is revealed.
//   - secure mode: a MOTHER session whose consent.speech_processing is true (a mentor sandbox mother has a fictional consent). Else 401 / 403.
//   - legacy mode (secure:false, sess:null): same rules minus the session.
//   - forwards the raw audio (max 2 MB) to sarvam.stt (its per-IP and daily caps apply). It NEVER logs, stores or echoes the audio or the transcript,
//     and never returns the key. Any upstream failure is a clean 502 {error:"voice_unavailable"}: the browser then falls back to its own speech or the tiles.
// This route is separate from /api/stt and /api/tts, which stay 403 in secure mode (pinned test AC-58e): no billed key is reachable without the consent check.
// Hindi (hi-IN) and code-mixed Hindi-English only. Sarvam does not list Bhojpuri or Magahi (research R2-018): we never claim dialect recognition.

const MAX_AUDIO = 2 * 1024 * 1024;

export async function sttRoute({ req, res, sess, auth, ip, readBody, err, sendJson, sarvam, killed, secure }) {
  // 1. switched off or no key: the route does not exist (defence in depth: server.js already computed `killed` from the same variable)
  if (killed || process.env.SS_THIRD_PARTY_VOICE !== "1" || !process.env.SARVAM_API_KEY) { err(res, 404, "not_found", "Not found."); return true; }

  // 2. who may send audio to a third party: a mother who agreed to speech processing
  if (secure) {
    if (!sess) { err(res, 401, "unauthenticated", "Please log in."); return true; }
    const mother = sess.role === "mother" && sess.motherId && auth ? auth.mother(sess.motherId) : null;
    if (!mother || mother.consent?.speech_processing !== true) {
      err(res, 403, "speech_not_allowed", "Voice for this mother is not switched on. Please use the picture buttons.");
      return true;
    }
  }

  // 3. read the audio (cap 2 MB). Nothing below logs or keeps it.
  let body;
  try { body = await readBody(req, MAX_AUDIO); }
  catch (e) {
    if (e && e.code === 413) err(res, 413, "too_large", "That recording is too long.");
    else err(res, 400, "bad_request", "Could not read the recording.");
    return true;
  }
  const mime = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
  if (!body.length) { err(res, 400, "empty", "No audio received."); return true; }
  if (!mime.startsWith("audio/")) { err(res, 415, "unsupported_type", "Audio only."); return true; }

  // 4. forward through the existing proxy (key check, per-IP and daily caps, 15 s timeout live there). Its reply is captured, then re-sent in a
  //    fixed shape, so an upstream error text, header or URL can never reach the browser.
  const cap = { status: 200, text: "" };
  const shim = { writeHead(code) { cap.status = code; }, end(t) { cap.text = String(t || ""); } };
  try { await sarvam.stt(req, shim, body, ip); } catch { cap.status = 502; cap.text = ""; }
  let data = {};
  try { data = JSON.parse(cap.text || "{}"); } catch { /* not json: treated as a failure below */ }
  if (cap.status === 429) { err(res, 429, "quota", "Voice quota reached. Please use the picture buttons.", true); return true; }
  if (cap.status !== 200 || typeof data.transcript !== "string") { err(res, 502, "voice_unavailable", "Voice is not available right now. Please use the picture buttons.", true); return true; }
  sendJson(res, 200, { transcript: data.transcript.slice(0, 500), engine: "sarvam" });
  return true;
}
