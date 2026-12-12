#!/usr/bin/env node
// Suno Saheli: demo-line audit (bridge item B-03). Read-only. Lists every spoken line in public/js/voice/prompts.js whose words promise or imply
// something the product cannot deliver (a visit, a call, a vehicle, a time, "always"), and where each flagged line is used.
//   node tools/line-audit.mjs            markdown table to stdout
//   node tools/line-audit.mjs --json     machine-readable
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { PROMPTS } = await import(path.join(ROOT, "public/js/voice/prompts.js"));
const RULES = [
  ["VISIT", /will (see|meet|visit|come to)|\bwill come\b.*\b(morning|today)|ख़ुद आऊँगी|मिलेंगी|आऊँगी/i, "promises a person will visit or meet her"],
  ["CALL", /will (call|phone|talk to you|speak to you)|फ़ोन करेंगी|बात करेंगी/i, "promises a call or conversation"],
  ["VEHICLE", /(102|ambulance|vehicle).*(comes|come|will come|arrives)|गाड़ी.*आती|आएगी|आती है/i, "promises a vehicle or its availability"],
  ["TIME", /\b\d+\s*[–-]\s*\d+ minutes|by \d+ ?am|बीस-तीस|सात बजे/i, "states a time"],
  ["ALWAYS", /\bat night\b|even at night|रात में भी/i, "claims availability at night"],
  ["FREE", /\bfree\b|मुफ़्त/i, "money claim (free service): true only if the facility is government-run; unverified here"],
];
const files = ["public/js"].flatMap((d) => { const out = []; const walk = (p) => { for (const f of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, f.name); f.isDirectory() ? walk(q) : q.endsWith(".js") && out.push(q); } }; walk(path.join(ROOT, d)); return out; });
const src = Object.fromEntries(files.filter((f) => !f.endsWith("prompts.js")).map((f) => [path.relative(ROOT, f), fs.readFileSync(f, "utf8")]));
const rows = [];
for (const p of Object.values(PROMPTS)) {
  const hit = RULES.filter(([, re]) => re.test(p.hi) || re.test(p.en)).map(([k]) => k);
  if (!hit.length) continue;
  const used = Object.entries(src).filter(([, t]) => t.includes(`"${p.id}"`) || t.includes(`'${p.id}'`) || t.includes("`" + p.id + "`")).map(([f]) => path.basename(f));
  rows.push({ id: p.id, src: p.src, flags: hit, hi: p.hi, en: p.en, usedIn: used });
}
if (process.argv.includes("--json")) { console.log(JSON.stringify({ total: Object.keys(PROMPTS).length, flagged: rows.length, rows }, null, 1)); process.exit(0); }
console.log(`${Object.keys(PROMPTS).length} lines checked, ${rows.length} flagged\n\n| id | recorded (mp3) or browser voice (tts) | flags | English | used in (static references only) |\n|---|---|---|---|---|`);
for (const r of rows) console.log(`| ${r.id} | ${r.src} | ${r.flags.join(", ")} | ${r.en.replace(/\|/g, "/")} | ${r.usedIn.join(", ") || "(built dynamically or not referenced by name)"} |`);
