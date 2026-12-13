#!/usr/bin/env node
// WELCOME (13 Dec, "One Loop, Two Doors"): the first page /welcome. Name + promise + ONE picture + exactly two doors (mother, ASHA), no codes, no forms.
// Playbook 2.3.11 "too many entry points"; 2.3.2 "If approvals aren't given, it should tell you what to do."; 1.2.13 "Frequency, motivation, and think about reach." (the ASHA door).
// Ports: server 4061 (mentor) and 4062 (open mode), Chrome 9461 and 9462. usage: bash ../round3/agents/chrome-slot.sh node tests/extra/welcome.mjs
import fs from "node:fs"; import path from "node:path";
import { startRig, makeCheck, sleep, ROOT } from "./lib/pharness.mjs";
const { ok, finish } = makeCheck("welcome");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

// ---- static: the page, the picture, the rules every page here obeys
const html = read("public/welcome.html"), js = read("public/js/pages/welcome.js");
ok(/सुनो सहेली/.test(html) && /Suno Saheli/.test(html), "the name is on the page, in Hindi and in English");
ok(/उसकी आवाज़, इलाज तक/.test(html) && /Her voice, all the way to care/.test(html), "the tagline is on the page");
ok((html.match(/class="w-fig__img"/g) || []).length === 1 && /il-journey\.svg/.test(html), "exactly ONE hero picture: the danger-sign-to-care strip");
ok((html.match(/class="w-door\b/g) || []).length === 2 && /id="door-mother"/.test(html) && /id="door-asha"/.test(html), "exactly two doors: mother and ASHA");
ok(!/\sstyle=/.test(html) && !/<style/i.test(html) && !/<script(?![^>]*\bsrc=)/i.test(html) && !/\son[a-z]+=/i.test(html), "no inline style, script or handler (CSP)");
ok(!/tel:/.test(html + js), "no tel: link");
ok(!/https?:\/\//.test(html.replace(/xmlns="[^"]*"/g, "")), "no external URL in the page");
for (const m of html.matchAll(/<img\b[^>]*>/gi)) ok(/\balt=/.test(m[0]) && /\bwidth=/.test(m[0]) && /\bheight=/.test(m[0]), `<img> has alt, width and height: ${m[0].slice(0, 60)}`);
const svg = read("public/icons/il-journey.svg");
ok(Buffer.byteLength(svg) < 8192, `il-journey.svg is under 8 KB (${Buffer.byteLength(svg)})`);
ok(!/<script|<style|foreignObject|<image|https?:\/\/(?!www\.w3\.org)/i.test(svg), "il-journey.svg has no script, style, foreignObject, image or external URL");
ok(!/\d{2,}\s*%|\b\d[\d,]*\s*(women|mothers|deaths|ASHAs)\b/i.test(html), "no statistic on the first page (our own copy only)");
ok(/DRAFT/.test(html) && /no native Hindi speaker/.test(html), "the lines are marked DRAFT for a native speaker");
ok(/\/welcome/.test(read("server/server.js")), "/welcome is registered in server PAGES");

// ---- runtime, mentor mode (a door starts the throwaway demo)
const rig = await startRig({ port: 4061, dbg: 9461, width: 1280, height: 800 });
const rig2 = await startRig({ port: 4062, dbg: 9462, mentor: false, env: { SS_WELCOME: "1" }, width: 1280, height: 800 });
const desk = { w: 1280, h: 800, mobile: false };
try {
  const t = await rig.openTab(`${rig.base}/welcome`, desk);
  ok(await t.waitFor(`document.body.dataset.ready === "1"`, 20000), "mentor mode: the page is ready (self-check finished)");
  const check = await t.js(`document.getElementById("w-check").textContent`);
  ok(check && check.trim() !== "…" && /[A-Za-z]/.test(check), "the self-check says one plain sentence about this device", check);
  const vis = await t.js(`(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); const a = r("door-mother"), b = r("door-asha"); return JSON.stringify({ am: a.bottom <= innerHeight, bm: b.bottom <= innerHeight, ah: a.height, bh: b.height }); })()`);
  const v = JSON.parse(vis);
  ok(v.am && v.bm, "at 1280x800 both doors are visible without scrolling", vis);
  ok(v.ah >= 96 && v.bh >= 96, "both doors are big targets (>= 96 px tall)", vis);
  const body = await t.js(`document.getElementById("welcome").innerText`);
  ok(!/\b[A-Z]{5}\b/.test(body.replace(/DRAFT|ASHA|SMS/g, "")) && !/PIN|code|कोड/i.test(body), "no demo code, PIN or join box on the first page");
  ok((await t.js(`document.querySelectorAll("#welcome input, #welcome form").length`)) === 0, "no form field on the first page");
  const first = await t.js(`(() => { const c = [...document.querySelectorAll("#welcome button, #welcome a")]; return c[0] && c[0].id; })()`);
  ok(first === "door-mother", "the mother's door is the first control", String(first));
  ok((await t.js(`document.getElementById("w-more").open`)) === false, "reviewer links are folded away under the dots");
  ok(await t.js(`!!document.querySelector('#w-more a[href="/safety"]') && !!document.querySelector('#w-more a[href="/depth"]') && !!document.querySelector('#w-more a[href="/demo"]')`), "reviewer pages are one tap away under the dots");
  await t.click("#door-mother");
  ok(await t.waitFor(`location.pathname === "/" && !!document.getElementById("try-bar-code")`, 25000), "ONE tap on the mother's door: her screen, inside a demo (mentor mode)");
  ok(t.errs.length === 0, "no console exception on the welcome page or after the door", t.errs.join("|").slice(0, 160));

  const ta = await rig.openTab(`${rig.alt}/welcome`, desk);
  await ta.waitFor(`document.body.dataset.ready === "1"`, 20000);
  await ta.click("#door-asha");
  ok(await ta.waitFor(`location.pathname === "/asha" && !!document.getElementById("btn-round")`, 25000), "ONE tap on the ASHA's door: her day screen with the spoken round button");

  // a failing server start is said in words, and the doors come back (nothing dead-ends)
  const pre = `const of = window.fetch; window.fetch = (u, o) => String(u).includes("/api/try") ? Promise.resolve(new Response(JSON.stringify({ message: "Too many demo starts from this network. Wait a few minutes." }), { status: 429, headers: { "content-type": "application/json" } })) : of(u, o);`;
  const tf = await rig.openTab(`${rig.base}/welcome`, { ...desk, pre });
  await tf.waitFor(`document.body.dataset.ready === "1"`, 20000);
  await tf.click("#door-mother");
  ok(await tf.waitFor(`!document.getElementById("w-err").hidden && /Too many demo starts/.test(document.getElementById("w-err").textContent)`, 8000), "a refused start is said in plain words");
  ok(await tf.js(`!document.getElementById("door-mother").disabled && !document.getElementById("door-asha").disabled`), "after a refusal both doors are tappable again");
  ok(await tf.js(`location.pathname === "/welcome"`), "and the visitor stays on the first page");

  // the self-check only ADDS a sentence: with speaking switched off both doors still work and the sentence says why
  const to = await rig.openTab(`${rig.base}/welcome?voice=off`, desk);
  await to.waitFor(`document.body.dataset.ready === "1"`, 20000);
  ok(await to.js(`document.getElementById("w-check").dataset.state === "warn" && /switched off|तस्वीर/.test(document.getElementById("w-check").textContent)`), "speaking off: the page says so and points to pictures");
  ok(await to.js(`!document.getElementById("door-mother").disabled && !document.getElementById("door-asha").disabled`), "speaking off: both doors still work");

  // SS_WELCOME is opt-in: off = "/" is the app (every other test depends on that); on = a first-time visitor (no cookie, no query) is sent to the first page
  const r1 = await fetch(`${rig.base}/`, { redirect: "manual" });
  ok(r1.status === 200, "default: '/' is still the app (no redirect)", String(r1.status));
  const r2 = await fetch(`${rig2.base}/`, { redirect: "manual" });
  ok(r2.status === 302 && r2.headers.get("location") === "/welcome", "SS_WELCOME=1: a first-time visitor to '/' is sent to /welcome", `${r2.status} ${r2.headers.get("location")}`);
  const r3 = await fetch(`${rig2.base}/?app=1`, { redirect: "manual" });
  const r4 = await fetch(`${rig2.base}/`, { redirect: "manual", headers: { cookie: "x=1" } });
  ok(r3.status === 200 && r4.status === 200, "SS_WELCOME=1: '/?app=1' and a visitor who has a cookie get the app, so a door never loops", `${r3.status} ${r4.status}`);

  // ---- runtime, open mode (the presenter's laptop): a door just opens the app, no demo code, no second window
  const t2 = await rig2.openTab(`${rig2.base}/welcome`, desk);
  await t2.waitFor(`document.body.dataset.ready === "1"`, 20000);
  await t2.click("#door-mother");
  ok(await t2.waitFor(`location.pathname === "/" && /app=1/.test(location.search) && !!document.getElementById("orb")`, 20000), "open mode: the mother's door shows the big mic circle, intro skipped");
  ok(await t2.js(`!document.getElementById("try-bar")`), "open mode: no demo bar, no code");
  const t3 = await rig2.openTab(`${rig2.base}/welcome`, desk);
  await t3.waitFor(`document.body.dataset.ready === "1"`, 20000);
  await t3.click("#door-asha");
  ok(await t3.waitFor(`location.pathname === "/asha" && !!document.getElementById("btn-round")`, 20000), "open mode: the ASHA's door shows her screen");
  await sleep(200);
} catch (e) { ok(false, "test crashed", String(e?.stack || e).slice(0, 300)); }
finally { await rig.done(); await rig2.done(); }
process.exit(finish() ? 1 : 0);
