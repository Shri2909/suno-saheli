#!/usr/bin/env node
// UX2 (playbook 1.2.18 "Honesty is rewarded."): three recorded lines promise what the product cannot keep (102 "comes at night too", a vehicle "comes to the house",
// "it won't wait till morning ... 102 comes at night too"): F_OBJ_MORNING, F_OBJ_VEHICLE, M_BAR_FEAR. The product path must play the DRAFT _SAFE replacements instead.
// This proves USE, not presence: it reads the maps the flows really use (BAR_REPLY in flows/mother.js, OBJ_REPLY in flows/family.js) and every id the flows can say.
// SS_PUBLIC=<dir> points the test at a mutated copy of public/ (mutation check). All spoken lines here are DRAFT: no native speaker has read them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PUB = process.env.SS_PUBLIC ? path.resolve(process.env.SS_PUBLIC) : path.join(ROOT, "public");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const read = (rel) => fs.readFileSync(path.join(PUB, rel), "utf8");
const { PROMPTS } = await import(pathToFileURL(path.join(PUB, "js/voice/prompts.js")).href);
const mapOf = (file, name) => { const m = read(file).match(new RegExp(`const ${name}\\s*=\\s*(\\{[^}]*\\})`)); if (!m) return null; return JSON.parse(m[1].replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":')); };
// promise patterns (the line-audit rules, minus the money rule, which is the separate FREE question) plus the morning promise
const PROMISE = [/will (see|meet|visit|come to)/i, /will (call|phone|talk to you|speak to you)/i, /(102|ambulance|vehicle).*(comes|come|will come|arrives)/i, /\b\d+\s*[–-]\s*\d+ minutes|by \d+ ?am/i, /\bat night\b|even at night/i, /आऊँगी|मिलेंगी|फ़ोन करेंगी|बात करेंगी|आएगी|आती है|रात में भी|बीस-तीस|सात बजे|गाड़ी.*आती/, /always be there|हमेशा/i];
const promises = (p) => PROMISE.filter((re) => re.test(p.hi) || re.test(p.en) || re.test(p.ro)).map(String);

const SAFE = { F_OBJ_MORNING: "F_OBJ_MORNING_SAFE", F_OBJ_VEHICLE: "F_OBJ_VEHICLE_SAFE", M_BAR_FEAR: "M_BAR_FEAR_SAFE" };
const bar = mapOf("js/flows/mother.js", "BAR_REPLY"), obj = mapOf("js/flows/family.js", "OBJ_REPLY");
ok(!!bar && !!obj, "found BAR_REPLY (mother.js) and OBJ_REPLY (family.js)");

// 1. the replacement lines exist, are browser-voice DRAFT lines, short, and promise nothing
for (const [old, safe] of Object.entries(SAFE)) {
  const p = PROMPTS[safe];
  ok(!!p, `${safe} exists`);
  if (!p) continue;
  ok(p.src === "tts" && p.maxSec > 0, `${safe} is a browser-voice line (src tts, no MP3 needed)`);
  ok((p.hi.match(/[।?!]/g) || []).length <= 2 && (p.en.match(/[.?!]/g) || []).length <= 2, `${safe} has at most 2 sentences`);
  ok(promises(p).length === 0, `${safe} promises no visit, call, vehicle, time or night availability`, promises(p).join(" "));
  ok(!/subah dekhenge|सुबह देखेंगे/i.test(p.hi + p.ro + p.en), `${safe} does not echo 'subah dekhenge'`);
  ok(!!PROMPTS[old], `${old} stays in prompts.js (test anchor, recorded line)`);
}

// 2. USE: the maps the flows call point at the SAFE ids
if (obj && bar) {
  ok(obj.OBJ_MORNING === SAFE.F_OBJ_MORNING, "OBJ_REPLY.OBJ_MORNING (elder says 'subah dekhenge') plays the SAFE line", obj.OBJ_MORNING);
  ok(obj.OBJ_VEHICLE === SAFE.F_OBJ_VEHICLE, "OBJ_REPLY.OBJ_VEHICLE plays the SAFE line", obj.OBJ_VEHICLE);
  ok(bar.fear === SAFE.M_BAR_FEAR, "BAR_REPLY.fear (the 'afraid' tile) plays the SAFE line", bar.fear);
  // every reply on the product path: exists, and promises nothing
  for (const [k, id] of [...Object.entries(obj), ...Object.entries(bar)]) { const p = PROMPTS[id]; ok(!!p && promises(p).length === 0, `reply ${k} -> ${id} exists and promises nothing`, p ? promises(p).join(" ") : "missing"); }
  // the replies are really used: the flows say the value looked up from the map
  ok(/engine\.say\(\s*OBJ_REPLY\[/.test(read("js/flows/family.js")), "family.js says the id it looks up in OBJ_REPLY");
  ok(/engine\.say\(\s*BAR_REPLY\[/.test(read("js/flows/mother.js")), "mother.js says the id it looks up in BAR_REPLY");
}

// 3. no client file other than prompts.js names an old promise id outside a comment (so no other route plays it)
const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith(".js") && !p.endsWith("prompts.js")) files.push(p); } };
walk(path.join(PUB, "js"));
const stray = [];
for (const f of files) read(path.relative(PUB, f)).split("\n").forEach((ln, i) => { const code = ln.replace(/\/\/.*$/, ""); for (const old of Object.keys(SAFE)) if (new RegExp(`["'\`]${old}["'\`]`).test(code)) stray.push(`${path.relative(PUB, f)}:${i + 1} ${old}`); });
ok(stray.length === 0, "no flow plays F_OBJ_MORNING, F_OBJ_VEHICLE or M_BAR_FEAR by name", stray.join("; "));

console.log(failed ? `FAIL — ${failed} of ${passed + failed} checks failed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
