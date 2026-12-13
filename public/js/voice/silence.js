// Suno Saheli — V8 S2: when a spoken line falls all the way to text (no recording AND no Hindi voice on this phone) the silence is explained on screen, never left as dead air.
// DRAFT wording. The note hides again as soon as a line is spoken.
import { audioExists, hasHindiVoice } from "./tts.js";
import { silentWarning, SILENT_NOTE } from "./soundmode.js";

export async function noteSilence(r, id) {
  const box = globalThis.document?.getElementById("silent-note");
  if (!box || !r) return;
  if (r.tier === "mp3" || r.tier === "synth" || r.tier === "sarvam") { box.hidden = true; return; }
  if (r.tier !== "text") return;   // "locked" (no tap yet) and "cancelled" are not silence we should explain
  const mp3 = id ? await audioExists(`/audio/${id}.mp3`) : false;
  if (silentWarning({ tier: r.tier, hindiVoice: hasHindiVoice(), mp3 })) {
    box.replaceChildren();
    const hi = document.createElement("b"); hi.textContent = SILENT_NOTE.hi;
    const en = document.createElement("span"); en.textContent = SILENT_NOTE.en;
    box.append(hi, en); box.hidden = false;
  }
}
