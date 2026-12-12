#!/usr/bin/env node
// Suno Saheli: claims-boundary lint (bridge item B-05). Read-only. Flags sentences in the pitch, runbook and README documents that
// overclaim: banned phrases, claims that need a qualifier in the same sentence, and stale numbers. A hit is a prompt to rewrite, not a verdict.
//   node tools/claims-lint.mjs [file ...]       default: the demo-path documents
//   node tools/claims-lint.mjs --self-test      checks the rules against known-bad and known-good sentences
// Exit 1 if any hit remains. Sentences quoting a banned phrase to prohibit it are skipped when they contain: never, do not, don't, not say, banned, forbidden, stop.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(ROOT, "..");
export const RULES = [
  { id: "BANNED", re: /\bClass B\b|\bthe judges (will|want|score)\b|\bworld-class\b|\bexpert-level\b|\bin daily use\b|\bguaranteed?\b|\bDPDP[- ]compliant\b|\b100% (accurate|safe)\b|\bclinically validated\b|\bABDM[- ]integrated\b/i, why: "banned or unprovable phrase" },
  { id: "FALSE-GREEN", re: /\b(no|0|zero|never a?)\s+false[- ]GREEN/i, needs: /golden|fuzz|\btests?\b|\bsets?\b|\bcases\b|simulated|\bour\b|in the \d+/i, why: "\"no false GREEN\" must say it is in our test sets, and not an absolute" },
  { id: "SAFE", re: /\b(is|are|completely|totally|100%|perfectly)\s+safe\b|\bsafe to use\b|\bmakes? (it|her|them) safe\b/i, needs: /\bnot\b|unclear never|built so|never means/i, why: "\"safe\" is a claim a clinician has to make" },
  { id: "OFFLINE", re: /\boffline\b/i, needs: /emulat|saved|open page|needs? (the )?network|online|\bnot\b|\bno\b|isn't|cannot|can't|only|simulat|pre-rendered|layer|airplane|video|until|story|backup|speech|spec|plan|\bif\b|drill|mode/i, why: "\"offline\" must say what works offline" },
  { id: "NO-COMPETITOR", re: /\bno (other )?(competitor|one else|product|app)s?\b.*\b(does|do|has|have|offers?)\b|\bnobody else\b|\bthe only (product|app|tool|system)\b|\bunique(ly)?\b/i, needs: /hypothes|\bnot\b|\bwe (think|believe|have not)|untested|\bif\b/i, why: "\"no competitor does X\" must be a hypothesis" },
  { id: "VALIDATED", re: /\bvalidated\b/i, needs: /\bnot\b|\bnever\b|pending|\bun-?validated|\bno\b|until|\bif\b|draft|before|isn't|\bnot yet\b|means|merged|writes|schema|input/i, why: "\"validated\" needs the evidence it rests on" },
  { id: "USERS-SAY", re: /\b(users|ASHAs|mothers|women|studies)\s+(say|said|report(ed)?|show(s|ed)?|found)\b|\bour research (found|shows)\b/i, needs: /\[[VUSE]\b|R\d-\d{3}|NFHS|national (health )?survey|published|third-party|secondary|\bhypothes|\bif\b|\bnot\b/i, why: "needs a cited source or a hypothesis label" },
  { id: "STALE-GOLDEN", re: /\b70\/70\b|\b70 golden\b|\bgolden 70\b/i, needs: /baseline|8 Dec|2026-12-08|\bwas\b|before|older|earlier|stale|playbook wording|70 -> 76|our numbers today/i, why: "golden is 76/76 today (npm test, 2026-12-12)" },
  { id: "STALE-LINES", re: /\babout 4,?000 lines\b|\b4,?000 lines\b/i, why: "product code is about 6,800 lines (about 11,000 with data and case files), tools/claims-lint note 2026-12-12" },
];
const PROHIBITS = /\bnever\b|\bdo not\b|\bdon't\b|\bnot say\b|\bbanned\b|\bforbidden\b|\bstop\b|\bno [“"]|\bno longer\b|\bused to say\b|\bdropped\b|\bnot safe to say\b|\bfix\b/i;
export function lintText(text, file = "") {
  const hits = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (/^\s*\|?\s*[-:| ]+\|?\s*$/.test(line)) return;
    const sentences = line.split(/(?<=[.!?])\s+|\s\|\s/);
    for (const s of sentences) {
      for (const r of RULES) {
        if (!r.re.test(s)) continue;
        if (r.needs && r.needs.test(s)) continue;
        if (PROHIBITS.test(s) && r.id !== "STALE-GOLDEN" && r.id !== "STALE-LINES") continue;
        hits.push({ file, line: i + 1, rule: r.id, why: r.why, text: s.trim().slice(0, 220) });
      }
    }
  });
  return hits;
}
if (process.argv.includes("--self-test")) {
  const bad = ["Our product is safe to use.", "There is no false GREEN.", "We are the only product that does this.", "It works offline.", "Mothers say they trust it.", "Likely Class B device.", "golden 70/70 pass.", "It is clinically validated.", "about 4,000 lines of code"];
  const good = ["Unclear speech never means safe.", "0 false GREEN in the 76 golden cases and the 5,000-case fuzz.", "We think no other product does this (a hypothesis).", "Offline means the saved report on an open page; speech needs the network.", "This is not validated.", "Never say Class B.", "golden 76/76 pass."];
  let ok = true;
  for (const s of bad) if (!lintText(s).length) { ok = false; console.log("  ✗ should flag:", s); }
  for (const s of good) if (lintText(s).length) { ok = false; console.log("  ✗ should not flag:", s, JSON.stringify(lintText(s)[0]?.rule)); }
  console.log(ok ? `self-test ok (${bad.length} flagged, ${good.length} clean)` : "self-test FAILED");
  process.exit(ok ? 0 : 1);
}
const defaults = ["round3/PITCH_KIT.md", "round3/PITCH_SCRIPT_2026-12-10.md", "round3/FINALE_PACK_2026-12-09.md", "round3/DEMO_RUNBOOK.md", "suno-saheli/README.md"].map((f) => path.join(REPO, f));
const files = process.argv.slice(2).filter((a) => !a.startsWith("--")).map((f) => path.resolve(f));
const targets = files.length ? files : defaults;
let total = 0;
for (const f of targets) {
  if (!fs.existsSync(f)) { console.log(`(missing) ${path.relative(REPO, f)}`); continue; }
  const hits = lintText(fs.readFileSync(f, "utf8"), path.relative(REPO, f));
  for (const h of hits) console.log(`${h.file}:${h.line} [${h.rule}] ${h.why}\n    ${h.text}`);
  total += hits.length;
}
console.log(`\n${total} hit(s) in ${targets.length} file(s)`);
process.exit(total ? 1 : 0);
