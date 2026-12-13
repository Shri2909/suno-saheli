#!/usr/bin/env node
// ASHA DAILY USE (13 Dec, "One Loop, Two Doors"): "आज का दिन / My day" (three numbers, a day log, a CSV record) and "Play for the family" on each open card.
// Playbook 1.2.13 "Frequency, motivation, and think about reach."; CLAUDE.md 5.11 (ANM view with CSV export). Fictional data only; the CSV says SIMULATED in its name and every row.
// Ports: server 4064, Chrome 9464. usage: bash ../round3/agents/chrome-slot.sh node tests/extra/ashadiary.mjs
import { startRig, makeCheck, sleep } from "./lib/pharness.mjs";
import { buildDiary, toCsv, csvCell, csvFileName, DAY_MS } from "../../public/js/shared/diary.js";
const { ok, finish } = makeCheck("ashadiary");
const H = 3600e3, now0 = Date.now();

// ---- pure module first
{
  const st = { cases: { c1: { id: "c1", ashaId: "a", motherName: "=Sunita", level: "RED", createdAt: now0 - 2 * H }, c2: { id: "c2", ashaId: "a", motherName: "Meena", level: "YELLOW", createdAt: now0 - 30 * H }, c3: { id: "c3", ashaId: "b", motherName: "Other", level: "RED", createdAt: now0 - H } },
    actions: { a1: { id: "a1", caseId: "c1", at: now0 - H, type: "mother_departed" }, a2: { id: "a2", caseId: "c1", at: now0 - H / 2, type: "internal_zzz" }, a3: { id: "a3", caseId: "c3", at: now0 - H / 2, type: "mother_departed" } },
    followups: { f1: { id: "f1", caseId: "c2", at: now0 - H, reached: true, facility: "phc", by: "a" } }, barriers: {}, escalations: {} };
  const d = buildDiary(st, "a", now0, { facility: () => ["पीएचसी", "PHC"] });
  ok(d.counts.newAlerts === 1 && d.counts.followUpsDue === 1 && d.counts.reachedToday === 1, "counts: 1 new alert, 1 follow-up due, 1 reached", JSON.stringify(d.counts));
  ok(!d.events.some((e) => e.caseId === "c3"), "another ASHA's case never appears in her day");
  ok(!d.events.some((e) => /internal/.test(e.en + e.hi)) && d.events.length === 3, "unknown (internal) action types are not shown; 3 events in 24 h", String(d.events.length));
  ok(!d.events.some((e) => e.caseId === "c2" && e.en === "Alert received"), "an alert older than 24 h is not in the day");
  const csv = toCsv(d.events, { simulated: true });
  ok(csv.startsWith("﻿") && /"time_ist","mother"/.test(csv), "CSV: BOM and a header row");
  ok(csv.trim().split("\r\n").slice(1).every((r) => /SIMULATED: fictional people, demo data"$/.test(r)), "CSV: every data row says SIMULATED");
  ok(/"'=Sunita"/.test(csv), "CSV: a name that starts with = is neutralised (formula injection)");
  ok(csvCell('a"b') === '"a""b"' && csvCell("x\ny") === '"x y"', "CSV: quotes doubled, newlines flattened");
  ok(/^suno-saheli-record-SIMULATED-\d{4}-\d\d-\d\d\.csv$/.test(csvFileName(now0, true)) && !/SIMULATED/.test(csvFileName(now0, false)), "file name says SIMULATED for demo data");
  ok(DAY_MS === 86400000, "a day is 24 hours");
}

// ---- in the browser (open mode, the presenter's laptop)
const rig = await startRig({ port: 4064, dbg: 9464, mentor: false, width: 1280, height: 800 });
const desk = { w: 1280, h: 800, mobile: false };
const post = (records) => fetch(`${rig.base}/api/records`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ records }) }).then((r) => r.json());
try {
  const now = Date.now();
  await post([
    { kind: "cases", data: { id: "c_test1", createdAt: now - 2 * H, motherName: "Sunita (test)", village: "Bakraur", months: 8, ashaId: "asha_rekha", level: "RED", signs: [], herWords: "test words" } },
    { kind: "cases", data: { id: "c_test2", createdAt: now - 3 * H, motherName: "=HYPERLINK(1)", village: "Bakraur", months: 6, ashaId: "asha_rekha", level: "YELLOW", signs: [] } },
    { kind: "cases", data: { id: "c_test3", createdAt: now - 30 * H, motherName: "Old Case", village: "Bakraur", months: 5, ashaId: "asha_rekha", level: "YELLOW", signs: [] } },
    { kind: "cases", data: { id: "c_test4", createdAt: now - H, motherName: "Other ASHA mother", village: "X", months: 5, ashaId: "asha_zzz", level: "RED", signs: [] } },
  ]);
  const t = await rig.openTab(`${rig.base}/asha`, desk);
  ok(await t.waitFor(`document.querySelectorAll("#cards .c-card").length >= 3 && !!document.querySelector("#diary-nums .c-dnum")`, 20000), "ASHA page: cards and the My day block are there");
  const nums = JSON.parse(await t.js(`JSON.stringify([...document.querySelectorAll("#diary-nums .c-dnum__n")].map((e) => e.textContent))`));
  ok(nums.length === 3 && nums[0] === "2" && nums[1] === "3" && nums[2] === "0", "My day numbers: 2 new alerts, 3 follow-ups due, 0 reached", JSON.stringify(nums));
  const dn = await t.js(`document.getElementById("diary-n").textContent`); const dl = await t.js(`document.getElementById("diary-list").textContent`);
  ok(dn === "3" && (dl.match(/Alert received/g) || []).length === 2 && /No response in 2 h, sent to the ANM \(demo\)/.test(dl), "day log: the 2 alerts of the last 24 h plus the simulated ANM escalation of the unanswered RED case (the 30 h-old alert is not in it)", dn + " :: " + dl.slice(0, 300));
  ok(await t.js(`(() => { const r = document.getElementById("diary").getBoundingClientRect(); return r.top < innerHeight && r.bottom <= innerHeight + 4; })()`), "My day is on the first screen at 1280x800");
  ok(await t.js(`document.getElementById("diary-log").open === false`), "the day log is folded until she opens it");
  ok(await t.js(`!document.querySelector(".c-kpi--ok .c-dnum, #diary .c-kpi")`), "My day uses its own classes (the older counters' selectors are untouched)");

  // CSV
  await t.js(`window.__blobs = []; const o = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { window.__blobs.push(b); return o(b); }; HTMLAnchorElement.prototype.click = function () { window.__dl = this.download; }; 1`);
  await t.click("#diary-csv");
  ok(await t.waitFor(`window.__blobs.length === 1 && !!window.__dl`, 5000), "the Download button makes a file");
  const csv = await t.js(`window.__blobs[0].text()`);
  const fname = await t.js(`window.__dl`);
  ok(/^suno-saheli-record-SIMULATED-\d{4}-\d\d-\d\d\.csv$/.test(fname), "file name says SIMULATED", fname);
  ok(/Sunita \(test\)/.test(csv) && !/Other ASHA mother/.test(csv) && !/Old Case/.test(csv), "CSV: her mothers in the last 24 h only", csv.slice(0, 200));
  ok(/"'=HYPERLINK\(1\)"/.test(csv), "CSV: a formula-looking name is neutralised in the real file");
  ok(csv.trim().split("\r\n").slice(1).every((r) => /SIMULATED/.test(r)), "CSV: every row says SIMULATED");

  // Play for the family on the RED card
  const hasBtn = await t.js(`!!document.querySelector('[data-case="c_test1"] [data-act="family"]')`);
  ok(hasBtn, "an open RED card has 'Play for the family'");
  ok(!(await t.js(`!!document.querySelector('[data-case="c_test4"]')`)), "another ASHA's card is not on her screen");
  await t.click('[data-case="c_test1"] [data-act="family"]');
  ok(await t.waitFor(`!document.getElementById("fam-cap").hidden && /रेखा दीदी/.test(document.getElementById("fam-cap").textContent)`, 5000), "her words show on screen while the clip plays, labelled role-play and SIMULATED");
  ok(await t.waitFor(`!!document.querySelector('[data-case="c_test1"] .c-fam [data-fam="asha_family_agreed"]')`, 40000), "after the clip the card asks what the family said (two big buttons)");
  const fam = await t.js(`[...document.querySelectorAll('[data-case="c_test1"] .c-fam button')].map((b) => b.getBoundingClientRect().height).every((h) => h >= 48)`);
  ok(fam, "both answer buttons are at least 48 px tall");
  await t.click('[data-case="c_test1"] .c-fam [data-fam="asha_family_agreed"]');
  ok(await t.waitFor(`/घर वाले मान गए/.test(document.querySelector('[data-case="c_test1"]').innerText)`, 8000), "her answer is shown on the card");
  const st = await (await fetch(`${rig.base}/api/state`)).json();
  const acts = Object.values(st.actions || {}).filter((a) => a.caseId === "c_test1").map((a) => a.type);
  ok(acts.includes("asha_family_played") && acts.includes("asha_family_agreed"), "both steps were recorded as actions", acts.join(","));
  ok(!acts.includes("family_no") && !Object.values(st.followups || {}).some((f) => f.caseId === "c_test1"), "it is a NOTE only: no refusal counted, no follow-up, no closure");
  ok(await t.js(`document.querySelector('[data-case="c_test1"]').dataset.status !== "reached"`), "the case is still open after 'they agree'");
  ok(await t.waitFor(`/You played your voice for the family/.test(document.getElementById("diary-list").innerText) || /You played your voice for the family/.test(document.getElementById("diary-list").textContent)`, 5000), "the day log now shows that she played her voice");
  ok(t.errs.length === 0, "no console exception", t.errs.join("|").slice(0, 200));

  // the docked/embedded view stays compact: no diary, no family button
  const te = await rig.openTab(`${rig.base}/asha?embed=1`, desk);
  await te.waitFor(`document.querySelectorAll("#cards .c-card").length >= 1`, 15000);
  ok(await te.js(`getComputedStyle(document.getElementById("diary")).display === "none" && getComputedStyle(document.querySelector('[data-act="family"]')).display === "none"`), "embedded in the mother's screen: My day and the family button are hidden");
  await sleep(100);
} catch (e) { ok(false, "test crashed", String(e?.stack || e).slice(0, 300)); }
finally { await rig.done(); }
process.exit(finish() ? 1 : 0);
