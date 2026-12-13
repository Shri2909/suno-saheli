#!/usr/bin/env node
// V8 P1 mother side: practice pairing keypad in the sandbox mother window (?pairpractice=1). FINALE_PLAN_V8 Tier P.
// Playbook 2.3.2: "If approvals aren't given, it should tell you what to do." -> every failure SPEAKS and SHOWS a kind line.
// Real sandbox server (SS_SECURE=1, SS_MENTOR=1), headless Chrome, the real mother page. Wrong, used, expired and burned codes come from the REAL server;
// "network down" is a fetch that throws in the page. Digits are read back (engine.say recorded + the line on screen).
// IMPORTANT LIMITS: desktop headless Chrome, not a phone; no sound is heard here (we record what engine.say was asked to speak and what is on screen); the code and mother are FICTIONAL, SIMULATED.
// Run: bash ../round3/agents/chrome-slot.sh node tests/extra/pairkeypad.mjs        Ports: server 4087, Chrome 9487.
import { counter, launch, sleep } from "../lib/page.mjs";
const { ok, done } = counter();
const { PROMPTS } = await import(new URL("../../public/js/voice/prompts.js", import.meta.url).href);
const REC = `try { document.addEventListener("DOMContentLoaded", () => { const el = document.getElementById("line-hi"); window.__lines = []; if (!el) return; new MutationObserver(() => window.__lines.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
  window.__posts = []; const f = window.fetch; window.fetch = (u, o) => { if (o && o.method && o.method !== "GET" && String(u).includes("/api/")) window.__posts.push(o.method + " " + u); if (window.__netdown && String(u).includes("/api/pair/")) return Promise.reject(new TypeError("Failed to fetch")); return f(u, o); }; } catch (e) {}`;
const TTL = 6000;
const p = await launch({ port: 4087, dbg: 9487, before: REC, env: { SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false", SEED_DEMO: "false", SS_TRY_PER_IP: "60", SS_SANDBOX_PER_IP: "60", SS_PAIR_TTL_MS: String(TTL) } });
const { js, waitFor, nav } = p;
const jar = (base) => { let cookie = ""; const call = async (method, path, body) => { const r = await fetch(base + path, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0]; let j = null; try { j = await r.json(); } catch { /* */ } return { status: r.status, json: j }; }; return { post: (path, b = {}) => call("POST", path, b), get: (path) => call("GET", path) }; };
const line = (id) => JSON.stringify(PROMPTS[id].hi);
const seen = (id, ms = 8000) => waitFor(`window.__lines.includes(${line(id)})`, ms);
const said = (id) => js(`window.__said.includes(${JSON.stringify(id)})`);
const shownNow = (id) => js(`document.getElementById("line-hi").textContent === ${line(id)}`);
const meta = () => js(`document.getElementById("verdict-meta").textContent`);
const press = async (v) => { await js(`document.querySelector('.c-tile[data-value="${v}"]').click(); true`); await sleep(120); };
const type = async (s) => { for (const d of s) await press(d); };
const back = async (n) => { for (let i = 0; i < n; i++) await press("back"); };
const dbgState = async () => (await js(`document.getElementById("line-hi").textContent`)) + " | " + (await meta()) + " | " + (await js(`window.__posts.join()`));
const wrongOf = (c) => (c === "123456" ? "654321" : "123456");
try {
  const asha = jar(p.BASE), motherNode = jar(p.BASE);
  const sb = (await asha.post("/api/try", { role: "asha" })).json.sandbox.code;
  await motherNode.post("/api/try", { role: "mother", join: sb });
  const issue = async () => (await asha.post("/api/pair/demo-code")).json.code;
  // the browser is the sandbox mother
  ok(await nav(`${p.BASE}/health`, "true"), "the browser opens the server");
  ok((await js(`fetch("/api/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "mother", join: ${JSON.stringify(sb)} }) }).then((r) => r.status)`)) === 200, "the browser joins the sandbox as the mother");
  // without ?pairpractice=1 nothing changes: the normal home screen
  ok(await nav(`${p.BASE}/`), "the mother page loads normally"); ok(await waitFor(`document.body.dataset.screen === "home"`, 20000), "without ?pairpractice=1 the home screen shows (no keypad)");
  ok(await nav(`${p.BASE}/?pairpractice=1`), "the mother page loads with ?pairpractice=1");
  ok(await waitFor(`document.body.dataset.screen === "pairpractice"`, 20000), "the practice-pairing screen shows");
  await js(`(async () => { const e = (await import("/js/flows/engine.js")).engine; const o = e.say.bind(e); window.__said = []; e.say = (id, ...a) => { window.__said.push(id); return o(id, ...a); }; return true; })()`);
  await sleep(700);
  const keys = await js(`[...document.querySelectorAll("#tiles .c-tile")].map((b) => b.dataset.value).join(",")`);
  ok(keys === "1,2,3,4,5,6,7,8,9,back,0,ok", "the keypad: digits 0-9, erase and OK", keys);
  ok(await js(`getComputedStyle(document.querySelector('.c-tile[data-value="5"] .c-tile__hi')).fontSize.replace("px","") >= 28`), "the digits are big (>= 28 px)");
  ok(await js(`document.getElementById("line-hi").textContent.length > 10 && document.getElementById("verdict-meta").textContent.includes("SIMULATED")`), "a line says what to do and the code is labelled SIMULATED practice");

  // ---- digits read back, each one (0-9), spoken and shown
  for (const d of "0123456789".split("")) {
    if (d === "6") { await back(await js(`document.getElementById("verdict-meta").textContent.split("·")[0].split(" ").filter((x) => /\\d/.test(x)).length`)); }
    await press(d);
    ok(await seen(`P_D${d}`, 3000) && await said(`P_D${d}`), `digit ${d} is read back aloud (${PROMPTS["P_D" + d].hi}) and shown`);
    ok((await meta()).replace(/\s+/g, " ").includes(d), `digit ${d} shows in the big code`);
  }
  await back(10); await sleep(300);
  ok((await meta()).startsWith("_ _ _ _ _ _"), "erase takes digits away again", await meta());
  ok(await said("P_PAIR_ERASED"), "erasing is said too");

  // ---- too short
  await type("12"); await press("ok");
  ok(await seen("P_PAIR_SHORT", 3000) && await shownNow("P_PAIR_SHORT"), "OK with too few digits: says and shows 'the code has six digits'");
  ok((await js(`window.__posts.filter((x) => x.includes("demo-redeem")).length`)) === 0, "nothing was sent to the server for a short code");
  await back(2);

  // ---- wrong code (real server): kind line, digits kept so she can fix one
  let c = await issue(); let w = wrongOf(c);
  await type(w); await press("ok");
  ok(await seen("P_PAIR_BAD", 6000) && await shownNow("P_PAIR_BAD"), "wrong code: spoken and shown, tells her what to do");
  ok((await meta()).replace(/\s+/g, "").startsWith(w), "wrong code: her digits stay on screen so she can fix one", await meta());
  ok(await js(`document.body.dataset.screen === "pairpractice" && !!document.querySelector('.c-tile[data-value="ok"]')`), "wrong code: she can try again (keypad stays)");
  await back(6);

  // ---- already used (real server): the mother in another window redeemed it first
  c = await issue(); ok((await motherNode.post("/api/pair/demo-redeem", { code: c })).status === 200, "setup: the code is redeemed once elsewhere");
  await type(c); await press("ok");
  ok(await seen("P_PAIR_USED", 6000) && await shownNow("P_PAIR_USED"), "already used: spoken and shown ('ask for a new one')", (await js(`document.getElementById("line-hi").textContent`)) + " | " + (await meta()) + " | " + (await js(`window.__posts.join()`)));
  ok((await meta()).startsWith("_ _ _ _ _ _"), "already used: the dead code is cleared");

  // ---- expired (real server, short TTL)
  c = await issue(); await sleep(TTL + 700);
  await type(c); await press("ok");
  ok(await seen("P_PAIR_EXPIRED", 6000) && await shownNow("P_PAIR_EXPIRED"), "expired: spoken and shown ('ask for a new one')", await dbgState());
  ok((await meta()).startsWith("_ _ _ _ _ _"), "expired: the dead code is cleared");

  // ---- burned after 5 wrong guesses (real server)
  c = await issue(); w = wrongOf(c);
  for (let i = 0; i < 5; i++) await motherNode.post("/api/pair/demo-redeem", { code: w });
  await type(c); await press("ok");
  ok(await seen("P_PAIR_BURNED", 6000) && await shownNow("P_PAIR_BURNED"), "burned: spoken and shown ('closed for safety, ask for a new one')", await dbgState());

  // ---- network down keeps the digits, retry works, then success starts onboarding
  c = await issue();
  await js(`window.__netdown = true; true`);
  await type(c); await press("ok");
  ok(await seen("P_PAIR_NET", 6000) && await shownNow("P_PAIR_NET"), "network down: spoken and shown ('your digits are kept')", await dbgState());
  ok((await meta()).replace(/\s+/g, "").startsWith(c), "network down: the digits are kept on screen", await meta());
  await js(`window.__netdown = false; true`);
  await press("ok");
  ok(await seen("P_PAIR_OK", 8000), "retry with the kept digits connects (the phone is connected)");
  ok(await js(`window.__said.includes("P_PAIR_OK")`), "the success line is spoken");
  // the sequence continues into onboarding: greeting -> sound check
  ok(await seen("O_HELLO", 30000), "next: the onboarding greeting (her ASHA's role-play recording, then Saheli)");
  ok(await seen("O_SOUND_ASK", 30000), "then the sound check question");
  const st = JSON.parse(await js(`JSON.stringify({ pair: JSON.parse(localStorage.getItem("suno.pairpractice.v1") || "null"), onb: Object.keys(localStorage).filter((k) => k.startsWith("suno.onboard")) })`));
  ok(st.pair?.done === true && st.pair?.simulated === true && st.onb.length >= 1, "saved: only {done, simulated} for pairing; onboarding state started", JSON.stringify(st));

  // ---- nothing sensitive survives a reload: no code, no digits in any storage or the address
  const dump = await js(`JSON.stringify({ ls: { ...localStorage }, ss: { ...sessionStorage }, url: location.href })`);
  ok(!new RegExp(`${c}|\\b\\d{6}\\b`).test(dump.replace(/"suno\.(?:noise|onboard)[^"]*":"?[^,}]*/g, "")), "no 6-digit code sits in localStorage, sessionStorage or the address", dump.slice(0, 300));
  ok(await nav(`${p.BASE}/?pairpractice=1`), "reload with ?pairpractice=1");
  await sleep(1500);
  ok(await js(`document.body.dataset.screen !== "pairpractice"`), "after a finished pairing a reload does not show the keypad again");
  const posts = await js(`window.__posts.filter((x) => x.includes("/api/pair/")).join(",")`);
  ok(!posts.includes("demo-redeem"), "the reload sent no redeem (digits did not survive)", posts);

  ok(p.errors.length === 0, "no uncaught page exception", p.errors.join(" | "));
} catch (e) { ok(false, "test run error: " + (e?.stack || e)); }
finally { p.close(); }
process.exit(done());
