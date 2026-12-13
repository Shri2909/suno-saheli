#!/usr/bin/env node
// V8 S2 client: pre-warm after the first unlock (fetch only, no autoplay), the Sound check card from the gear, and the visible "not spoken" warning
// when the phone has no Hindi voice AND the line has no recording. FINALE_PLAN_V8 S2; playbook 2.3.3 "test the exact hardware setup" (PB line 156).
// IMPORTANT LIMITS: desktop headless Chrome; no sound is heard (we test what the app reports); the Hindi voice and mic meter are injected stand-ins where noted [S]; wording is DRAFT.
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/soundcheck.mjs        Ports: server 4089, Chrome 9489.
import { counter, launch, FAKE_STT, sleep } from "../lib/page.mjs";
const { ok, done } = counter();
const SM = await import(new URL("../../public/js/voice/soundmode.js", import.meta.url).href);
const PW = await import(new URL("../../public/js/voice/prewarm.js", import.meta.url).href);
// ---- pure helpers
ok(SM.outputMode({ tier: "mp3" }).key === "recorded" && SM.outputMode({ tier: "synth" }).key === "hindi_voice" && SM.outputMode({ tier: "text", hindiVoice: false }).key === "text_only", "mode: mp3 = recorded, synth = Hindi voice, text = text only");
ok(/no Hindi voice/.test(SM.outputMode({ tier: "text", hindiVoice: false }).en) && !/no Hindi voice/.test(SM.outputMode({ tier: "text", hindiVoice: true }).en), "the text-only line says WHY (no Hindi voice) only when that is true");
ok(SM.silentWarning({ tier: "text", hindiVoice: false, mp3: false }) && !SM.silentWarning({ tier: "text", hindiVoice: true, mp3: false }) && !SM.silentWarning({ tier: "text", hindiVoice: false, mp3: true }) && !SM.silentWarning({ tier: "locked", hindiVoice: false, mp3: false }) && !SM.silentWarning({ tier: "mp3", hindiVoice: false, mp3: true }), "warning only when text-tier AND no Hindi voice AND no mp3");
ok([0, 0.02].every((x) => SM.levelWord(x) === "silent") && SM.levelWord(0.08) === "quiet" && SM.levelWord(0.5) === "ok" && SM.levelWord(0.95) === "loud", "mic level words: silent / quiet / ok / loud");
const files = ["ROLE_SUNITA.mp3", "M_RED.mp3", "F_ASK.mp3", "S_BLEEDING.mp3", "A_UNDO.mp3", "E_INTRO.mp3", "ASHA_REKHA_MSG.mp3", "manifest.json"];
ok(PW.prewarmList(files).join() === "/audio/ROLE_SUNITA.mp3,/audio/M_RED.mp3,/audio/F_ASK.mp3,/audio/S_BLEEDING.mp3,/audio/ASHA_REKHA_MSG.mp3", "the pre-warm list is the demo path, not the ASHA's A_/E_ lines");
const REC = `window.__audioReq = []; try { const f = window.fetch; window.fetch = (u, o) => { if (String(u).includes("/audio/") && String(u).endsWith(".mp3")) window.__audioReq.push(String(u)); return f(u, o); }; } catch (e) {}
  window.__plays = 0; try { const P = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays++; return P.apply(this, arguments); }; } catch (e) {}`;
const p = await launch({ port: 4089, dbg: 9489, before: REC, env: { SEED_DEMO: "true" } });
const { js, waitFor, nav } = p;
try {
  ok(await nav(`${p.BASE}/?app=1`), "the mother page loads");
  await sleep(1500);
  ok((await js(`window.__audioReq.length`)) === 0, "before any tap: no recording is fetched by the pre-warm");
  ok((await js(`document.body.dataset.prewarm || ""`)) === "", "before any tap: the pre-warm has not started");
  const plays0 = await js(`window.__plays`);
  await js(`document.getElementById("size-toggle").click(); true`);   // a real tap = the first gesture; the app unlocks audio on taps
  await js(`(async () => (await import("/js/voice/audio.js")).unlock())()`);
  ok(await waitFor(`document.body.dataset.prewarm === "done"`, 30000), "after the first unlock the pre-warm finishes");
  const n = Number(await js(`document.body.dataset.prewarmN`));
  ok(n >= 40, `it fetched the demo recordings (${n} files)`);
  ok(await js(`window.__audioReq.includes("/audio/ROLE_SUNITA.mp3") && window.__audioReq.includes("/audio/M_RED.mp3")`), "ROLE_SUNITA and M_RED are among them");
  ok(!(await js(`window.__audioReq.some((u) => /\\/audio\\/(A_|E_)/.test(u))`)), "the ASHA's A_ and E_ lines are not pre-warmed");
  ok((await js(`window.__plays`)) === plays0, "pre-warm played nothing (no autoplay)");
  ok(await js(`performance.getEntriesByType("resource").filter((e) => e.name.endsWith("ROLE_SUNITA.mp3")).length >= 1`), "the browser did fetch the clip");

  // ---- sound check card
  await js(FAKE_STT);
  ok(await js(`document.getElementById("soundcheck").hidden`), "the Sound check card is closed at first");
  await js(`document.getElementById("btn-menu").click(); true`);
  ok(await js(`!document.getElementById("menu").hidden && !!document.getElementById("btn-soundcheck")`), "the gear menu has 'Sound check'");
  await js(`document.getElementById("btn-soundcheck").click(); true`);
  ok(await js(`!document.getElementById("soundcheck").hidden`), "tapping it opens the card");
  ok(await js(`document.getElementById("sc-hint").textContent.includes("ईयरफ़ोन") && /earphones/i.test(document.getElementById("sc-hint").textContent)`), "the card carries the earphone hint");
  await js(`document.getElementById("sc-play").click(); true`);
  ok(await waitFor(`!document.getElementById("sc-mode").hidden`, 20000), "'play a short line' reports the mode");
  const mode = await js(`document.getElementById("sc-mode").dataset.mode`);
  const man = await (await fetch(`${p.BASE}/audio/manifest.json`)).json();
  ok(man.files.includes("M_HOME_PROMPT.mp3") && ["recorded", "hindi_voice", "text_only"].includes(mode), `the mode is reported honestly (this browser: ${mode})`);
  ok(mode !== "recorded" || /Recorded voice/.test(await js(`document.getElementById("sc-mode").textContent`)), "a recorded line says 'Recorded voice'");
  // mic: the fake recogniser gives no level meter in this browser, so the card says so (never a made-up level)
  await js(`document.getElementById("sc-mic-btn").click(); true`);
  ok(await waitFor(`!document.getElementById("sc-mic").hidden && !!document.getElementById("sc-mic").dataset.state`, 15000), "'check my voice' answers");
  ok(["no_meter", "silent", "quiet", "ok", "loud", "denied", "unsupported"].includes(await js(`document.getElementById("sc-mic").dataset.state`)), "the mic answer is one of the honest states");
  ok(/level meter|माइक|आवाज़|Speak|microphone/i.test(await js(`document.getElementById("sc-mic").textContent`)), "the mic line says what to do");
  await js(`document.getElementById("sc-close").click(); true`);
  ok(await js(`document.getElementById("soundcheck").hidden`), "Close puts it away");

  // ---- the not-spoken warning (inject: no Hindi voice, then a Hindi voice) [S]
  await js(`(async () => { window.__voices = []; Object.defineProperty(speechSynthesis, "getVoices", { value: () => window.__voices, configurable: true }); return true; })()`);
  ok(await js(`document.getElementById("silent-note").hidden`), "no warning before any line");
  await js(`(async () => { await window.__engine.say("M_HOME_PROMPT"); })()`);
  await sleep(500);
  ok(await js(`document.getElementById("silent-note").hidden`), "a line WITH a recording and no Hindi voice: no warning (it was spoken from the mp3)");
  await js(`window.__r = null; window.__engine.say("O_HELLO").then((r) => { window.__r = r; }); true`);
  ok(await waitFor(`window.__r !== null`, 20000), "a line with no recording is said");
  const tier = await js(`window.__r.tier`);
  if (tier === "text") {
    ok(await waitFor(`!document.getElementById("silent-note").hidden`, 5000), "no Hindi voice + no recording: the warning is visible");
    const t = await js(`document.getElementById("silent-note").textContent`);
    ok(t.includes("हिंदी आवाज़ नहीं") && /No Hindi voice/.test(t), "the warning says why, in Hindi and English", t);
    await js(`(async () => { await window.__engine.say("M_HOME_PROMPT"); })()`); await sleep(400);
    ok(await js(`document.getElementById("silent-note").hidden`), "a line that is spoken again hides the warning");
  } else {
    ok(false, "expected the text tier in headless Chrome with no voices, got " + tier);
  }
  ok(p.errors.length === 0, "no uncaught page exception", p.errors.join(" | "));
} catch (e) { ok(false, "test run error: " + (e?.stack || e)); }
finally { p.close(); }
process.exit(done());
