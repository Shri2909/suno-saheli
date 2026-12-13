// Suno Saheli: H-B Living Guideline Registry (PROPOSALS_V9_PROACTIVE sections 5.2, 5.5). PURE: no DOM, no network, no writes.
// WHAT IT IS: a read-only, versioned view of where each danger sign in OUR lexicon comes from, built from the citations already inside the frozen
// lexicon-data.js (meta.sources = 8 documents; each sign carries a free-text `source` with a page/section locator). Plus: a coverage report, a
// content-hash change check, a human-readable diff, a gate that keeps "Approve" disabled, and a rollback over a list of versions.
// WHAT IT IS NOT: it does not prove any rule LEVEL is clinically right (08_regulation_safety 1.1 item 5), it never edits a rule or a test, it never
// applies a change by itself, and no clinician has reviewed it (clinicianReview is "PENDING"). The guidance it cites is OLD (2010-2021 in 08); the
// registry says so and never claims freshness. Playbook 1.2.16 "a curated proprietary knowledge base"; 1.2.26 "exposing the knowledge library".
import { SIGN_CODE } from "./lexicon.js";

export const CLINICIAN_REVIEW = "PENDING";
export const AGE_NOTE = "guidance cited here dates from about 2010 to 2021 (research 08); a newer edition may exist; checked by transcription only";

/** Source keys we recognise in a sign's free-text `source` (longest first so "WHO_PCPNC" is not read as "WHO"). Matches the keys in lexicon-data meta.sources. */
const KEY_PATTERNS = [
  ["WHO_PCPNC", /WHO\s*PCPNC/i], ["WHO_PNC_COUNSEL", /WHO\s*PNC/i], ["ASHA_M7", /ASHA\s*(Module\s*)?-?7|ASHA M7/i], ["CHO_ANC", /CHO\b/i],
  ["PMSMA_HRP", /PMSMA/i], ["MCP", /\bMCP\b/i], ["AIM_UMWS", /AIM|UMWS|Urgent Maternal/i], ["VIKASPEDIA", /Vikaspedia/i],
];

/** Which known sources does this free-text citation name? Pure string work. */
export function sourcesIn(text) {
  const t = String(text || "");
  return KEY_PATTERNS.filter(([, re]) => re.test(t)).map(([k]) => k);
}

/** Does the citation carry a locator (a page, section or quoted heading) and not just a document name? */
export const hasLocator = (text) => /\bp\.?\s?\d+|\bpage\b|§|section|module|['‘’"“”][^'‘’"“”]{3,}['‘’"“”]/i.test(String(text || ""));

/** Fixed, dependency-free FNV-1a hash (hex) for change detection of small text: not security-grade. For source FILES use sha256 in the CLI tool. */
export function fingerprint(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/**
 * Build the registry from the lexicon DATA (its default export). Deterministic: same data, same registry.
 * @param {object} DATA  default export of lexicon-data.js (read only)
 * @param {{asOf?:string, lexVersion?:string, version?:number}} [o]
 */
export function buildRegistry(DATA, { asOf = null, lexVersion = "", version = 1 } = {}) {
  const meta = DATA?.meta?.sources || {};
  const byCode = Object.fromEntries(Object.entries(SIGN_CODE).map(([lexId, code]) => [lexId, code]));
  const entries = Object.values(DATA?.signs || {}).map((s) => {
    const keys = sourcesIn(s.source);
    return {
      id: s.sign_id, code: byCode[s.sign_id] || null, level: s.level || null, label: s.label || {},
      citation: String(s.source || ""), sources: keys, located: hasLocator(s.source),
      fingerprint: fingerprint(`${s.sign_id}|${s.level}|${s.source}`),
    };
  });
  return {
    version, asOf, lexVersion, clinicianReview: CLINICIAN_REVIEW, approvedBy: null, ageNote: AGE_NOTE,
    sources: Object.entries(meta).map(([key, url]) => ({ key, url, snapshotSha256: null })),   // sha256 of the fetched file is filled by tools/rules-watch.mjs when it is run
    entries,
  };
}

/** Honest numbers: how many signs are cited to at least one KNOWN source, with a locator, and how many are wired to an app sign code. */
export function coverage(reg) {
  const e = reg?.entries || [];
  const cited = e.filter((x) => x.sources.length > 0), located = e.filter((x) => x.sources.length > 0 && x.located);
  const mapped = e.filter((x) => x.code);
  return {
    signs: e.length, cited: cited.length, located: located.length, mapped: mapped.length,
    uncited: e.filter((x) => x.sources.length === 0).map((x) => x.id),
    unlocated: e.filter((x) => x.sources.length > 0 && !x.located).map((x) => x.id),
    unmapped: e.filter((x) => !x.code).map((x) => x.id),
    // an app sign code with no registry entry at all: the engine knows a sign the registry cannot cite
    codesWithoutEntry: Object.entries(SIGN_CODE).filter(([lexId]) => !e.some((x) => x.id === lexId)).map(([lexId]) => lexId),
  };
}

/** Human-readable diff between two registries, by sign id. */
export function diff(a, b) {
  const A = new Map((a?.entries || []).map((x) => [x.id, x])), B = new Map((b?.entries || []).map((x) => [x.id, x]));
  const added = [...B.keys()].filter((k) => !A.has(k)), removed = [...A.keys()].filter((k) => !B.has(k));
  const changed = [...B.keys()].filter((k) => A.has(k) && A.get(k).fingerprint !== B.get(k).fingerprint).map((k) => ({
    id: k, levelFrom: A.get(k).level, levelTo: B.get(k).level, citationFrom: A.get(k).citation, citationTo: B.get(k).citation,
    // a level that goes DOWN is flagged: the product is raise-only, so such a change can never be applied by the tool (FD-01, FD-20)
    lowers: ({ RED: 3, YELLOW: 2, GREEN: 1 }[B.get(k).level] || 0) < ({ RED: 3, YELLOW: 2, GREEN: 1 }[A.get(k).level] || 0),
  }));
  return { added, removed, changed, any: !!(added.length || removed.length || changed.length) };
}

/** A clearly SYNTHETIC "newer edition" for the demo: one citation reworded, one sign dropped from a source. Never presented as a real change. */
export function simulatedChange(reg) {
  const entries = reg.entries.map((x, i) => (i === 0 ? { ...x, citation: `${x.citation} [SIMULATED CHANGE: wording in a hypothetical newer edition]`, fingerprint: fingerprint(`${x.id}|${x.level}|${x.citation}|sim`) } : x));
  return { ...reg, version: reg.version + 1, entries, simulated: true, asOf: null };
}

/**
 * The clinician gate. "Approve" stays DISABLED unless EVERY condition holds; the reasons are returned so the screen can say why.
 * `goldenRun` = result of running the candidate through golden + adversarial + fuzz ({pass, falseGreen}); today nothing runs it in the browser, so it is null.
 */
export function gate({ diffResult, goldenRun = null, approver = "", approvedOn = "" } = {}) {
  const reasons = [];
  if (!diffResult?.any) reasons.push({ hi: "कोई बदलाव नहीं", en: "There is no change to approve" });
  if (diffResult?.changed?.some((c) => c.lowers)) reasons.push({ hi: "एक स्तर नीचे जाता है: नियम सिर्फ़ ऊपर जा सकते हैं", en: "A level would go DOWN: rules are raise-only, this can never be applied" });
  if (!goldenRun) reasons.push({ hi: "golden और fuzz जाँच इस उम्मीदवार पर चली नहीं", en: "Golden, adversarial and fuzz checks have not been run on this candidate" });
  else if (!goldenRun.pass || goldenRun.falseGreen > 0) reasons.push({ hi: "जाँच पास नहीं हुई", en: "The checks did not pass, or a false GREEN appeared" });
  if (!String(approver).trim() || !String(approvedOn).trim()) reasons.push({ hi: "डॉक्टर का नाम और तारीख चाहिए (अभी कोई नहीं: PENDING)", en: "A clinician's name and date are required (none yet: PENDING)" });
  return { canApprove: reasons.length === 0, reasons };
}

/** Rollback over a list of registries (oldest first): returns the previous one, never mutates. `null` when there is nothing to go back to. */
export function rollback(history) {
  return Array.isArray(history) && history.length > 1 ? history[history.length - 2] : null;
}

/** Sentence for the footers: honest about age and review. */
export function asOfLine(reg, today) {
  return `Rules as of v${reg?.version ?? "?"} · sources dated about 2010-2021 · checked ${today} · clinician check: ${CLINICIAN_REVIEW}`;
}
