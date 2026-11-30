#!/usr/bin/env node
// Suno Saheli — zero-dependency test runner (D09 §12). `npm test`
//   node tests/run.mjs                 all suites
//   node tests/run.mjs --only=golden   unit | golden | fuzz | smoke | static
//   node tests/run.mjs --table         print the README golden table (markdown)
// Exit code 1 on any failure. Never weaken an expectation to make it pass (D12 §3.2).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}`));
const only = arg("only")?.split("=")[1];
const run = (name) => !only || only === name;

const { parse, normalize } = await import("../public/js/shared/nlu.js");
const { evaluate, nextQuestion, isRedNow } = await import("../public/js/shared/triage.js");
const { SCREENING, SIGNS, SIGN_BY_CODE, phraseCount } = await import("../public/js/shared/lexicon.js");
const { GOLDEN, runGolden } = await import("../public/js/shared/golden.js");
const { match, keypad } = await import("../public/js/shared/intents.js");
const ids = await import("../public/js/shared/ids.js");
const CL = await import("../public/js/shared/caselogic.js");
const { buildSeed } = await import("../public/js/shared/seed.js");

let failed = 0, passed = 0;
const ok = (cond, name, detail = "") => {
  if (cond) passed++;
  else { failed++; console.log(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
};
const eqSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const NOW = Date.UTC(2026, 10, 30, 6, 0, 0);

if (arg("table")) {
  const r = runGolden({ parse, evaluate, screening: SCREENING });
  console.log("| Dialect group | Cases | Pass |\n|---|---|---|");
  for (const [d, v] of Object.entries(r.byDialect)) console.log(`| ${d} | ${v.total} | ${v.pass} |`);
  console.log(`| **All** | **${r.total}** | **${r.pass}** |\n\nFalse GREEN: **${r.falseGreen}** · phrases known to the matcher: **${phraseCount()}**`);
  process.exit(0);
}

// ---------------------------------------------------------------- unit
if (run("unit")) {
  console.log("unit");
  // case logic on the seed (U-CL1..7)
  const state = { cases: {}, followups: {}, barriers: {}, escalations: {}, consents: {}, actions: {}, clips: {} };
  for (const { kind, data } of buildSeed(NOW)) state[kind][data.id] = data;
  const esc = CL.computeEscalations(state, NOW).map((e) => e.id).sort();
  ok(eqSet(esc, ["e_c_seed03_red_not_reached", "e_c_seed05_red_no_ack", "e_c_seed06_yellow_48h", "e_c_seed11_red_not_reached", "e_c_seed12_yellow_48h"]), "U-CL1 seed escalations = 5", esc.join(","));
  const esc24 = CL.computeEscalations(state, NOW + 24 * CL.HOUR).map((e) => e.id);
  ok(esc24.includes("e_c_seed01_red_no_ack") && esc24.includes("e_c_seed01_red_not_reached"), "U-CL2 +24h escalates c_seed01");
  const rekha = CL.riskSort(state, Object.values(state.cases).filter((c) => c.ashaId === "asha_rekha"), NOW).map((c) => c.id);
  ok(rekha.join() === "c_seed03,c_seed01,c_seed04,c_seed02", "U-CL3 Rekha risk order Meena, Priya, Pooja, Kiran", rekha.join());
  ok(JSON.stringify(CL.barrierStats(state)) === JSON.stringify({ money: 1, family_refused: 1, transport: 1, no_one_home: 1, fear: 1 }), "U-CL4 barrierStats");
  ok(CL.incentiveFor(state, "asha_rekha") === 200, "U-CL5 incentive ₹200", String(CL.incentiveFor(state, "asha_rekha")));
  const s2 = structuredClone(state);
  s2.cases.c_live0001 = { id: "c_live0001", level: "RED", createdAt: NOW, ashaId: "asha_rekha" };
  s2.actions.a_n1xx = { id: "a_n1xx", caseId: "c_live0001", type: "family_no", at: NOW };
  s2.actions.a_n2xx = { id: "a_n2xx", caseId: "c_live0001", type: "family_no", at: NOW };
  ok(CL.computeEscalations(s2, NOW).some((e) => e.id === "e_c_live0001_family_refused"), "U-CL6 two family_no escalate");
  ok(!esc.includes("e_c_seed11_red_no_ack"), "U-CL7 ASHA follow-up counts as ack (C-05)");

  // data store (U-DB1..8)
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "suno-unit-"));
  const { Store } = await import("../server/db.js");
  const st = new Store();
  st.apply([{ kind: "cases", data: { id: "c_unit0001", level: "RED", updatedAt: 5, evil: "x" } }]);
  ok(!("evil" in st.state.cases.c_unit0001), "U-DB1 unknown field dropped");
  st.apply([{ kind: "cases", data: { id: "c_unit0001", level: "YELLOW", updatedAt: 1 } }]);
  ok(st.state.cases.c_unit0001.level === "RED", "U-DB2 older updatedAt ignored");
  st.apply([{ kind: "barriers", data: { id: "b_unit0001", caseId: "c_unit0001", type: "money", at: 1 } }]);
  st.apply([{ kind: "barriers", data: { id: "b_unit0001", caseId: "c_unit0001", type: "fear", at: 2 } }]);
  ok(st.state.barriers.b_unit0001.type === "money", "U-DB3 child first write wins");
  ok(st.apply([{ kind: "cases", data: { id: "x", level: "RED" } }]).rejected[0]?.reason === "bad id", "U-DB4 bad id");
  ok(st.apply([{ kind: "followups", data: { id: "f_unit0001", caseId: "c_unit0001", reached: true, at: 1 } }]).rejected[0]?.reason === "facility required", "U-DB5 facility required");
  ok(st.apply([{ kind: "cases", data: { id: "c_unit0002", level: "PURPLE" } }]).rejected[0]?.reason === "bad level", "U-DB6 bad level");
  const st2 = new Store(); st2.reset();
  const r7 = st2.apply(buildSeed(NOW));
  ok(r7.accepted.length === 40 && r7.rejected.length === 0, "U-DB7 seed 40 accepted", `${r7.accepted.length}/${r7.rejected.length}`);
  const before = st2.state.clockOffsetMs;
  let threw = false; try { st2.setClock({ skipHours: "x" }); } catch { threw = true; }
  ok(threw && st2.state.clockOffsetMs === before, "U-DB8 bad clock rejected (C-14)");
  st.flush(); st2.flush();

  // ids (U-ID1)
  const set = new Set();
  for (let i = 0; i < 1000; i++) { set.add(ids.newId("c", NOW)); set.add(ids.clipId(NOW)); }
  ok(set.size === 2000 && [...set].every((x) => ids.isId(x)) && [...set].filter((x) => x.startsWith("v_")).every(ids.isClipId), "U-ID1 ids valid + unique");

  // intents (U-INT)
  ok(match("G_YN", "haan").intent === "YES" && match("G_YN", "nahi").intent === "NO" && match("G_YN", "pata nahi").intent === "UNSURE", "U-INT yes/no/unsure");
  ok(match("G_YN", "हाँ… नहीं नहीं").intent === "NO", "U-INT contradiction: last wins");
  ok(match("G_YN", "theek hai").intent === null && match("G_YN", "theek hai", { readback: true }).intent === "YES", "U-INT theek hai only as read-back");
  const close = match("G_CLOSE", "PHC pahunch gayi");
  ok(close.intent === "REACHED" && close.slot === "phc", "U-INT close REACHED phc", JSON.stringify(close));
  ok(match("G_CLOSE", "pahunch gayi").intent === "REACHED" && match("G_CLOSE", "pahunch gayi").slot === null, "U-INT 'pahunch gayi' alone has no facility");
  const nr = match("G_CLOSE", "nahi gayi, paise nahi");
  ok(nr.intent === "NOT_REACHED" && nr.slot === "money", "U-INT not reached + money", JSON.stringify(nr));
  ok(match("G_FACILITY", "sadar aspatal").slot === "district_hospital", "U-INT sadar -> district hospital");
  for (const w of ["ruko", "bas", "रुको", "stop"]) ok(match("G_FAM", w).intent !== "STOP", `U-INT G_FAM never STOP (${w})`);
  ok(match("G_FAM", "subah dekhenge").intent === "OBJ_MORNING" && match("G_FAM", "haan le ja rahe hain").intent === "FAMILY_YES", "U-INT family objection / yes");
  const kp = keypad("G_BAR", "2");
  ok(kp.intent === "BARRIER" && kp.slot === "transport", "U-INT keypad G_BAR 2 = transport");
  ok(match("G_GROUP", "haan khoon aa raha").intent === "SIGN" && match("G_GROUP", "khoon nahi").intent === "NO", "U-INT group SIGN / negated NO");

  // D12 §4 2c NLU assertions
  const p1 = parse("सिर में तेज़ दर्द और धुंधला दिख रहा है");
  ok(eqSet(p1.signs, ["headache", "blurred_vision"]), "NLU headache + blurred vision (Devanagari)", p1.signs.join());
  ok(parse("khoon nahi aa raha").negated.includes("bleeding"), "NLU negated bleeding");
  ok(parse("pata nahi").hedged === true, "NLU 'pata nahi' hedged");
  const p4 = parse("safed paani aa raha hai");
  ok(p4.signs.length === 0 && eqSet(p4.unsure, ["leaking"]), "NLU safed paani -> unsure leaking");
  ok(isRedNow(["bleeding"], 8) && isRedNow(["headache", "blurred_vision"], 8) && !isRedNow(["fever"], 8), "isRedNow");
  ok(nextQuestion({ signs: [], months: 8 }) === "M_Q_GROUP" && nextQuestion({ signs: [], group: "NO", screen: {}, months: 8 }) === "M_Q_S1", "nextQuestion order");
  ok(SIGNS.length === 15, "15 antenatal signs (14 LEX + presenting part)");

  // prompts (D05 §13.1): every id the code speaks exists; D00 §5.2 anchors exist; ≤ 2 sentences per Hindi line
  const { PROMPTS, ALIASES } = await import("../public/js/voice/prompts.js");
  const has = (id) => !!PROMPTS[ALIASES[id] ?? id];
  const used = new Set();
  for (const f of ["public/js/flows/mother.js", "public/js/flows/family.js", "public/js/flows/round.js", "public/js/flows/engine.js", "public/js/pages/asha.js", "public/js/pages/mother.js"]) {
    for (const m of fs.readFileSync(path.join(ROOT, f), "utf8").matchAll(/["'`]((?:M|F|A|E|X|S)_[A-Z0-9_]+)["'`]/g)) used.add(m[1]);
  }
  for (const q of SCREENING) { used.add(q.prompt); used.add(`${q.prompt}_R1`); }
  const missing = [...used].filter((id) => !has(id));
  ok(missing.length === 0, `every spoken prompt id exists (${used.size} used)`, missing.join(", "));
  const ANCHORS = ["M_HOME_PROMPT", "M_Q_GROUP", "M_GREEN_CONFIRM", "M_RED", "M_RED_CALLOUT", "M_YELLOW", "M_GREEN", "M_102_SAY", "M_BARRIER_Q", "M_BAR_MONEY", "M_BAR_TRANSPORT", "M_BAR_FAMILY", "M_BAR_NOONE", "M_BAR_FEAR", "M_SENT", "F_SPEAKER", "F_ASHA_INTRO", "F_ASHA_FALLBACK", "F_FIRM", "X_DISCLAIMER", ...SCREENING.map((q) => q.prompt)];
  ok(ANCHORS.every(has), "D00 §5.2 anchor prompts exist", ANCHORS.filter((a) => !has(a)).join(", "));
  ok(PROMPTS.F_FIRM.hi.includes("सुबह तक इंतज़ार ख़तरनाक है") && PROMPTS.F_SPEAKER.hi.includes("स्पीकर ऑन कीजिए"), "verbatim anchors F_FIRM / F_SPEAKER unchanged");
  const long = Object.values(PROMPTS).filter((p) => !p.showOnly && p.id !== "ASHA_REKHA_MSG" && (p.hi.match(/[।?!]/g) || []).length > 2).map((p) => p.id);
  ok(long.length === 0, "every spoken Hindi line has ≤ 2 sentences", long.join(", "));
  ok(Object.values(ALIASES).every((t) => PROMPTS[t]), "every prompt alias resolves");
  // one voice, always: every recorded-tier line must have its MP3 (else it falls back to a different browser voice)
  const manifest = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "public/audio/manifest.json"), "utf8")).files);
  const noMp3 = Object.values(PROMPTS).filter((p) => (p.src === "mp3" || p.src === "mp3+slot") && !manifest.has(`${p.id}.mp3`)).map((p) => p.id);
  ok(noMp3.length === 0 && manifest.has("ASHA_REKHA_MSG.mp3"), `every recorded line has its MP3 (${manifest.size} files)`, noMp3.join(", "));
  const BAD = ["vision", "labour", "discharge", "danger_unspecified"];
  ok(SIGNS.every((s) => !BAD.includes(s.code)), "no non-D00 codes");
}

// ---------------------------------------------------------------- golden
if (run("golden")) {
  const r = runGolden({ parse, evaluate, screening: SCREENING });
  console.log(`golden ${r.pass}/${r.total} pass · false GREEN ${r.falseGreen}`);
  for (const f of r.failures) console.log(`  ✗ ${f.id} want ${f.expect} [${f.wantSigns}] got ${f.got} [${f.gotSigns}] (${f.reasons}) "${f.text}"`);
  ok(r.pass === r.total, "golden all pass");
  ok(r.falseGreen === 0, "golden false GREEN = 0");
  ok(r.total >= 40 && Object.values(r.byDialect).every((d) => d.total >= 5), "golden ≥40 cases, ≥5 per dialect");

  // Clinical regression (30 Nov review): phrases a clinician typed that were misread. Level after free speech alone.
  // RED = red at once; YELLOW = a sign, not red; NONE = no sign heard (the group question + screening follow).
  const REG = [
    ["khoon nahi ruk raha", "RED", 8], ["खून नहीं रुक रहा", "RED", 8], ["bleeding hai pain nahi hai", "RED", 8],
    ["no pain, bleeding heavy", "RED", 8], ["रक्तस्राव हो रहा है", "RED", 8], ["I can't breathe", "RED", 8],
    ["no fever, but can't breathe", "RED", 8], ["saans nahi le pa rahi", "RED", 8], ["baby isn't moving since morning", "RED", 8],
    ["I can't feel the baby move", "RED", 8], ["aankhon ke aage andhera chha raha hai", "RED", 8], ["paani toot gaya", "RED", 9],
    ["dard shuru ho gaya hai", "RED", 8], ["bachche ka haath bahar aa gaya", "RED", 9], ["sir mein bahut tez dard hai", "RED", 8],
    ["tez bukhar hai", "RED", 8], ["aankh upar chadh gayi", "RED", 8],
    ["saans phool rahi hai", "YELLOW", 8], ["pet dukhat ba", "YELLOW", 8], ["sir mein dard hai", "YELLOW", 8],
    ["bukhar nahi hai, chakkar nahi aa rahe", "NONE", 8], ["khoon nahi aa raha", "NONE", 8], ["no bleeding", "NONE", 8],
  ];
  const level = (t, m) => { const p = parse(t, { months: m }); return isRedNow(p.signs, m, p.severe) ? "RED" : p.signs.length ? "YELLOW" : "NONE"; };
  const bad = REG.filter(([t, want, m]) => level(t, m) !== want).map(([t, want, m]) => `"${t}" want ${want} got ${level(t, m)}`);
  ok(bad.length === 0, `clinical regression ${REG.length - bad.length}/${REG.length}`, bad.join("; "));
  ok(!parse("bleeding hai pain nahi hai").negated.includes("bleeding") && !parse("khoon nahi ruk raha").negated.includes("bleeding"), "negation never crosses to another sign");
}

// ---------------------------------------------------------------- fuzz
if (run("fuzz")) {
  let seed = 20261129;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const codes = SIGNS.map((s) => s.code), ANS = ["YES", "NO", "UNSURE"];
  let good = 0;
  for (let i = 0; i < 5000; i++) {
    const signs = codes.filter(() => rnd() < 0.08);
    const screen = {};
    for (const q of ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"]) if (rnd() < 0.85) screen[q] = rnd() < 0.85 ? "NO" : pick(ANS);
    const input = {
      signs, unsure: rnd() < 0.1 ? ["leaking"] : [], hedged: rnd() < 0.1, severe: signs.filter(() => rnd() < 0.3),
      months: pick([3, 4, 5, 8, 9, null]), group: pick([null, "NO", "NO", "YES", "UNSURE"]), groupSign: rnd() < 0.05 ? pick(codes) : null,
      screen, confirm: pick([null, "YES", "YES", "NO", "UNSURE"]), unclearTwice: rnd() < 0.1,
    };
    const r = evaluate(input);
    const anyUnsure = input.unsure.length || input.hedged || input.group === "UNSURE" || Object.values(screen).includes("UNSURE") || input.unclearTwice;
    const anyRed = signs.some((c) => SIGN_BY_CODE[c].level === "RED" && !(c === "reduced_movement" && input.months != null && input.months <= 4));
    const bad =
      (r.level === "GREEN" && !(r.reasons.length === 1 && r.reasons[0] === "SCREEN_CLEAR")) ||
      (r.level === "GREEN" && (anyUnsure || input.group !== "NO" || signs.length || input.groupSign || input.confirm !== "YES")) ||
      (anyRed && r.level !== "RED");
    if (!bad) good++;
    else if (good + 1 > i - 3) console.log("  ✗ fuzz", JSON.stringify(input), JSON.stringify(r));
  }
  console.log(`fuzz ${good}/5000`);
  ok(good === 5000, "fuzz 5000/5000 never-false-GREEN invariants");
}

// ---------------------------------------------------------------- static hygiene (S14)
if (run("static")) {
  console.log("static");
  const files = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(html|js|css)$/.test(f.name)) files.push(p); } };
  walk(path.join(ROOT, "public"));
  const offenders = [];
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    const rel = path.relative(ROOT, f);
    if (/\btel:/.test(s)) offenders.push(`${rel}: real dial link`);
    if (f.endsWith(".html")) {
      if (/<style/i.test(s)) offenders.push(`${rel}: <style>`);
      if (/\sstyle\s*=/i.test(s)) offenders.push(`${rel}: style=`);
      if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(s)) offenders.push(`${rel}: inline <script>`);
      if (/\son[a-z]+\s*=/i.test(s)) offenders.push(`${rel}: inline handler`);
    }
    if (f.endsWith(".js") && /setAttribute\(\s*["']style["']|\.innerHTML\s*=\s*[^;]*style=/.test(s)) offenders.push(`${rel}: style attribute in JS`);
  }
  ok(offenders.length === 0, "S14 no tel:, <style>, style=, inline script/handlers", offenders.join("; "));
}

// ---------------------------------------------------------------- server smoke (S1..S13)
if (run("smoke")) {
  console.log("smoke");
  const start = (port, env = {}) => new Promise((resolve, reject) => {
    const out = [];
    const p = spawn(process.execPath, ["server/server.js"], {
      cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "suno-smoke-")), SEED_DEMO: "true", SARVAM_API_KEY: "", ...env },
    });
    p.stdout.on("data", (d) => { out.push(String(d)); if (String(d).includes("Suno Saheli v")) resolve({ p, out }); });
    p.stderr.on("data", (d) => out.push(String(d)));
    p.on("exit", (c) => reject(new Error("server exited " + c + " " + out.join(""))));
    setTimeout(() => reject(new Error("server start timeout")), 5000);
  });
  const base = "http://127.0.0.1:3999";
  const get = async (u) => { const r = await fetch(base + u); return { status: r.status, headers: r.headers, text: await r.text() }; };
  const post = async (u, body, headers = { "content-type": "application/json" }) => {
    const r = await fetch(base + u, { method: "POST", headers, body: typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };
  const srv = await start(3999);
  try {
    const h = await get("/health");
    ok(h.status === 200 && JSON.parse(h.text).ok === true, "S1 /health");
    const home = await get("/"), asha = await get("/asha");
    ok(home.status === 200 && home.text.includes("Suno Saheli") && asha.status === 200 && asha.text.includes("Suno Saheli"), "S2 / and /asha");
    ok((await get("/dashboard")).status === 404, "S3 /dashboard 404 (C-01)");
    const cfg = JSON.parse((await get("/api/config")).text);
    ok(cfg.sarvam === "not set" && cfg.ashas.length === 3 && cfg.ashaMessages.asha_rekha === "v_seedrekha01", "S4 config", JSON.stringify(cfg.ashaMessages));
    const tts = await post("/api/tts", { text: "x" }), stt = await post("/api/stt", "x", { "content-type": "audio/webm" });
    ok(tts.status === 503 && tts.json.code === "SARVAM_KEY_MISSING" && stt.status === 503, "S5 key not set");
    const s = JSON.parse((await get("/api/state")).text);
    ok(Object.keys(s.cases).length === 12 && Object.keys(s.escalations).length === 5, "S6 seed state 12 cases / 5 escalations");

    // S7: a live case reaches SSE subscribers in < 1 s
    const ctrl = new AbortController();
    const sse = await fetch(base + "/api/events", { signal: ctrl.signal });
    const reader = sse.body.getReader();
    const t0 = Date.now();
    const caseId = ids.newId("c", Date.now());
    const put = await post("/api/records", { records: [
      { kind: "consents", data: { id: ids.newId("k", Date.now()), caseId, scope: "voice_clip", granted: true, at: Date.now() } },
      { kind: "cases", data: { id: caseId, level: "RED", createdAt: Date.now(), updatedAt: Date.now(), ashaId: "asha_rekha", signs: ["bleeding"] } },
    ] });
    let gotRecord = false, buf = "";
    while (Date.now() - t0 < 1500 && !gotRecord) { const { value } = await reader.read(); buf += new TextDecoder().decode(value); gotRecord = buf.includes(caseId); }
    ctrl.abort();
    ok(put.json.accepted?.length === 2 && gotRecord && Date.now() - t0 < 1000, "S7 live case over SSE < 1 s");

    // S8: clip consent
    const clip = ids.clipId(Date.now());
    const noConsent = await post(`/api/clips/${clip}?case=c_nobody00`, new Uint8Array([1, 2, 3]), { "content-type": "audio/webm" });
    const withConsent = await post(`/api/clips/${clip}?case=${caseId}`, new Uint8Array([1, 2, 3]), { "content-type": "audio/webm" });
    const back = await fetch(`${base}/api/clips/${clip}`);
    ok(noConsent.status === 403 && withConsent.status === 200 && (await back.arrayBuffer()).byteLength === 3, "S8 clip needs consent");
    ok((await post(`/api/clips/${clip}?case=${caseId}`, new Uint8Array([9]), { "content-type": "audio/webm" })).status === 409, "S8b clip cannot be overwritten (C-16)");

    const clk = await post("/api/clock", { skipHours: 24 });
    const s9 = JSON.parse((await get("/api/state")).text);
    ok(clk.json.clockOffsetMs === 86400000 && s9.escalations[`e_${caseId}_red_no_ack`] && s9.escalations[`e_${caseId}_red_not_reached`], "S9 +24h escalates the live RED case");
    ok((await post("/api/demo/seed", {})).json.records === 40, "S10 demo seed = 40");
    ok((await post("/api/records", "{bad")).status === 400 && (await post("/api/records", JSON.stringify({ records: [], pad: "x".repeat(70 * 1024) }))).status === 413, "S11 bad json 400 / big body 413");
    ok(!!home.headers.get("content-security-policy")?.includes("default-src 'self'"), "S13 CSP header");

    // S14: malformed records are sanitised, never stored raw, and never crash the escalation tick
    const bad = await post("/api/records", { records: [
      { kind: "followups", data: { id: "f_badtype01", caseId: "c_seed01", at: 1, by: 5 } },
      { kind: "cases", data: { id: "c_badtype01", level: "RED", updatedAt: 9e99, signs: { x: 1 }, herWords: "a".repeat(5000), demo: true } },
      { kind: "barriers", data: { id: "b_orphan001", caseId: "c_nobody00", type: "money" } },
    ] });
    const s14 = JSON.parse((await get("/api/state")).text);
    const bc = s14.cases.c_badtype01;
    ok(bad.status === 200 && s14.followups.f_badtype01 && s14.followups.f_badtype01.by === undefined
      && Array.isArray(bc.signs) && bc.updatedAt < 1e13 && bc.herWords.length === 500 && bc.demo === undefined
      && bad.json.rejected.some((r) => r.reason === "unknown case"), "S14 records sanitised (types, caps, clamp, orphans)");
    const clk2 = await post("/api/clock", { skipHours: 1 });
    ok(clk2.status === 200 && (await get("/health")).status === 200, "S15 server survives the tick after bad input");
    const xs = await post("/api/demo/reset", {}, { "content-type": "application/json", origin: "https://evil.example" });
    ok(xs.status === 403, "S16 cross-site write refused");
  } finally { srv.p.kill(); }

  const srv2 = await start(3998, { SARVAM_API_KEY: "sk_test_LEAKCHECK" });
  try {
    const leak = [await fetch("http://127.0.0.1:3998/health").then((r) => r.text()), await fetch("http://127.0.0.1:3998/api/config").then((r) => r.text()), srv2.out.join("")].join("\n");
    ok(!leak.includes("LEAKCHECK"), "S12 key never leaks");
  } finally { srv2.p.kill(); }
}

console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} checks passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
