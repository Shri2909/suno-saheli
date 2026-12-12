// Suno Saheli — OPTIONAL Sarvam AI proxy (better Hindi / Magahi speech).
// The app never needs this. With no SARVAM_API_KEY it answers 503 "key not set"
// and the browser keeps using its own speech engine.

const STT_URL = process.env.SARVAM_STT_URL || "https://api.sarvam.ai/speech-to-text";   // env override is for the mock server in tests
const TTS_URL = process.env.SARVAM_TTS_URL || "https://api.sarvam.ai/text-to-speech";

const bucket = new Map(); // ip -> { tokens, ts }
let dayKey = "", dayCount = 0;

export const keyStatus = () => (process.env.SARVAM_API_KEY ? "set" : "not set");

function json(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function requireKey(res) {
  if (process.env.SARVAM_API_KEY) return true;
  json(res, 503, { error: "key not set", code: "SARVAM_KEY_MISSING", hint: "Sarvam key not set - using browser speech" });
  return false;
}

// 20 calls per 10 minutes per IP, plus a global daily cap (protects billing on a public link).
function allow(ip, res) {
  const now = Date.now();
  const b = bucket.get(ip) || { tokens: 20, ts: now };
  b.tokens = Math.min(20, b.tokens + ((now - b.ts) / 600000) * 20);
  b.ts = now;
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dayKey) { dayKey = today; dayCount = 0; }
  const cap = Number(process.env.SARVAM_DAILY_CAP || 300);
  if (b.tokens < 1 || dayCount >= cap) {
    bucket.set(ip, b);
    json(res, 429, { error: "voice quota reached - using browser speech" });
    return false;
  }
  b.tokens -= 1;
  dayCount += 1;
  bucket.set(ip, b);
  return true;
}

/** POST /api/stt — body: raw audio (webm/ogg/mp4). Returns { transcript, engine }. */
export async function stt(req, res, body, ip) {
  if (!requireKey(res) || !allow(ip, res)) return;
  try {
    const mime = (req.headers["content-type"] || "audio/webm").split(";")[0];
    const form = new FormData();
    form.append("file", new Blob([body], { type: mime }), "speech." + (mime.split("/")[1] || "webm"));
    form.append("model", process.env.SARVAM_STT_MODEL || "saarika:v2.5");
    form.append("language_code", "hi-IN");
    const r = await fetch(STT_URL, {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY },
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json(res, 502, { error: "sarvam stt failed", status: r.status });
    json(res, 200, { transcript: data.transcript || "", engine: "sarvam" });
  } catch (e) {
    json(res, 502, { error: "sarvam unreachable - using browser speech", detail: String(e.message || e) });
  }
}

/** POST /api/tts — body: { text }. Returns { audioBase64, mime }. */
export async function tts(req, res, body, ip) {
  if (!requireKey(res) || !allow(ip, res)) return;
  try {
    const { text } = JSON.parse(body.toString("utf8") || "{}");
    if (!text || typeof text !== "string") return json(res, 400, { error: "text required" });
    const r = await fetch(TTS_URL, {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, 500),
        target_language_code: "hi-IN",
        speaker: process.env.SARVAM_TTS_SPEAKER || "anushka",
        model: process.env.SARVAM_TTS_MODEL || "bulbul:v2",
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.audios?.[0]) return json(res, 502, { error: "sarvam tts failed", status: r.status });
    json(res, 200, { audioBase64: data.audios[0], mime: "audio/wav" });
  } catch (e) {
    json(res, 502, { error: "sarvam unreachable - using browser voice", detail: String(e.message || e) });
  }
}
