#!/usr/bin/env node
// V1/V2 Voice Repair Ladder (FINALE_PLAN_V8 Tier V; playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."; 1.2.6 "Because it's so easy to ship, the bottleneck is verification.").
//   Part A (node): the pure table shared/voicerepair.js: every failure kind, every row's safety, a property sweep (a contradiction is never a yes).
//   Part B (headless Chrome, the real page and the real engine.ask with a FAKE recogniser): each failure kind gets ITS corrective line, the ring and tiles, the family gives up after two tries as "not yes",
//           the danger question never resolves to a guessed answer, spoken "dheere" / "dohraiye" work, and a free-speech journey step (quiet voice, then a danger sign -> RED).
// IMPORTANT LIMITS: desktop headless Chrome, not a phone; the recogniser is a FAKE (the mic level is supplied by the fake); this proves the ladder's logic, not that real speech or a real mic behaves so [S].
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/voicerepair.mjs        Ports: server 4062, Chrome 9422.
import { counter, launch, FAKE_STT, TILES, sleep } from "../lib/page.mjs";
const { ok, done } = counter();

// ------------------------------------------------------------------ Part A
console.log("A: the table (node)");
const V = await import(new URL("../../public/js/shared/voicerepair.js", import.meta.url).href);
const { PROMPTS } = await import(new URL("../../public/js/voice/prompts.js", import.meta.url).href);
const { assess, KINDS, REPAIR, REPAIR_PROMPTS, command, lineFor, safeDefault, maxFails, isEcho } = V;
const kindOf = (o) => assess(o).kind;
ok(KINDS.length === 11 && KINDS.every((k) => REPAIR[k]), "every failure kind has a repair row (11 kinds)");
// 1-10: each kind, from its signals
ok(kindOf({ grammar: "G_YN", text: "", error: "silence", level: null }) === "SILENT", "A1 no words, no meter -> SILENT");
ok(kindOf({ grammar: "G_YN", text: "", error: "silence", level: 0.01 }) === "SILENT", "A2 no words, flat meter -> SILENT");
ok(kindOf({ grammar: "G_YN", text: "", error: "silence", level: 0.07 }) === "TOO_QUIET", "A3 no words, a faint meter -> TOO_QUIET");
ok(kindOf({ grammar: "G_YN", text: "", level: 0.97 }) === "TOO_LOUD", "A4 clipping meter, no words -> TOO_LOUD");
ok(kindOf({ grammar: "G_YN", text: "", level: 0.4 }) === "NOISY", "A5 loud sound, no words -> NOISY");
ok(kindOf({ grammar: "G_YN", text: "mujhe chakkar si", confidence: 0.2 }) === "NOISY", "A6 words the recogniser doubts -> NOISY");
ok(kindOf({ grammar: "G_YN", text: "நன்றி" }) === "WRONG_SCRIPT" && kindOf({ grammar: "G_YN", text: "😀" }) === "WRONG_SCRIPT" && kindOf({ grammar: "G_YN", text: "مرحبا" }) === "WRONG_SCRIPT", "A7 Tamil, emoji, Arabic -> WRONG_SCRIPT");
ok(kindOf({ grammar: "G_YN", text: "mujhe chakkar si", confidence: 0.9 }) === "UNINTELLIGIBLE", "A8 clear words that are no answer -> UNINTELLIGIBLE");
ok(kindOf({ grammar: "G_FAM", text: "kya? kaun?" }) === "OFF_SCRIPT" && kindOf({ grammar: "G_YN", text: "क्या" }) === "OFF_SCRIPT", "A9 'kya? kaun?' -> OFF_SCRIPT");
ok(kindOf({ grammar: "G_YN", text: "haan nahi" }) === "CONTRADICTION" && kindOf({ grammar: "G_YN", text: "nahi nahi haan" }) === "CONTRADICTION", "A10 'haan... nahi' either order -> CONTRADICTION");
ok(kindOf({ grammar: "G_YN", text: "pata nahi" }) === "AMBIGUOUS" && assess({ grammar: "G_YN", text: "pata nahi" }).intent === "UNSURE", "A11 'pata nahi' -> AMBIGUOUS, kept as UNSURE (escalates)");
const q = V.REPAIR && (await import(new URL("../../public/js/voice/prompts.js", import.meta.url).href)).PROMPTS.M_Q_S1;
ok(kindOf({ grammar: "G_YN", text: `${q.hi} ${q.hi}`, said: [q.hi, q.ro, q.en] }) === "ECHO", "A12 her transcript is Saheli's own question -> ECHO");
ok(kindOf({ grammar: "G_YN", text: "haan haan haan haan", said: [q.hi, q.ro, q.en] }) === "NONE", "A13 'haan haan haan haan' is a yes, not an echo");
ok(kindOf({ grammar: "G_YN", text: "haan" }) === "NONE" && assess({ grammar: "G_YN", text: "haan" }).intent === "YES", "A14 a clean 'haan' passes through the frozen grammar (YES)");
ok(assess({ grammar: "G_GROUP", text: "khoon nahi aa raha hai" }).intent === "NO" && kindOf({ grammar: "G_GROUP", text: "khoon nahi aa raha hai" }) === "NONE", "A15 'khoon nahi aa raha hai' (hai is not a yes) stays one clear NO");
ok(assess({ grammar: "G_GROUP", text: "haan khoon aa raha hai" }).intent === "SIGN", "A16 a danger sign passes through (SIGN)");
ok(assess({ grammar: "G_FAM", text: "haan le ja rahe hain" }).intent === "FAMILY_YES", "A17 a clear family yes passes through");
ok(assess({ grammar: "G_FAM", text: "haan lekin subah" }).intent === "OBJ_MORNING", "A18 a family objection stays an objection (refusal path)");
ok(assess({ grammar: "G_FAM", text: "haan nahi" }).intent === "FAMILY_NO" && assess({ grammar: "G_FAM", text: "nahi haan" }).intent === null, "A19 family 'haan... nahi': a NO still wins, a YES-last is thrown away");
ok(assess({ grammar: "G_CLOSE", text: "pahunch gayi nahi" }).intent !== "REACHED", "A20 close: 'reached ... no' is never REACHED");
// invariants for every row
for (const k of KINDS) {
  const r = REPAIR[k];
  ok(r.safe === null || r.safe === "UNSURE", `A-row ${k}: the safe default is UNSURE (or none), never a yes`);
}
ok(safeDefault("G_YN") === "UNSURE" && safeDefault("G_GROUP") === "UNSURE" && safeDefault("G_FAM") === "NO_ANSWER", "A21 safe defaults: danger/screening UNSURE, family NO_ANSWER");
ok(maxFails("G_FAM", 3) === 2 && maxFails("G_YN", 3) === 3, "A22 the family gives up after two unclear tries; others keep the existing three");
const missing = REPAIR_PROMPTS.filter((id) => !PROMPTS[id]);
ok(missing.length === 0, `A23 every line the table can say exists (${REPAIR_PROMPTS.length}: ${REPAIR_PROMPTS.join(", ")})`, missing.join());
const longs = REPAIR_PROMPTS.filter((id) => (PROMPTS[id].hi.match(/[।?!]/g) || []).length > 2);
ok(longs.length === 0, "A24 every corrective Hindi line has at most 2 sentences");
ok(REPAIR_PROMPTS.filter((id) => id.startsWith("V_")).every((id) => PROMPTS[id].src === "tts"), "A25 the new V_ lines are DRAFT synthetic (no recording is claimed)");
ok(lineFor("TOO_QUIET") === "V_TOO_QUIET" && lineFor("SILENT", { callerLine: "M_INTAKE_REASK1" }) === "M_INTAKE_REASK1" && lineFor("SILENT") === "V_SILENT" && lineFor("OFF_SCRIPT", { family: true }) === "F_SLOW_REPEAT", "A26 lineFor: corrective line, caller's own line, family replays slowly");
ok(command("dheere boliye") === "SLOWER" && command("slower") === "SLOWER" && command("dohraiye") === "REPEAT" && command("repeat") === "REPEAT" && command("haan") === null && command("khoon aa raha hai dheere dheere ho raha") === null, "A27 spoken commands: dheere/slower, dohraiye/repeat (short utterances only)");
ok(isEcho("kya aap theek hain kya aap theek hain", ["kya aap theek hain? haan ya nahi"]) === true && isEcho("haan", ["haan ya nahi"]) === false, "A28 isEcho needs 4+ words and shared word PAIRS");
// property sweep: no random mix of words ever turns an unclear or contradictory turn into a yes, or a danger answer into a "no"
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const YES_W = ["haan", "ji haan", "yes", "हाँ"], NO_W = ["nahi", "nahin", "no", "नहीं"], FILL = ["hai", "kuch", "aa", "raha", "mujhe", "abhi", "dard"];
let bad = 0, n = 0;
for (let i = 0; i < 4000; i++) {
  const w = []; const hasY = rnd() < 0.5, hasN = rnd() < 0.5;
  const len = 1 + Math.floor(rnd() * 4);
  for (let j = 0; j < len; j++) w.push(FILL[Math.floor(rnd() * FILL.length)]);
  if (hasY) w.splice(Math.floor(rnd() * (w.length + 1)), 0, YES_W[Math.floor(rnd() * YES_W.length)]);
  if (hasN) w.splice(Math.floor(rnd() * (w.length + 1)), 0, NO_W[Math.floor(rnd() * NO_W.length)]);
  const text = w.join(" ");
  for (const g of ["G_YN", "G_GROUP"]) {
    const a = assess({ grammar: g, text }); n++;
    if (hasY && hasN && (a.intent === "YES" || a.intent === "NO" || a.kind !== "CONTRADICTION")) bad++;
    if (a.intent === "YES" && hasN) bad++;
  }
}
ok(bad === 0, `A29 property sweep (${n} turns): a yes-word with a no-word is always CONTRADICTION with no answer taken`, `bad=${bad}`);

// A30 (independent verifier X, 2026-12-13, HIGH-1): a spoken danger SIGN beside a yes-word and a negation must be KEPT (raise-only), never dropped to a re-ask.
{
  const SIGNS = ["haan saans nahi aa rahi", "haan bacha hil nahi raha", "haan baby nahi hil raha", "haan khoon aa raha hai lekin hospital nahi jaana", "haan khoon aa raha hai par ghar mein koi nahi", "haan, khoon aa raha hai, rukta nahi", "haan fits aaye the abhi nahi", "saans nahi aa rahi", "bacha nahi hil raha"];
  let lost = 0; const which = [];
  for (const t of SIGNS) { const a = V.assess({ grammar: "G_GROUP", text: t, confidence: 0.9 }); if (a.intent !== "SIGN" || a.suppress) { lost++; which.push(t); } }
  ok(lost === 0, "A30 RAISE-ONLY: a danger sign with 'haan' and a negation is kept as SIGN, never suppressed", which.join(" | "));
  const bare = V.assess({ grammar: "G_YN", text: "haan nahi", confidence: 0.9 });
  ok(bare.kind === "CONTRADICTION" && bare.intent === null, "A31 a bare 'haan nahi' is still a CONTRADICTION (nothing taken)");
}

// ------------------------------------------------------------------ Part B
console.log("B: the real engine.ask with a fake recogniser (headless Chrome)");
const REC = `try { document.addEventListener("DOMContentLoaded", () => { const el = document.getElementById("line-hi"); window.__lines = []; if (!el) return; new MutationObserver(() => window.__lines.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); }); } catch (e) {}`;
const p = await launch({ port: 4062, dbg: 9422, before: REC });
const { js, waitFor, nav } = p;
const said = (id) => js(`window.__lines.includes(${JSON.stringify(PROMPTS[id].hi)})`);
const ask = (grammar, id, extra = "") => js(`window.__replies.length = 0; window.__r = null; window.__t0 = Date.now(); window.__engine.ask(${JSON.stringify(id)}, ${JSON.stringify(grammar)}, { tiles: ${TILES}${extra} }).then((r) => { window.__r = { intent: r.intent, via: r.via, repair: r.repair, timedOut: r.timedOut, tries: r.tries }; }); true`);
const result = async (ms = 25000) => { await waitFor(`window.__r !== null`, ms); return js(`window.__r`); };
const reply = (...r) => js(`window.__replies.push(...${JSON.stringify(r)}); true`);
try {
  ok(await nav(`${p.BASE}/`), "the mother page loads");
  ok(await js(FAKE_STT), "the fake recogniser is plugged into the page's own engine");
  await js(`window.__lines = window.__lines || []; true`);

  // B1 contradiction
  await ask("G_YN", "M_Q_S1");
  await sleep(400); await reply({ text: "haan nahi", confidence: 0.9 });
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.V_CONTRADICTION.hi)})`, 15000), "B1 'haan... nahi' -> the CONTRADICTION line is said (not the generic re-ask)");
  ok(await js(`window.__r === null`), "B1 no answer was taken from 'haan nahi'");
  ok(await waitFor(`!document.getElementById("tiles").hidden`), "B1 the big picture tiles are shown at once");
  await sleep(500); await reply({ text: "haan", confidence: 0.9 });
  let r = await result();
  ok(r.intent === "YES" && r.via === "speech", "B1 the clear 'haan' that follows is the answer (YES)", JSON.stringify(r));

  // B2 too quiet: the ring, the line, then a clear answer
  await ask("G_YN", "M_Q_S2");
  await sleep(400); await reply({ text: "", error: "silence", confidence: 0, level: 0.07 });
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.V_TOO_QUIET.hi)})`, 15000), "B2 a faint voice -> 'speak a little louder' (TOO_QUIET line)");
  ok(await js(`document.body.dataset.ring === "1"`), "B2 the level ring is shown strongly while she is coached");
  await sleep(500); await reply({ text: "nahi", confidence: 0.9 });
  r = await result();
  ok(r.intent === "NO" && await js(`document.body.dataset.ring === undefined`), "B2 her next clear 'nahi' is the answer and the coaching ring goes away", JSON.stringify(r));

  // B3 wrong script -> tiles at once; B4 echo; B5 off-script
  await ask("G_YN", "M_Q_S3");
  await sleep(400); await reply({ text: "நன்றி", confidence: 0.9 });
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.V_WRONG_SCRIPT.hi)})`, 15000) && await js(`!document.getElementById("tiles").hidden`), "B3 Tamil -> 'speak Hindi or tap' and the tiles are up");
  await sleep(500); await js(`document.querySelector('.c-tile[data-value="yes"]').click()`);
  r = await result();
  ok(r.intent === "YES" && r.via === "tile", "B3 the tap answers (tiles always work)", JSON.stringify(r));
  const sq = PROMPTS.M_Q_S4.hi;
  await ask("G_YN", "M_Q_S4");
  await sleep(400); await reply({ text: sq, confidence: 0.9 });
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.V_ECHO.hi)})`, 15000), "B4 Saheli's own question coming back through the mic is ECHO: 'turn the volume down'");
  ok(await js(`window.__r === null`), "B4 the echo was NOT taken as an answer (the whole transcript is thrown away)");
  await sleep(500); await reply({ text: "haan", confidence: 0.9 }); await result();
  await ask("G_YN", "M_Q_S5");
  await sleep(400); await reply({ text: "kya? kaun?", confidence: 0.9 });
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.V_OFF_SCRIPT.hi)})`, 15000), "B5 'kya? kaun?' -> Saheli says who she is and what to say");
  await sleep(500); await reply({ text: "nahi", confidence: 0.9 }); await result();

  // B6 spoken commands do not use up a try
  await ask("G_YN", "M_Q_S6");
  await sleep(400); await reply({ text: "dheere boliye", confidence: 0.9 });
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.V_SLOWER_ACK.hi)})`, 15000), "B6 'dheere' -> 'I will speak slowly' and the line again");
  ok(await waitFor(`!!window.__calls && window.__r === null`) && await js(`window.__lines.filter((l) => l === ${JSON.stringify(PROMPTS.M_Q_S6?.hi || "")}).length >= 2`), "B6 the question was said again, and no try was used");
  await sleep(500); await reply({ text: "dohraiye", confidence: 0.9 });
  await sleep(1500); await reply({ text: "haan", confidence: 0.9 });
  r = await result();
  ok(r.intent === "YES" && !r.repair, "B6 'dohraiye' repeats; then 'haan' is the answer with no repair flag", JSON.stringify(r));

  // B7 danger question: nothing clear -> no answer, never a guessed one (the mother flow turns this into UNSURE -> escalation)
  await ask("G_GROUP", "M_Q_GROUP");
  for (let i = 0; i < 3; i++) { await sleep(500); await reply({ text: "", error: "silence", confidence: 0, level: 0.02 }); }
  r = await result(40000);
  ok(r.intent === null && r.timedOut === true, "B7 the danger question with nothing clear ends with NO intent (mother.js turns this into UNSURE and escalates)", JSON.stringify(r));

  // B8 family: two unclear tries = not yes, never silence about it
  await js(`window.__c8 = window.__calls; true`);
  await ask("G_FAM", "F_ASK", `, showTilesAtStart: true, speaker: "family"`);
  await sleep(400); await reply({ text: "mujhe chakkar si", confidence: 0.9 });
  await sleep(1200); await reply({ text: "mujhe bahut dard", confidence: 0.9 });
  r = await result(40000);
  ok(r.timedOut === true && r.intent === null && r.repair === "UNINTELLIGIBLE" && r.tries === 2, "B8 family: after two unclear tries the ask ends 'not yes' (timedOut, repair=UNINTELLIGIBLE)", JSON.stringify(r));
  ok((await js(`window.__calls - window.__c8`)) <= 2, "B8 and the mic was opened only twice (no third try)");
  await ask("G_FAM", "F_ASK", `, showTilesAtStart: true, speaker: "family"`);
  await sleep(400); await reply({ text: "kya? kaun?", confidence: 0.9 });
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.F_SLOW_REPEAT.hi)})`, 15000), "B9 family 'kya? kaun?': the elder hears it again, slower (F_SLOW_REPEAT)");
  await sleep(500); await js(`document.querySelector('.c-tile[data-value="yes"]').click()`);
  r = await result();
  ok(r.intent === "YES" && r.via === "tile" && r.timedOut === false, "B9 a tap on the 'yes' picture is the answer (this test passes generic yes/no tiles)", JSON.stringify(r));

  // B10 free speech journey step: quiet first, then a danger sign -> RED
  ok(await nav(`${p.BASE}/`), "B10 fresh page for the free-speech step");
  await js(FAKE_STT);
  await js(`window.__replies.push({ text: "", error: "silence", confidence: 0, level: 0.06 }); true`);
  await js(`document.getElementById("orb").click(); true`);
  ok(await waitFor(`window.__lines.includes(${JSON.stringify(PROMPTS.M_INTAKE_REASK1.hi)}) || window.__lines.includes(${JSON.stringify(PROMPTS.V_TOO_QUIET.hi)})`, 30000), "B10 free speech: a faint turn is coached (a line that fits, not silence)");
  await js(`window.__replies.push({ text: "khoon aa raha hai", confidence: 0.9 }); true`);
  ok(await waitFor(`document.body.dataset.screen === "verdict" && document.body.dataset.level === "RED"`, 40000), "B10 then 'khoon aa raha hai' -> RED (the verdict path is unchanged)");
  ok(p.errors.length === 0, "no uncaught page exception", p.errors.join(" | "));
} catch (e) { ok(false, "test run error: " + (e?.stack || e)); }
finally { p.close(); }
process.exit(done());
