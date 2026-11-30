// Suno Saheli — "Watch the 90-second story": a judge with no mic and no Hindi presses one button and sees the
// whole loop. Every step goes through the REAL pipeline (the same input bus a tap or a "Try saying" chip uses);
// nothing is faked — the case is really written and really appears on Rekha didi's screen.
import { engine } from "./engine.js";
import { ui } from "../ui.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scr = () => document.body.dataset.screen;
const line = () => document.getElementById("line-hi")?.textContent || "";
const speaking = () => document.getElementById("orb")?.dataset.state === "speaking" || document.body.dataset.ashaVoice === "1";

async function until(cond, ms = 45000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (cond()) return true; await sleep(150); }
  return false;
}
/** Wait until Saheli has finished the current line (so the judge hears it), then a short beat. */
async function afterSpeech(beat = 700) { await sleep(300); await until(() => !speaking(), 30000); await sleep(beat); }

let running = false;
export async function runDemo() {
  if (running) return;
  running = true;
  const prevVoice = engine.voiceOff;
  engine.voiceOff = "demo"; // the story never opens the mic
  document.body.dataset.demo = "1";
  try {
    if (scr() !== "home") return;
    ui.toast("कहानी चल रही है — हर क़दम असली है", "Story playing — every step runs the real app");
    // 2 am: she says what is happening (the chip goes through the same pipeline as her speech)
    await sleep(600);
    ui.emit({ kind: "chip", value: "सिर में बहुत तेज़ दर्द है और आँखों के आगे धुंधला दिख रहा है" });
    if (!(await until(() => scr() === "verdict"))) return;
    await afterSpeech(1200);
    // the family decides: "let the family hear"
    ui.emit({ kind: "button", value: "family" });
    if (!(await until(() => scr() === "family"))) return;
    await afterSpeech(400);
    ui.emit({ kind: "tile", value: "saas" });
    // the danger in the Mamta card's words, Rekha didi's own voice, the firm line, then the question
    if (!(await until(() => line().includes("ले जाएँगे") && !!document.querySelector('.c-tile[data-value="yes"]'), 60000))) return;
    await afterSpeech(900);
    // the mother-in-law pushes back, as she would at 2 am
    ui.emit({ kind: "typed", value: "अरे, सुबह दिखा देंगे। रात में कहाँ जाओगी?" });
    await sleep(800);
    await afterSpeech(600);
    if (!(await until(() => line().includes("ले जाएँगे"), 20000))) return;
    await afterSpeech(900);
    ui.emit({ kind: "typed", value: "हाँ, ले जा रहे हैं" });
    if (!(await until(() => scr() === "sent", 30000))) return;
    await afterSpeech(800);
    ui.toast("अब ख़ुद आज़माइए — माइक दबाकर बोलिए", "Now try it yourself — tap the mic and speak");
  } finally {
    engine.voiceOff = prevVoice;
    delete document.body.dataset.demo;
    running = false;
  }
}
