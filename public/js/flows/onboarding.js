// Suno Saheli — P2 spoken onboarding + V3 noise-floor calibration. First run of a new mother's phone, in her ASHA's presence.
// Steps (each has a spoken line AND the same words on screen, answers by voice or by picture; "छोड़िए / Skip" is always there; a reload resumes):
//   greet (her ASHA's recorded greeting REC2, labelled role-play, then Saheli) -> sound check (+ calibration) -> language -> consent explained (SIMULATED in a sandbox) -> how-to -> practice "haan" -> done.
// Honest limits: nothing here writes a record to the server (consent was recorded at enrolment; in the demo sandbox it is SIMULATED and labelled so);
// the calibration stores one number and a date on THIS phone (never audio); with no mic meter (Android holds the stream) nothing is measured and nothing is claimed.
// Every spoken line is DRAFT (not reviewed by a native speaker, not legally reviewed). Playbook 2.3.2: "If approvals aren't given, it should tell you what to do." (each failure names the next step).
import { engine, NOISE_KEY } from "./engine.js";
import { micLevel, micLive, ensureMic } from "../voice/stt.js";
import { context, unlock } from "../voice/audio.js";
import { playHuman } from "../voice/human.js";
import { caps } from "../capabilities.js";
import { prefs } from "../config.js";
import { ui } from "../ui.js";
import { T as VT } from "../shared/voicerepair.js";

export const ONB_KEY = "suno.onboard.v1";
const YN = [
  { value: "yes", intent: "YES", hi: "हाँ", en: "Yes", icon: "✅", key: "1", tone: "go" },
  { value: "no", intent: "NO", hi: "नहीं", en: "No", icon: "❌", key: "2" },
];
const LANG_TILES = [
  { value: "hi", intent: "LANG_HI", hi: "हिंदी", en: "Hindi", icon: "🗣️", key: "1" },
  { value: "en", intent: "LANG_EN", hi: "अंग्रेज़ी", en: "English", icon: "🗣️", key: "2" },
];
export const STEPS = ["greet", "sound", "language", "consent", "howto", "practice", "done"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const keyFor = (cfg) => (cfg?.me?.motherId ? `${ONB_KEY}.${cfg.me.motherId}` : ONB_KEY);
export const loadState = (cfg) => prefs.get(keyFor(cfg), null) || { step: 0, done: false, skipped: false };
const saveState = (cfg, st) => prefs.set(keyFor(cfg), st);

/** Does onboarding run now? Only when something asked for it: ?onboard=1 (the /demo page and the pairing page can add it to the mother's address), cfg.onboard, or a half-finished run to resume.
 *  It is NOT started by cfg.justPaired on its own: every existing paired-phone test lands on the home screen right after pairing and must keep doing so. To make it automatic after pairing, add `cfg?.justPaired ||` here
 *  (and move those tests to the onboarded start). A finished or skipped run never repeats. */
export function shouldRun(cfg) {
  const st = loadState(cfg);
  if (st.done || st.skipped) return false;
  return !!(cfg?.onboard || st.step > 0 || /[?&]onboard=1\b/.test(globalThis.location?.search || ""));
}

/**
 * V3: measure this room's noise floor ONCE (about 1.2 s of quiet, then a 3 s "namaste"), keep it on this phone.
 * Injectable for tests: { sample, live, ms }. Returns {measured:false} when the phone gives no meter. Never stores audio.
 */
export async function calibrate({ sample = micLevel, live = micLive, ms = 1200, voiceMs = 3000, say = true } = {}) {
  if (!live()) return { measured: false, reason: "no_meter" };
  const n = Math.max(6, Math.round(ms / 50));
  let sum = 0, peak = 0;
  for (let i = 0; i < n; i++) { const l = sample(); sum += l; if (l > peak) peak = l; await sleep(ms / n); }
  const floor = Math.round((sum / n) * 100) / 100;
  if (say) await engine.say("V_CALIB_ASK");
  let voice = 0;
  const m = Math.max(6, Math.round(voiceMs / 50));
  for (let i = 0; i < m; i++) { voice = Math.max(voice, sample()); await sleep(voiceMs / m); }
  const rec = { floor, ambientPeak: Math.round(peak * 100) / 100, voice: Math.round(voice * 100) / 100, at: Date.now() };
  prefs.set(NOISE_KEY, rec);
  const noisy = floor >= VT.NOISY_FLOOR;
  if (say) await engine.say(noisy ? "V_CALIB_QUIET" : "V_CALIB_OK");
  return { measured: true, noisy, ...rec };
}

/** A line that can be cut short by the Skip button. true = skipped. */
async function sayOrSkip(id, slots = {}) {
  const w = ui.input(["button"]);
  const spoken = engine.say(id, slots).then(() => null);
  const ev = await Promise.race([w.promise.then((e) => (e.kind === "cancelled" ? new Promise(() => {}) : e)), spoken]);
  if (ev) { engine.stop(); return ev.value === "skip"; }
  w.cancel(); return false;
}

const WORDS_HI = ["hindi", "hindee", "हिंदी", "हिन्दी"], WORDS_EN = ["english", "angrezi", "angrej", "अंग्रेज़ी", "अंग्रेजी", "इंग्लिश"];
const lang = (text) => { const t = String(text || "").toLowerCase(); const hi = WORDS_HI.some((w) => t.includes(w)), en = WORDS_EN.some((w) => t.includes(w)); return hi === en ? null : hi ? "hi" : "en"; };

/**
 * Run (or resume) the onboarding. Returns "done" | "skipped". Writes nothing to the server.
 * Test hooks: opts.calibrate (replace the measuring), opts.fast (no waits).
 */
export async function runOnboarding(cfg, opts = {}) {
  const st = loadState(cfg);
  const sandbox = !!cfg?.me?.sandbox || cfg?.mode !== "secure";   // not a real enrolment: the consent step is labelled SIMULATED
  const commit = (patch) => { Object.assign(st, patch); saveState(cfg, st); };
  ui.screen("onboard");
  ui.level(null); ui.mila([]); ui.chips([]); ui.transcript(""); ui.progress(null);
  ui.speaker("saheli");
  const skipBtn = () => ui.actions([{ id: "skip", hi: "छोड़िए", en: "Skip this", tone: "ghost" }]);
  skipBtn();
  const skip = () => { commit({ skipped: true }); ui.tiles([]); ui.actions([]); return "skipped"; };
  const isSkip = (a) => a?.intent === "BUTTON" && a?.slot === "skip";
  const askYN = async (id, extra = {}) => engine.ask(id, "G_YN", { tiles: YN, showTilesAtStart: true, allowStop: false, timeoutMs: 8000, reask: [], ...extra });
  const total = STEPS.length - 1;
  const strip = (i) => ui.caption(`**Welcome ${i + 1} of ${total}** · स्वागत ${i + 1}/${total}${sandbox ? " · demo: SIMULATED consent" : ""}`);
  const stepDone = (i) => commit({ step: i + 1 });

  for (let i = st.step || 0; i < STEPS.length; i++) {
    const name = STEPS[i];
    strip(Math.min(i, total - 1)); ui.tiles([]); skipBtn();
    if (name === "greet") {
      ui.line({ hi: "आपकी आशा दीदी का संदेश (अभिनय की रिकॉर्डिंग)", ro: "", en: "Your ASHA's greeting (a role-play recording)" });
      const h = await Promise.race([playHuman("REC2"), new Promise((r) => setTimeout(() => r({ ok: false, timeout: true }), 25000))]);
      if (!h?.ok) { /* no recording: Saheli says it herself */ }
      if (await sayOrSkip("O_HELLO")) return skip();
      stepDone(i);
    } else if (name === "sound") {
      if (engine.voiceOn() && caps.micPerm !== "granted") {
        if (await sayOrSkip("X_MIC_ASK")) return skip();
        const mic = await ensureMic(context());
        caps.micPerm = mic === "granted" ? "granted" : caps.micPerm;
        if (mic === "denied" || mic === "unsupported") engine.disableVoice(mic === "denied" ? "mic_denied" : "unsupported");
      }
      if (engine.voiceOn()) { const c = await (opts.calibrate ? opts.calibrate() : calibrate({ ms: opts.fast ? 300 : 1200, voiceMs: opts.fast ? 300 : 3000 })); commit({ calibrated: !!c.measured, noisy: !!c.noisy }); }
      const a = await askYN("O_SOUND_ASK");
      if (isSkip(a)) return skip();
      if (a.intent === "NO") { if (await sayOrSkip("O_SOUND_FIX")) return skip(); commit({ soundOk: false }); } else commit({ soundOk: a.intent === "YES" });
      stepDone(i);
    } else if (name === "language") {
      let choice = null;
      for (let t = 0; t < 2 && !choice; t++) {
        ui.newQuestion(); ui.tiles(LANG_TILES);
        const w = ui.input(["tile", "key", "button", "typed", "chip"]);
        const spoken = engine.say("O_LANG_ASK").then(() => null);
        const first = await Promise.race([w.promise, spoken]);
        let r;
        if (first) { engine.stop(); r = first; } else { r = await engine.turn({ kinds: ["tile", "key", "button", "typed", "chip"], timeoutMs: 7000 }); w.cancel(); }
        if (r.kind === "button" || r.via === "button") { if ((r.value) === "skip") return skip(); }
        const v = r.kind === "tile" || r.via === "tile" ? r.value : r.kind === "key" || r.via === "key" ? ({ 1: "hi", 2: "en" })[r.value] : lang(r.text);
        if (v === "hi" || v === "en") choice = v;
      }
      choice = choice || "hi";   // nothing clear: Hindi, said honestly below; the pictures always work
      ui.sttLang = choice === "en" ? "en-IN" : "hi-IN"; ui.savePrefs();
      commit({ lang: choice });
      if (await sayOrSkip("O_LANG_NOTE")) return skip();
      stepDone(i);
    } else if (name === "consent") {
      ui.tiles([]);
      ui.meta(sandbox ? "सहमति: डेमो (नकली) · consent: SIMULATED in this demo" : "सहमति: आपकी आशा दीदी के साथ दर्ज · consent was recorded at enrolment");
      if (await sayOrSkip("O_CONSENT_EXPLAIN")) return skip();
      const a = await askYN("O_CONSENT_ASK");
      if (isSkip(a)) return skip();
      // local note only: a "no" is respected by saying so; the case-sharing consent itself lives with the enrolment (the server refuses a case without it)
      commit({ consent: a.intent === "YES" ? "yes" : a.intent === "NO" ? "no" : "unclear", consentSimulated: sandbox });
      ui.meta("");
      stepDone(i);
    } else if (name === "howto") {
      ui.orb("idle");
      if (await sayOrSkip("O_HOWTO")) return skip();
      stepDone(i);
    } else if (name === "practice") {
      const a = await askYN("O_PRACTICE");
      if (isSkip(a)) return skip();
      const viaVoice = a.via === "speech" && a.intent === "YES";
      commit({ practice: viaVoice ? "voice" : "tap" });
      if (await sayOrSkip(viaVoice ? "O_PRACTICE_OK" : "O_PRACTICE_TAP")) return skip();
      stepDone(i);
    } else if (name === "done") {
      ui.actions([]);
      await engine.say("O_DONE");
      commit({ done: true, step: STEPS.length });
    }
  }
  ui.caption(null); ui.tiles([]); ui.actions([]); ui.meta("");
  return "done";
}
