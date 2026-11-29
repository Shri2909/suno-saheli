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
    "unsure", "turns", "msToVerdict"], // C-02 (D12: `sample` stays cut)
  followups: ["id", "caseId", "at", "reached", "facility", "by", "words", "demo"],
  barriers: ["id", "caseId", "at", "type", "words", "by", "demo"],
  escalations: ["id", "caseId", "at", "reason", "to", "note", "demo"],
  consents: ["id", "caseId", "at", "scope", "granted", "words", "demo", "ashaId"], // C-04
  actions: ["id", "caseId", "at", "type", "by", "detail", "demo"],
  clips: ["id", "caseId", "at", "mime", "bytes", "durationMs", "demo", "scope", "ashaId", "src"], // C-04
};

// C-07: a case closes only when she reached a named facility; levels are a closed set.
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
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8"));
      this.state = { ...empty(), ...raw };
    } catch { /* first boot or corrupt file: start empty */ }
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
  merge(kind, data) {
    if (!KINDS.includes(kind)) return "unknown kind";
    if (!data || typeof data !== "object") return "bad data";
    if (typeof data.id !== "string" || !ID_RE.test(data.id)) return "bad id";
    if (kind === "followups" && data.reached === true && !FACILITIES.includes(data.facility)) return "facility required";
    if (kind === "cases" && !LEVELS.includes(data.level ?? this.state.cases[data.id]?.level)) return "bad level";
    const clean = {};
    for (const k of SCHEMA[kind]) if (data[k] !== undefined) clean[k] = data[k];
    clean.receivedAt = Date.now();
    const table = this.state[kind];
    const prev = table[clean.id];
    if (kind === "cases") {
      // single-writer document: newer updatedAt wins
      if (prev && (prev.updatedAt || 0) > (clean.updatedAt || 0)) return null;
      table[clean.id] = { ...prev, ...clean };
    } else {
      // append-only child records: union by id (first write wins)
      if (prev) return null;
      table[clean.id] = clean;
    }
    this.emit({ type: "record", kind, data: table[clean.id] });
    return null;
  }

  /** Apply a batch from a client. */
  apply(records) {
    const accepted = [], rejected = [];
    for (const r of records || []) {
      const reason = this.merge(r?.kind, r?.data);
      if (reason) rejected.push({ id: r?.data?.id, reason });
      else accepted.push(r.data.id);
    }
    this.prune();
    this.tick();
    this.save();
    return { accepted, rejected };
  }

  /** Server-side escalation tick (deterministic ids, so no duplicates). */
  tick() {
    const now = this.now();
    for (const e of computeEscalations(this.state, now)) {
      if (!this.state.escalations[e.id]) {
        this.state.escalations[e.id] = { ...e, receivedAt: Date.now() };
        this.emit({ type: "record", kind: "escalations", data: this.state.escalations[e.id] });
        this.save();
      }
    }
  }

  prune() {
    for (const [kind, max] of Object.entries(LIMITS)) {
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
    else this.state.clockOffsetMs = (this.state.clockOffsetMs || 0) + h * 3600 * 1000;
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
    for (const ext of ["webm", "ogg", "mp4"]) {
      const p = this.clipPath(id, ext);
      try { return { ext, buf: fs.readFileSync(p) }; } catch { /* next */ }
    }
    return null;
  }

  deleteClip(id) {
    this.memClips.delete(id);
    if (!this.dir) return;
    for (const ext of ["webm", "ogg", "mp4"]) { try { fs.unlinkSync(this.clipPath(id, ext)); } catch { /* none */ } }
  }
}
