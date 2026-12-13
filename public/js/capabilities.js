// Suno Saheli — one-shot capability detection + bilingual banners (D07 F01–F05).
import { flags } from "./config.js";
const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
/** RB4 kill switches: ?voice=off or ?stt=off (see docs/KILL_SWITCHES.md). */
function switchedOff() { const f = flags(); return f.voice === "off" || f.stt === "off"; }
export const caps = {
  secure: typeof window !== "undefined" && window.isSecureContext,
  stt: typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition) && !switchedOff(),
  synth: typeof window !== "undefined" && "speechSynthesis" in window,
  recorder: typeof window !== "undefined" && "MediaRecorder" in window,
  android: /Android/i.test(ua),
  firefox: /Firefox\//i.test(ua),
  micPerm: "unknown", // granted | denied | prompt | unknown
  hiVoice: false,
  online: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
};

/** Banner texts: Devanagari · English (shown above the orb; the flow always keeps a tap/type path). */
export const BANNERS = {
  insecure: { hi: "माइक के लिए localhost या https चाहिए — तस्वीर दबाइए या लिखिए।", en: "The mic needs localhost or https — tap a picture or type instead." },
  no_stt: { hi: "इस ब्राउज़र में बोलकर नहीं चलेगा — Chrome में खोलिए, या तस्वीर दबाइए।", en: "Voice input isn't supported here — open in Chrome, or tap a picture." },
  get mic_denied() { return micDeniedText(); },   // DRAFT; device-aware (B1)
  offline: { hi: "इंटरनेट नहीं है — मैं सुन नहीं पा रही। बटन दबाइए।", en: "No internet, so I can't hear you — please use the buttons." },
  outbox_pending: { hi: "आपकी बात फ़ोन में सुरक्षित है। नेटवर्क आते ही जाएगी। तब तक 102 (डेमो: असली कॉल नहीं)।", en: "Saved on this phone. It will be sent when the network returns. (102 here is a demo: no call is placed.)" },
  outbox_rejected: { hi: "भेजने में दिक्कत है — कुछ बात सर्वर ने नहीं ली। अपनी आशा दीदी को बताइए।", en: "There was a problem: the server did not accept something you sent. Tell your ASHA." },
  storage_failed: { hi: "फ़ोन में सुरक्षित नहीं रख पा रहे। नेटवर्क आने तक यह पन्ना बंद मत कीजिए।", en: "This phone cannot keep your report. Do not close this page until the network returns." },
  // DRAFT (no native speaker has read this line): shown when a presenter switches speaking off with ?voice=off or ?stt=off
  voice_off: { hi: "इस बार बोलना बंद है — तस्वीर दबाइए या लिखिए।", en: "Speaking is switched off for this session — tap a picture or type.", },
  no_voice: { hi: "इस कंप्यूटर में हिंदी आवाज़ नहीं है — हर बात यहाँ लिखी दिखेगी।", en: "No Hindi voice on this computer — every line is shown as text." },
};

/** B1: the one truthful sentence about voice on THIS device (replaces a fixed "Chrome or Edge" claim). DRAFT wording. */
export function voiceLine() {
  if (switchedOff()) return "Speaking is switched off for this session: tap a picture or type.";
  if (!caps.secure) return caps.android || coarsePointer() ? "This address cannot use the mic. Tap the mic key on your keyboard and speak, or tap the pictures." : "This address cannot use the mic (it needs localhost or https). Tap a picture or type.";
  if (!caps.stt) return caps.android || coarsePointer() ? "This browser cannot listen. Tap the mic key on your keyboard and speak, or tap the pictures." : "This browser cannot listen. Tap a picture or type; Chrome or Edge can listen.";
  return "Your browser can listen: speak Hindi, Hinglish or English, or tap.";
}
function coarsePointer() { try { return typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches; } catch { return false; } }
/** B1: the mic-blocked banner with no icon hunting: on a phone the way to allow is different from a laptop. DRAFT. */
export function micDeniedText() {
  if (caps.android || coarsePointer()) return { hi: "माइक बंद है — ब्राउज़र के मेन्यू में Site settings > Microphone में अनुमति दीजिए, या तस्वीर दबाइए।", en: "The mic is blocked. In the browser menu open Site settings, then Microphone, and allow it. Or tap a picture." };
  return { hi: "माइक बंद है — ब्राउज़र की सेटिंग में माइक को अनुमति दीजिए, या तस्वीर दबाइए।", en: "The mic is blocked. Allow the microphone for this site in the browser's site settings, or tap a picture." };
}

/** Detect async capabilities (mic permission, Hindi voice). Never throws. */
export async function detect() {
  try {
    const p = await navigator.permissions?.query({ name: "microphone" });
    if (p) { caps.micPerm = p.state; p.onchange = () => { caps.micPerm = p.state; }; }
  } catch { /* not supported (Firefox) */ }
  caps.hiVoice = await new Promise((resolve) => {
    if (!caps.synth) return resolve(false);
    const check = () => speechSynthesis.getVoices().some((v) => /^hi(-|_|$)/i.test(v.lang));
    if (check()) return resolve(true);
    const t = setTimeout(() => resolve(check()), 1200);
    speechSynthesis.addEventListener?.("voiceschanged", () => { clearTimeout(t); resolve(check()); }, { once: true });
  });
  return caps;
}

/** Which banners apply now (most important first). */
export function activeBanners() {
  const out = [];
  if (switchedOff()) out.push("voice_off");
  else if (!caps.secure) out.push("insecure");
  else if (!caps.stt) out.push("no_stt");
  else if (caps.micPerm === "denied") out.push("mic_denied");
  if (!caps.online) out.push("offline");
  if (caps.synth && !caps.hiVoice) out.push("no_voice");
  return out;
}
