// Suno Saheli — V8 S2 "Sound check" card on the mother window (reached from the gear). Plays one short line, says honestly HOW it was spoken
// (recorded voice / this phone's Hindi voice / text only), reads the mic level, and reminds about earphones. Nothing is stored or sent. DRAFT wording.
// Playbook 2.3.3 "test the exact hardware setup" (PB line 156).
import { engine } from "./engine.js";
import { unlock, context } from "../voice/audio.js";
import { ensureMic, micLive, micLevel } from "../voice/stt.js";
import { hasHindiVoice } from "../voice/tts.js";
import { outputMode, levelWord, LEVEL_TEXT, NO_METER, HEADSET_HINT } from "../voice/soundmode.js";
import { T as VT } from "../shared/voicerepair.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (id, t) => { const e = $(id); if (!e) return; e.replaceChildren(); const hi = document.createElement("b"); hi.textContent = t.hi; const en = document.createElement("span"); en.textContent = t.en; e.append(hi, en); e.hidden = false; };

export function openSoundCheck() {
  const card = $("soundcheck"); if (!card) return;
  card.hidden = false; card.dataset.open = "1";
  put("sc-hint", HEADSET_HINT);
  $("sc-play")?.focus();
}
export function closeSoundCheck() { const c = $("soundcheck"); if (c) { c.hidden = true; delete c.dataset.open; } }

/** Play the short line and report how it was spoken. Returns the outputMode key. */
export async function playShort() {
  unlock();
  const r = await engine.say("M_HOME_PROMPT");
  const m = outputMode({ tier: r.tier, hindiVoice: hasHindiVoice() });
  const box = $("sc-mode"); if (box) box.dataset.mode = m.key;
  put("sc-mode", m);
  return m.key;
}

/** Listen for ~2.5 s and say how loud she is. Returns the level word (or "no_meter" / "denied"). */
export async function checkMic({ ms = 2500, sample = micLevel, live = micLive } = {}) {
  unlock();
  const mic = await ensureMic(context());
  if (mic === "denied" || mic === "unsupported") {
    const t = mic === "denied" ? { hi: "माइक्रोफ़ोन की इजाज़त नहीं मिली। तस्वीरें दबाकर काम चलाइए, या ब्राउज़र में माइक चालू कीजिए।", en: "Microphone permission was refused. Use the pictures, or switch the mic on in the browser." } : { hi: "यह ब्राउज़र आवाज़ नहीं सुन सकता। तस्वीरें दबाइए या लिखिए।", en: "This browser cannot listen. Tap the pictures or type." };
    put("sc-mic", t); $("sc-mic").dataset.state = mic; return mic;
  }
  if (!live()) { put("sc-mic", NO_METER); $("sc-mic").dataset.state = "no_meter"; return "no_meter"; }
  put("sc-mic", { hi: "अब 'नमस्ते' बोलिए…", en: "Now say 'namaste'…" });
  let peak = 0;
  const n = Math.max(6, Math.round(ms / 50));
  for (let i = 0; i < n; i++) { peak = Math.max(peak, sample()); await sleep(ms / n); }
  const w = levelWord(peak, VT && { SILENT: VT.SILENT, QUIET: VT.QUIET, LOUD: VT.LOUD });
  put("sc-mic", LEVEL_TEXT[w]); $("sc-mic").dataset.state = w;
  return w;
}

export function wireSoundCheck() {
  $("btn-soundcheck")?.addEventListener("click", () => { $("menu").hidden = true; $("btn-menu")?.setAttribute("aria-expanded", "false"); openSoundCheck(); });
  $("sc-play")?.addEventListener("click", () => { playShort(); });
  $("sc-mic-btn")?.addEventListener("click", () => { checkMic(); });
  $("sc-close")?.addEventListener("click", closeSoundCheck);
}
