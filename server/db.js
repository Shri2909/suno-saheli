// Suno Saheli — tiny JSON store. Zero dependencies.
// Storage fallback chain: DATA_DIR -> os.tmpdir()/suno-data -> memory only. Never crashes.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { computeEscalations } from "../public/js/shared/caselogic.js";

export const KINDS = ["cases", "followups", "barriers", "escalations", "consents", "actions", "clips"];
const LIMITS = { cases: 500, clips: 200 };
const ID_RE = /^[a-z]{1,3}_[A-Za-z0-9_]{4,80}$/;

// Allowed fields per kind (whitelist). Anything else is dropped.
const SCHEMA = {
  cases: ["id", "createdAt", "updatedAt", "motherName", "village", "months", "ashaId", "level", "signs", "denied",
    "herWords", "clipId", "lang", "engine", "demo", "reasons",
    "unsure", "turns", "msToVerdict", "motherId"], // C-02 (D12: `sample` stays cut); motherId: V4 Phase 1 (set by the server in secure mode)
  followups: ["id", "caseId", "at", "reached", "facility", "by", "words", "demo"],
  barriers: ["id", "caseId", "at", "type", "words", "by", "demo"],
  escalations: ["id", "caseId", "at", "reason", "to", "note", "demo"],
  consents: ["id", "caseId", "at", "scope", "granted", "words", "demo", "ashaId", "simulated"],
  actions: ["id", "caseId", "at", "type", "by", "detail", "demo"],
  clips: ["id", "caseId", "at", "mime", "bytes", "durationMs", "demo", "scope", "ashaId", "src"], // C-04
};

// Field types. Every incoming value is type-checked and length-capped, so one malformed
// record can never poison the store (e.g. a numeric `by` used to crash the escalation tick).
const STR = (max) => (v) => (typeof v === "string" ? v.slice(0, max) : undefined);
const NUM = (v) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const BOOL = (v) => (typeof v === "boolean" ? v : undefined);
const STRS = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 30).map((x) => x.slice(0, 60)) : undefined);
const SMALL_OBJ = (v) => {
  if (typeof v === "string") return v.slice(0, 300);
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out = {};
  for (const [k, x] of Object.entries(v).slice(0, 10))
    if (["string", "number", "boolean"].includes(typeof x)) out[k.slice(0, 40)] = typeof x === "string" ? x.slice(0, 300) : x;
  return out;
};
const TYPES = {
  id: STR(90), caseId: STR(90), clipId: STR(90), motherId: STR(90), ashaId: STR(60), motherName: STR(80), village: STR(80),
  level: STR(10), herWords: STR(500), words: STR(500), lang: STR(10), engine: STR(20), facility: STR(30),
  by: STR(60), type: STR(40), reason: STR(60), to: STR(20), note: STR(200), scope: STR(30), mime: STR(40), src: STR(200),
  createdAt: NUM, updatedAt: NUM, at: NUM, months: NUM, turns: NUM, msToVerdict: NUM, bytes: NUM, durationMs: NUM,
  demo: BOOL, reached: BOOL, granted: BOOL, simulated: BOOL,
  signs: STRS, denied: STRS, unsure: STRS, reasons: STRS, detail: SMALL_OBJ,
};
const MAX_SKEW_MS = 5 * 60 * 1000; // timestamps from the future (beyond the demo clock) are clamped

// A case closes only when she reached a named facility; levels are a closed set.
const FACILITIES = ["phc", "chc", "sdh", "district_hospital", "medical_college", "private", "other"];
const LEVELS = ["RED", "YELLOW", "GREEN"];

const empty = () => ({ cases: {}, followups: {}, barriers: {}, escalations: {}, consents: {}, actions: {}, clips: {}, clockOffsetMs: 0 });

export class Store {
  constructor() {
    this.state = empty();
    this.dir = null;
    this.mode = "memory";
    this.saveTimer = null;
    this.listeners = new Set();
    this.pickDir();
    this.load();
  }

  pickDir() {
    const candidates = [process.env.DATA_DIR || path.resolve("data"), path.join(os.tmpdir(), "suno-data")];
    for (const dir of candidates) {
      try {
        fs.mkdirSync(path.join(dir, "clips"), { recursive: true });
        const probe = path.join(dir, ".probe");
        fs.writeFileSync(probe, "ok");
        fs.unlinkSync(probe);
        this.dir = dir;
        this.mode = dir === candidates[0] ? "file" : "tmp";
        return;
      } catch { /* try next */ }
    }
    this.dir = null;
    this.mode = "memory";
  }

  get file() { return this.dir ? path.join(this.dir, "db.json") : null; }

  load() {
    if (!this.file) return;
    let text;
    try { text = fs.readFileSync(this.file, "utf8"); } catch { return; } // first boot
    try {
      const raw = JSON.parse(text);
      this.state = { ...empty(), ...raw };
      for (const k of KINDS) if (!this.state[k] || typeof this.state[k] !== "object") this.state[k] = {};
      if (!Number.isFinite(this.state.clockOffsetMs)) this.state.clockOffsetMs = 0;
    } catch (e) {
      // corrupt file: keep a copy for inspection instead of silently losing it
      try { fs.copyFileSync(this.file, this.file + ".bad"); } catch { /* ignore */ }
      console.warn("[db] db.json unreadable, saved as db.json.bad, starting empty:", e.message);
    }
  }

  save() {
    if (!this.file) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 150);
  }

  flush() {
    if (!this.file) return;
    try {
      const tmp = this.file + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(this.state));
      fs.renameSync(tmp, this.file); // atomic replace
    } catch (e) {
      console.warn("[db] write failed, continuing in memory:", e.message);
      this.mode = "memory";
      this.dir = null;
    }
  }

  now() { return Date.now() + (this.state.clockOffsetMs || 0); }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(evt) { for (const fn of this.listeners) { try { fn(evt); } catch { /* ignore */ } } }

  /** Validate + merge one record. Returns null if accepted, else a reason string. */
  merge(kind, data, { trusted = false } = {}) {
    if (!KINDS.includes(kind)) return "unknown kind";
    if (!data || typeof data !== "object" || Array.isArray(data)) return "bad data";
    if (typeof data.id !== "string" || !ID_RE.test(data.id)) return "bad id";
    if (kind === "followups" && data.reached === true && !FACILITIES.includes(data.facility)) return "facility required";
    if (kind === "cases" && !LEVELS.includes(data.level ?? this.state.cases[data.id]?.level)) return "bad level";
    // child records must belong to a known case (the ASHA's own enrolment message is the one exception)
    if (kind !== "cases" && data.scope !== "asha_message" && (typeof data.caseId !== "string" || !this.state.cases[data.caseId])) return "unknown case";
    const clean = {};
    for (const k of SCHEMA[kind]) {
      if (data[k] === undefined) continue;
      const v = TYPES[k] ? TYPES[k](data[k]) : undefined;
      if (v !== undefined) clean[k] = v;
    }
    if (!trusted) delete clean.demo; // only the server's own seed may mark records as demo (exempt from pruning)
    const limit = this.now() + MAX_SKEW_MS;
    for (const k of ["createdAt", "updatedAt", "at"]) if (clean[k] !== undefined) clean[k] = Math.min(Math.max(clean[k], 0), limit);
    clean.receivedAt = Date.now();
    const table = this.state[kind];
    const prev = table[clean.id];
    if (kind === "cases") {
      // single-writer document: newer updatedAt wins
      if (prev && (prev.updatedAt || 0) > (clean.updatedAt || 0)) return null;
      const defaults = prev ? {} : { createdAt: this.now(), updatedAt: this.now(), signs: [], denied: [], herWords: "" };
      table[clean.id] = { ...defaults, ...prev, ...clean };
    } else {
      // append-only child records: union by id (first write wins)
      if (prev) return null;
      table[clean.id] = clean;
    }
    this.emit({ type: "record", kind, data: table[clean.id] });
    return null;
  }

  /** Apply a batch from a client. */
  apply(records, opts = {}) {
    const accepted = [], rejected = [];
    // cases first, so child records in the same batch can reference them
    const list = [...(records || [])].sort((a, b) => (b?.kind === "cases") - (a?.kind === "cases"));
    for (const r of list) {
      const reason = this.merge(r?.kind, r?.data, opts);
      if (reason) rejected.push({ id: typeof r?.data?.id === "string" ? r.data.id.slice(0, 90) : null, reason });
      else accepted.push(r.data.id);
    }
    this.prune();
    this.tick();
    this.save();
    return { accepted, rejected };
  }

  /** Server-side escalation tick (deterministic ids, so no duplicates). Never throws. */
  tick() {
    let list;
    try { list = computeEscalations(this.state, this.now()); }
    catch (e) { console.warn("[db] escalation tick skipped:", e.message); return; }
    for (const e of list) {
      if (!this.state.escalations[e.id]) {
        this.state.escalations[e.id] = { ...e, receivedAt: Date.now() };
        this.emit({ type: "record", kind: "escalations", data: this.state.escalations[e.id] });
        this.save();
      }
    }
  }

  prune() {
    for (const kind of KINDS) {
      const max = LIMITS[kind] ?? 2000;
      const rows = Object.values(this.state[kind]);
      if (rows.length <= max) continue;
      rows.filter((r) => !r.demo).sort((a, b) => (a.createdAt || a.at) - (b.createdAt || b.at))
        .slice(0, rows.length - max)
        .forEach((r) => { delete this.state[kind][r.id]; if (kind === "clips") this.deleteClip(r.id); });
    }
  }

  setClock({ skipHours, reset } = {}) {
    // C-14: a bad value must never poison the clock (NaN would break every later now()).
    const h = Number(skipHours);
    if (!reset && !(Number.isFinite(h) && h > 0 && h <= 72)) throw Object.assign(new Error("bad clock"), { code: 400 });
    if (reset) this.state.clockOffsetMs = 0;
    else this.state.clockOffsetMs = Math.min((this.state.clockOffsetMs || 0) + h * 3600 * 1000, 14 * 24 * 3600 * 1000); // cap: 14 days
    this.tick();
    this.save();
    this.emit({ type: "clock", clockOffsetMs: this.state.clockOffsetMs });
  }

  reset() {
    for (const id of Object.keys(this.state.clips)) this.deleteClip(id);
    this.state = empty();
    this.save();
    this.emit({ type: "reset" });
  }

  /** Remove every record that belongs to one ASHA id (a discarded mentor sandbox): her cases, their child rows, her clips and clip files. No event is emitted (a "reset" event would blank every other visitor's screen). */
  dropByAsha(ashaId) {
    const caseIds = new Set(Object.values(this.state.cases).filter((c) => c.ashaId === ashaId).map((c) => c.id));
    let n = 0;
    for (const kind of KINDS) {
      for (const r of Object.values(this.state[kind])) {
        if (kind === "cases" ? caseIds.has(r.id) : (caseIds.has(r.caseId) || r.ashaId === ashaId)) { delete this.state[kind][r.id]; if (kind === "clips") this.deleteClip(r.id); n++; }
      }
    }
    if (n) this.save();
    return n;
  }

  snapshot() { return { ...this.state, serverNow: this.now() }; }

  // ---- voice clips (her own words) ----
  clipPath(id, ext) { return this.dir ? path.join(this.dir, "clips", `${id}.${ext}`) : null; }
  memClips = new Map();

  writeClip(id, ext, buf) {
    const p = this.clipPath(id, ext);
    if (p) { try { fs.writeFileSync(p, buf); return; } catch { /* fall through to memory */ } }
    this.memClips.set(id, { ext, buf });
  }

  readClip(id) {
    if (this.memClips.has(id)) return this.memClips.get(id);
    if (!this.dir) return null;
    for (const ext of ["webm", "ogg", "mp4", "mp3"]) {
      const p = this.clipPath(id, ext);
      try { return { ext, buf: fs.readFileSync(p) }; } catch { /* next */ }
    }
    return null;
  }

  deleteClip(id) {
    this.memClips.delete(id);
    if (!this.dir) return;
    for (const ext of ["webm", "ogg", "mp4", "mp3"]) { try { fs.unlinkSync(this.clipPath(id, ext)); } catch { /* none */ } }
  }
}
