// Suno Saheli — client store (D09 §6): local mirror of the server state, outbox-first writes,
// live updates over SSE (`hello`, `record`, `clock`, `reset`), polling fallback after 3 SSE errors.
import { prefs, C } from "./config.js";

const KINDS = ["cases", "followups", "barriers", "escalations", "consents", "actions", "clips"];
const empty = () => Object.fromEntries(KINDS.map((k) => [k, {}]));

export const store = {
  state: { ...empty(), clockOffsetMs: 0 },
  page: "mother",
  online: true,
  listeners: new Set(),
  es: null,
  sseErrors: 0,
  pollTimer: null,

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  emit(evt) { for (const fn of this.listeners) { try { fn(evt); } catch (e) { console.warn(e); } } },

  /** Demo time (server clock + the +24h skip offset). */
  now() { return Date.now() + (this.state.clockOffsetMs || 0); },

  /** In product mode the outbox belongs to ONE paired mother: a different mother on the same phone never inherits it. */
  owner: null,
  get outboxKey() { return `suno.outbox.${this.page}${this.owner ? "." + this.owner : ""}`; },
  outbox() { return prefs.get(this.outboxKey, []); },
  storageOk: true,
  /** Outbox entries are {kind, data} while waiting, and {kind, data, st:"rejected", reason} when the server refused them.
   *  A rejected record is NEVER dropped: it stays here, shown to the person, until she deals with it (R-19). */
  saveOutbox(box) {
    const ok = prefs.set(this.outboxKey, box.slice(-300));
    if (ok !== this.storageOk) { this.storageOk = ok; this.emit({ type: ok ? "storage_ok" : "storage_failed" }); }
    return ok;
  },
  /** What the screen may say about her records: waiting to go, refused by the server, and whether the phone could keep them. */
  summary() {
    const box = this.outbox();
    // a refusal older than 12 hours is no longer shouted on every screen (it stays in the outbox, kept, never deleted)
    const rejected = box.filter((x) => x.st === "rejected" && Date.now() - (x.at || 0) < 12 * 3600 * 1000);
    return { queued: box.filter((x) => x.st !== "rejected").length, rejected: rejected.length, reasons: [...new Set(rejected.map((x) => x.reason))], storageOk: this.storageOk };
  },

  /** Same merge rule as server/db.js: cases newer-updatedAt wins; child records first write wins. */
  mergeLocal(kind, data) {
    if (!KINDS.includes(kind) || !data?.id) return false;
    const table = this.state[kind];
    const prev = table[data.id];
    if (kind === "cases") { if (prev && (prev.updatedAt || 0) > (data.updatedAt || 0)) return false; table[data.id] = { ...prev, ...data }; }
    else { if (prev) return false; table[data.id] = data; }
    return true;
  },

  /** Take back a record the server REFUSED (P3-6): remove it from this phone's outbox and from what the screen shows, so a refused closure never looks closed. */
  discard(kind, id) {
    this.saveOutbox(this.outbox().filter((x) => !(x.kind === kind && x.data?.id === id)));
    if (this.state[kind]) delete this.state[kind][id];
    this.emit({ type: "local" });
  },

  async init(page) {
    this.page = page;
    await this.refresh();
    this.connect();
    this.flush();
    addEventListener("online", () => { this.online = true; this.flush(); this.emit({ type: "online" }); });
    addEventListener("offline", () => { this.online = false; this.emit({ type: "offline" }); });
  },

  async refresh() {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (r.status === 401 || r.status === 403) { this.emit({ type: "auth", status: r.status }); return; }
      const s = await r.json();
      this.state = { ...empty(), ...s };
      // re-apply anything still waiting in the outbox (so a reload never loses her case)
      for (const rec of this.outbox()) this.mergeLocal(rec.kind, rec.data);
      this.online = true;
      this.emit({ type: "snapshot" });
    } catch { this.online = false; this.emit({ type: "offline" }); }
  },

  connect() {
    if (!("EventSource" in globalThis)) return this.startPolling();
    try { this.es?.close(); } catch { /* ignore */ }
    const es = new EventSource("/api/events");
    this.es = es;
    es.addEventListener("hello", () => { this.sseErrors = 0; this.refresh(); });
    es.addEventListener("record", (ev) => {
      const { kind, data } = JSON.parse(ev.data);
      if (!KINDS.includes(kind) || !data?.id) return;
      const isNew = !this.state[kind][data.id];
      // same merge rule as the server: a stale echo never overwrites a newer local case
      if (kind === "cases") { if (!this.mergeLocal(kind, data) && !isNew) return; }
      else this.state[kind][data.id] = { ...(this.state[kind][data.id] || {}), ...data };
      this.emit({ type: "record", kind, data, isNew });
    });
    es.addEventListener("clock", (ev) => { this.state.clockOffsetMs = JSON.parse(ev.data).clockOffsetMs; this.refresh(); this.emit({ type: "clock" }); });
    es.addEventListener("reset", () => { this.emit({ type: "reset" }); this.refresh(); });
    es.onerror = () => { if (++this.sseErrors >= 3) { es.close(); this.startPolling(); } };
  },

  startPolling() {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => this.refresh(), C.POLL_MS);
    // keep trying to get live updates back (server restarted, network came back)
    setTimeout(() => { clearInterval(this.pollTimer); this.pollTimer = null; this.sseErrors = 0; this.connect(); }, 30000);
  },

  /** Write records: outbox first (survives reloads/offline), then POST. Resolves the flush result (see flush). */
  async putMany(records) {
    const box = this.outbox();
    for (const r of records) {
      // one waiting row per record id: a double tap or a replay never queues the same record twice
      const i = box.findIndex((x) => x.kind === r.kind && x.data?.id === r.data?.id && x.st !== "rejected");
      if (i === -1) box.push({ kind: r.kind, data: r.data });
      else if (r.kind === "cases") box[i] = { kind: r.kind, data: { ...box[i].data, ...r.data } };   // a case is one document: the newer fields win
      this.mergeLocal(r.kind, r.data);
    }
    this.saveOutbox(box);
    this.emit({ type: "local" });
    return this.flush();
  },

  /**
   * Send what is waiting. Resolves { sent, accepted[], rejected[{id,reason}], queued, rejectedCount, offline?, auth? }.
   * `sent` is true ONLY when the network worked AND the server accepted every record in this send.
   * A refused record stays in the outbox marked "rejected" (never silently dropped); a failed or unauthorised send
   * keeps everything queued. Two flushes at the same time share one request (records are idempotent by id anyway).
   */
  flush() {
    if (this.flushing) return this.flushing;
    this.flushing = this.doFlush().then((r) => { this.emit({ type: "flushed" }); return r; }).finally(() => { this.flushing = null; });
    return this.flushing;
  },

  async doFlush() {
    const box = this.outbox();
    const todo = box.filter((x) => x.st !== "rejected");
    const counts = () => { const s = this.summary(); return { queued: s.queued, rejectedCount: s.rejected }; };
    if (!todo.length) return { sent: true, accepted: [], rejected: [], ...counts() };
    const again = () => { if (!this.retryTimer) this.retryTimer = setTimeout(() => { this.retryTimer = null; this.flush(); }, 4000); }; // one pending retry, never a stack
    try {
      const r = await fetch("/api/records", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ records: todo.map(({ kind, data }) => ({ kind, data })) }) });
      if (r.status === 401 || r.status === 403) { this.emit({ type: "auth", status: r.status }); return { sent: false, auth: true, accepted: [], rejected: [], ...counts() }; }
      if (r.status === 429 || r.status >= 500) { again(); return { sent: false, offline: false, retryable: true, accepted: [], rejected: [], ...counts() }; }
      const res = await r.json();
      const acc = new Set(res.accepted || []);
      const rej = new Map((res.rejected || []).filter((x) => x?.id).map((x) => [x.id, x.reason || "rejected"]));
      const next = this.outbox().filter((x) => !acc.has(x.data.id)).map((x) => (rej.has(x.data.id) && x.st !== "rejected" ? { ...x, st: "rejected", reason: rej.get(x.data.id), at: Date.now() } : x));
      this.saveOutbox(next);
      this.online = true;
      const allOk = todo.every((x) => acc.has(x.data.id));
      if (rej.size) this.emit({ type: "rejected", rejected: [...rej].map(([id, reason]) => ({ id, reason })) });
      if (!allOk && !rej.size) again();                 // the server answered but did not mention some record: keep it queued and try again
      return { sent: allOk, accepted: [...acc], rejected: [...rej].map(([id, reason]) => ({ id, reason })), ...counts() };
    } catch {
      this.online = false;
      again();
      return { sent: false, offline: true, accepted: [], rejected: [], ...counts() };
    }
  },

  async skipClock(hours = C.CLOCK_SKIP_HOURS) {
    const r = await fetch("/api/clock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ skipHours: hours }) });
    const j = await r.json();
    this.state.clockOffsetMs = j.clockOffsetMs;
    await this.refresh();
  },

  async resetDemo() {
    await fetch("/api/demo/seed", { method: "POST" });
    prefs.del(this.outboxKey);
    await this.refresh();
  },

  /** URL of the newest "asha_message" clip for an ASHA (seeded MP3 src, or an uploaded clip), or null. */
  ashaMessageUrl(ashaId, cfg) {
    const id = cfg?.ashaMessages?.[ashaId];
    const clip = id ? this.state.clips[id] : null;
    if (!clip) return null;
    return clip.src || `/api/clips/${clip.id}`;
  },
};
