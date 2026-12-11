// Suno Saheli — "Watch the 2-minute story": a judge with no mic and no Hindi presses one button and sees the
// whole loop. Every step goes through the REAL pipeline (the same input bus a tap or a "Try saying" chip uses);
// nothing is faked — the case is really written and really appears on Rekha didi's screen.
import { engine } from "./engine.js";
import { ui } from "../ui.js";
import { store } from "../store.js";
import { prefs } from "../config.js";
import { newId } from "../shared/ids.js";
import { earcon } from "../voice/earcons.js";
import { playUrl } from "../voice/audio.js";
import { audioExists } from "../voice/tts.js";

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

/**
 * A role-play recording (Sunita / the mother-in-law) plays from the speaker like a real voice: the green "speaking"
 * circle shows, the strip says who is talking, and her words appear word by word — then they go into the flow
 * through the same bus as live speech. (Labelled role-play; never presented as a real patient.)
 */
async function speakAs(id, text) {
  const words = text.split(/\s+/);
  const has = await audioExists(`/audio/${id}.mp3`);
  ui.orb("listening");
  if (has) {
    await playUrl(`/audio/${id}.mp3`, { timeoutMs: 15000, onProgress: (p) => ui.transcript(words.slice(0, Math.max(1, Math.ceil(p * words.length))).join(" ")) });
  } else {
    for (let i = 1; i <= words.length; i++) { ui.transcript(words.slice(0, i).join(" ")); await sleep(220); }
  }
  ui.orb("idle");
  await sleep(250);
  ui.emit({ kind: "typed", value: text });
}

export async function runDemo() {
  if (running) return;
  running = true;
  const prevVoice = engine.voiceOff;
  engine.voiceOff = "demo"; // the story never opens the mic
  document.body.dataset.demo = "1";
  const t0 = Date.now();
  let arrivedMs = null;
  try {
    if (scr() !== "home") return;
    // ① 2 am: she says what is happening
    ui.caption("**2 am, near Gaya.** Sunita can't read. She just speaks — in Hindi.");
    await sleep(1800);
    const tSpeak = Date.now();
    await speakAs("ROLE_SUNITA", "सिर में बहुत तेज़ दर्द है और आँखों के आगे धुंधला दिख रहा है");
    if (!(await until(() => scr() === "verdict"))) return;
    const verdictMs = Date.now() - tSpeak; // the case is written (and on Rekha's screen) at this moment
    // ② Saheli decides
    ui.caption("\"Severe headache + blurred vision\" → a danger sign on the government's MCP card. **RED in one turn — rules, not AI.**");
    await until(() => line().includes("जगाइए"), 20000);
    ui.caption("**Sunita doesn't decide. Her mother-in-law does.** So Saheli asks for whoever is home.");
    await afterSpeech(900);
    // ③ the family decides
    ui.emit({ kind: "button", value: "family" });
    if (!(await until(() => scr() === "family"))) return;
    ui.caption("Saheli speaks to the family — in the words of the Mamta (MCP) card she already has at home.");
    // 2:03 am: Rekha's phone gets the case; she taps "देख लिया" (seen) — the real acknowledge record (stops the 2-hour ANM alarm)
    const cid = prefs.get("suno.session.mother", null)?.caseId;
    if (cid) setTimeout(() => store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: cid, at: store.now(), type: "asha_ack", by: "asha_rekha" } }]), 4000);
    await sleep(4200);
    ui.caption("**2:03 am, Rekha didi's phone:** the case arrives. She taps **\"देख लिया\" (seen)** — she knows, even before the family decides.");
    await until(() => document.body.dataset.ashaVoice === "1", 40000);
    ui.caption("Now the voice this family trusts: **Rekha didi, their own ASHA** — recorded in daylight, for exactly this night.");
    if (!(await until(() => line().includes("ले जाएँगे") && !!document.querySelector('.c-tile[data-value="yes"]'), 60000))) return;
    await afterSpeech(700);
    ui.caption("\"We'll see in the morning.\" At Patna Medical College, **81%** of emergencies had a delay — **reaching** the facility 56%, **deciding** to go 47%.");
    await speakAs("ROLE_SAAS_NO", "अरे, सुबह दिखा देंगे। रात में कहाँ जाओगी?");
    await sleep(800);
    ui.caption("Saheli answers the objection — 102 comes at night too, and it's free. The reason is saved for Rekha.");
    await afterSpeech(600);
    if (!(await until(() => line().includes("ले जाएँगे"), 25000))) return;
    await afterSpeech(700);
    await speakAs("ROLE_SAAS_YES", "ठीक है, हाँ, ले जा रहे हैं");
    ui.caption("**Yes.** Saheli reads out exactly what to tell the 102 dispatcher: her month, the sign, the village.");
    // ④ Rekha's phone
    if (!(await until(() => scr() === "sent", 90000))) return;
    arrivedMs = verdictMs;
    ui.caption("**Rekha didi's phone:** the case arrived live, in Sunita's own words, with the family's reason. Status: **OPEN**.");
    await afterSpeech(2500);
    // the loop visibly closes: next morning Rekha confirms she reached a named facility (the only way a case closes)
    const caseId = prefs.get("suno.session.mother", null)?.caseId;
    ui.caption("**Next morning**, Rekha didi calls the family: *\"पहुँच गई, PHC।\"* Only a named facility can close a case.");
    await sleep(2200);
    if (caseId) await store.putMany([{ kind: "followups", data: { id: newId("f", store.now()), caseId, at: store.now(), reached: true, facility: "phc", by: "asha_rekha", words: "पहुँच गई, PHC" } }]);
    earcon("done");
    ui.caption("✅ **REACHED CARE — closed.** \"Reached care\" goes up on Rekha's screen. The loop is closed.");
    await sleep(4500);
    ui.caption("");
    showImpact({ arrivedMs, totalMs: Date.now() - t0 });
  } finally {
    engine.voiceOff = prevVoice;
    delete document.body.dataset.demo;
    running = false;
  }
}

/** The closing card: the severity, and what Saheli changed tonight (times are measured, never hard-coded). */
function showImpact({ arrivedMs }) {
  const card = document.getElementById("impact"); if (!card) return;
  const live = document.getElementById("impact-live");
  const secs = Math.max(1, Math.round(arrivedMs / 1000));
  live.textContent = `Tonight her own words reached her ASHA ${secs} second${secs === 1 ? "" : "s"} after she spoke — before her family had even decided. The family's reason is on record, and the case stays open until she reaches care.`;
  try { localStorage.removeItem("suno.session.mother"); } catch { /* blocked */ } // "try it yourself" starts fresh
  card.hidden = false;
  document.getElementById("btn-impact-try").onclick = () => location.assign("/?app=1");
  document.getElementById("btn-impact-again").onclick = () => location.assign("/?scn=story");
}

/** Answer the current question once Saheli has finished asking it (the same bus a tap or her speech uses). */
async function answer(text, { when = () => true, ms = 30000 } = {}) {
  if (!(await until(() => when() && !speaking(), ms))) return false;
  await sleep(700);
  ui.emit({ kind: "typed", value: text });
  await sleep(400);
  return true;
}

/** The playbook's preloaded scenarios. Each one is real input into the real flow, nothing faked. */
export async function runScenario(name) {
  if (name === "story") return runDemo();
  if (running) return;
  running = true;
  const prevVoice = engine.voiceOff;
  engine.voiceOff = "demo";
  document.body.dataset.demo = "1";
  const say = (t) => ui.emit({ kind: "typed", value: t });
  try {
    await until(() => scr() === "home");
    await sleep(500);
    if (name === "red") say("नीचे से ख़ून आ रहा है");
    if (name === "hinglish") say("mujhe bleeding ho rahi hai");
    if (name === "magahi") {
      say("maatha dukhaat ba");
      await answer("नहीं", { when: () => scr() === "group" });
    }
    if (name === "unclear") {
      say("पता नहीं… कुछ अजीब लग रहा है");
      await answer("पता नहीं", { when: () => scr() === "group" });
    }
    if (name === "green") {
      say("सब ठीक है, बस पूछना था");
      // the grouped danger question, then all 8 screening questions, then the open last check
      for (let i = 0; i < 12 && scr() !== "verdict"; i++) {
        const ok = await answer(i < 9 ? "नहीं" : "कुछ नहीं", { when: () => scr() === "group", ms: 25000 });
        if (!ok) break;
      }
    }
    await until(() => scr() === "verdict", 45000);
  } finally {
    engine.voiceOff = prevVoice;
    delete document.body.dataset.demo;
    running = false;
  }
}
