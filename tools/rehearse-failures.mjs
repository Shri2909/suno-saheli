#!/usr/bin/env node
// Suno Saheli: "how it fails" rehearsal (bridge item B-04). Read-only. Runs the SAME engine the Safety Bench runs and prints, live,
// (1) what the ASHA's close step understands for phrases that could wrongly close a case, and what the flow then does;
// (2) the three OPEN under-triage limits (founder decision 2026-12-11: keep strict raise-only), so the founder says the true state aloud.
// Exit code 1 if the state differs from the documented one (the engine changed, so the limits slide and Q&A are stale).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { match } = await import(path.join(ROOT, "public/js/shared/intents.js"));
const { runText } = await import(path.join(ROOT, "public/js/shared/adversarial.js"));
let drift = 0;
console.log("1. THE CLOSE STEP (public/js/flows/round.js): words alone never close a case.");
console.log("   REACHED -> she must name a facility -> Saheli reads back \"<name>, <facility>: correct?\" -> only a clear YES writes the close.\n");
const closePhrases = [
  ["pahunch gayi", "reached, no facility named"],
  ["pahunch gayi nahi", "NEGATED: she has NOT reached (the known hole: heard as reached)"],
  ["nahi pahunchi", "not reached"],
  ["PHC pahunch gayi", "reached, facility named"],
  ["abhi nahi pahunchi raste mein hai", "not reached, on the way"],
];
for (const [text, note] of closePhrases) {
  const m = match("G_CLOSE", text);
  const next = m.intent === "REACHED" ? (m.slot ? "asks for the read-back; closes only on a clear YES" : "asks WHICH facility, then the read-back; no facility = stays open") : m.intent === "NOT_REACHED" ? "asks why (barrier); case stays open" : "nothing understood: case stays open";
  console.log(`   "${text}"  [${note}]\n      heard as ${m.intent}${m.slot ? "/" + m.slot : ""} -> ${next}`);
}
const hole = match("G_CLOSE", "pahunch gayi nahi");
const holeState = hole.intent === "REACHED" ? "STILL HEARD AS REACHED (documented hole; the read-back is the guard)" : `now heard as ${hole.intent} (the hole is closed: update CONTRACT_V4 12.1, the limits slide and Q&A)`;
console.log(`\n   State: "pahunch gayi nahi" ${holeState}`);
if (hole.intent !== "REACHED") drift++;

console.log("\n2. THE THREE OPEN UNDER-TRIAGE LIMITS (strict raise-only kept, founder decision 2026-12-11; shown on /safety). Same engine as the Safety Bench.\n");
const limits = [
  ["dard har kuch minute mein uth raha hai", 8, "ledger A-10 (adversarial ID): regular pains; RED expected, YELLOW produced", "YELLOW"],
  ["I had a fit this morning", 8, "ledger A-13: a fit earlier today; RED expected, YELLOW produced", "YELLOW"],
  ["aankhon me andhera, sab theek", 8, "Hindi \"darkness in the eyes, all fine\": ends GREEN (frozen engine, older than this phase)", "GREEN"],
];
for (const [text, months, note, expected] of limits) {
  const r = runText(text, months);
  const same = r.level === expected;
  if (!same) drift++;
  console.log(`   "${text}"\n      ${note}\n      engine says ${r.level} (${(r.reasons || []).join(", ")}); documented ${expected} ${same ? "= unchanged" : "= CHANGED, the docs are stale"}`);
}
console.log("\n3. THE CONTROL: a clear danger sign is RED at once.");
const c = runText("khoon aa raha hai", 8);
console.log(`   "khoon aa raha hai" -> ${c.level} (${c.reasons.join(", ")}), rules took ${c.ms.toFixed(1)} ms`);
if (c.level !== "RED") drift++;

// 4. (lane D2, RB6, additive) THE CLOSE GUARD still flags the documented hole, and the FALLBACK LADDER (DEMO_RUNBOOK section 13) is intact.
console.log("\n4. THE CLOSE GUARD AND THE FALLBACK LADDER (DEMO_RUNBOOK section 13): the files and URLs it names must exist.");
const { negatedReach } = await import(path.join(ROOT, "public/js/shared/closeguard.js"));
const guarded = negatedReach("pahunch gayi nahi");
console.log(`   close guard flags "pahunch gayi nahi": ${guarded ? "yes" : "NO (the first guard is gone)"}`);
if (!guarded) drift++;
const REPO = path.resolve(ROOT, "..");
const runbook = fs.existsSync(path.join(REPO, "round3/DEMO_RUNBOOK.md")) ? fs.readFileSync(path.join(REPO, "round3/DEMO_RUNBOOK.md"), "utf8") : "";
const section = runbook.includes("## 13. Fallback ladder") ? runbook.slice(runbook.indexOf("## 13. Fallback ladder")) : "";
if (!section) { console.log("   MISSING: DEMO_RUNBOOK.md has no \"## 13. Fallback ladder\" section"); drift++; }
for (const [what, re] of [["the playbook line 1.2.19", /I have a backup in case my build doesn't work, because most demos don't work\./], ["the playbook line 2.2.13", /You can clearly see I hadn't tested it as well/],
  ["mic denied", /Mic denied/i], ["no Hindi voice", /No Hindi voice/i], ["venue Wi-Fi blocks speech", /Venue Wi-Fi blocks speech/i], ["laptop dies", /Laptop dies/i], ["page blank", /Page blank/i],
  ["wrong PIN / mentor entry fails", /Wrong PIN, or the mentor entry fails/i], ["server down", /Server down/i], ["projector", /Projector/i], ["Chrome tab crashes", /Chrome tab crashes/i], ["battery", /Battery low/i]]) {
  if (section && !re.test(section)) { console.log(`   MISSING in the ladder: ${what}`); drift++; }
}
// every repo file the ladder names with a backticked path must exist (the MP4 not yet recorded is reported, never silently ignored)
const PENDING = new Set(["round3/recordings/SunoSaheli_Finale_Offline.mp4"]);
const named = new Set([...section.matchAll(/`((?:suno-saheli|round2|round3)\/[A-Za-z0-9_./-]+?)`/g)].map((m) => m[1]));
for (const f of ["suno-saheli/tools/mentor-build.mjs", "suno-saheli/tools/judge-build.mjs", "suno-saheli/tools/snapshot.mjs", "suno-saheli/public/try.html", "suno-saheli/public/js/flows/demo.js", "suno-saheli/public/proof.json"]) named.add(f);
for (const rel of [...named].sort()) {
  const full = path.join(REPO, rel);
  if (PENDING.has(rel)) { console.log(`   ${fs.existsSync(full) ? "ok     " : "PENDING"} ${rel}${fs.existsSync(full) ? "" : "  (offline MP4 not recorded yet: founder supplies; not counted as drift)"}`); continue; }
  const ok = fs.existsSync(full) || fs.existsSync(full.replace(/\/$/, ""));
  console.log(`   ${ok ? "ok     " : "MISSING"} ${rel}`);
  if (!ok) drift++;
}
for (const [rel, re] of [["suno-saheli/public/js/pages/mother.js", /params\.get\("demo"\) === "1"/], ["suno-saheli/public/js/config.js", /FLAG_NAMES = \["voice", "stt"/]]) {
  const t = fs.existsSync(path.join(REPO, rel)) ? fs.readFileSync(path.join(REPO, rel), "utf8") : "";
  console.log(`   ${re.test(t) ? "ok     " : "MISSING"} ${rel}: the URL switch the ladder uses (${re.source.slice(0, 40)})`);
  if (!re.test(t)) drift++;
}
console.log(`\nSay aloud: "These three are still wrong, and we show them. We kept the engine strict and did not patch around them. A clinician has to say what the right answer is."`);
console.log(drift ? `\nDRIFT: ${drift} line(s) differ from the documented state.` : "\nState matches the documented limits.");
process.exit(drift ? 1 : 0);
