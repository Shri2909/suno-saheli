#!/usr/bin/env node
// H-B panel on /safety: coverage from the real lexicon data, sources listed, a SIMULATED change, Approve DISABLED with reasons, rollback, kill switch.
// Playbook 1.2.16, 1.2.26, 1.2.18. Ports: server 4083, Chrome 9483. usage: bash ../round3/agents/chrome-slot.sh node tests/extra/rulespanel.mjs
import { startRig, makeCheck } from "./lib/pharness.mjs";
import DATA from "../../public/js/shared/lexicon-data.js";
const { ok, finish } = makeCheck("rulespanel");
const rig = await startRig({ port: 4083, dbg: 9483 });
try {
  const t = await rig.openTab(`${rig.base}/safety`, { w: 900, h: 900, mobile: false });
  ok(await t.waitFor(`!!document.getElementById("rules-panel")`, 20000), "/safety has the Rules & sources panel");
  await t.js(`document.getElementById("rules-panel").open = true`);
  const txt = await t.js(`document.getElementById("rules-panel").innerText`);
  ok(/2010-2021/.test(txt) && /PENDING/.test(txt), "footer says the sources are old and the clinician check is PENDING");
  ok(await t.js(`document.querySelectorAll("#rules-sources li").length`) === Object.keys(DATA.meta.sources).length, "one line per cited source");
  ok(await t.js(`document.querySelectorAll("#rules-table tr[data-sign]").length`) === DATA.signs.length, "one row per lexicon sign");
  ok(await t.js(`[...document.querySelectorAll("#rules-sources a")].every((a) => /^https:/.test(a.href) && a.rel.includes("noopener"))`), "source links are https with noopener");
  ok(/NOT CITED/.test(await t.js(`document.getElementById("rules-table").innerText`)), "an uncited sign is shown as NOT CITED to a listed source, not hidden", (await t.js(`document.querySelector("tr[data-sign=P11_mood_selfharm]").innerText`)));
  ok(await t.js(`!document.getElementById("rules-approve")`), "no Approve button before a change is checked");
  await t.js(`document.getElementById("rules-panel").open = true`);
  await t.click("#rules-check");
  ok(await t.waitFor(`!!document.getElementById("rules-approve")`, 5000), "checking shows a candidate change");
  ok(/SIMULATED CHANGE/.test(await t.js(`document.getElementById("rules-change").innerText`)), "the change is labelled SIMULATED");
  ok(await t.js(`document.getElementById("rules-approve").disabled === true`), "Approve is DISABLED");
  const why = await t.js(`document.getElementById("rules-why").innerText`);
  ok(/not been run/.test(why) && /clinician/i.test(why), "the reasons say why: no run, no clinician", why);
  await t.click("#rules-approve");
  ok(await t.js(`document.getElementById("rules-approve") && document.getElementById("rules-approve").disabled`), "clicking the disabled button does nothing");
  await t.click("#rules-rollback");
  ok(/Rolled back/.test(await t.js(`document.getElementById("rules-change").innerText`)), "rollback works and says nothing else changed");
  ok(await t.js(`document.documentElement.scrollWidth <= window.innerWidth + 1`), "no horizontal scroll at 900 px");
  const off = await rig.openTab(`${rig.base}/safety?registry=off`, { w: 900, h: 900, mobile: false });
  ok(await off.waitFor(`!!document.getElementById("repair-bench")`, 20000) && await off.js(`!document.getElementById("rules-panel")`), "?registry=off removes the panel");
  ok(t.errs.length === 0, "no script error", t.errs.join("|").slice(0, 200));
} finally { process.exitCode = finish() ? 1 : 0; await rig.done(); }
