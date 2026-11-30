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

  get outboxKey() { return `suno.outbox.${this.page}`; },
  outbox() { return prefs.get(this.outboxKey, []); },

  /** Same merge rule as server/db.js: cases newer-updatedAt wins; child records first write wins. */
  mergeLocal(kind, data) {
    if (!KINDS.includes(kind) || !data?.id) return false;
    const table = this.state[kind];
    const prev = table[data.id];
    if (kind === "cases") { if (prev && (prev.updatedAt || 0) > (data.updatedAt || 0)) return false; table[data.id] = { ...prev, ...data }; }
    else { if (prev) return false; table[data.id] = data; }
    return true;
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

  /** Write records: outbox first (survives reloads/offline), then POST. Resolves {sent:boolean}. */
  async putMany(records) {
    const box = this.outbox();
    for (const r of records) { box.push(r); this.mergeLocal(r.kind, r.data); }
    prefs.set(this.outboxKey, box);
    this.emit({ type: "local" });
    return this.flush();
  },

  async flush() {
    const box = this.outbox();
    if (!box.length) return { sent: true };
    try {
      const r = await fetch("/api/records", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ records: box }) });
      const res = await r.json();
      const done = new Set([...(res.accepted || []), ...(res.rejected || []).map((x) => x.id)]);
      prefs.set(this.outboxKey, this.outbox().filter((x) => !done.has(x.data.id)));
      this.online = true;
      return { sent: true, ...res };
    } catch {
      this.online = false;
      if (!this.retryTimer) this.retryTimer = setTimeout(() => { this.retryTimer = null; this.flush(); }, 4000); // one pending retry, never a stack
      return { sent: false };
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
