#!/usr/bin/env node
// V4 Phase 2: the mother's status board may light a stage ONLY for something that happened for THIS case.
import { boardStages, boardSpeech } from "../../public/js/flows/status.js";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const on = (r, id) => r.stages.find((s) => s.id === id)?.on === true;
const warn = (r, id) => r.stages.find((s) => s.id === id)?.warn === true;
const act = (id, caseId, type) => ({ id, caseId, type, at: 1 });
const A = "c_caseaaaa1", B = "c_casebbbb1";
const state = (extra = {}) => ({ cases: { [A]: { id: A }, [B]: { id: B } }, actions: {}, followups: {}, ...extra });

// 1. one case's seen / ack must never light another case's board
let st = state({ actions: { a1: act("a1", A, "notification_seen"), a2: act("a2", A, "asha_ack"), a3: act("a3", A, "mother_arrived") } });
let rA = boardStages({ caseId: A, state: st }), rB = boardStages({ caseId: B, state: st });
ok(on(rA, "seen") && on(rA, "ack") && on(rA, "arrived"), "case A: seen, acknowledged and arrived are lit");
ok(!on(rB, "seen") && !on(rB, "ack") && !on(rB, "arrived"), "case B: NONE of A's actions light B's board");
// 2. only a reached:true follow-up lights 'confirmed'; "not yet" never does
st = state({ followups: { f1: { id: "f1", caseId: A, reached: false, at: 1 } } });
ok(!on(boardStages({ caseId: A, state: st }), "confirmed"), "a 'not reached' follow-up does NOT light 'confirmed'");
st = state({ followups: { f1: { id: "f1", caseId: A, reached: false, at: 1 }, f2: { id: "f2", caseId: A, reached: true, facility: "phc", at: 2 } } });
ok(on(boardStages({ caseId: A, state: st }), "confirmed"), "a reached:true follow-up lights 'confirmed'");
ok(!on(boardStages({ caseId: B, state: st }), "confirmed"), "another case's closure does not light this one");
// 3. stored = the CASE is on the server; its own outbox row decides
const caseRow = (id, extra = {}) => ({ kind: "cases", data: { id }, ...extra });
const actRow = (id, caseId, extra = {}) => ({ kind: "actions", data: { id, caseId }, ...extra });
let r = boardStages({ caseId: A, state: state(), outbox: [caseRow(A)] });
ok(r.status === "pending" && !on(r, "stored") && !warn(r, "stored"), "case still queued: 'saved on the phone', not 'reached the server'");
r = boardStages({ caseId: A, state: state(), outbox: [caseRow(B)] });
ok(r.status === "ok" && on(r, "stored"), "a different case waiting in the outbox does not hide that this one reached the server");
r = boardStages({ caseId: A, state: state(), outbox: [caseRow(A, { st: "rejected", reason: "no consent" })] });
ok(r.status === "rejected" && warn(r, "stored") && !on(r, "stored"), "the case itself refused: a warning, never 'reached the server'");
r = boardStages({ caseId: A, state: state(), outbox: [actRow("a_x00000001", A, { st: "rejected", reason: "forbidden" })] });
ok(r.status === "ok" && on(r, "stored") && warn(r, "detail") && !warn(r, "stored"), "only a detail refused: the case still reached the server and the board says only 'some details were not accepted'");
r = boardStages({ caseId: A, state: state(), outbox: [actRow("a_x00000002", A)] });
ok(r.status === "partial" && on(r, "stored"), "a later update waiting: the case is stored, status 'partial'");
// 4. words: nothing is 'delivered'; the ASHA's name is the one given
const all = JSON.stringify(boardStages({ caseId: A, state: st, ashaName: "Sunaina Kumari" }));
ok(!/delivered/i.test(all) && all.includes("Sunaina Kumari") && !all.includes("रेखा"), "no 'delivered', and the board names the ASHA it was given (never Rekha by default for another ASHA)");
// 5. the board READ ALOUD (a woman who cannot read must be able to hear where her report stands)
const sp = (extra, outbox = [], who) => boardSpeech(boardStages({ caseId: A, state: state(extra), outbox, ashaName: who }).stages, who).hi;
let s = sp({});
ok(/सर्वर तक पहुँच गई/.test(s) && /अभी नहीं देखा/.test(s) && !/देख लिया/.test(s), "reached the server, ASHA has NOT seen it: the sentence says exactly that");
s = sp({ actions: { a1: act("a1", A, "notification_seen") } });
ok(/स्क्रीन पर है, पर उन्होंने अभी देखा नहीं/.test(s) && !/देख लिया है/.test(s), "shown on her screen but not acknowledged: the sentence does not say 'seen it'");
s = sp({ actions: { a1: act("a1", A, "notification_seen"), a2: act("a2", A, "asha_ack"), a3: act("a3", A, "mother_arrived") }, followups: { f: { id: "f", caseId: A, reached: true, at: 3 } } }, [], "सुनैना दीदी");
ok(s.includes("सुनैना दीदी ने देख लिया है") && s.includes("आपने बताया कि आप पहुँच गए") && s.includes("सुनैना दीदी ने अस्पताल की पुष्टि कर दी है") && !s.includes("रेखा"), "everything done: all facts, with the ASHA's own name, never Rekha");
s = sp({}, [caseRow(A)]);
ok(/फ़ोन में सुरक्षित/.test(s) && !/सर्वर तक पहुँच गई/.test(s), "queued on the phone: 'saved on the phone, waiting for the network', not 'reached the server'");
s = sp({}, [caseRow(A, { st: "rejected", reason: "no consent" })]);
ok(/भेजने में दिक्कत/.test(s) && /नहीं ली/.test(s) && !/सर्वर तक पहुँच गई/.test(s), "refused: says there is a problem and to tell her ASHA");
ok(![sp({}), sp({}, [caseRow(A)]), sp({ actions: { a2: act("a2", A, "asha_ack") } })].some((x) => /delivered/i.test(x) || /भेज दिया/.test(x)), "no spoken sentence says 'delivered' or 'sent to her'");
ok([sp({}), sp({ actions: { a2: act("a2", A, "asha_ack") } })].every((x) => (x.match(/[।?!]/g) || []).length <= 4), "the spoken board stays short (at most four sentences)");
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} status checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
