// Suno Saheli — M6 "Do Awaazein" (Two Voices) family step (D09 §3.2, APPROVED_IDEA §4).
// Speaks to the person who decides, in a voice they trust (Rekha didi's own recording), then asks yes/no.
// SAFETY: no STOP in this step — "ruko" is an objection, never a mute (G_FAM cannot return STOP).
import { engine } from "./engine.js";
import { playUrl } from "../voice/audio.js";
import { audioExists } from "../voice/tts.js";
import { earcon } from "../voice/earcons.js";
import { store } from "../store.js";
import { newId } from "../shared/ids.js";
import { ui } from "../ui.js";
import { C } from "../config.js";
import { prompt, fill } from "../voice/prompts.js";
import { playHuman, humanClip } from "../voice/human.js";

const ADDR = { WHO_SAAS: "F_ADDR_SAAS", WHO_PATI: "F_ADDR_PATI", WHO_SASUR: "F_ADDR_SASUR" };
// UX2: the recorded F_OBJ_MORNING / F_OBJ_VEHICLE promise 102 at night and a vehicle at the door; the product path plays the _SAFE lines (DRAFT) instead
const OBJ_REPLY = { OBJ_MORNING: "F_OBJ_MORNING_SAFE", OBJ_MONEY: "F_OBJ_MONEY_SAFE", OBJ_VEHICLE: "F_OBJ_VEHICLE_SAFE" };
/** An objection IS the barrier: "we'll see in the morning" = the family delays; money; vehicle. Saved as data. */
const OBJ_BARRIER = { OBJ_MORNING: "family_refused", OBJ_MONEY: "money", OBJ_VEHICLE: "transport" };
/** "haan, lekin ..." / "ठीक है पर ...": a yes with a condition. It is read back before it counts (V4 R-61, DRAFT). */
const COND = /(लेकिन|मगर|पर\s|\bbut\b|lekin|magar|\bpar\b)/i;

const SHARED_CLIP_ID = "v_SharedRolePlay1";   // the one role-play recording every mentor sandbox shares (server.js)
/** The server's clip record has a `src` that is sometimes only a LABEL ("role-play recording"), not a URL: use it only when it is a path. */
const clipUrl = (m) => (typeof m.src === "string" && m.src.startsWith("/") ? m.src : `/api/clips/${m.clipId}`);

/**
 * Run the family step for a RED case.
 * @returns {Promise<"yes"|"refused"|"nobody"|"silent"|"call102">}
 */
export async function runFamily(args) {
  try { return await runFamilyInner(args); } finally { ui.caption(null); }   // the "step i of 4" strip lives for this step only
}

/** S1: "Step i of 4" for whoever is looking at the screen (bilingual, fixed strings). */
const STEPS4 = [["Saheli greets the family", "घर वालों से बात"], ["what is wrong", "क्या हुआ है"], ["Rekha didi's own voice", "आशा दीदी की आवाज़"], ["your answer: yes or no", "आपका जवाब: हाँ या नहीं"]];
const strip = (i) => ui.caption(`**Step ${i} of 4** · ${STEPS4[i - 1][0]} · स्टेप ${i}/4: ${STEPS4[i - 1][1]}`);
const FAM_TILES = [
  { value: "yes", intent: "FAMILY_YES", hi: "हाँ, ले जा रहे हैं", en: "Yes, we're taking her", icon: "✅", key: "1", tone: "go" },
  { value: "no", intent: "FAMILY_NO", hi: "नहीं", en: "No", icon: "❌", key: "2", tone: "stop" },
];

async function runFamilyInner({ caseId, signSlot, cfg, session, save, addr: knownAddr = null }) {
  const secure = cfg?.mode === "secure";
  const ashaId = cfg?.demoMother?.ashaId || "asha_rekha";
  const act = (type, detail) => store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId, at: store.now(), type, by: "family", detail } }]);
  ui.level("RED");
  ui.screen("family");
  ui.mila([]);
  // 102 is never more than one tap away, even while the family is being spoken to
  ui.actions([{ id: "call102", hi: "📞 102 — मुफ़्त एम्बुलेंस", en: "Call free ambulance (demo)", tone: "red", big: true }]);

  const saveBarrier = async (type, words = "") => {
    session.barriers = session.barriers || [];
    if (session.barriers.includes(type)) return;
    session.barriers.push(type); save();
    await store.putMany([{ kind: "barriers", data: { id: newId("b", store.now()), caseId, at: store.now(), type, by: "family", words } }]);
  };

  // 1) who is listening? Simple mode never asks: whoever is home is "घर वाले" (or the person she named on RED).
  let addr = knownAddr;
  strip(1);
  if (document.body.dataset.simple === "1") {
    await engine.say(addr || "F_ADDR_FAMILY", {}, { speaker: "family" });
    await engine.say("F_INTRO", {}, { speaker: "family" }); // Saheli says who she is to the family, once
    return afterAddress();
  }
  const who = await engine.ask("F_SPEAKER", "G_WHO", {
    speaker: "family", allowStop: false, reask: ["F_WHO_REASK"],
    tiles: [
      { value: "saas", intent: "WHO_SAAS", hi: "सास", en: "Mother-in-law", icon: "👵", key: "1" },
      { value: "pati", intent: "WHO_PATI", hi: "पति", en: "Husband", icon: "👨", key: "2" },
      { value: "other", intent: "WHO_OTHER", hi: "कोई और", en: "Someone else", icon: "🧑", key: "3" },
      { value: "nobody", intent: "WHO_NOBODY", hi: "कोई नहीं", en: "Nobody", icon: "🏠", key: "4" },
    ],
  });
  if (who.intent === "BUTTON" && who.slot === "call102") return "call102";
  if (who.intent === "WHO_NOBODY") { await act("family_nobody", { via: "tile_or_voice" }); return "nobody"; }
  addr = ADDR[who.intent] || null;
  if (addr) await engine.say(addr, {}, { speaker: "family" });
  return afterAddress();

  async function afterAddress() {
  // S1: the answers are on screen from the first word of the narration; a tap or key during it IS the answer (the narration stops, nothing else is skipped but the rest of the narration)
  let cut = false, pre = null, armed = false;
  ui.tiles(FAM_TILES);
  ui.newQuestion();   // a key held from the greeting / who-question is NOT this answer (verifier X, MEDIUM-2: a stray key recorded family_yes before the family heard the danger)
  let early = ui.input(["tile", "key"]);
  // a tap before the danger line has started is dropped (never an answer: verifier X MEDIUM-2) and the listener is re-armed for the next one
  const earlyAnswer = async () => { for (;;) { const e = await early.promise; if (e.kind === "cancelled") return new Promise(() => {}); if (armed) return e; early = ui.input(["tile", "key"]); } };
  const narrate = narration();
  const won = await Promise.race([earlyAnswer(), narrate.then(() => null)]);
  if (won) { cut = true; pre = { via: won.kind, value: won.value }; engine.stop(); await narrate; } else early.cancel();
  return questions(pre);

  async function narration() {
  // 1b) an elder who cannot read must know HOW to answer before the question comes: REC3 (recorded, role-play) or the same words in text
  if (cut) return;
  if (document.body.dataset.simple === "1") { const h = await playHuman("REC3"); if (!h.ok && !cut) await engine.say("F_HOWTO", {}, { speaker: "family" }); }
  if (cut) return;
  // 2) the danger, in the Mamta card's words
  strip(2);
  armed = true;   // from here a tap or key may answer: the family is hearing what is wrong
  await engine.say("F_DANGER", { sign: signSlot }, { speaker: "family" });
  if (cut) return;

  // 3) HER OWN ASHA's recorded voice (the signature moment) — or the honest fallback, never a fake voice.
  // Product mode asks the server for the newest message of the ASHA this phone is paired with; the open demo has Rekha's.
  let url = null, meta = null, ashaName = cfg?.demoMother?.ashaName || null;
  if (secure) {
    try { const r = await fetch("/api/me/asha-clip", { cache: "no-store" }); if (r.ok) { const j = await r.json(); meta = j.clip; ashaName = j.ashaName || ashaName; url = meta ? clipUrl(meta) : null; } } catch { /* offline: the fallback line */ }
  } else url = store.ashaMessageUrl(ashaId, cfg);
  let rolePlay = false;
  if (!url && secure) { const h = await humanClip("REC1"); if (h) { url = h.url; rolePlay = true; } }   // her ASHA has no recording: the labelled role-play one, else the text line
  if (url && !(await audioExists(url))) url = null; // recording not there -> honest fallback line
  const isSeedRekha = !secure || (url || "").includes("ASHA_REKHA_MSG") || meta?.clipId === SHARED_CLIP_ID;   // only the seeded role-play clip has known words on screen
  let played = false;
  if (url && !cut) {
    strip(3);
    await engine.say(isSeedRekha ? "F_ASHA_INTRO" : "F_ASHA_INTRO_GENERIC", {}, { speaker: "family" });
    ui.speaker("asha_voice", secure && !isSeedRekha && !rolePlay ? ashaName : null);
    // her exact words on screen, word by word as she speaks (known only for the seeded clip); a real recording shows whose voice and when
    ui.line(isSeedRekha ? fill(prompt("ASHA_REKHA_MSG")) : { hi: rolePlay ? "रिकॉर्ड किया हुआ संदेश (अभिनय की रिकॉर्डिंग)" : `${ashaName || "आशा दीदी"} की रिकॉर्ड की हुई आवाज़`, ro: "", en: `${rolePlay ? "A recorded message (role-play recording)" : (ashaName || "Your ASHA") + "'s recorded message"}${meta?.recordedAt ? " · " + new Date(meta.recordedAt).toLocaleDateString("en-IN") : ""}` });
    document.body.dataset.ashaVoice = "1";
    ui.karaoke(0);
    const r = cut ? { ok: true, completed: false } : await playUrl(url, { timeoutMs: C.REC_MAX_MS + 2000, onProgress: (p) => { ui.progress(p); ui.karaoke(p); } });
    delete document.body.dataset.ashaVoice;
    ui.progress(null);
    played = r.ok;
    if (r.ok) act("asha_clip_played", { completed: !!r.completed && !cut, source: url.startsWith("/audio/") || meta?.clipId === SHARED_CLIP_ID ? "seed" : "recorded", ok: true });
  }
  // a clip that exists but would not play is a technical failure (recorded, never counted as a refusal); no clip is just the honest fallback
  if (url && !played) await act("family_step_failed", { reason: "clip_not_played" });
  if (!played && !cut) await engine.say(secure ? "F_ASHA_FALLBACK_GENERIC" : "F_ASHA_FALLBACK", {}, { speaker: "family" });

  // 4) (full mode only) the firm line; in simple mode the danger line already says "now", Rekha says "102 is free"
  if (document.body.dataset.simple !== "1" && !cut) await engine.say("F_FIRM", {}, { speaker: "family" });
  }   // end narration()

  async function questions(preInput) {
  strip(4);
  let refusals = session.refusals || 0;
  let first = true;
  let condTries = 0;
  while (true) {
    const ans = await engine.ask(first ? "F_ASK" : "F_ASK_AGAIN", "G_FAM", {
      // first retry is a slow, louder repeat for an elder who did not catch it
      speaker: "family", allowStop: false, timeoutMs: C.FAMILY_LISTEN_MS, reask: ["F_SLOW_REPEAT", "F_ASK_UNCLEAR"],
      tiles: FAM_TILES, showTilesAtStart: true, preInput: first ? preInput : null,
    });
    first = false;
    if (ans.intent === "BUTTON" && ans.slot === "call102") return "call102";
    let yes = ans.intent === "FAMILY_YES";
    if (yes && ans.words && COND.test(ans.words)) {
      // "yes, but ...": never saved as a plain yes. Read it back; an unconfirmed condition is neither yes nor no, we ask again.
      // After two unconfirmed conditions it counts as one refusal below (the case keeps escalating, nothing is lost).
      if (condTries >= 2) yes = false;
      else {
        condTries++;
        await act("family_conditional", { words: ans.words });
        const rb = await engine.ask("F_COND_YES", "G_YN", { speaker: "family", allowStop: false, timeoutMs: C.FAMILY_LISTEN_MS, tiles: [
          { value: "yes", intent: "YES", hi: "हाँ, अभी", en: "Yes, now", icon: "✅", key: "1", tone: "go" },
          { value: "no", intent: "NO", hi: "नहीं", en: "No", icon: "❌", key: "2", tone: "stop" },
        ], showTilesAtStart: true });
        if (rb.intent === "BUTTON" && rb.slot === "call102") return "call102";
        if (rb.intent !== "YES") continue;
      }
    }
    if (yes) {
      document.body.dataset.answer = "yes";
      await act("family_yes", { via: ans.via });
      earcon("done");
      await engine.say("F_YES", {}, { speaker: "family" });
      return "yes";
    }
    // Silence is NOT a refusal (she may be alone, or the elder hard of hearing): it escalates as "no answer".
    if (ans.timedOut && !ans.words) {
      await act("family_no_answer", { via: "silence", ...(ans.repair ? { repair: ans.repair } : {}) });
      earcon("error");
      await engine.say("F_NO_ANSWER", {}, { speaker: "family" });
      return "silent";
    }
    // FAMILY_NO or an objection counts as one refusal
    refusals += 1;
    session.refusals = refusals;
    save();
    await act("family_no", { via: ans.timedOut ? "silence" : "words", intent: ans.intent || "SILENCE", words: ans.words || "", ...(ans.repair ? { repair: ans.repair } : {}) });
    if (OBJ_BARRIER[ans.intent]) await saveBarrier(OBJ_BARRIER[ans.intent], ans.words || "");
    if (refusals >= C.REFUSALS_TO_ESCALATE) {
      // two refusals: the case escalates (caselogic). The reason is recorded on the case, never spoken against her.
      const reasonHeard = !!session.barriers?.length; // an objection already told us why
      await saveBarrier("family_refused");
      session.needBarrier = !reasonHeard; save(); // no reason heard yet: ask it once, gently
      earcon("error");
      await engine.say("F_REFUSED", {}, { speaker: "family" });
      return "refused";
    }
    await engine.say(OBJ_REPLY[ans.intent] || "F_REASK", {}, { speaker: "family" });
  }
  }   // end questions()
  }   // end afterAddress()
}
