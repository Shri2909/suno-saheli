#!/usr/bin/env node
// CALM HOME (13 Dec, "One Loop, Two Doors" phase 2): with ?calm=1 (what /welcome opens) the mother's home screen shows ONE question and ONE big circle.
// Playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."; 2.3.11 "too many entry points". Nothing is removed from the page, only hidden on the home screen.
// Ports: server 4063, Chrome 9463. usage: bash ../round3/agents/chrome-slot.sh node tests/extra/calm.mjs
import fs from "node:fs"; import path from "node:path";
import { startRig, makeCheck, sleep, ROOT } from "./lib/pharness.mjs";
const { ok, finish } = makeCheck("calm");
const css = fs.readFileSync(path.join(ROOT, "public/css/calm.css"), "utf8");
ok(!/\sstyle=/.test(fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8")), "index.html still has no inline style");
ok(/data-calm="1"\]\[data-screen="home"\]/.test(css), "calm.css only hides things on the HOME screen");
ok(!/#orb|\.c-orb|#chips|\.c-chips|btn-call102|#hdr-102|#typed/.test(css), "calm.css never hides the mic circle, the chips, 102 or the typed box");
const rig = await startRig({ port: 4063, dbg: 9463, mentor: false });
const vis = (t, sel) => t.js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== "none" && c.visibility !== "hidden"; })()`);
const inView = (t, sel) => t.js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`);
try {
  for (const [name, dims] of [["laptop 1280x800", { w: 1280, h: 800, mobile: false }], ["phone 390x844", { w: 390, h: 844, mobile: true }]]) {
    const t = await rig.openTab(`${rig.base}/?app=1&calm=1`, dims);
    ok(await t.waitFor(`document.body.dataset.screen === "home" && !!document.getElementById("orb")`, 20000), `${name}: home screen is up`);
    await sleep(600);
    ok(await t.js(`document.body.dataset.calm === "1"`), `${name}: calm flag is on`);
    for (const sel of [".c-roles", "#loop-rail", "#status", ".c-demo102-band", ".c-tagline"]) ok(!(await vis(t, sel)), `${name}: ${sel} is hidden on the calm home`);
    ok(await vis(t, "#orb") && await inView(t, "#orb"), `${name}: the big mic circle is visible without scrolling`);
    ok(await vis(t, "#hdr-102"), `${name}: the 102 button is still there`);
    ok(await vis(t, "#line-hi"), `${name}: the one spoken question is on screen`);
    const n = await t.js(`[...document.querySelectorAll("button, a[href], input, summary")].filter((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== "none" && c.visibility !== "hidden"; }).length`);
    ok(n <= 9, `${name}: at most 9 visible controls on the home screen (was 10 before calm)`, String(n));
    await t.close();
  }
  // plain /?app=1 is unchanged (every other test and the judge view depend on it)
  const p = await rig.openTab(`${rig.base}/?app=1`, { w: 1280, h: 800, mobile: false });
  await p.waitFor(`document.body.dataset.screen === "home" && !!document.getElementById("orb")`, 20000);
  await sleep(500);
  ok((await p.js(`document.body.dataset.calm || ""`)) === "" && await vis(p, ".c-roles") && await vis(p, "#loop-rail"), "without ?calm=1 the role tabs and loop rail are still shown (unchanged)");
  await p.close();
  // when a case starts the furniture that explains progress comes back (loop rail), and the wide screen keeps the role tabs hidden
  const c = await rig.openTab(`${rig.base}/?app=1&calm=1&stt=off`, { w: 1280, h: 800, mobile: false });
  await c.waitFor(`document.body.dataset.screen === "home" && !!document.querySelector("#chips button")`, 20000);
  await c.click("#chips button");
  ok(await c.waitFor(`document.body.dataset.screen !== "home"`, 20000), "tapping the try-saying chip leaves the home screen");
  ok(await c.waitFor(`getComputedStyle(document.getElementById("loop-rail")).display !== "none"`, 8000), "once a case starts the 5-step loop rail is shown again");
  ok(await c.js(`getComputedStyle(document.querySelector(".c-roles")).display === "none"`), "on a wide screen the role tabs stay hidden (the ASHA phone is docked)");
  ok(c.errs.length === 0, "no console exception", c.errs.join("|").slice(0, 160));
} catch (e) { ok(false, "test crashed", String(e?.stack || e).slice(0, 300)); }
finally { await rig.done(); }
process.exit(finish() ? 1 : 0);
