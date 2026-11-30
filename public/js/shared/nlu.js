// Suno Saheli — speech understanding for danger signs (isomorphic, deterministic, no AI model).
// Algorithm: D08 §8 (normalise) + §9 (match, negate, route); contract: D12 §2.2.
// Design rule: when in doubt prefer the MORE severe reading (never-false-GREEN is enforced in triage.js).
import {
  ENTRIES, GATES, ROUTES, MOVEMENT_MARKERS, SEVERE_MARKERS, NEGATIONS, EN_NEGATORS, NEG_EXCEPTIONS,
  UNSURE_WORDS, STOPLIST, CLAUSE_WORDS, AND_WORDS, SUBJECTS, COMMAND_WORDS,
} from "./lexicon.js";

// ---------- §8 normalisation ----------
const V = { "अ": "a", "आ": "aa", "इ": "i", "ई": "ii", "उ": "u", "ऊ": "uu", "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o" };
const M = { "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॅ": "o", "ॉ": "o" };
const C = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
};
const DIGITS = "०१२३४५६७८९";

function translitWord(w) {
  let out = "";
  const ch = [...w];
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i], next = ch[i + 1];
    if (C[c]) {
      out += C[c];
      if (next && M[next]) { out += M[next]; i++; }
      else if (next === "्") { i++; }
      else if (next && (C[next] || next === "ं" || next === "ः")) out += "a";
      else if (next && !C[next]) out += ""; // end of word or non-letter
    } else if (V[c]) out += V[c];
    else if (M[c]) out += M[c];
    else if (c === "ं") out += "n";
    else if (c === "ः") out += "h";
    else if (c === "्") { /* virama alone */ }
    else out += c;
  }
  return out;
}

function fold(t) {
  return t
    .replace(/chch/g, "ch").replace(/chh/g, "ch")
    .replace(/aa/g, "a").replace(/ee/g, "i").replace(/ii/g, "i").replace(/oo/g, "u").replace(/uu/g, "u").replace(/ou/g, "au")
    .replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/x/g, "ks").replace(/ph/g, "f")
    .replace(/kh/g, "k").replace(/gh/g, "g").replace(/jh/g, "j").replace(/th/g, "t").replace(/dh/g, "d").replace(/bh/g, "b").replace(/sh/g, "s")
    .replace(/(.)\1+/g, "$1");
}

const PUNCT_ONLY = /^[।॥,.?!;:…–—"'()\[\]{}|/\\*_]+$/;

/**
 * Normalise text into the shared comparison space.
 * @returns {{tokens: string[], skel: string, words: {i:number, start:number, end:number}[]}}
 *   tokens include "|" clause marks; words maps each non-"|" token index to its char span in the original.
 */
export function normalize(text) {
  const src = String(text || "").normalize("NFC").replace(/[‌‍﻿]/g, "")
    // English contractions: "can't" -> "cannot", "isn't" -> "is not" (otherwise the apostrophe splits the word)
    .replace(/\b(can)[’']?t\b/gi, "cannot").replace(/\bwon[’']t\b/gi, "will not")
    .replace(/\b(is|are|do|does|did|was|were|has|have|could|should|would|ai)n[’']t\b/gi, "$1 not");
  const tokens = [], words = [];
  const re = /[^\s।॥,.?!;:…–—"'()\[\]{}|/\\*_]+|[।॥,.?!;:…–—"'()\[\]{}|/\\*_]+/g;
  let m;
  while ((m = re.exec(src))) {
    const raw = m[0];
    if (PUNCT_ONLY.test(raw)) { if (tokens.length && tokens.at(-1) !== "|") tokens.push("|"); continue; }
    let w = raw.toLowerCase().replace(/़/g, "").replace(/ँ/g, "ं")
      .replace(/[०-९]/g, (d) => String(DIGITS.indexOf(d)));
    w = fold(translitWord(w).replace(/-/g, ""));
    if (!w) continue;
    words.push({ i: tokens.length, start: m.index, end: m.index + raw.length });
    tokens.push(w);
  }
  while (tokens[0] === "|") tokens.shift();
  return { tokens, skel: tokens.join(" "), words };
}

const norm1 = (s) => normalize(s).tokens.filter((t) => t !== "|");
const normPhrase = (s) => norm1(s);
const normStem = (s) => fold(translitWord(s.replace(/\*$/, "").toLowerCase().replace(/़/g, "").replace(/ँ/g, "ं")));

// ---------- compiled lexicon (normalised once) ----------
const STOP = new Set(STOPLIST.flatMap(norm1));
const NEG = new Set(NEGATIONS.flatMap(norm1));
const ENNEG = new Set(EN_NEGATORS.flatMap(norm1));
const MARK = new Set(MOVEMENT_MARKERS.flatMap(norm1));
const CLAUSE = new Set(CLAUSE_WORDS.flatMap(norm1));
const AND = new Set(AND_WORDS.flatMap(norm1));
const SUBJ = new Set(SUBJECTS.flatMap(norm1));
const UNSURE = UNSURE_WORDS.map(normPhrase).filter((p) => p.length).sort((a, b) => b.length - a.length);
const GLOBAL_EXC = NEG_EXCEPTIONS.map(normPhrase).filter((p) => p.length);
const CMD = Object.fromEntries(Object.entries(COMMAND_WORDS).map(([k, v]) => [k, v.map(normPhrase)]));
const ROUTES_N = ROUTES.map((r) => ({ ...r, phrases: r.match.map(normPhrase).sort((a, b) => b.length - a.length) }));

// partner lists: either exact words or stems ("x*")
const partnerSpec = (list) => list.map((p) => (p.endsWith("*") ? { stem: normStem(p) } : { word: norm1(p)[0] })).filter((p) => p.stem || p.word);
const GATES_N = Object.fromEntries(Object.entries(GATES).map(([code, g]) => [code, Object.fromEntries(
  Object.entries(g).map(([k, list]) => [k.endsWith("*") ? `*${normStem(k)}` : norm1(k)[0], partnerSpec(list)]))]));
const SEV_N = Object.fromEntries(Object.entries(SEVERE_MARKERS).map(([c, list]) => [c, list.map((p) =>
  p.endsWith("*") ? { stem: normStem(p) } : { phrase: normPhrase(p) })]));

const LEX = ENTRIES.map((e) => ({
  code: e.code,
  keywords: [...new Set(e.keywords.map((k) => norm1(k)[0]).filter((k) => k && !STOP.has(k)))],
  stems: [...new Set(e.stems.map(normStem).filter((s) => s.length >= 2))],
  // a multi-word ASR variant is a PHRASE: splitting it would let "dukhat" alone mean headache ("pet dukhat ba")
  variants: new Set(e.variants.filter((v) => !/\s/.test(v.trim())).flatMap(norm1)),
  phrases: [...e.phrases, ...e.variants.filter((v) => /\s/.test(v.trim()))].map(normPhrase).filter((p) => p.length > 1),
  negations: e.negations.map(normPhrase).filter((p) => p.length),
  negExc: e.negExceptions.map(normPhrase).filter((p) => p.length),
  exclusions: e.exclusions.map(normPhrase).filter((p) => p.length),
}));

/** Every exact keyword / ASR variant across all signs (blocks cross-sign fuzzy matches, e.g. "blur" -> "blood"). */
const EXACT_ALL = new Set(LEX.flatMap((e) => [...e.keywords, ...e.variants]));

// ---------- matching helpers ----------
/** Damerau-Levenshtein (optimal string alignment) with early exit. */
function dist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Token equals lexicon token: exact, or small edit (first letter must match; none for <=3 chars). */
function tokEq(tok, lex) {
  if (tok === lex) return true;
  if (!tok || !lex || tok[0] !== lex[0] || tok.length <= 3 || lex.length <= 3) return false;
  if (EXACT_ALL.has(tok)) return false;
  const budget = lex.length <= 6 ? 1 : 2;
  return dist(tok, lex, budget) <= budget;
}
const stemEq = (tok, stem) => tok.startsWith(stem) && tok.length <= stem.length + 4;

/** Find phrase runs in a clause (allowing at most 1 inserted filler token), skipping masked tokens. */
function findPhrase(clause, phrase, mask) {
  const out = [];
  for (let s = 0; s < clause.length; s++) {
    if (mask.has(s) || !tokEq(clause[s], phrase[0])) continue;
    let i = s + 1, p = 1, skipped = 0;
    while (p < phrase.length && i < clause.length) {
      if (!mask.has(i) && tokEq(clause[i], phrase[p])) { p++; i++; }
      else if (skipped === 0 && !NEG.has(clause[i]) && !ENNEG.has(clause[i])) { skipped++; i++; } // a negator is never filler
      else break;
    }
    if (p === phrase.length) out.push([s, i - 1]);
  }
  return out;
}

const spanHas = (clause, from, to, pred) => { for (let i = Math.max(0, from); i <= Math.min(clause.length - 1, to); i++) if (pred(clause[i], i)) return true; return false; };
const matchesSpec = (tok, spec) => spec.some((p) => (p.word ? tokEq(tok, p.word) : stemEq(tok, p.stem)));

/** Split tokens into clauses (D08 §9.1): "|", clause words always, and-words only before a subject noun. */
function splitClauses(tokens) {
  const out = [[]];
  tokens.forEach((t, i) => {
    if (t === "|" || CLAUSE.has(t) || (AND.has(t) && SUBJ.has(tokens[i + 1]))) { if (out.at(-1).length) out.push([]); return; }
    out.at(-1).push({ t, i });
  });
  return out.filter((c) => c.length);
}

/** Polarity of a hit spanning [s,e] in clause (D08 §9.2 steps 2, 4–6). Returns "pos" | "neg". */
function polarity(cl, s, e, entry, mask) {
  const toks = cl;
  const hitHas = (phrases) => phrases.some((ph) => findPhrase(toks, ph, mask).some(([a, b]) => a <= e + 3 && b >= s));
  if (hitHas(entry.negExc) || GLOBAL_EXC.some((ph) => findPhrase(toks, ph, mask).some(([a, b]) => a <= e + 3 && b >= s - 1))) return "pos";
  if (entry.negations.some((ph) => findPhrase(toks, ph, mask).some(([a, b]) => a <= s && b >= e))) return "neg";
  const last = toks.length - 1;
  for (let k = e + 1; k <= Math.min(last, e + 3); k++) {
    if (mask.has(k)) continue;
    if (EXACT_ALL.has(toks[k]) && !NEG.has(toks[k])) break; // "bleeding hai, pain nahi": the "nahi" belongs to pain
    if (NEG.has(toks[k]) && !(toks[k] === "na" && k === last)) return "neg";
  }
  for (let k = Math.max(0, s - 2); k < s; k++) if ((toks[k] === "koi" || toks[k] === "bilkul") && spanHas(toks, s, last, (t) => NEG.has(t))) return "neg";
  for (let k = s - 1; k >= Math.max(0, s - 3); k--) {
    if (EXACT_ALL.has(toks[k]) && !ENNEG.has(toks[k])) break; // "no pain, bleeding heavy": the "no" belongs to pain
    if (ENNEG.has(toks[k])) return "neg";
  }
  return "pos";
}

/** Parse one transcript into signs (D12 §2.2 contract). */
export function parse(text, opts = {}) {
  const { tokens, words } = normalize(text);
  const res = { signs: [], negated: [], unsure: [], hedged: false, severe: [], spans: [], command: null };
  const bare = tokens.filter((t) => t !== "|");
  if (!bare.length) return res;

  if (bare.length <= 3) {
    for (const [cmd, list] of Object.entries(CMD)) if (list.some((ph) => findPhrase(bare, ph, new Set()).length)) { res.command = cmd; break; }
  }

  const pos = new Map(); // code -> first token index (for detection order + span)
  const neg = new Set();
  const severe = new Set();
  const unsure = new Set();
  const spanOf = (gi0, gi1) => {
    const a = words.find((w) => w.i === gi0), b = words.find((w) => w.i === gi1);
    return a && b ? { start: a.start, end: b.end } : null;
  };
  const addPos = (code, gi0, gi1) => { if (!pos.has(code)) pos.set(code, spanOf(gi0, gi1)); };

  for (const clauseObjs of splitClauses(tokens)) {
    const cl = clauseObjs.map((o) => o.t);
    const gidx = (k) => clauseObjs[k].i;
    const mask = new Set();

    // 1) routes (collisions) — masked so nothing else can reuse their words
    for (const r of ROUTES_N) for (const ph of r.phrases) for (const [a, b] of findPhrase(cl, ph, mask)) {
      for (let k = a; k <= b; k++) mask.add(k);
      if (r.to) { addPos(r.to, gidx(a), gidx(b)); if (r.severe) severe.add(r.to); }
      if (r.unsure) unsure.add(r.unsure);
    }
    // 2) unsure mask ("pata nahi" is not a negator); hedges the clause
    let clauseHedged = false;
    for (const ph of UNSURE) for (const [a, b] of findPhrase(cl, ph, mask)) { for (let k = a; k <= b; k++) mask.add(k); clauseHedged = true; }
    if (clauseHedged) res.hedged = true;

    // 3) per sign
    for (const e of LEX) {
      const local = new Set(mask);
      for (const ex of e.exclusions) for (const [a, b] of findPhrase(cl, ex, local)) for (let k = a; k <= b; k++) local.add(k);
      const gate = GATES_N[e.code] || {};
      const hits = [];

      // phrases (multi-token): a phrase that itself contains a negator is an inverted sign phrase -> positive
      for (const ph of e.phrases) for (const [a, b] of findPhrase(cl, ph, local)) {
        const inverted = ph.some((t) => NEG.has(t) || ENNEG.has(t));
        hits.push({ a, b, pol: inverted || e.code === "reduced_movement" ? "pos" : null, phrase: true, key: ph.join(" ") });
      }
      // single tokens: keyword (fuzzy), compound (two tokens joined), stem, ASR variant
      for (let k = 0; k < cl.length; k++) {
        if (local.has(k) || STOP.has(cl[k])) continue;
        const t = cl[k];
        let key = null, b = k;
        if (e.variants.has(t)) key = t;
        if (!key) key = e.keywords.find((kw) => tokEq(t, kw)) || null;
        if (!key && k + 1 < cl.length && !local.has(k + 1)) {
          const joined = t + cl[k + 1];
          const kw = e.keywords.find((x) => x === joined);
          if (kw) { key = kw; b = k + 1; }
        }
        let stemKey = null;
        if (!key) { const st = e.stems.find((s) => stemEq(t, s)); if (st) { key = st; stemKey = `*${st}`; } }
        if (!key) continue;
        // ambiguous words need a partner within 4 tokens (same clause)
        const g = gate[stemKey || key] || gate[t];
        if (g && !spanHas(cl, k - 4, b + 4, (x, i) => (i < k || i > b) && matchesSpec(x, g))) continue;
        hits.push({ a: k, b, pol: null, phrase: false, key });
      }

      for (const h of hits) {
        let p = h.pol;
        if (e.code === "reduced_movement") {
          // inverted sign: fires only with a marker within 3 tokens either side (phrases already carry one)
          if (!h.phrase && !spanHas(cl, h.a - 3, h.b + 3, (x, i) => !local.has(i) && MARK.has(x))) continue;
          p = "pos";
        }
        if (!p) p = polarity(cl, h.a, h.b, e, local);
        if (opts.debug) (res.debug ||= []).push(`${e.code}:${p}:${h.key}<-${cl.slice(h.a, h.b + 1).join(" ")}`);
        if (p === "pos") {
          addPos(e.code, gidx(h.a), gidx(h.b));
          const sev = SEV_N[e.code];
          if (sev && sev.some((m) => (m.stem ? cl.some((x) => stemEq(x, m.stem)) : findPhrase(cl, m.phrase, new Set()).length))) severe.add(e.code);
        } else neg.add(e.code);
      }
    }
  }

  res.signs = [...pos.keys()];
  res.negated = [...neg].filter((c) => !pos.has(c));
  res.severe = [...severe].filter((c) => pos.has(c));
  res.unsure = [...unsure].filter((c) => !pos.has(c));
  res.spans = [...pos.entries()].filter(([, s]) => s).map(([code, s]) => ({ ...s, code, negated: false }));
  return res;
}

const severity = (p, months) =>
  p.signs.some((c) => ENTRIES.find((e) => e.code === c)?.level === "RED") || p.severe.length ? 2 : p.signs.length ? 1 : 0;

/**
 * Parse up to 5 recognition alternatives. The most severe reading wins; signs/severe/unsure are unions;
 * negated = negated in alternative 0 and positive in none (D12 §2.2).
 */
export function parseAlternatives(alts, opts = {}) {
  const list = (alts || []).slice(0, 5).filter((a) => a && typeof a.transcript === "string");
  if (!list.length) return { ...parse("", opts), best: -1, confidence: 0 };
  const parsed = list.map((a) => parse(a.transcript, opts));
  let best = 0;
  parsed.forEach((p, i) => { if (severity(p) > severity(parsed[best])) best = i; });
  const union = (k) => [...new Set(parsed.flatMap((p) => p[k]))];
  const signs = union("signs");
  return {
    ...parsed[best],
    signs,
    severe: union("severe"),
    unsure: union("unsure").filter((c) => !signs.includes(c)),
    hedged: parsed.some((p) => p.hedged),
    negated: parsed[0].negated.filter((c) => !signs.includes(c)),
    command: parsed[0].command,
    best,
    confidence: Number(list[best].confidence ?? list[0].confidence ?? 0),
  };
}
