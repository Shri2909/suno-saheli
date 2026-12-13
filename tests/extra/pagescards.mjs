#!/usr/bin/env node
// A1 "Ours vs borrowed" (/try, /depth), D1/D3 (user card, Wispr's four questions, Proven -> Better -> New), E5 (/mentor card). Lane P. Ports: server 4044, Chrome 9394.
// Quotes: 1.2.26 "so people understand what mental models are being used"; 1.2.12 Wispr's four questions; 1.2.8 Proven -> Better -> New.
// usage: bash ../round3/agents/chrome-slot.sh node tests/extra/pagescards.mjs
import fs from "node:fs"; import path from "node:path";
import { startRig, makeCheck, ROOT } from "./lib/pharness.mjs";
const { ok, finish } = makeCheck("pagescards");
const rig = await startRig({ port: 4044, dbg: 9394 });
const PB = fs.readFileSync(path.join(ROOT, "..", "round3", "research", "01_playbook_insights.md"), "utf8").split("\n");
try {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, "public/depth.json"), "utf8"));
  ok(d.ownership && d.ownership.ours.length >= 4 && d.ownership.borrowed.length >= 3, "depth.json carries ours (4+) and borrowed (3+)");
  ok(PB[55].includes(d.fourQuestions.quotes.text.slice(0, 80)) && PB[51].includes(d.provenBetterNew.quotes.text.slice(0, 60)), "the two playbook quotes sit on lines 56 and 52 of 01_playbook_insights.md word for word");
  ok(d.fourQuestions.line === 56 && d.provenBetterNew.line === 52, "depth.json cites those lines");

  const t = await rig.openTab(`${rig.base}/try`);
  ok(await t.waitFor(`!!document.getElementById("ownership")`, 20000), "/try shows the ours-vs-borrowed block");
  ok(await t.js(`(() => { const be = document.getElementById("try-be-sunita"), o = document.getElementById("ownership"); return !!(be.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING); })()`), "it sits below the Be Sunita button");
  ok(await t.js(`document.getElementById("ownership-details").open === false`), "the details are collapsed by default");
  ok(/Ours:.*Borrowed:/.test(await t.js(`document.querySelector(".c-own__line").textContent`)), "the compact line says Ours and Borrowed");
  await t.js(`document.querySelector("#ownership-details summary").click(); true`);
  const own = await t.js(`document.getElementById("ownership-details").innerText`);
  ok(/browser's own recogniser|speech recogniser/.test(own) && /Triage rules/.test(own), "opened: names the borrowed recogniser and our rules");
  ok(await t.js(`!!document.querySelector('#ownership a[href="/safety"]') && !!document.querySelector('#ownership a[href="/depth"]')`), "links to /safety and /depth");

  const dp = await rig.openTab(`${rig.base}/depth`, { w: 1000, h: 900, mobile: false });
  ok(await dp.waitFor(`!!document.getElementById("ownership") && !!document.getElementById("usercards")`, 20000), "/depth shows ownership and the cards");
  ok(await dp.waitFor(`[...document.querySelectorAll("section.d-sec")].map((s) => s.id).join() === "ledger,userworld,market,edge,progress,evidence,roadmap,trace,wont"`, 15000), "the nine pinned section ids are unchanged (waits for the page to finish rendering, same assertion)");
  ok(await dp.js(`(() => { const o = document.getElementById("ownership"), s = document.getElementById("ledger"); return !!(o.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING); })()`), "ownership comes above the sections");
  for (const id of ["usercard", "fourq", "pbn"]) { ok(await dp.js(`!!document.getElementById("${id}")`), `details present: ${id}`); await dp.js(`document.getElementById("${id}").open = true; true`); }
  const uc = await dp.js(`document.getElementById("usercard").innerText`);
  ok(["R1-009", "R2-003", "R2-011", "R1-033", "R2-031"].every((r) => uc.includes(r)), "user card answers each counter-evidence item with its R-ID");
  ok((uc.match(/Counter-evidence:/g) || []).length >= 5 && /HYPOTHESIS/.test(uc), "five counter-evidence items, answers labelled hypothesis where untested");
  const fq = await dp.js(`document.getElementById("fourq").innerText`);
  ok(/Playbook 1\.2\.12 \(line 56\)/.test(fq) && /what problem and for whom is it particularly painful/.test(fq) && /Why now, and why voice/.test(fq) && /alternatives/i.test(fq), "Wispr's four questions: the quote and all four answers");
  const pn = await dp.js(`document.getElementById("pbn").innerText`);
  ok(/Playbook 1\.2\.8 \(line 52\)/.test(pn) && /Proven/.test(pn) && /Better/.test(pn) && /New/.test(pn), "Proven, Better, New with the quote");
  ok(!/\busers say\b|ASHAs report|our research found/i.test(uc + fq + pn), "no 'users say' / 'ASHAs report' / 'our research found' (no real user exists)");

  const m = await rig.openTab(`${rig.base}/mentor`, { w: 800, h: 900, mobile: false });
  ok(await m.waitFor(`!!document.getElementById("mentor-honesty")`, 20000), "/mentor page loads");
  ok(await m.js(`["/try","/demo","/depth","/safety"].every((h) => !!document.querySelector('#mentor-links a[href="' + h + '"]'))`), "links to /try, /demo, /depth, /safety");
  ok(await m.js(`document.querySelectorAll("#mentor-path li").length >= 4 && /90-second/.test(document.getElementById("mentor-path").innerText)`), "the 90-second one-device path has steps");
  ok(await m.js(`document.querySelectorAll("#mentor-fallbacks li").length === 3 && document.querySelectorAll("#mentor-honesty li").length === 5`), "three fallback sentences and five honesty sentences");
  ok(await m.js(`document.getElementById("mentor-tiles-link").getAttribute("href") === "/?voice=off"`), "the tiles-only route is ?voice=off");
  const hon = await m.js(`document.getElementById("mentor-honesty").innerText`);
  ok(/fictional/.test(hon) && /simulated/.test(hon) && /No clinician/.test(hon), "honesty sentences: fictional, simulated, no clinician");
  ok(!/Wispr/.test(await m.text()), "the mentor card makes no claim about Wispr in the product");
  ok(t.errs.length + dp.errs.length + m.errs.length === 0, "no script error on the three pages", [...t.errs, ...dp.errs, ...m.errs].join("|").slice(0, 200));
} finally { process.exitCode = finish() ? 1 : 0; await rig.done(); }
