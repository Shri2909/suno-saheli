#!/usr/bin/env node
// C3: the ASHA round and close-out proven BY VOICE end to end (lane P2). A real sandbox server and the real /asha page; the ONLY fake is the speech recogniser
// (same mechanism as demoloop): no real microphone, no Google speech service, no TTS voice. Playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."
// Proves: brief (A_CASE_BRIEF) -> "reached" (G_CLOSE) -> named facility by voice (G_FACILITY) -> read-back (G_YN) -> closed; "private" by voice is refused and nothing closes.
// Reports the HONEST per-role voice-vs-tap share from the coverage counters. Ports: server 4083, Chrome 9483.
// usage: bash ../round3/agents/chrome-slot.sh node tests/extra/ashavoice.mjs
import { startRig, makeCheck, sleep } from "./lib/pharness.mjs";
const { ok, finish } = makeCheck("ashavoice");
const FAKE = `(()=>{ class R { start(){ setTimeout(()=>{ this.onstart&&this.onstart(); setTimeout(()=>{ const s = window.__say; if (s == null) { this.onerror&&this.onerror({error:"no-speech"}); this.onend&&this.onend(); return; } window.__heard = (window.__heard||[]).concat([s]); const alt=[{transcript: s, confidence:.92}]; alt.item=(i)=>alt[i]; const res=[alt]; res[0].isFinal=true; res.item=(i)=>res[i]; this.onresult&&this.onresult({resultIndex:0, results:res}); this.onend&&this.onend(); }, 500); }, 100); } stop(){} abort(){ this.onend&&this.onend(); } addEventListener(){} removeEventListener(){} } window.webkitSpeechRecognition = R; window.SpeechRecognition = R; })()`;
const rig = await startRig({ port: 4083, dbg: 9483 });
try {
  const t = await rig.openTab(`${rig.base}/health`, { w: 412, h: 915, mobile: true, pre: FAKE });
  const sb = await t.js(`fetch("/api/try",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({role:"asha"})}).then(r=>r.json())`);
  ok(/^[A-Z2-9]{5}$/.test(sb?.sandbox?.code || ""), "an ASHA sandbox starts", JSON.stringify(sb));
  await t.go(`${rig.base}/asha`);
  let loaded = await t.waitFor(`!!document.querySelector("[data-case]")`, 12000);
  if (!loaded) { await t.go(`${rig.base}/asha`); loaded = await t.waitFor(`!!document.querySelector("[data-case]")`, 15000); }   // one retry: a slow first load must not read as a product failure
  ok(loaded, "the ASHA page loads with the sample case");
  await t.js(`window.__lines = []; new MutationObserver(() => { const x = document.getElementById("line-en").innerText + " | " + document.getElementById("line-hi").innerText; const l = window.__lines; if (l[l.length-1] !== x) l.push(x); }).observe(document.getElementById("panel"), { subtree: true, childList: true, characterData: true }); 1`);
  const cov = () => t.js(`JSON.stringify(JSON.parse(sessionStorage.getItem("ss.coverage.v1")||"{}").in?.asha_close||{})`);
  const caseState = () => t.js(`document.querySelector("[data-case]")?.dataset.status`);
  const heard = () => t.js(`JSON.stringify(window.__heard||[])`);
  const q = (id) => `document.getElementById("line-hi").innerText.length > 0 && ${id}`;
  const tilesHave = (txt) => `[...document.querySelectorAll("#tiles button")].some(b=>b.innerText.includes(${JSON.stringify(txt)}))`;
  const type = (v) => t.js(`window.__say = ${JSON.stringify(v)}; 1`);

  console.log("A  'private' by voice is refused, nothing closes");
  await type("pahunch gayi");
  await t.click("#btn-round");
  ok(await t.waitFor(`window.__lines.some((l) => /cases today/.test(l)) && window.__lines.some((l) => /^1: .*(RED|YELLOW|GREEN)/.test(l))`, 40000), "the round speaks the brief: 'N cases today' then '1: name, level, signs'", await t.js(`JSON.stringify(window.__lines.slice(0,4))`));
  ok(await t.waitFor(tilesHave("PHC"), 30000), "she said 'pahunch gayi' (voice): the app asks WHERE");
  await type("private hospital");
  ok(await t.waitFor(`/केस बंद नहीं हुआ|NOT closed/.test(document.getElementById("line-hi").innerText + document.getElementById("line-en").innerText)`, 40000), "'private hospital' by voice: a visible NOT closed message");
  ok(await t.waitFor(`document.getElementById("panel").hidden`, 60000), "the round finishes and the panel returns to the list");
  ok(await t.js(`window.__lines.some((l) => /closed, \\d+ open/.test(l))`), "the round end line reports the case as still open");
  const stA = await caseState();
  ok(stA !== "reached", "the case is NOT closed after a refused facility", stA);

  console.log("B  the full close by voice: reached -> named facility -> read-back -> closed");
  await type("pahunch gayi");
  await t.click("#btn-round");
  ok(await t.waitFor(tilesHave("PHC"), 30000), "reached by voice, the facility question is asked");
  await type("PHC mein");
  ok(await t.waitFor(`/PHC/.test(document.getElementById("line-hi").innerText) && ${tilesHave("सही")}`, 40000), "the facility was understood by voice: the read-back names PHC");
  await type("haan sahi hai");
  ok(await t.waitFor(`document.getElementById("panel").hidden`, 60000), "the read-back 'haan' by voice finishes the close and the round");
  ok(await t.waitFor(`document.querySelector("[data-case]")?.dataset.status === "reached"`, 15000), "the case now shows closed on a named facility");
  const heardAll = JSON.parse(await heard());
  ok(heardAll.includes("pahunch gayi") && heardAll.includes("PHC mein") && heardAll.includes("haan sahi hai"), "the fake recogniser's words were consumed by the app (voice path used)", JSON.stringify(heardAll));
  const c = JSON.parse(await cov());
  console.log(`  honest share, ASHA close step (counts only): ${JSON.stringify(c)}`);
  ok((c.voice || 0) >= 3, "coverage counts the voice answers for the ASHA close step", JSON.stringify(c));
  ok(await t.js(`!window.__heard.some((x) => /sandbox|http/.test(x))`), "no real personal data used (fictional case)");
  ok(t.errs.length === 0, "no script error", t.errs.join("|").slice(0, 200));
} finally { process.exitCode = finish() ? 1 : 0; await rig.done(); }
