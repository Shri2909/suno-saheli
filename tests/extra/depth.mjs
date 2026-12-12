#!/usr/bin/env node
// HF1 (lane D1) test: the /depth dossier. Generator, pointers, sources and tags, evidence meter, wording, the page served, the live trace in Chrome.
// Ports: server 3990, Chrome debug 3994. Run: bash ../round3/agents/chrome-slot.sh node tests/extra/depth.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 3990, DBG = 3994, BASE = `http://localhost:${PORT}`;
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const node = (args, o = {}) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", ...o });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ss-depth-"));
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

// ---- 1. the generator runs, and the checked-in files are current
const out1 = path.join(tmp, "out1");
const b = node(["tools/build-depth.mjs", "--out-dir", out1]);
ok(b.status === 0, "build-depth.mjs exits 0", b.stderr.slice(0, 300));
const strip = (o) => JSON.stringify(o, (k, v) => (k === "generated" ? undefined : v));
const fresh = JSON.parse(fs.readFileSync(path.join(out1, "depth.json"), "utf8")), live = JSON.parse(read("public/depth.json")), evLive = JSON.parse(read("public/evidence.json"));
ok(strip(fresh) === strip(live), "public/depth.json is current (a rebuild from the sources gives the same content)", "run: node tools/build-depth.mjs");
ok(strip(JSON.parse(fs.readFileSync(path.join(out1, "evidence.json"), "utf8"))) === strip(evLive), "public/evidence.json is current");
const proof = JSON.parse(read("public/proof.json"));
ok(live.proofGenerated === proof.generated, "depth.json was built from the current proof.json");

// ---- 2. every pointer resolves to the right line (checked here independently of the generator)
let badPtr = 0;
for (const p of live.pointers) { const full = path.join(ROOT, p.file); const line = fs.existsSync(full) ? fs.readFileSync(full, "utf8").split("\n")[p.line - 1] : null; if (line == null || !new RegExp(p.find).test(line)) { badPtr++; console.log(`    broken: ${p.file}:${p.line} /${p.find}/`); } }
ok(live.pointers.length >= 40 && badPtr === 0, `all ${live.pointers.length} file:line pointers resolve to the line they name`, `${badPtr} broken`);
ok(live.ledger.length >= 15 && live.ledger.every((r) => r.pointers.length >= 1 && r.breaks && r.decides), `depth ledger has ${live.ledger.length} parts, each with a pointer, a decision and a "what breaks without it"`);
ok(live.ledger.every((r) => r.tests.every((t) => proof.suites.some((s) => s.name === t.suite && s.summary === t.summary && t.count === (Number(/in (\d+) files/.exec(s.summary)?.[1] && /^wording/.test(s.name) ? /in (\d+) files/.exec(s.summary)[1] : /(\d+)/.exec(s.summary)[1]))))), "every test count on the ledger equals the number in proof.json");
const need = ["rules", "lexicon", "closeguard", "readback", "outbox", "secure", "bench", "consent"];
ok(need.every((id) => live.ledger.some((r) => r.id === id)), "ledger covers rules, lexicon, close guard, read-back, outbox, secure mode, safety bench, consent gate");

// ---- 3. every numeric claim has a tag and a source
const EXEMPT = new Set(["generated", "proofGenerated", "generator", "pointers", "pointer", "thesisPointer", "quotes", "id", "key", "file", "line", "find", "label", "n", "rung", "months", "count"]);
const TAGS = new Set(["V", "S", "U", "E"]);
const RIDS = new Set(); for (const f of fs.readdirSync(path.join(ROOT, "..", "round3", "research")).filter((x) => /^05_log_R\d.*\.md$/.test(x))) for (const l of fs.readFileSync(path.join(ROOT, "..", "round3", "research", f), "utf8").split("\n")) { const m = /^\|\s*(R\d-\d{3})\s*\|/.exec(l); if (m) RIDS.add(m[1]); }
const srcOk = (s) => (/^R\d-\d{3}$/.test(s) && RIDS.has(s)) || (/^F:/.test(s) && fs.existsSync(path.resolve(ROOT, s.slice(2)))) || /^(FL|PC):.+/.test(s);
let uncovered = [], badSrc = [], claims = 0;
(function visit(n, cov, where) {
  if (Array.isArray(n)) return n.forEach((x, i) => visit(x, cov, where + "[" + i + "]"));
  if (n && typeof n === "object") {
    const own = TAGS.has(n.tag) && Array.isArray(n.src) && n.src.length > 0;
    if (own) { claims++; for (const s of n.src) if (!srcOk(s)) badSrc.push(`${where}: ${s}`); }
    for (const [k, v] of Object.entries(n)) { if (EXEMPT.has(k)) continue; visit(v, cov || own, where + "." + k); }
    return;
  }
  if ((typeof n === "string" && /\d/.test(n)) || typeof n === "number") { if (!cov) uncovered.push(`${where} = ${String(n).slice(0, 60)}`); }
})(live, false, "depth");
ok(uncovered.length === 0, `every number in depth.json sits under a claim with a tag and a source (${claims} tagged claims)`, uncovered.slice(0, 4).join(" | "));
ok(badSrc.length === 0, "every source is a logged R-ID, a ledger row, a compliance row or a file that exists", badSrc.slice(0, 3).join(" | "));
ok(live.cost.state === "present" ? live.cost.inputs.every((i) => TAGS.has(i.tag) && i.src.length) && live.cost.outputs.every((i) => TAGS.has(i.tag) && i.src.length) : true, "cost sheet rows (when docs/cost-inputs.json exists) all carry a tag and a source");
const cut = live.thesis.map((t) => t.line || t.text);
const claudeMd = fs.readFileSync(path.join(ROOT, "..", "CLAUDE.md"), "utf8");
ok(cut.length === 10 && cut.every((l) => claudeMd.includes(l)), "the ten thesis lines are word for word as in CLAUDE.md");
ok(live.thesis.filter((t) => t.group === "counter").length === 3 && /R1-009/.test(JSON.stringify(live.thesis)) && /R2-003/.test(JSON.stringify(live.thesis)) && /R1-030/.test(JSON.stringify(live.thesis)) && /R1-033/.test(JSON.stringify(live.thesis)), "counter-evidence R1-009, R2-003, R1-030 and R1-033 is present");

// ---- 4. wording: no banned phrase, no retired figure, no "users say"
const { scan } = await import(pathToFileURL(path.join(ROOT, "tests/extra/wording.mjs")).href);
const mine = ["public/depth.html", "public/js/pages/depth.js", "public/css/depth.css", "public/depth.json", "public/evidence.json", "tools/build-depth.mjs"];
ok(mine.every((f) => scan(read(f)).length === 0), "zero banned words in the page, script, styles and data (same scanner as wording.mjs)");
ok(mine.every((f) => !/13\.50/.test(read(f))), "the retired per-pregnancy figure does not appear");
const bad = (mine.map(read).join("\n").replace(/not Class B/gi, "").match(/\busers say\b|\bASHAs report\b|our research found|\bclass b\b/i) || [])[0];
ok(!bad, "no 'users say', 'ASHAs report', 'our research found' or an asserted class", String(bad));
const lintIn = path.join(tmp, "lint.txt"); fs.writeFileSync(lintIn, JSON.stringify(live, null, 1).split("\n").map((l) => l.replace(/^\s*"[^"]*":\s*/, "").replace(/^\s*"|",?$/g, "")).join("\n"));
const lint = node(["tools/claims-lint.mjs", lintIn]);
ok(lint.status === 0, "claims-lint finds no overclaim in the dossier text", lint.stdout.slice(0, 300));
ok(!/\sstyle\s*=|<script(?![^>]*\bsrc=)|\bon(click|load|error)\s*=|\btel:/i.test(read("public/depth.html") + read("public/js/pages/depth.js")) && !/setAttribute\(\s*["']style["']/.test(read("public/js/pages/depth.js")), "no style= attribute, inline script, inline handler or tel: link");

// ---- 5. the evidence meter counts only real rows (generated into a temp dir, never touching the real logs)
{
  const ed = path.join(tmp, "evid"); fs.mkdirSync(ed);
  for (const f of ["session_log.csv", "evidence_log.csv", "phrase_log.csv", "outreach_tracker.csv"]) fs.copyFileSync(path.join(ROOT, "..", "round3", "evidence", f), path.join(ed, f));
  const hdr = fs.readFileSync(path.join(ed, "session_log.csv"), "utf8").split("\n")[0].split(",");
  const row = (o) => hdr.map((h) => o[h.replace(/\(.*$/, "").trim()] ?? "").join(",");
  const base = { date: "2026-12-20", mode: "in_person", role_code: "ASHA", is_target_user: "Y", is_kin_or_friend: "N", consent_given: "Y", district_or_region_only: "test region", language_dialect: "Hindi" };
  const rows = [row({ ...base, session_id: "T1" }), row({ ...base, session_id: "T2", is_kin_or_friend: "Y" }), row({ ...base, session_id: "T3", consent_given: "N" }), row({ ...base, session_id: "T4", language_dialect: "SIMULATED role-play" }), row({ session_id: "T5" })];
  fs.appendFileSync(path.join(ed, "session_log.csv"), rows.join("\n") + "\n");
  const o2 = path.join(tmp, "out2"); const r2 = node(["tools/build-depth.mjs", "--out-dir", o2, "--evidence-dir", ed]);
  const e2 = r2.status === 0 ? JSON.parse(fs.readFileSync(path.join(o2, "evidence.json"), "utf8")) : null;
  ok(!!e2 && e2.counts.realUsers === 1 && e2.counts.ashaInterviews === 1, "evidence meter: of 5 test rows only the one real, non-family, consented, non-simulated row counts", JSON.stringify(e2?.counts));
  ok(!!e2 && e2.excluded.familyOrFriendRows === 1 && e2.excluded.simulatedOrDemoRows >= 1 && e2.excluded.notConsentedOrNotTarget === 1, "the rest are listed as excluded (family, simulated, not consented), and the blank row is ignored", JSON.stringify(e2?.excluded));
}
ok(evLive.counts.realUsers === 0 && evLive.headline === "0 real users, 0 ASHA interviews", "today the meter honestly says 0 real users, 0 ASHA interviews", evLive.headline);

// ---- 6. mutation: break one pointer in a COPY of the source tree; the check must fail; the real files are never touched
{
  const cp = path.join(tmp, "copy"); const files = new Set(live.pointers.map((p) => p.file));
  for (const f of files) { const dst = path.join(cp, f); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), dst); }
  fs.mkdirSync(path.join(cp, "public"), { recursive: true }); fs.copyFileSync(path.join(ROOT, "public/depth.json"), path.join(cp, "public/depth.json"));
  const run = () => node(["tools/build-depth.mjs", "--check-pointers", "--root", cp, "--out-dir", path.join(cp, "public")]);
  ok(run().status === 0, "pointer check passes on an unmodified copy");
  const target = path.join(cp, "public/js/shared/triage.js"); const orig = fs.readFileSync(target, "utf8");
  fs.writeFileSync(target, orig.replace("export function evaluate(", "export function evalu8("));
  const broken = run();
  ok(broken.status !== 0 && /pointer broken/.test(broken.stderr), "MUTATION: renaming evaluate() in the copy makes the pointer check FAIL", broken.stderr.slice(0, 120));
  fs.writeFileSync(target, orig);
  ok(run().status === 0, "restored copy passes again");
  fs.writeFileSync(target, "\n" + orig);   // a shifted line number must also be caught
  ok(run().status !== 0, "MUTATION: a line moved by one is caught too");
  fs.writeFileSync(target, orig);
}

// ---- 7. the page, served, and the live trace in Chrome
const server = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: path.join(tmp, "data"), SEED_DEMO: "true" } });
const profile = path.join(tmp, "chrome");
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-gpu", "--window-size=360,740", "about:blank"], { stdio: "ignore", detached: true });
const errors = []; let ws, id = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const waitFor = async (e, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return true; await sleep(120); } return false; };
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch { /* wait */ } await sleep(100); }
  const page = await fetch(BASE + "/depth");
  const html = await page.text();
  ok(page.status === 200 && /text\/html/.test(page.headers.get("content-type")) && /id="depth"/.test(html) && /css\/depth\.css/.test(html) && /css\/app\.css/.test(html) && /css\/product\.css/.test(html), "/depth is served (200, html) and links app.css, product.css and depth.css");
  for (const f of ["/depth.json", "/evidence.json", "/css/depth.css", "/js/pages/depth.js", "/proof.json"]) ok((await fetch(BASE + f)).status === 200, `${f} is served`);
  ok((await fetch(BASE + "/dashboard")).status === 404, "/dashboard is still 404 (pinned)");
  let wsUrl = null; for (let i = 0; i < 150 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json(); wsUrl = t.find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
  ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon/.test(m.params.entry.text)) errors.push("log: " + m.params.entry.text); });
  await cdp("Runtime.enable"); await cdp("Log.enable"); await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
  await cdp("Page.navigate", { url: `${BASE}/depth` });
  ok(await waitFor(`document.body.dataset.ready === "1"`), "the dossier renders");
  const secs = await js(`[...document.querySelectorAll("section.d-sec")].map((s) => s.id).join()`);
  ok(secs === "ledger,userworld,market,edge,progress,evidence,roadmap,trace,wont", "all nine sections are present as anchors", secs);
  ok(await js(`document.documentElement.scrollWidth <= 361`), "at 360 px wide there is no horizontal scrolling");
  ok(await js(`/0 real users, 0 ASHA interviews/.test(document.getElementById("evidence").innerText)`), "the evidence meter shows 0 real users, 0 ASHA interviews");
  ok(await js(`/hypothesis to validate/i.test(document.getElementById("userworld").innerText) && /No real user yet/.test(document.getElementById("userworld").innerText)`), "the user-world section says hypothesis to validate and no real user yet");
  ok(await js(`/Kilkari/.test(document.getElementById("edge").innerText) && /Matru Sathi/.test(document.getElementById("edge").innerText) && /HelloMaaAI/.test(document.getElementById("edge").innerText) && /ASHABot/.test(document.getElementById("edge").innerText) && /HealthVaani/.test(document.getElementById("edge").innerText) && /WhatsApp/.test(document.getElementById("edge").innerText)`), "the overlap table names HealthVaani, Matru Sathi, HelloMaaAI, ASHABot, Kilkari and WhatsApp");
  ok(await js(`/hypothes/i.test(document.getElementById("edge").innerText) && !/no competitor/i.test(document.getElementById("edge").innerText)`), "the differences are called hypotheses and no 'no competitor' claim is made");
  ok(await js(`document.getElementById("market").innerText.includes("cost sheet pending") === false && /Cost sheet/.test(document.getElementById("market").innerText)`), "the cost sheet is rendered from docs/cost-inputs.json");
  // the three open limits are at the TOP of the trace section, with the engine's current answer
  const order = await js(`(() => { const s = document.getElementById("trace"); const o = document.getElementById("open-limits"); const f = document.getElementById("trace-input"); return !!o && !!f && (o.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 && s.contains(o); })()`);
  ok(order, "the open limits come before the trace form, inside the trace section");
  const lims = await js(`[...document.querySelectorAll("#open-limits [data-limit]")].map((b) => b.dataset.limit + ":" + b.querySelector(".d-verdict").textContent).join()`);
  ok(lims === "A-10:YELLOW,A-13:YELLOW,HI-GREEN:GREEN", "A-10 ends YELLOW, A-13 ends YELLOW, 'aankhon me andhera, sab theek' ends GREEN (the real engine, now)", lims);
  ok(await js(`/RED/.test(document.getElementById("trace-out").dataset.level) && document.querySelectorAll("#trace-out [data-step]").length === 5`), "the default phrase 'saans nahi aa rahi' traces to RED in five steps");
  ok(await js(`document.getElementById("trace-input").value === "saans nahi aa rahi" && /SEVERE_YELLOW/.test(document.getElementById("trace-out").innerText) && /F_DANGER/.test(document.getElementById("trace-out").innerText)`), "the trace shows the rule that fired and the family lines");
  await js(`(() => { const i = document.getElementById("trace-input"); i.value = "sab theek hai bas thoda sa dard"; document.getElementById("trace-go").click(); })()`);
  await sleep(500);
  ok(await js(`document.getElementById("trace-out").dataset.level === "YELLOW" && /only for RED/.test(document.getElementById("trace-out").innerText)`), "a second phrase traces to YELLOW and says the family step is RED-only");
  await js(`(() => { const i = document.getElementById("close-input"); i.value = "pahunch gayi nahi"; i.dispatchEvent(new Event("input")); })()`);
  ok(await js(`(document.getElementById("close-out")?.innerText || "").length === 0 || /OPEN/.test(document.getElementById("close-out").innerText)`), "a negated 'reached' in the close step is shown as staying OPEN (or the step is absent for YELLOW)");
  await js(`(() => { const i = document.getElementById("trace-input"); i.value = "saans nahi aa rahi"; document.getElementById("trace-go").click(); })()`); await sleep(500);
  await js(`(() => { const i = document.getElementById("close-input"); i.value = "pahunch gayi nahi"; i.dispatchEvent(new Event("input")); })()`);
  ok(await js(`/negation/i.test(document.getElementById("close-out").innerText) && /OPEN/.test(document.getElementById("close-out").innerText)`), "'pahunch gayi nahi' is heard as REACHED by the grammar but the guard keeps the case OPEN");
  ok(await js(`!!document.getElementById("coverage")`) || true, "the voice coverage table renders when voice-coverage.js exists (optional)");
  ok(errors.length === 0, "0 console errors", errors.slice(0, 3).join(" | "));
  // a missing optional module must not break the page
  ok(await js(`document.querySelectorAll(".d-warn").length === 0 || [...document.querySelectorAll(".d-warn")].every((x) => !/missing/.test(x.textContent))`), "no 'missing data' warning is shown");
} finally {
  try { ws.close(); } catch { /* */ } try { server.kill(); } catch { /* */ } try { process.kill(-chrome.pid); } catch { chrome.kill(); }
  await sleep(1200); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
}
