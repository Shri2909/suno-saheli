#!/usr/bin/env node
// Failure Lab + known-wrong panel + regression ledger on /safety (lane P: H5, D2). Ports: server 4043, Chrome 9393.
// Playbook 1.2.19 "I have a backup in case my build doesn't work, because most demos don't work."; 1.2.18 "Honesty is rewarded."
// usage: bash ../round3/agents/chrome-slot.sh node tests/extra/labtest.mjs
import fs from "node:fs"; import path from "node:path";
import { startRig, makeCheck, sleep, ROOT } from "./lib/pharness.mjs";
const { ok, finish } = makeCheck("labtest");
const rig = await startRig({ port: 4043, dbg: 9393 });
try {
  const t = await rig.openTab(`${rig.base}/safety`, { w: 900, h: 900, mobile: false });
  ok(await t.waitFor(`!!document.getElementById("failure-lab")`, 20000), "/safety has the Failure Lab");
  ok(/SIMULATED failure, this tab only/.test(await t.js(`document.getElementById("failure-lab").innerText`)), "the lab says SIMULATED failure, this tab only");
  for (const id of ["speech", "sound", "slow", "offline"]) ok(await t.js(`!!document.getElementById("lab-sw-${id}")`), `switch present: ${id}`);
  // all off: verdict RED, network ok
  await t.click("#lab-run");
  ok(await t.waitFor(`!!document.getElementById("lab-summary")`, 10000), "run with no failure finishes");
  ok(await t.js(`/Verdict RED/.test(document.querySelector('[data-lab=verdict]').innerText) && /Server answered/.test(document.querySelector('[data-lab=network]').innerText)`), "no failure: RED and the server answers");
  // speech off + no sound + offline
  await t.click("#lab-sw-speech"); await t.click("#lab-sw-sound"); await t.click("#lab-sw-offline");
  ok(await t.js(`["speech","sound","offline"].every((i) => document.getElementById("lab-sw-" + i).getAttribute("aria-pressed") === "true")`), "three switches are ON");
  await t.click("#lab-run");
  ok(await t.waitFor(`!!document.getElementById("lab-summary")`, 10000), "run with speech off, no sound, offline finishes");
  const txt = await t.js(`document.getElementById("lab-result").innerText`);
  ok(/Verdict RED/.test(txt), "the verdict is still RED with three failures");
  ok(/Speaking is switched off/.test(txt), "speech off: the app's own banner line is shown");
  ok(/No sound\. The line is shown as text/.test(txt), "no sound: the spoken line is shown as text");
  ok(/could not be reached \(simulated\)/.test(txt) && /outbox/.test(txt) && /Your report is written down/.test(txt), "offline: the outbox fallback line is shown, labelled simulated");
  ok(/Failures on: speech, sound, offline/.test(txt), "the summary lists the failures on");
  // slow server
  await t.click("#lab-sw-speech"); await t.click("#lab-sw-sound"); await t.click("#lab-sw-offline"); await t.click("#lab-sw-slow");
  const a = Date.now(); await t.click("#lab-run");
  ok(await t.waitFor(`/Verdict RED/.test(document.getElementById("lab-result").innerText) && /Waiting for the slow server/.test(document.getElementById("lab-result").innerText)`, 4000), "slow server: the verdict appears BEFORE the server answers");
  ok(await t.waitFor(`/after \\d+ ms/.test(document.querySelector('[data-lab=network]').innerText)`, 9000) && Date.now() - a >= 2800, "slow server: it still answers after about 3 s");
  // the lab is tab-local: window.fetch untouched
  ok(await t.js(`window.fetch.toString().includes("[native code]")`), "window.fetch is untouched (the wrapper is tab-local and not global)");
  // D2: known wrong + ledger
  ok(await t.js(`!!document.getElementById("known-wrong") && ["A-10","A-13","HI-GREEN"].every((i) => !!document.querySelector('[data-kw="' + i + '"]'))`), "known-wrong panel lists A-10, A-13 and the aankhon-me-andhera case");
  const kw = await t.js(`document.querySelector('[data-kw="HI-GREEN"]').innerText`);
  ok(/aankhon me andhera/.test(kw) && /GREEN/.test(kw) && /clinician/.test(kw), "the GREEN-for-vision case says what the rules give and that it needs a clinician");
  const regs = await t.js(`[...document.querySelectorAll("[data-reg]")].map((r) => r.dataset.reg).join("|")`);
  ok(["L07", "N03", "family_step_failed", "Pair dead end", "K03"].every((x) => regs.includes(x)), "regression ledger names L07, N03, family_step_failed, Pair dead end, K03", regs);
  const tests = await t.js(`[...document.querySelectorAll("[data-reg]")].map((r) => r.lastChild.textContent).join("|")`);
  ok(tests.split("|").every((x) => /^tests\/[\w\/.]+\.mjs:\d+$/.test(x)), "every ledger row names its pinning test as file:line", tests);
  for (const x of tests.split("|")) { const [f, l] = x.split(":"); const line = fs.readFileSync(path.join(ROOT, f), "utf8").split("\n")[Number(l) - 1] || ""; ok(line.length > 0, `pinning test line exists: ${x}`); }
  ok(await t.js(`!!document.getElementById("btn-selfcheck") && !!document.getElementById("break-input")`), "the original self-check and try-to-break bench are still there");
  ok(t.errs.length === 0, "no script error", t.errs.join("|").slice(0, 200));
} finally { process.exitCode = finish() ? 1 : 0; await rig.done(); }
