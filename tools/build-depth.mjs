#!/usr/bin/env node
// Suno Saheli: HF1 /depth dossier generator (lane D1). Writes public/depth.json and public/evidence.json.
//   node tools/build-depth.mjs                     build both files (exit 1 if ANY pointer, R-ID or tag check fails)
//   node tools/build-depth.mjs --evidence-dir DIR  count evidence rows from DIR instead of round3/evidence (used by the test)
//   node tools/build-depth.mjs --out-dir DIR       write the two files to DIR instead of public/ (used by the test)
//   node tools/build-depth.mjs --check-pointers --root DIR   only re-resolve every pointer listed in public/depth.json against the files under DIR
// Rules: every number carries a tag [V]/[S]/[U]/[E] and an R-ID, a FACT_LEDGER/PLAYBOOK_COMPLIANCE row or a file; every file:line pointer is
// RESOLVED here (the line is found by pattern, never typed by hand) and the build fails if one does not resolve. No AI, no network, read-only on
// every source file. Nothing here is a claim of users, pilots, revenue or clinical review: the page says so.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const APP = path.resolve(HERE, "..");                         // suno-saheli/
const ROOT = arg("--root") ? path.resolve(arg("--root")) : APP;
const REPO = path.resolve(APP, "..");                         // project root
const OUT = arg("--out-dir") ? path.resolve(arg("--out-dir")) : path.join(APP, "public");
const EVID = arg("--evidence-dir") ? path.resolve(arg("--evidence-dir")) : path.join(REPO, "round3", "evidence");
const die = (m) => { console.error("build-depth FAIL: " + m); process.exit(1); };
const rd = (f) => fs.readFileSync(path.isAbsolute(f) ? f : path.resolve(ROOT, f), "utf8");
const JSONF = (f) => JSON.parse(rd(f));

// ---------------------------------------------------------------- pointers
/** Resolve a pointer: the first line of `file` matching /find/. Fails the build when the file or the line is missing. */
function resolvePtr(file, find, root = ROOT) {
  const full = path.resolve(root, file);
  if (!fs.existsSync(full)) die(`pointer file missing: ${file}`);
  const lines = fs.readFileSync(full, "utf8").split("\n");
  const re = new RegExp(find);
  const i = lines.findIndex((l) => re.test(l));
  if (i < 0) die(`pointer does not resolve: ${file} /${find}/`);
  return i + 1;
}

if (argv.includes("--check-pointers")) {
  const d = JSON.parse(fs.readFileSync(path.join(OUT, "depth.json"), "utf8"));
  let bad = 0;
  for (const p of d.pointers) {
    const full = path.resolve(ROOT, p.file);
    if (!fs.existsSync(full)) { bad++; console.error(`missing file ${p.file}`); continue; }
    const line = fs.readFileSync(full, "utf8").split("\n")[p.line - 1];
    if (line == null || !new RegExp(p.find).test(line)) { bad++; console.error(`pointer broken: ${p.file}:${p.line} /${p.find}/`); }
  }
  console.log(bad ? `POINTERS BROKEN: ${bad} of ${d.pointers.length}` : `all ${d.pointers.length} pointers resolve`);
  process.exit(bad ? 1 : 0);
}

const PTRS = [];
const ptr = (file, find, label) => {
  const line = resolvePtr(file, find);
  const p = { file, line, find, label: label || null };
  PTRS.push(p);
  return p;
};

// ---------------------------------------------------------------- source registries (R-IDs, ledger rows, compliance rows)
const RES = path.join(REPO, "round3", "research");
const RID = new Set();
for (const f of fs.readdirSync(RES).filter((x) => /^05_log_R\d.*\.md$/.test(x))) for (const l of fs.readFileSync(path.join(RES, f), "utf8").split("\n")) { const m = /^\|\s*(R\d-\d{3})\s*\|/.exec(l); if (m) RID.add(m[1]); }
const rowIds = (file) => new Set(fs.readFileSync(path.join(REPO, "round3", file), "utf8").split("\n").map((l) => /^\|\s*([A-Za-z0-9.\-§ #]+?)\s*\|/.exec(l)?.[1]).filter(Boolean));
const FLROWS = rowIds("FACT_LEDGER.md"), PCROWS = rowIds("PLAYBOOK_COMPLIANCE.md");
const TAGS = new Set(["V", "S", "U", "E"]);
/** Validate and normalise a source list: R-ID | FL:<row> | PC:<row> | F:<path>. */
function srcs(list) {
  if (!Array.isArray(list) || !list.length) die("a claim has no source");
  return list.map((s) => {
    if (/^R\d-\d{3}$/.test(s)) { if (!RID.has(s)) die(`unknown R-ID ${s}`); return s; }
    let m;
    if ((m = /^FL:(.+)$/.exec(s))) { if (!FLROWS.has(m[1])) die(`unknown FACT_LEDGER row ${m[1]}`); return s; }
    if ((m = /^PC:(.+)$/.exec(s))) { if (!PCROWS.has(m[1])) die(`unknown PLAYBOOK_COMPLIANCE row ${m[1]}`); return s; }
    if ((m = /^F:(.+)$/.exec(s))) { if (!fs.existsSync(path.resolve(ROOT, m[1])) ) die(`source file missing ${m[1]}`); return s; }
    return die(`bad source form: ${s}`);
  });
}
/** One claim: text + tag + sources (+ optional extra fields). The only way a figure enters depth.json. */
const claim = (text, tag, src, extra = {}) => { if (!TAGS.has(tag)) die(`bad tag ${tag} for: ${text.slice(0, 60)}`); return { text, tag, src: srcs(src), ...extra }; };

// ---------------------------------------------------------------- inputs read read-only
const proof = JSONF("public/proof.json");
const flog = JSONF("public/failure-log.json");
const suite = (prefix) => { const s = proof.suites.find((x) => x.name.startsWith(prefix)); if (!s) die(`proof.json has no suite "${prefix}"`); return s; };
const suiteRow = (prefix, label) => {
  const s = suite(prefix);
  const n = /in (\d+) files/.test(s.summary) && /^wording/.test(s.name) ? Number(/in (\d+) files/.exec(s.summary)[1]) : Number(/(\d+)/.exec(s.summary)?.[1]);
  return { suite: s.name, summary: s.summary, count: Number.isFinite(n) ? n : null, ok: !!s.ok, tag: "V", src: ["F:public/proof.json"], label: label || s.name };
};

// ---------------------------------------------------------------- 1. depth ledger
const LEDGER_SPEC = [
  { id: "rules", part: "Rules engine (what decides RED, YELLOW, GREEN)", decides: "From the signs heard it returns RED, YELLOW, GREEN or undecided plus the reason codes. GREEN has exactly one path (every check answered no, then confirmed). Plain rules, no AI model.",
    ptrs: [["public/js/shared/triage.js", "^export function evaluate\\(", "evaluate()"], ["public/js/shared/triage.js", "Rule 4: GREEN", "the single GREEN path"]], tests: ["npm test"], extra: "golden", breaks: "Nothing decides RED, or a language model would, and then nobody can show why a case was RED or why a mother was told she looked fine." },
  { id: "parser", part: "Speech-to-signs parser (negation, hedges, severity, five recogniser alternatives)", decides: "Turns what the recogniser heard into signs, denials and 'not sure'. The most severe reading among the alternatives wins.",
    ptrs: [["public/js/shared/nlu.js", "^export function parse\\(", "parse()"], ["public/js/shared/nlu.js", "^export function parseAlternatives", "parseAlternatives()"]], tests: ["npm test", "adversarial"], breaks: "'khoon nahi aa raha' would read as bleeding or 'khoon ruk nahi raha' as no bleeding; a wrong word choice among alternatives would drop the danger sign." },
  { id: "lexicon", part: "Lexicon and the 70-case dialect set (Hindi, Hinglish, Magahi, Bhojpuri, Maithili written forms)", decides: "A closed set of danger phrases and their denials per sign, plus the team-written dialect and adversarial phrase sets the rules are tested on. Team-written, not native-speaker tested.",
    ptrs: [["public/js/shared/lexicon.js", "^export const ENTRIES", "per-sign entries"], ["public/js/shared/lexicon-data.js", "^export default", "phrase tables (frozen)"], ["public/js/shared/golden.js", "^export const GOLDEN", "golden cases"], ["public/js/shared/adversarial-cases.js", "^export const ADVERSARIAL", "92 adversarial cases"]], tests: ["raise-only", "adversarial"], breaks: "Dialect words for blood, breath or headache are not heard, so the sign never reaches the rules." },
  { id: "floor", part: "'I don't know yet' floor (unclear never means safe)", decides: "A hedge, a 'not sure' or two failed turns can only produce YELLOW or higher, never GREEN.",
    ptrs: [["public/js/shared/triage.js", "Rule 3: YELLOW floor", "YELLOW floor"]], tests: ["npm test", "adversarial"], breaks: "Mumbled or silent speech would fall through to a reassuring screen." },
  { id: "raiseonly", part: "Raise-only guard (a lexicon change can never make a verdict less severe)", decides: "Runs the unchanged baseline engine and the current one over thousands of probe phrases and fails if any result goes down; also checks the five frozen engine files are byte-identical to the baseline.",
    ptrs: [["tests/extra/raise-only.mjs", "byte-identical to the baseline", "frozen-file check"]], tests: ["raise-only"], breaks: "A well-meant phrase edit could silently lower a RED to YELLOW (this happened twice during the build and the test caught both)." },
  { id: "closeguard", part: "Close guard (a negated 'reached' cannot close a case)", decides: "'pahunch gayi nahi' is heard as REACHED by the frozen grammar; this guard asks again and leaves the case open if it is still negated. A closure also needs a facility she can name.",
    ptrs: [["public/js/shared/closeguard.js", "^export function negatedReach", "negatedReach()"], ["public/js/flows/round.js", "negatedReach\\(a\\.words\\)", "used in the close step"]], tests: ["close guard"], breaks: "An ASHA saying the mother had NOT reached care could close the case as reached." },
  { id: "readback", part: "Read-back of life-critical words (saans / saas)", decides: "When the recogniser was unsure or the word is a known confusion pair, the phone asks back. A read-back can never lower a level.",
    ptrs: [["public/js/shared/readback.js", "^export function needsReadback", "needsReadback()"], ["public/js/flows/mother.js", "needsReadback\\(\\{", "used in the mother's flow"]], tests: ["read-back"], breaks: "A deployed ASHA bot heard 'saans' (breath) as 'saas' (mother-in-law) and answered the wrong question (R2-014)." },
  { id: "outbox", part: "Outbox and offline store (a report is kept on the phone until the server confirms it)", decides: "Writes go to the phone's outbox first, then to the server; nothing is shown as sent that was not.",
    ptrs: [["public/js/store.js", "async putMany", "putMany()"], ["public/js/store.js", "async doFlush", "doFlush()"]], tests: ["client outbox", "contract"], breaks: "On a full or blocked phone a RED report could vanish while the screen said it had reached the server (found by a reviewer, failure log FL-01)." },
  { id: "secure", part: "Secure mode (PIN login, pairing, scoped data, flood limits)", decides: "Each ASHA sees only her own mothers' cases; each phone is paired to one mother; writes are authorised per record; floods cannot evict another ASHA's cases.",
    ptrs: [["server/auth.js", "^export class Auth", "class Auth"], ["server/auth.js", "^export function authorizeRecord", "authorizeRecord()"]], tests: ["auth (login", "auth attack"], breaks: "One ASHA could read or overwrite another's cases; a lost phone would keep receiving live data (failure log FL-07)." },
  { id: "escalation", part: "Escalation rules and status board (SIMULATED: a stored row, no SMS, no call)", decides: "If a RED case is not acknowledged in 2 h or not at a facility in 6 h, an escalation row to the ANM is recorded. The same pure function runs in the server and in the browser.",
    ptrs: [["public/js/shared/caselogic.js", "^export function computeEscalations", "computeEscalations()"]], tests: ["status board"], breaks: "A RED case could sit unseen with no record that it was overdue." },
  { id: "ledger", part: "Escalation ledger (SIMULATED, what would happen if nobody acts)", decides: "Lists the future escalation rows for a case by calling the frozen rule, never a copy of it.",
    ptrs: [["public/js/flows/escalation-ledger.js", "^export function ledgerFor", "ledgerFor()"]], tests: [], optional: true, note: "Its own test suite is not in proof.json yet.", breaks: "The ASHA card could drift from the rule the server really applies." },
  { id: "bench", part: "Safety Bench and failure log (how it fails, in the open)", decides: "Runs the same rules in the visitor's browser with no network needed; shows the three open under-triage limits and 22 logged failures with what now prevents each.",
    ptrs: [["public/js/pages/safety.js", "^const \\[proof, failures\\]", "reads proof.json and the failure log"], ["public/failure-log.json", "FL-01", "failure FL-01"]], tests: ["Safety Bench page"], breaks: "A judge would have only our word that the checks pass." },
  { id: "consent", part: "Recordings consent gate", decides: "A recording is published only with a dated consent note that contains the permission sentence and no negation; every clip is labelled role-play; a fake MPEG file is skipped.",
    ptrs: [["tools/intake-recordings.mjs", "const consent = files", "consent check"]], tests: ["recordings intake"], breaks: "A voice could be put into a family's phone without the speaker's permission." },
  { id: "slip", part: "Case slip (printed referral note: no promise, no surname)", decides: "A deterministic template with first name and village only; never says 'reached' without a read-back.",
    ptrs: [["public/js/shared/slip.js", "^export function buildSlip", "buildSlip()"]], tests: ["case slip"], breaks: "A paper slip could promise help that does not exist or carry a full name." },
  { id: "impact", part: "Impact simulator (what a proposed rule change would alter)", decides: "Shows which golden and adversarial cases a clinician's proposed change (for example swelling alone is RED) would change, in memory only.",
    ptrs: [["tools/impact.mjs", "^export function simulate", "simulate()"]], tests: ["impact simulator"], breaks: "A clinician could be asked a question with no idea what it would change." },
  { id: "wording", part: "Wording lint (no overclaim anywhere in the shipped pages)", decides: "Fails if any shipped page or data file contains a phrase from a fixed list of overclaims (validation, readiness, compliance, delivery, an asserted regulatory class).",
    ptrs: [["tests/extra/wording.mjs", "^const BANNED", "banned phrases"]], tests: ["wording"], breaks: "An overclaim could ship in a page the jury opens." },
  { id: "journey", part: "Two-browser journey, zero-reading audit and pinned end-to-end test", decides: "Drives the real loop in headless Chrome: mother speaks, verdict, family step, ASHA closes only on a named facility; checks 360x640 controls are labelled and big enough.",
    ptrs: [["tests/extra/journey.mjs", "pahunch gayi nahi", "typed negated close"], ["tests/extra/zeroread.mjs", "360", "360x640 audit"]], tests: ["two-browser", "zero-reading", "pinned end-to-end"], breaks: "Each part could pass alone while the loop between mother and ASHA is broken." },
];
const ledger = [];
for (const s of LEDGER_SPEC) {
  if (s.optional && !fs.existsSync(path.resolve(ROOT, s.ptrs[0][0]))) continue;
  const row = {
    id: s.id, part: s.part, decides: s.decides, pointers: s.ptrs.map(([f, find, lab]) => ptr(f, find, lab)),
    tests: s.tests.map((t) => suiteRow(t)), breaks: s.breaks, note: s.note || null, tag: "V", src: ["F:public/proof.json"],
  };
  if (s.extra === "golden") row.engineCounts = { golden: `${proof.engine.golden.pass}/${proof.engine.golden.total}`, falseGreen: proof.engine.golden.falseGreen, fuzz: `${proof.engine.fuzz.pass}/${proof.engine.fuzz.total}`, tag: "V", src: ["F:public/proof.json"] };
  ledger.push(row);
}

// ---------------------------------------------------------------- 2. user world (verbatim from CLAUDE.md, tags kept)
const claudeMd = fs.readFileSync(path.join(REPO, "CLAUDE.md"), "utf8").split("\n");
const t0 = claudeMd.findIndex((l) => /^## INDIA VOICE THESIS IN 10 LINES/.test(l));
if (t0 < 0) die("CLAUDE.md has no 'INDIA VOICE THESIS IN 10 LINES' section");
const thesis = [];
for (let i = t0 + 1; i < claudeMd.length && !/^## /.test(claudeMd[i]); i++) { const m = /^(\d+)\.\s+(.*)$/.exec(claudeMd[i]); if (m) thesis.push({ n: Number(m[1]), line: m[2] }); }
if (thesis.length !== 10) die(`expected 10 thesis lines, found ${thesis.length}`);
const thesisPtr = ptr("../CLAUDE.md", "^## INDIA VOICE THESIS IN 10 LINES", "CLAUDE.md thesis section");
const thesisOut = thesis.map(({ n, line }) => {
  const kind = /^(SUPPORTED[^:]*|HYPOTHESIS|COUNTER-EVIDENCE|NO FIRST-HAND INSIGHT YET)/.exec(line)?.[1] || "";
  const ids = [...new Set(line.match(/R\d-\d{3}/g) || [])];
  const group = /^SUPPORTED/.test(kind) ? "supported" : /^COUNTER/.test(kind) ? "counter" : "hypothesis";
  return claim(line, group === "hypothesis" ? "U" : "V", ids.length ? ids : ["F:../CLAUDE.md"], { n, kind, group });
});
const DAYTEST_SRC = ["F:public/js/flows/mother.js", "F:public/js/flows/family.js", "F:public/js/shared/closeguard.js"];
const DAYTEST = [
  { factor: "She may not be able to read", know: claim("Female literacy 55%; of rural women who use a phone, only 44% can read an SMS.", "V", ["R1-005", "R1-004"]), does: "The first screen is one big speak circle with pictures and tiles beside it; the verdict is shown as a colour and a shape as well as words.", notShown: "No low-literacy woman has used it. Icons beat speech in the one study we cite (R2-031), so tiles stay beside voice." },
  { factor: "The phone may be shared and cheap", know: claim("Rural women who own a mobile phone 48.4% (NSO 2025); 49% of RCT women used a shared phone.", "V", ["R2-024", "R2-006"]), does: "It is a web page in the phone's browser and starts with no key; the voice falls back to tiles if there is no microphone or no Hindi voice.", notShown: "Whether she can reach a phone at night is unmeasured: our riskiest assumption (hypothesis)." },
  { factor: "Dialects and code-mixing", know: claim("Hindi recognition error is about 5 to 14 for the best systems (up to 34 across 14); Bhojpuri 18 to 49 and Magahi 38 to 54 are poor.", "V", ["R2-015", "R2-016"]), does: "Hindi recognition, then a closed-set matcher that includes written Magahi, Bhojpuri and Maithili phrases, then tiles; unsure words are asked back (saans / saas).", notShown: "The dialect phrases are team-written; no native speaker has tested them; there are 0 real utterances." },
  { factor: "The family decides, and who decides varies", know: claim("Bihar: 71.4% of married women say their own health-care decision is joint with the husband; 2.7% someone else (general health care, not emergencies).", "V", ["R1-006"]), does: "The 'Do Awaazein' step lets the phone ask who is listening (mother-in-law, husband, someone else), plays her own ASHA's recorded voice, and asks for a yes or no and the barrier.", notShown: "That a recorded voice moves a family is untested; voice-only information has a weak record (Kilkari RCT, R2-003)." },
  { factor: "Reaching care is its own delay", know: claim("In one Patna hospital study of 200 emergencies, reaching the facility (56%) was a bigger delay than deciding (47%).", "V", ["R1-009"]), does: "102 is one tap away on every screen; money, vehicle and no-one-at-home are recorded as barriers for the ASHA.", notShown: "A voice cannot supply a vehicle or an escort. One hospital, retrospective: weak evidence." },
  { factor: "The ASHA is overloaded", know: claim("ASHAs in a voice-bot study avoided audio for critical questions for fear of being misunderstood.", "V", ["R1-033"]), does: "One short card list; a RED case closes from its own card; closing uses tiles and a spoken read-back, not free speech.", notShown: "No ASHA has used it for a day. Whether it replaces work rather than adds work is a hypothesis." },
];

DAYTEST.forEach((r) => { r.tag = "V"; r.src = srcs(DAYTEST_SRC); });   // the 'does' column is read from these flows; 'know' carries its own R-IDs

// ---------------------------------------------------------------- 3. market arithmetic + cost sheet (docs/cost-inputs.json from lane D2)
const BIRTHS = 3071603, ASHA_LO = 90039, ASHA_HI = 94664, ASHA_IN = 1029000;
const fmt = (n, d = 0) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const bpaHi = BIRTHS / ASHA_LO, bpaLo = BIRTHS / ASHA_HI;
const market = [
  claim("Bihar registered births in 2022: 30,71,603 (3,071,603).", "V", ["R1-003"], { key: "births" }),
  claim("Bihar ASHAs: 90,039 in the NHSRC table (undated) and 94,664 in the Deputy CM's statement of 31 Jul 2025. The two counts conflict; say about 90,000 to 95,000.", "V", ["R1-013", "R1-014", "FL:B1"], { key: "ashas" }),
  claim("India: about 10 lakh ASHAs (10.29 lakh in position on 30 June 2024, MoHFW Annual Report 2024-25).", "V", ["R1-015", "FL:B2"], { key: "india" }),
  claim(`Births per ASHA per year: ${fmt(bpaLo, 1)} to ${fmt(bpaHi, 1)} (${fmt(BIRTHS)} / ${fmt(ASHA_HI)} and / ${fmt(ASHA_LO)}). Registered births only, spread unevenly: an average, not one ASHA's workload.`, "E", ["R1-003", "R1-013", "R1-014"], { key: "bpa" }),
  claim(`A 1,000-ASHA step is ${fmt(1000 / ASHA_HI * 100, 2)} to ${fmt(1000 / ASHA_LO * 100, 2)} percent of Bihar's ASHAs and about ${fmt(1000 / ASHA_IN * 100, 2)} percent of India's.`, "E", ["R1-013", "R1-014", "R1-015"], { key: "share" }),
  claim(`The births in the area of 1,000 ASHAs: about ${fmt(1000 * bpaLo)} to ${fmt(1000 * bpaHi)} a year. That is a catchment, not users: no mother is enrolled today.`, "E", ["R1-003", "R1-013", "R1-014"], { key: "catchment" }),
  claim("First step is a plan, not traction: one block, 10 to 20 ASHAs and 200 to 300 mothers (10 to 15 mothers per ASHA), pending the founder's decision (PLAN_BUSINESS D7).", "U", ["F:../round3/PLAN_BUSINESS.md"], { key: "pilot" }),
  claim("Bihar maternal mortality: 104 per lakh live births in the latest bulletin (2021-23, interval 68 to 140) against India 88 (79 to 96). The period before was 91 (51 to 116). The intervals overlap, so we do not say improving or worsening.", "V", ["R1-001", "R1-002", "FL:B4"], { key: "mmr" }),
];
let cost = { state: "pending", note: "cost sheet pending (docs/cost-inputs.json not found)", inputs: [], outputs: [], payers: [], unknown: [] };
const CI = path.join(APP, "docs", "cost-inputs.json");
if (fs.existsSync(CI)) {
  const ci = JSON.parse(fs.readFileSync(CI, "utf8"));
  const tagOf = (t) => /^\[?([VSUE])\]?$/.exec(String(t || "").trim())?.[1] || null;
  const srcOf = (rid) => { const ids = String(rid || "").split(/[,\s]+/).filter((x) => /^R\d-\d{3}$/.test(x)); return ids.length ? ids : ["F:docs/cost-inputs.json"]; };
  const rejected = [];
  const keep = (list, kind) => list.map((x) => {
    const tag = tagOf(x.tag);
    if (!tag) { rejected.push(`${kind} ${x.id}: no tag`); return null; }
    const src = srcOf(x.rid);
    srcs(src);   // a cited R-ID must exist
    return { id: x.id, label: x.label, value: x.value, unit: x.unit, tag, src, formula: x.formula || null, note: x.note || x.source || "" };
  }).filter(Boolean);
  const inputs = keep(ci.inputs || [], "input"), outputs = keep(ci.outputs || [], "output");
  const iv = (id) => ci.inputs.find((x) => x.id === id)?.value;
  if (iv("BIHAR_BIRTHS") !== BIRTHS || iv("BIHAR_ASHA_LOW") !== ASHA_LO || iv("BIHAR_ASHA_HIGH") !== ASHA_HI) die("docs/cost-inputs.json disagrees with the market constants (births / ASHA counts)");
  cost = {
    state: "present", file: "docs/cost-inputs.json", generated: ci.generated || null, note: "Inputs and arithmetic come from docs/cost-inputs.json. Every [V] input traces to a logged R-ID; [E] is arithmetic or an assumption; [U] is unverified or unaccepted. Nothing here is revenue, a buyer quote, a pilot or a forecast. SMS and escalation are SIMULATED: no SMS is sent.", inputs, outputs, rejected,
    payers: (ci.payer_options || []).map((p) => ({ step: p.step, payer: p.payer, label: "HYPOTHESIS", evidence: p.evidence, src: srcOf(p.rid), tag: "U" })),
    unknown: ci.unknown || [],
  };
}

// ---------------------------------------------------------------- 4. competitive edge
const competitors = [
  { name: "Wadhwani AI HealthVaani", what: claim("A voice-and-text knowledge assistant for ASHAs (Hindi, English, Odia): 44K interactions, 32K queries, 1.7K users, 2 states, as of Sept 2026. The page does not mention triage, follow-up or outbound calls.", "V", ["R2-001", "FL:B9"]), overlap: "Voice for ASHAs in India; same buyer family (health system).", ours: "HYPOTHESIS to validate: we start from a mother's own danger sign and follow the case to a named facility; their frame is guideline questions." },
  { name: "Matru Sathi (Shahdol, MP)", what: claim("AI calls to high-risk pregnant women, first phase 9 to 25 Nov 2026: 3,649 women called in 8,707 attempts, 2,108 connected (about 24%), 1,669 women reached (about 46%), 978 cases opened, 885 reported closed. Government-reported early figures; alerts go by WhatsApp to the block medical officer.", "V", ["R2-011", "R6-012"]), overlap: "Alert-to-ASHA/ANM and a reported closing of cases: the half of our loop after the alert.", ours: "HYPOTHESES to validate: the mother starts the call (no outbound pickup problem), the family hears the ASHA's own voice, and a case closes only on a named facility." },
  { name: "HelloMaaAI (Dewas, MP)", what: claim("Automated AI voice calls to registered pregnant women timed by trimester; danger answers alert the ANM, ASHA and field staff; works on keypad phones; no outcome data; does not say how a case closes.", "V", ["R2-012"]), overlap: "Outbound AI calls with danger alerts to ASHA/ANM.", ours: "HYPOTHESIS: closure on a named facility and a family step are not described there; we have not seen their product." },
  { name: "ASHABot (Khushi Baby with Microsoft Research)", what: claim("869 ASHAs onboarded and 24,000+ messages (Udaipur only, per Microsoft Research); voice notes in and out; in a 35-user field study some ASHAs avoided asking critical questions by voice for fear of misinterpretation.", "V", ["R2-013", "R1-033", "FL:B8"]), overlap: "Voice for ASHAs on WhatsApp.", ours: "It is a question-answering bot for the ASHA; ours starts from the mother and ends in a closed case. That is a design difference, not evidence of better results." },
  { name: "Kilkari (national voice messages)", what: claim("In the Madhya Pradesh Kilkari RCT the primary outcome (exclusive breastfeeding) showed no significant effect; facility delivery, a secondary outcome, was 94.4% vs 93.4% (p=0.17).", "V", ["R2-003", "R2-005", "PC:A-02a"]), overlap: "Voice for mothers in India at national scale.", ours: "Kilkari is one-way messages; ours asks a question and records a decision. We do not claim a better outcome: the family step is untested and must be measured by reaching care, never by listens." },
  { name: "General chatbots and WhatsApp (ChatGPT, bots on WhatsApp)", what: claim("WhatsApp already promotes voice notes for non-texters, ASHABot runs on WhatsApp with voice, and MomConnect reports about ten times the engagement on WhatsApp versus SMS. WhatsApp's business terms (effective 15 Jan 2026) bar AI providers whose primary functionality is the AI.", "V", ["R6-018", "R2-013", "R2-038", "R2-036"]), overlap: "Voice input and a chat answer.", ours: "Argued from design, no head-to-head trial found: a general chatbot has no fixed danger-sign rules with a public failure log, needs the mother's own data-connected smartphone, and has no closure on a named facility. The concrete failure we design for: a deployed bot heard 'saans' as 'saas' (R2-014); we read it back." },
];
competitors.forEach((c) => { c.tag = "U"; c.src = [...c.what.src, ...srcs(["R2-014"])]; });   // the row mixes a sourced fact (own tag) with our design argument (a hypothesis)
const differences = [
  claim("Mother-initiated access (she starts it, so no outbound pickup problem). HYPOTHESIS: it depends on her reaching a phone at night, which is unmeasured.", "U", ["R2-006", "R2-024"]),
  claim("A family voice step (the family hears her own ASHA's recorded voice and answers yes or no). HYPOTHESIS: a voice-only intervention had no significant effect on its primary outcome in the Kilkari RCT, and a published critique calls playing an authoritative recording to a resistant relative the information-deficit model in a new medium.", "U", ["R2-003", "R1-030"]),
  claim("Closure only on a named facility. HYPOTHESIS: Matru Sathi already reports closing cases, so this is a design choice to test, not a unique feature.", "U", ["R2-011", "R6-012"]),
];

// "dug daily" numbers, all read from files this build
const lex = await import(pathToFileURL(path.join(ROOT, "public/js/shared/lexicon.js")).href);
const golden = await import(pathToFileURL(path.join(ROOT, "public/js/shared/golden.js")).href);
const nPhr = lex.ENTRIES.reduce((a, e) => a + e.phrases.length, 0), nKw = lex.ENTRIES.reduce((a, e) => a + e.keywords.length, 0);
const dialects = {}; for (const g of golden.GOLDEN) dialects[g.dialect] = (dialects[g.dialect] || 0) + 1;
const addTxt = rd("docs/LEXICON_ADDITIONS.md").split("\n");
const a0 = addTxt.findIndex((l) => /^## What was added/.test(l));
let nAdd = 0; for (let i = a0 + 3; i < addTxt.length && /^\|/.test(addTxt[i]); i++) nAdd++;
const blog = rd("docs/BUILD_LOG.md");
const probes = /probes ([\d,]+) texts x 3 month settings/.exec(blog)?.[1] || null;
const dug = [
  claim(`Golden cases: ${proof.engine.golden.total} today (70 at the Round 2 baseline); ${proof.engine.golden.pass} pass; false GREEN ${proof.engine.golden.falseGreen}. Our own cases, written by us.`, "V", ["F:public/proof.json", "F:docs/BUILD_LOG.md"]),
  claim(`Adversarial cases: ${proof.adversarial.total}, all team-written (SIMULATED, 0 real utterances); false GREEN ${proof.adversarial.falseGreen}; under-triage ${proof.adversarial.underTriage.length} open in this set; over-triage ${proof.adversarial.overTriage}; 'I don't know yet' floor used in ${proof.adversarial.unsureFloor}.`, "V", ["F:public/proof.json"]),
  claim(`Fuzz: ${proof.engine.fuzz.pass} of ${proof.engine.fuzz.total} random inputs keep the rule that GREEN has exactly one path.`, "V", ["F:public/proof.json"]),
  claim(`Lexicon: ${lex.ENTRIES.length} sign entries, ${nPhr} phrases and ${nKw} keywords, counted from lexicon.js at build time. Golden set by dialect label: ${Object.entries(dialects).map(([k, v]) => `${k} ${v}`).join(", ")}.`, "V", ["F:public/js/shared/lexicon.js", "F:public/js/shared/golden.js"]),
  claim(`Lexicon additions written and documented under the raise-only rule: ${nAdd} (docs/LEXICON_ADDITIONS.md).`, "V", ["F:docs/LEXICON_ADDITIONS.md"]),
  ...(probes ? [claim(`Raise-only probes: ${probes} texts at 3 month settings, 0 lowered (BUILD_LOG, 9 Dec).`, "V", ["F:docs/BUILD_LOG.md"])] : []),
  claim(`Failure log: ${flog.entries.length} entries found and fixed (critical ${proof.failureCounts.critical}, high ${proof.failureCounts.high}, medium ${proof.failureCounts.medium}, low ${proof.failureCounts.low}). Not a claim that nothing else is wrong.`, "V", ["F:public/failure-log.json", "F:public/proof.json"]),
  claim("Real utterances from real mothers or ASHAs in these sets: 0. Native-speaker and clinician review: pending.", "V", ["F:public/proof.json"]),
];
const first10 = {
  label: "PLAN, not traction. Nobody on this list has been contacted, booked or has used the product.",
  items: [
    claim("1 ASHA facilitator or block coordinator who can open the door.", "U", ["F:../round3/PLAN_BUSINESS.md"]),
    claim("3 to 5 ASHAs, introduced by the facilitator.", "U", ["F:../round3/PLAN_BUSINESS.md"]),
    claim("1 ANM and 1 NGO programme lead.", "U", ["F:../round3/PLAN_BUSINESS.md"]),
    claim("1 clinician to review the danger-sign rules (pending, nobody engaged).", "U", ["F:../round3/PLAN_BUSINESS.md"]),
    claim("1 to 3 native speakers to read the lines and the dialect phrases.", "U", ["F:../round3/PLAN_BUSINESS.md"]),
    claim("5 mothers or recent mothers, introduced by an ASHA, with consent.", "U", ["F:../round3/PLAN_BUSINESS.md"]),
  ],
  firstTest: claim("First test: 5 ASHAs; continue only if at least 4 of 5 would act within an hour of a RED alert and can name the phone and data path they would use.", "U", ["F:../round3/PLAN_BUSINESS.md"]),
};

// ---------------------------------------------------------------- 5. progress since Round 2 (BUILD_LOG + proof.json)
const bl = blog.split("\n");
const sections = [];
bl.forEach((l, i) => { if (/^## /.test(l)) sections.push({ title: l.replace(/^##\s+/, ""), i }); });
const clean = (s) => s.replace(/\*\*|`/g, "").replace(/consent_[A-Za-z0-9]+\.txt/g, "a consent note").replace(/\s+/g, " ").trim();
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + " ...");
const progress = [];
const after = sections.findIndex((s) => /^8 Dec 2026: documentation/.test(s.title));
sections.forEach((s, k) => {
  if (k < after) return;
  const end = sections[k + 1]?.i ?? bl.length;
  const bullet = bl.slice(s.i + 1, end).find((x) => /^- /.test(x)) || "";
  const p = ptr("docs/BUILD_LOG.md", "^## " + s.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 60), "BUILD_LOG entry");
  progress.push({ title: clean(s.title), added: cut(clean(bullet.replace(/^- /, "")), 260), pointer: p, tag: "V", src: ["F:docs/BUILD_LOG.md"] });
});
const progressTests = proof.suites.map((s) => ({ suite: s.name, summary: s.summary, ok: !!s.ok, tag: "V", src: ["F:public/proof.json"] }));
const progressNumbers = [
  claim(`Golden cases 70 at the baseline, ${proof.engine.golden.total} now. Adversarial cases 0 before 9 Dec, ${proof.adversarial.total} now. Test suites in the proof run: ${proof.suites.length}, all pass: ${proof.allSuitesPass}.`, "V", ["F:public/proof.json", "F:docs/BUILD_LOG.md"]),
  claim("Review rounds by readers who did not write the code found 22 failures, each logged with what prevents it.", "V", ["F:public/failure-log.json"]),
];
ptr("docs/BUILD_LOG.md", "70-case golden suite", "70 golden at the Round 2 baseline");

// ---------------------------------------------------------------- 7. roadmap with kill criteria (proposals: tag U)
const roadmap = [
  { rung: 1, name: "Maternal danger signs to a named facility", state: "BUILT as a prototype (rules, family step, ASHA close).", stop: "Stop if a clinician does not sign the danger-sign rules, or if fewer than 4 of 5 ASHAs would act within an hour of a RED alert, or if mothers cannot reach a phone at night.", tag: "U", src: ["F:../round3/PLAN_BUSINESS.md"] },
  { rung: 2, name: "Newborn danger signs", state: "NOT built. Needs a clinician-reviewed newborn danger list first.", stop: "Stop if rung 1 shows no closed cases on a named facility in a real block, or no clinician will own the newborn list.", tag: "U", src: ["F:../round3/PLAN_BUSINESS.md"] },
  { rung: 3, name: "Malnutrition and NRC referral follow-through", state: "NOT built. Idea only.", stop: "Stop if no state or NGO buyer for ASHA tools shows up when rung 1 is shown to them (no payer has been asked yet).", tag: "U", src: ["R6-010"] },
  { rung: 4, name: "TB and non-communicable disease follow-through", state: "NOT built. Idea only.", stop: "Stop if the tool is found to add work for ASHAs instead of replacing it (the overload evidence says this is the likely failure).", tag: "U", src: ["R1-016", "R1-033"] },
  { rung: 5, name: "A voice follow-through layer other ASHA apps can plug into", state: "NOT built. Whether the state ASHA app accepts partners was not found.", stop: "Stop if the state app does not accept partners and no other host will integrate.", tag: "U", src: ["R1-045"] },
];
const notBuilt = claim("Not built, on purpose: IVR, real phone calls, real SMS, a native app, ABDM or 102 integration. A feature-phone moment, if shown, is a SIMULATED recording.", "S", ["F:../CLAUDE.md"]);

// ---------------------------------------------------------------- 8. the three open limits, read from the engine this build
const adv = await import(pathToFileURL(path.join(ROOT, "public/js/shared/adversarial.js")).href);
const LIMITS = [
  { id: "A-10", text: "dard har kuch minute mein uth raha hai", months: 8, expected: "RED", note: "regular pains: RED expected", pc: ptr("tools/rehearse-failures.mjs", "dard har kuch minute mein uth raha hai", "limit listed in the rehearsal tool") },
  { id: "A-13", text: "I had a fit this morning", months: 8, expected: "RED", note: "a fit earlier today: RED expected", pc: ptr("tools/rehearse-failures.mjs", "I had a fit this morning", "limit listed in the rehearsal tool") },
  { id: "HI-GREEN", text: "aankhon me andhera, sab theek", months: 8, expected: "YELLOW", note: "darkness before the eyes then 'all fine': a vision change is expected to be at least YELLOW", pc: ptr("tools/rehearse-failures.mjs", "aankhon me andhera, sab theek", "limit listed in the rehearsal tool") },
];
const openLimits = LIMITS.map((l) => {
  const r = adv.runText(l.text, l.months);
  const rec = proof.adversarial.underTriage.find((u) => u.id === l.id);
  if (l.id !== "HI-GREEN" && !rec) die(`proof.json no longer lists ${l.id} as under-triage`);
  if (rec && rec.got !== r.level) die(`${l.id}: proof.json says ${rec.got}, engine says ${r.level}`);
  return { id: l.id, text: l.text, months: l.months, expected: l.expected, gotAtBuild: r.level, reasons: r.reasons, note: l.note, pointer: l.pc, tag: "V", src: ["F:public/proof.json", "F:docs/BUILD_LOG.md"] };
});
ptr("docs/BUILD_LOG.md", "stay open limits", "founder decision 11 Dec: the three limits stay open");

// ---------------------------------------------------------------- 9. will not claim
const P = "F:public/proof.json";
const wontClaim = [
  claim("That the rules are clinically reviewed. No clinician has reviewed them; the questions for one are listed on the Safety Bench.", "V", [P]),
  claim("That any real user has used it. There are 0 real users and 0 ASHA interviews; every test phrase is team-written.", "V", ["F:../round3/evidence/session_log.csv", P]),
  claim("That voice moves a family. The family step is a hypothesis; the nearest evidence (Kilkari RCT, ASHA app trial) found no significant effect.", "U", ["R2-003", "R1-030"]),
  claim("That our approach has no overlap with others. Matru Sathi and HelloMaaAI overlap our alert half; our three differences are hypotheses.", "U", ["R2-011", "R2-012"]),
  claim("That it recognises Magahi or Bhojpuri speech. It uses Hindi recognition from the browser, which needs a network, plus a closed-set phrase matcher.", "V", ["R2-015", "R2-016"]),
  claim("That speech works without a network. Typed text, tiles and the saved report on an open page do; speech does not.", "V", ["R2-020"]),
  claim("That the SMS, the 102 call, the escalation or the consent are real. They are SIMULATED and labelled so.", "S", ["F:docs/BUILD_LOG.md"]),
  claim("A price, a pilot, revenue or a buyer. The price per ASHA is an assumption nobody has accepted.", "U", ["F:docs/cost-inputs.json"]),
  claim("A regulatory class. Which class the software falls into is for a regulatory lawyer to decide; the CDSCO guidance table suggests it may be higher than we assumed.", "U", ["R3-013", "R3-014", "R3-015"]),
  claim("That Bihar's maternal mortality is improving or worsening. The intervals overlap.", "V", ["R1-001", "R1-002"]),
  claim(`That 'no false GREEN' holds outside our own test sets. It is a regression result on ${proof.engine.golden.total} golden cases, ${proof.adversarial.total} adversarial cases and a ${proof.engine.fuzz.total}-input fuzz.`, "V", [P]),
  claim("That the three open limits are fixed. They stay open until a clinician decides the right answer.", "V", [P, "F:docs/BUILD_LOG.md"]),
];

// ---------------------------------------------------------------- evidence meter (round3/evidence/*.csv)
function csv(text) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
const SIM = /simulat|synthetic|demo|example|placeholder|fictional|role-?play|dummy|test row|team-written|sample/i;
function readCsv(name) {
  const f = path.join(EVID, name);
  if (!fs.existsSync(f)) return { name, header: [], rows: [], missing: true };
  const all = csv(fs.readFileSync(f, "utf8"));
  const header = (all[0] || []).map((h) => h.trim().replace(/\(.*$/, "").trim());
  const rows = all.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] || "").trim()])));
  return { name, header, rows, missing: false };
}
const filled = (r) => Object.values(r).filter((v) => v).length >= 3;
const yes = (v) => /^y(es)?$/i.test(v || "");
const no = (v) => /^n(o)?$/i.test(v || "");
const files = ["session_log.csv", "evidence_log.csv", "phrase_log.csv", "outreach_tracker.csv"].map(readCsv);
const [sess, evl, phr, out] = files;
const stat = (f) => { const raw = f.rows.length, nonblank = f.rows.filter(filled), sim = nonblank.filter((r) => SIM.test(Object.values(r).join(" "))); return { raw, nonblank: nonblank.length, simulated: sim.length }; };
const realSess = sess.rows.filter((r) => filled(r) && !SIM.test(Object.values(r).join(" ")));
const familyExcluded = realSess.filter((r) => yes(r.is_kin_or_friend)).length;
const goodSess = realSess.filter((r) => yes(r.is_target_user) && no(r.is_kin_or_friend) && yes(r.consent_given));
const realEvl = evl.rows.filter((r) => filled(r) && !SIM.test(Object.values(r).join(" ")) && !no(r.independent_of_founder));
const aSess = goodSess.filter((r) => /^asha$/i.test(r.role_code)).length;
const aEvl = realEvl.filter((r) => /interview/i.test(r.type) && /asha/i.test(r.source_role) && yes(r.target_user)).length;
const evidence = {
  generated: new Date().toISOString(),
  source: "round3/evidence/*.csv (blank templates; a row counts only if it is non-blank, not simulated or a demo, not family or friend, and consented)",
  counts: {
    realUsers: goodSess.length,
    ashaInterviews: Math.max(aSess, aEvl),
    mothers: goodSess.filter((r) => /^mother$/i.test(r.role_code)).length,
    clinicianReviews: realEvl.filter((r) => /clinician/i.test(r.type)).length,
    dialectChecks: realEvl.filter((r) => /dialect/i.test(r.type)).length,
    realPhraseTests: phr.rows.filter((r) => filled(r) && !SIM.test(Object.values(r).join(" ")) && yes(r.consent_phrase_use)).length,
    outreachContacts: out.rows.filter(filled).length,
  },
  excluded: { simulatedOrDemoRows: files.reduce((a, f) => a + stat(f).simulated, 0), familyOrFriendRows: familyExcluded, notConsentedOrNotTarget: realSess.length - familyExcluded - goodSess.length },
  files: files.map((f) => ({ file: "round3/evidence/" + f.name, missing: f.missing, ...stat(f) })),
  tag: "V",
  src: ["F:../round3/evidence/session_log.csv"],
  headline: "",
};
evidence.headline = `${evidence.counts.realUsers} real users, ${evidence.counts.ashaInterviews} ASHA interviews`;
evidence.purpose = "These templates exist so that real sessions, clinician reviews, native-speaker checks and consented phrases can be logged the moment they happen. This meter reads them; it never invents a row.";

// ---------------------------------------------------------------- A1 "Ours vs borrowed" (playbook 1.2.26: expose the knowledge library "so people understand what mental models are being used")
// Plain sentences only: no figure appears here, so nothing needs a number source. Each line points to a file that exists (checked by srcs()).
const ownership = {
  line: "Ours: the rules that decide RED, YELLOW and GREEN, the phrase matcher, the close guard, the read-back, the outbox, the consent gate and this page. Borrowed: the browser's speech recogniser, synthetic Hindi voices and a few team-made role-play recordings.",
  links: [["/safety", "Safety Bench: try to break it"], ["/depth", "Depth: every part with its test"]],
  ours: [
    claim("Triage rules (plain code, no AI model): RED, YELLOW, GREEN, with GREEN reachable by one designed path only.", "V", ["F:public/js/shared/triage.js"]),
    claim("Phrase matcher and the closed phrase list in Hindi, Hinglish and dialect spellings (team-written, not native-speaker tested).", "V", ["F:public/js/shared/nlu.js"]),
    claim("Close guard and facility rule: a case closes only after the ASHA reads back a named facility.", "V", ["F:public/js/shared/caselogic.js"]),
    claim("Outbox: a report waits on the phone until the server confirms it.", "V", ["F:public/js/store.js"]),
    claim("Sandbox, consent gate and the Safety Bench that runs the same rules in your browser.", "V", ["F:public/js/pages/safety.js"]),
  ],
  borrowed: [
    claim("Speech to text: the browser's own recogniser (in Chrome the audio goes to Google). We do not train or host a speech model.", "V", ["F:public/js/voice/stt.js"]),
    claim("Prompt voices: synthetic Hindi clips rendered once with a public text-to-speech library, plus the browser's own voice as a fallback.", "V", ["F:tools/render_prompts.py"]),
    claim("The ASHA clip in the demo is a role-play recording by the team, not a real ASHA.", "V", ["F:public/audio/ASHA_REKHA_MSG.mp3"]),
  ],
  quotes: { library: "Playbook 1.2.26: exposing the knowledge library \"so people understand what mental models are being used\"" },
};

// ---------------------------------------------------------------- D1 user card + D3 Wispr's four questions + Proven -> Better -> New
// Quotes are copied from round3/research/01_playbook_insights.md lines 56 (1.2.12) and 52 (1.2.8) and CHECKED against that file here: the build fails if a quote is not in it.
const PB = fs.readFileSync(path.join(REPO, "round3", "research", "01_playbook_insights.md"), "utf8");
const pbq = (q) => { if (!PB.includes(q)) die(`playbook quote not found in 01_playbook_insights.md: ${q.slice(0, 70)}`); return q; };
const PBL = (re) => PB.split("\n").findIndex((l) => re.test(l)) + 1;
const userCard = {
  who: "Sunita, eight months pregnant in a village near Gaya (a fictional character), her family who decide, and Rekha didi, her ASHA. No real user has used this.",
  rows: [
    { counter: "Reaching care is its own delay: in one Patna hospital study reaching the facility was a bigger delay than deciding.", answer: claim("A voice cannot supply a vehicle. So the loop ends only when the ASHA confirms arrival at a named facility, and money, vehicle and nobody-at-home are recorded as barriers for her. We measure by reaching care, never by listens. HYPOTHESIS: untested with real families.", "U", ["R1-009"]) },
    { counter: "Voice-only information has a weak record: a large voice-message trial found no significant effect on its main outcome, and an ASHA app used on most days did not change institutional delivery.", answer: claim("The family step must end in a decision (a yes or no tile) and the ASHA's case stays open until care is reached. It is a design response, not evidence that it works. HYPOTHESIS to validate.", "U", ["R2-003", "R1-030"]) },
    { counter: "Two recent pilots in Madhya Pradesh already send AI-call danger alerts to ASHAs and ANMs.", answer: claim("We do not say nobody does this. Our three differences (mother starts it, a family-voice step, closure only on a named facility) are hypotheses; the pilots are reported by news sources only.", "U", ["R2-011", "R2-012"]) },
    { counter: "The ASHA is overloaded and avoided audio for critical questions in one voice-bot study.", answer: claim("The ASHA page is a short list of cards with tiles; closing uses tiles and a spoken read-back, not free speech. It must replace work, not add it: not yet tested with an ASHA.", "U", ["R1-033", "R1-016"]) },
    { counter: "Icons beat speech for first-time low-literacy users in an older study (with a human acting as the recogniser).", answer: claim("So it is voice plus tiles on every screen, never voice alone. Many women in Bihar cannot read, which is why it is not text.", "V", ["R2-031", "R1-004", "R1-005"]) },
  ],
};
const fourQuestions = {
  quotes: { text: pbq("**Wispr's four questions** for the hackathon: (1) what problem and for whom is it particularly painful; (2) how frequent and how many people (balance severity against frequency and scale); (3) why now and why voice (\"dropping cost of AI inference is a good why-now, but not the best why-now\"); (4) alternatives (\"Often your best ideas come from seeing people struggle with an alternative\").") },
  id: "1.2.12", line: PBL(/^\| 1\.2\.12 /),
  items: [
    { q: "What problem, and for whom is it particularly painful?", a: claim("A pregnant woman with a danger sign at night, who may not read, may not hold the phone and may not decide. The delay is deciding and reaching care; the ASHA often never learns why she did not go.", "V", ["R1-004", "R1-005", "R1-009"]) },
    { q: "How frequent, and how many people?", a: claim("Frequency of a danger sign for one woman is low; the scale argument is the number of births per ASHA in Bihar. The chain, with sources, is in section 3 of this page. No mother is enrolled today.", "E", ["R1-003", "R1-013", "R1-014"]) },
    { q: "Why now, and why voice?", a: claim("Why voice: many women cannot read a text, and voice with picture tiles beats either alone. Why now: we do not claim cheaper speech recognition is our best why-now; ours is unproven.", "U", ["R2-031", "R1-004"]) },
    { q: "What are the alternatives?", a: claim("A phone call to the ASHA, a text or chat message, a recorded voice-message programme, and the two 2026 AI-call pilots. We have not yet watched real people struggle with any of them.", "U", ["R2-003", "R2-011", "R2-012"]) },
  ],
};
const provenBetterNew = {
  quotes: { text: pbq("**Proven -> Better -> New** (Mark Pincus): proven = the jugaad people already use; better = same job with less time/energy/money; new = take customers to something new.") },
  id: "1.2.8", line: PBL(/^\| 1\.2\.8 /),
  items: [
    { k: "Proven (the jugaad people already use)", a: claim("A woman or her family phones the ASHA, or calls 102, and the ASHA decides what to do. We keep both: 102 is one tap, the ASHA stays the human in charge.", "U", ["R1-016"]) },
    { k: "Better (same job with less time, energy or money)", a: claim("She speaks or taps once; the ASHA sees a ranked case and a case slip instead of a phone chase. HYPOTHESIS: it saves the ASHA time; not measured with any ASHA.", "U", ["R1-016", "R1-033"]) },
    { k: "New (take customers to something new)", a: claim("The 'Do Awaazein' step: the family hears the ASHA's own recorded voice and answers, and the case closes only on arrival at a named facility. HYPOTHESIS: a different kind of voice step from a voice-only broadcast.", "U", ["R2-003"]) },
  ],
};

// ---------------------------------------------------------------- D2 regression ledger: defects found by our own drives, each with the test that now pins it (pointers resolved, never typed)
// Status "fixed" only where a test in the repo fails without the fix (lane L mutation runs are in docs/BUILD_LOG.md and round3/_lane_reports/L.md). K03 is shown OPEN: it is not claimed.
const regressions = [
  claim("L07: a typed or chip phrase was not shown back to the mother, so she could not tell it was received. Now shown on screen.", "V", ["F:docs/BUILD_LOG.md"], { id: "L07", status: "fixed", test: ptr("tests/campaign/offscript.mjs", 'A\\("L07"', "campaign case L07 (a campaign check, not part of npm test)") }),
  claim("N03: a refused close (for example 'pahunch gayi nahi', or 'private' as the facility) vanished silently. Now the ASHA sees 'NOT closed' and the card says the case is still open; nothing is written.", "V", ["F:docs/BUILD_LOG.md"], { id: "N03", status: "fixed", test: ptr("tests/extra/demoloop.mjs", "केस बंद नहीं हुआ", "demoloop: refused close says NOT closed") }),
  claim("family_step_failed: the shared role-play clip had a label where a URL was expected, so the family step failed in every sandbox. Now the clip URL is checked and the failure is recorded only when playback failed.", "V", ["F:docs/BUILD_LOG.md"], { id: "family_step_failed", status: "fixed", test: ptr("tests/extra/demoloop.mjs", "NO family_step_failed", "demoloop: asha_clip_played and no family_step_failed") }),
  claim("Pair dead end: in a demo sandbox the ASHA page showed a Pair button that led nowhere. Now it says the mother is linked to this demo.", "V", ["F:docs/BUILD_LOG.md"], { id: "Pair dead end", status: "fixed", test: ptr("tests/extra/demoloop.mjs", "Linked to this demo", "demoloop: no pair button in a sandbox") }),
  claim("K03: a flooded sandbox shows the mother no line that her report was not saved. Listed as OPEN in docs/BUILD_LOG.md when this page was built; not claimed fixed.", "U", ["F:docs/BUILD_LOG.md"], { id: "K03", status: "open", test: ptr("tests/campaign/offscript.mjs", 'A\\("K03"', "campaign case K03") }),
];

// ---------------------------------------------------------------- assemble
const depth = {
  generated: new Date().toISOString(),
  generator: "node tools/build-depth.mjs",
  label: "Every figure on /depth is tagged [V] verified in a fetched source or a command run, [S] simulated, [U] unverified or a hypothesis, [E] our own arithmetic or estimate, with an R-ID or a file. Not clinical validation. 0 real users.",
  proofGenerated: proof.generated,
  quotes: {
    progress: "1.2.23: \"Showcase your thoughtfulness, your progress.\"",
    library: "1.2.26: exposing the knowledge library \"so people understand what mental models are being used\"",
  },
  ownership, regressions, userCard, fourQuestions, provenBetterNew,
  ledger, thesisPointer: thesisPtr, thesis: thesisOut, dayTest: DAYTEST,
  market, cost, competitors, differences, dug, first10,
  progress, progressTests, progressNumbers,
  roadmap, notBuilt, openLimits, wontClaim,
  pointers: PTRS,
};
const bad = JSON.stringify(depth).match(/13\.50/);
if (bad) die("the retired per-pregnancy figure appears in the output");
// banned words (same scanner the wording test uses)
const { scan } = await import(pathToFileURL(path.join(ROOT, "tests/extra/wording.mjs")).href);
for (const [name, obj] of [["depth.json", depth], ["evidence.json", evidence]]) {
  const hits = scan(JSON.stringify(obj, null, 1));
  if (hits.length) die(`${name}: banned wording at line ${hits[0][0]}: ${hits[0][1]} :: ${JSON.stringify(obj, null, 1).split("\n")[hits[0][0]-1].trim().slice(0,200)}`);
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "depth.json"), JSON.stringify(depth, null, 1) + "\n");
fs.writeFileSync(path.join(OUT, "evidence.json"), JSON.stringify(evidence, null, 1) + "\n");
console.log(`depth.json: ${ledger.length} ledger rows, ${PTRS.length} pointers resolved, ${market.length} market facts, cost sheet ${cost.state}, ${progress.length} progress rows`);
console.log(`evidence.json: ${evidence.headline}`);
