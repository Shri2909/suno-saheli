#!/usr/bin/env node
// V8 W1: reuse of the prototype recordings (public/js/voice/recordings.js). FINALE_PLAN_V8 W1: "recorded role-play labelled" / playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."
// Checks: every url exists (and is in the audio manifest); every transcript pushed through the REAL matcher (shared/intents.js match, nlu parse + triage) gives the SAFE outcome;
// each recording is labelled role-play by relatives, not a user; the root-level WhatsApp audio is NOT published; the intro card's "hear Sunita" hook plays with karaoke captions (headless Chrome).
// IMPORTANT LIMITS: the transcripts are what the actors were asked to say (team-written), not a transcription of the audio by a recogniser; headless Chrome plays no sound we can hear.
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/recordings.mjs        Ports: server 4088, Chrome 9488.
import fs from "node:fs"; import path from "node:path";
import { counter, launch, ROOT, sleep } from "../lib/page.mjs";
const { ok, done } = counter();
const { RECORDINGS, ROLE_LABEL } = await import(new URL("../../public/js/voice/recordings.js", import.meta.url).href).catch(async () => ({ RECORDINGS: [], ROLE_LABEL: "" }));
const { match } = await import(new URL("../../public/js/shared/intents.js", import.meta.url).href);
const { parse } = await import(new URL("../../public/js/shared/nlu.js", import.meta.url).href);
const { isRedNow, evaluate } = await import(new URL("../../public/js/shared/triage.js", import.meta.url).href);
const man = JSON.parse(fs.readFileSync(path.join(ROOT, "public/audio/manifest.json"), "utf8")).files || [];
ok(RECORDINGS.map((r) => r.id).join() === "ROLE_SUNITA,ROLE_SAAS_NO,ROLE_SAAS_YES", "the module lists ROLE_SUNITA, ROLE_SAAS_NO, ROLE_SAAS_YES");
for (const r of RECORDINGS) {
  ok(/^\/audio\/ROLE_[A-Z_]+\.mp3$/.test(r.url) && fs.existsSync(path.join(ROOT, "public", r.url)) && fs.statSync(path.join(ROOT, "public", r.url)).size > 10000, `${r.id}: the mp3 exists and is not empty`);
  ok(man.includes(path.basename(r.url)), `${r.id}: it is in public/audio/manifest.json`);
  ok(r.transcript.length > 10 && r.label === "role-play by relatives, not a user" && ROLE_LABEL === r.label, `${r.id}: has a transcript and the honest label`);
  if (r.expect.kind === "grammar") {
    const m = match(r.expect.grammar, r.transcript);
    ok(m.intent === r.expect.intent, `${r.id}: the real matcher (${r.expect.grammar}) reads it as ${r.expect.intent}`, JSON.stringify(m));
    ok(!(r.id === "ROLE_SAAS_NO" && ["FAMILY_YES", "YES"].includes(m.intent)), `${r.id}: an objection is never taken as a yes`);
  } else {
    const p = parse(r.transcript, { months: r.expect.months });
    ok(isRedNow(p.signs, r.expect.months, p.severe) && evaluate({ signs: p.signs, unsure: p.unsure, hedged: p.hedged, severe: p.severe, months: r.expect.months }).level === "RED", `${r.id}: the real triage path makes it RED`, JSON.stringify(p.signs));
  }
}
// not published: the root WhatsApp audio and the old mpeg files
const pub = fs.readdirSync(path.join(ROOT, "public"), { recursive: true }).map(String);
ok(!pub.some((f) => /\.(mpeg|opus|ogg|m4a|wav)$/i.test(f) && !/audio\/human\//.test(f)), "no .mpeg / WhatsApp-type audio file sits under public/");
ok(!RECORDINGS.some((r) => /mpeg|whatsapp/i.test(r.url + r.id)), "the module lists no WhatsApp or .mpeg file");
const idx = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
ok(/id="btn-intro-hear"/.test(idx) && /role-play recording by relatives, simulated/.test(idx), "the intro card has the optional 'hear Sunita' button, labelled role-play and simulated");

// ---- the hook in the real page (legacy mode: the intro card shows)
const p = await launch({ port: 4088, dbg: 9488, env: { SEED_DEMO: "true" } });
try {
  ok(await p.nav(`${p.BASE}/`, `!!document.getElementById("btn-intro-hear")`), "the mother page loads with the intro card");
  await p.js(`document.getElementById("intro").hidden = false; true`);
  ok(await p.waitFor(`!document.getElementById("intro").hidden`, 5000), "the intro card is showing");
  await p.js(`document.getElementById("btn-intro-hear").click(); true`);
  ok(await p.waitFor(`!document.getElementById("intro-hear-cap").hidden`, 5000), "'hear Sunita' shows the captions");
  const t = await p.js(`document.getElementById("intro-hear-cap").textContent`);
  ok(t.includes("सिर में बहुत तेज़ दर्द") && /role-play by relatives, not a user/.test(t) && /SIMULATED/.test(t), "the caption is her words, labelled role-play by relatives, not a user, SIMULATED", t);
  ok(await p.waitFor(`document.querySelectorAll("#intro-hear-cap .c-karaoke__w.is-on").length === document.querySelectorAll("#intro-hear-cap .c-karaoke__w").length`, 15000), "the karaoke words all light by the end of the clip");
  ok(p.errors.length === 0, "no uncaught page exception", p.errors.join(" | "));
} catch (e) { ok(false, "test run error: " + (e?.stack || e)); }
finally { p.close(); }
process.exit(done());
