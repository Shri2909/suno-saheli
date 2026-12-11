#!/usr/bin/env node
// V4 Phase 2 (R-19, R-70): the client outbox must never drop a rejected record and never say "sent" for one.
// Runs public/js/store.js in Node with a fake localStorage and a scripted fetch. Additive; no pinned test is touched.
const files = new Map(); let storageBroken = false;
globalThis.localStorage = { getItem: (k) => (files.has(k) ? files.get(k) : null), setItem: (k, v) => { if (storageBroken) throw new Error("QuotaExceeded"); files.set(k, v); }, removeItem: (k) => files.delete(k) };
globalThis.addEventListener = () => {};
const timers = []; const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };   // never actually retry during the test
let script = [], calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
  const next = script.shift(); if (!next) throw new Error("unscripted fetch " + url);
  if (next.throw) throw new Error("network down");
  return { status: next.status ?? 200, json: async () => next.json ?? {} };
};
const { store } = await import("../../public/js/store.js");
const { prefs } = await import("../../public/js/config.js");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const reset = () => { files.clear(); prefs.clearAll("suno."); storageBroken = false; script = []; calls = []; timers.length = 0; store.state = { cases: {}, followups: {}, barriers: {}, escalations: {}, consents: {}, actions: {}, clips: {}, clockOffsetMs: 0 }; store.storageOk = true; store.retryTimer = null; store.flushing = null; store.page = "mother"; store.listeners.clear(); };
const red = (id = "c_t0000001") => ({ kind: "cases", data: { id, createdAt: 1, updatedAt: 1, level: "RED", ashaId: "asha_rekha" } });
const events = (t) => { const ev = []; store.on((e) => ev.push(e.type)); return ev; };

// 1. accepted: outbox empties, sent is true
reset(); script = [{ json: { accepted: ["c_t0000001"], rejected: [] } }];
let r = await store.putMany([red()]);
ok(r.sent === true && store.outbox().length === 0 && r.queued === 0 && r.rejectedCount === 0, "an accepted record leaves the outbox and sent is true");

// 2. THE DEFECT: the server rejects a RED case. It must stay in the outbox, marked rejected, and sent must be false
reset(); script = [{ json: { accepted: [], rejected: [{ id: "c_t0000001", reason: "no consent" }] } }];
let ev = events(); r = await store.putMany([red()]);
ok(r.sent === false && r.rejected[0]?.reason === "no consent", "a rejected record is NOT reported as sent");
ok(store.outbox().length === 1 && store.outbox()[0].st === "rejected" && store.outbox()[0].reason === "no consent", "the rejected record stays in the outbox with its reason (never silently dropped)");
ok(store.summary().rejected === 1 && store.summary().queued === 0 && store.summary().reasons[0] === "no consent", "summary() tells the screen: 0 waiting, 1 refused, and why");
ok(ev.includes("rejected"), "a 'rejected' event is emitted so the screen can warn her");
ok(!!store.state.cases.c_t0000001, "the case is still visible on her own phone (it does not vanish)");
// a refused record is not re-sent forever
script = []; calls = []; r = await store.flush();
ok(calls.length === 0 && r.sent === true && r.rejectedCount === 1, "a flush with only refused records sends nothing and still reports 1 refused");

// 3. partial: one accepted, one rejected in the same batch
reset(); script = [{ json: { accepted: ["c_t0000001"], rejected: [{ id: "a_t0000001", reason: "forbidden" }] } }];
r = await store.putMany([red(), { kind: "actions", data: { id: "a_t0000001", caseId: "c_t0000001", at: 2, type: "asha_ack" } }]);
ok(r.sent === false && r.accepted.length === 1 && store.summary().rejected === 1 && store.summary().queued === 0, "partial: sent is false when ANY record was refused; the accepted one is gone, the refused one is kept");

// 4. offline: everything stays queued and a retry is scheduled
reset(); script = [{ throw: true }];
r = await store.putMany([red()]);
ok(r.sent === false && r.offline === true && store.summary().queued === 1 && timers.length === 1, "network down: record stays queued, sent is false, one retry is scheduled");
script = [{ throw: true }]; await store.flush();
ok(timers.length === 1, "a second failed flush does not stack another retry timer");

// 5. 401: kept, event emitted, not called offline
reset(); script = [{ status: 401, json: { error: "unauthenticated" } }]; ev = events();
r = await store.putMany([red()]);
ok(r.sent === false && r.auth === true && store.summary().queued === 1 && ev.includes("auth"), "401: the record stays queued and an 'auth' event is emitted (she is asked to pair again, nothing is lost)");

// 6. 429 and 500 keep the record and retry
for (const st of [429, 500]) { reset(); script = [{ status: st, json: {} }]; r = await store.putMany([red()]); ok(r.sent === false && store.summary().queued === 1 && timers.length === 1, `HTTP ${st}: record stays queued and a retry is scheduled`); }

// 7. storage failure: the phone cannot keep the record; the screen must be told (R-70)
reset(); storageBroken = true; script = [{ throw: true }]; ev = events();
r = await store.putMany([red()]);
ok(store.storageOk === false && ev.includes("storage_failed") && store.summary().storageOk === false, "localStorage throws: storageOk is false and a 'storage_failed' event is emitted");
ok(!!store.state.cases.c_t0000001, "the record is still held in memory for this page");

// 7b. THE CRITICAL DEFECT (independent review): storage that throws must NOT lose the record or hide it from the sender
reset(); storageBroken = true; script = [{ throw: true }, { json: { accepted: ["c_t0000001"], rejected: [] } }];
await store.putMany([red()]);
ok(store.outbox().length === 1 && store.outbox()[0].data.id === "c_t0000001", "storage full: the waiting record is still in the outbox (held in memory)");
r = await store.flush();
ok(r.sent === true && calls.length === 2 && calls[1].body.records.length === 1 && store.outbox().length === 0, "storage full: the next flush really SENDS it (it used to send nothing and report success)");

// 7b2. (re-check, HIGH) the case is queued while storage works, THEN storage starts failing: later records must not be dropped
reset(); script = [{ throw: true }];
await store.putMany([red()]);
storageBroken = true;                                                     // the phone's storage fills up now
script = [{ throw: true }];
await store.putMany([{ kind: "actions", data: { id: "a_t0000021", caseId: "c_t0000001", at: 3, type: "family_yes" } }, { kind: "actions", data: { id: "a_t0000022", caseId: "c_t0000001", at: 4, type: "call_102_sim" } }]);
ok(store.outbox().length === 3, "storage fills AFTER the case was queued: the two later actions are still in the outbox (they used to be dropped)", String(store.outbox().length));
script = [{ json: { accepted: ["c_t0000001", "a_t0000021", "a_t0000022"], rejected: [] } }]; calls = [];
r = await store.flush();
ok(r.sent === true && calls[0].body.records.length === 3 && store.outbox().length === 0, "all three records are SENT, including the family's answer");

// 7c. a different mother on the same phone never inherits or sends the previous mother's records
reset(); store.owner = "m_aaaaaaaaaa"; script = [{ throw: true }];
await store.putMany([red()]);
const keyA = store.outboxKey; store.owner = "m_bbbbbbbbbb";
ok(keyA !== store.outboxKey && store.outbox().length === 0, "outbox keys are per mother: mother B's outbox is empty while mother A's record waits");
script = []; calls = []; r = await store.flush();
ok(calls.length === 0, "mother B's flush sends nothing of mother A's");
store.owner = "m_aaaaaaaaaa"; ok(store.outbox().length === 1, "mother A's record is still there if she pairs again"); store.owner = null;

// 7d. an old refusal stops shouting after 12 hours but is never deleted
reset(); files.set(store.outboxKey, JSON.stringify([{ kind: "cases", data: { id: "c_old000001" }, st: "rejected", reason: "x", at: Date.now() - 13 * 3600 * 1000 }, { kind: "cases", data: { id: "c_new000001" }, st: "rejected", reason: "x", at: Date.now() }]));
ok(store.summary().rejected === 1 && store.outbox().length === 2, "a refusal older than 12 h is not counted in the warning, and both stay stored");

// 8. reload with a pending case: it is re-applied from the outbox
reset(); script = [{ throw: true }]; await store.putMany([red()]);
store.state = { cases: {}, followups: {}, barriers: {}, escalations: {}, consents: {}, actions: {}, clips: {}, clockOffsetMs: 0 };   // "page reloaded"
script = [{ json: { cases: {}, followups: {}, barriers: {}, escalations: {}, consents: {}, actions: {}, clips: {}, clockOffsetMs: 0 } }];
await store.refresh();
ok(!!store.state.cases.c_t0000001 && store.summary().queued === 1, "after a reload the pending case is re-applied from the outbox (FR-3)");

// 9. refresh gets 401: not treated as offline
reset(); script = [{ status: 401, json: { error: "unauthenticated" } }]; ev = events(); store.online = true;
await store.refresh();
ok(ev.includes("auth") && store.online === true, "refresh with 401 emits 'auth' and does not claim the network is down");

// 10. concurrent flushes share one request (no double send)
reset(); script = [{ json: { accepted: ["c_t0000001"], rejected: [] } }];
const box = [{ kind: "cases", data: red().data }]; files.set(store.outboxKey, JSON.stringify(box));
const [a, b] = await Promise.all([store.flush(), store.flush()]);
ok(calls.length === 1 && a === b, "two flushes at once make one request");

// 11. double submit: the same record id never sits in the outbox twice; a newer case update replaces the queued one
reset(); script = [{ throw: true }, { throw: true }, { throw: true }];
const act = { kind: "actions", data: { id: "a_t0000009", caseId: "c_t0000001", at: 5, type: "family_yes" } };
await store.putMany([red(), act]); await store.putMany([act]);
ok(store.outbox().filter((x) => x.data.id === "a_t0000009").length === 1, "a double tap queues the same action id once");
await store.putMany([{ kind: "cases", data: { id: "c_t0000001", updatedAt: 9, level: "RED", herWords: "newer" } }]);
const q = store.outbox().filter((x) => x.data.id === "c_t0000001");
ok(q.length === 1 && q[0].data.herWords === "newer" && q[0].data.ashaId === "asha_rekha", "a newer update of the same case replaces the queued copy and keeps its other fields");
// a refused record that is sent again is a fresh attempt, not a silent merge into the refused one
reset(); script = [{ json: { accepted: [], rejected: [{ id: "c_t0000001", reason: "no consent" }] } }, { throw: true }];
await store.putMany([red()]); await store.putMany([red()]);
ok(store.outbox().length === 2 && store.summary().rejected === 1 && store.summary().queued === 1, "re-sending a refused record queues a fresh attempt and keeps the refusal visible");
globalThis.setTimeout = realSetTimeout;
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} store checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
