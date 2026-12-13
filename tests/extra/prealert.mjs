#!/usr/bin/env node
// H-A pre-alert chain, pure part (PROPOSALS_V9_PROACTIVE 4.1). Proves: the packet is deterministic and minimum-necessary; nothing is sent without a
// human record; the ladder fires at the DRAFT times on the demo clock; "seen" does not stop it; cancel stands it down; the chain can never close a
// case, never touches a level, makes no promise and no ETA; the mother is told to call 102 only when nobody acted in time.
// Playbook 1.2.6 "Because it's so easy to ship, the bottleneck is verification."; 1.2.25 "what could turn your advantage into a disadvantage?"
// PREALERT_MODULE=<path> lets the mutation checks point this suite at a deliberately broken copy.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const modPath = process.env.PREALERT_MODULE || path.join(ROOT, "public/js/shared/prealert.js");
const P = await import(modPath);
const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 12, 20, 34, 0);   // 02:04 IST on 13 Dec
const red = { id: "c_r1", level: "RED", createdAt: T0, motherName: "मीना", village: "बोधगया", months: 7, signs: ["headache", "blurred_vision"], ashaId: "asha_rekha" };
const act = (type, at, detail = "") => ({ id: `a_${type}_${at}`, caseId: "c_r1", type, at, by: "asha_rekha", detail });
const st = (...as) => ({ actions: Object.fromEntries(as.map((a) => [a.id, a])) });
const steps = (v) => v.rows.filter((r) => r.state === "due").map((r) => r.step).join();

// ---- packet
const p1 = P.packetFor(red, { ashaName: "रेखा", facility: "chc" }), p2 = P.packetFor({ ...red }, { ashaName: "रेखा", facility: "chc" });
ok(JSON.stringify(p1) === JSON.stringify(p2), "packet: deterministic (same case, same text)");
ok(p1.label === "SIMULATED" && p1.draft === true, "packet: labelled SIMULATED and DRAFT");
ok(P.packetLines(p1).map((l) => l.k).join("") === "SBAR", "packet: S, B, A, R in order");
const all = JSON.stringify(p1);
ok(all.includes("तेज़ सिर दर्द") || /headache/i.test(all), "packet: names the danger signs");
ok(/7 months pregnant/.test(p1.B.en) && /02:04 IST/.test(p1.B.en), "packet: months and the first-reported clock time (IST)");
ok(!/\b\d{10}\b|aadhaar|phone|@/i.test(all), "packet: no phone number, no ID, no email (minimum-necessary)");
ok(P.packetFor(red, {}).facility === null && /choose a facility/.test(P.packetFor(red, {}).R.en), "packet: a facility is never defaulted: the ASHA must choose");
ok(/request/i.test(p1.R.en) && !/\b(ready|waiting|booked|reserved|confirmed)\b(?! the emergency)/i.test(p1.R.en.replace("keep the emergency ward ready", "")), "packet: R is a REQUEST, not a statement that anything is ready");
ok(P.packetFor(null) === null, "packet: no case, no packet");

// ---- no promise, no ETA anywhere in the wording this module can produce
const words = [all, JSON.stringify(P.viewFor(red, T0 + 60 * MIN, st())), JSON.stringify(P.MOTHER_LINE)].join(" ");
ok(!/on the way|is coming|will arrive|\bETA\b|minutes? (mein|में) (आ|पहुँच)|आ रही है|आ रहा है|पहुँच जाएगी/i.test(words), "wording: no promise and no ETA (FAILURE_MATRIX F-23)");

// ---- who gets a chain
ok(P.viewFor({ ...red, level: "YELLOW" }, T0, st()) === null && P.viewFor({ ...red, level: "GREEN" }, T0, st()) === null, "chain: RED only (YELLOW and GREEN get nothing)");
ok(P.viewFor({ ...red, createdAt: undefined }, T0, st()) === null, "chain: a case without a time gets nothing");

// ---- ladder timing (demo clock), nobody acts
let v = P.viewFor(red, T0 + 1 * MIN, st());
ok(v.state === "waiting" && steps(v) === "" && !v.motherNotice, "ladder: at +1 min nothing is due and the mother is not told anything");
v = P.viewFor(red, T0 + 2 * MIN, st());
ok(steps(v) === "asha_again", "ladder: +2 min the ASHA is reminded");
v = P.viewFor(red, T0 + 5 * MIN, st());
ok(steps(v) === "asha_again,second_contact" && !v.motherNotice, "ladder: +5 min the second contact (ANM) is told; mother still not alarmed");
v = P.viewFor(red, T0 + 10 * MIN, st());
ok(v.motherNotice === true && /mother_told/.test(steps(v)), "ladder: +10 min nobody acted: the MOTHER is told to call 102 (safe default)");
v = P.viewFor(red, T0 + 15 * MIN, st());
ok(/board/.test(steps(v)) && v.rows.every((r) => r.label === "SIMULATED"), "ladder: +15 min the open case shows on the board; every row is labelled SIMULATED");
ok(v.rows.map((r) => r.atMs).join() === [...v.rows.map((r) => r.atMs)].sort((a, b) => a - b).join(), "ladder: rows are in time order");

// ---- acknowledgement is NOT action
v = P.viewFor(red, T0 + 12 * MIN, st(act("prealert_ack", T0 + 1 * MIN)));
ok(v.acked && v.state === "acked" && !v.rows.some((r) => ["asha_again", "second_contact"].includes(r.step) && r.state === "due"), "ack: a seen alert stops the reminders");
ok(v.rows.some((r) => r.step === "acked_no_send") && v.motherNotice === true, "ack: 'seen' but nothing sent for 10 min brings the mother notice back (the ladder does not stop at 'seen')");
v = P.viewFor(red, T0 + 5 * MIN, st(act("prealert_ack", T0 + 1 * MIN)));
ok(v.motherNotice === false, "ack: 4 minutes after 'seen' nothing escalates yet");

// ---- sent
v = P.viewFor(red, T0 + 30 * MIN, st(act("prealert_ack", T0 + 1 * MIN), act("prealert_sent", T0 + 2 * MIN, "facility:chc")));
ok(v.state === "sent" && v.sent === "facility:chc" && v.motherNotice === false, "sent: once the ASHA sent the heads-up, the mother is not alarmed");
ok(v.rows.every((r) => r.state !== "due" || r.step === "board" || false) || v.rows.filter((r) => r.state === "due").length === 0, "sent: no 'nobody answered' step remains due");

// ---- two tiers: the latest send decides; an ambulance request never hides the facility
v = P.viewFor(red, T0 + 30 * MIN, st(act("prealert_sent", T0 + 2 * MIN, "facility:chc")));
ok(v.ambulance === false && v.facility === "chc", "tiers: after the facility heads-up only, no ambulance request exists");
v = P.viewFor(red, T0 + 30 * MIN, st(act("prealert_sent", T0 + 2 * MIN, "facility:chc"), act("prealert_sent", T0 + 3 * MIN, "ambulance:chc")));
ok(v.ambulance === true && v.facility === "chc" && v.sent === "ambulance:chc", "tiers: after the ambulance request both are known and the latest send is reported");
v = P.viewFor(red, T0 + 30 * MIN, st(act("prealert_sent", T0 + 2 * MIN, "facility:phc"), act("prealert_sent", T0 + 3 * MIN, "facility:chc")));
ok(v.facility === "chc" && v.ambulance === false, "tiers: a changed facility choice uses the latest one");

// ---- cancel
v = P.viewFor(red, T0 + 30 * MIN, st(act("prealert_sent", T0 + 2 * MIN, "facility:chc"), act("prealert_cancel", T0 + 4 * MIN, "false_alarm")));
ok(v.state === "stood_down" && v.cancelled && v.motherNotice === false, "cancel: a stand-down after the send ends the chain and silences the mother notice");
v = P.viewFor(red, T0 + 30 * MIN, st(act("prealert_cancel", T0 + 1 * MIN, "false_alarm"), act("prealert_sent", T0 + 3 * MIN, "facility:chc")));
ok(v.state === "sent" && !v.cancelled, "cancel: a NEW send after an earlier cancel is live again");
ok(Object.keys(P.CANCEL_REASONS).join() === "false_alarm,at_facility,family_took,other", "cancel: four reason tiles");

// ---- a RED case can never be closed by this module, and its level is never read-modified
const src = fs.readFileSync(modPath, "utf8");
ok(!/followups|reached\s*:|isReached/.test(src.replace(/\/\/.*$/gm, "")), "safety: the module cannot write or read a closure (no followups, no reached) in code");
ok(!/\.level\s*=[^=]/.test(src) && !/level:\s*"(YELLOW|GREEN)"/.test(src), "safety: the module never sets a level");
ok(!/\btel:|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|sms/i.test(src.replace(/\/\/.*$/gm, "")), "safety: no network call, no tel:, no SMS in the module (SIMULATED only)");
const before = JSON.stringify(red); P.viewFor(red, T0 + 20 * MIN, st()); P.packetFor(red, { facility: "phc" });
ok(JSON.stringify(red) === before, "safety: the case object is never mutated");

// ---- mother side: a line on her status board only, no new control (redscreen caps the RED screen at 2), prealert=off hides it
const msrc = fs.readFileSync(path.join(ROOT, "public/js/flows/mother.js"), "utf8");
ok(/prealertView\(recent, store\.now\(\), store\.state\)\?\.motherNotice/.test(msrc) && /stages\.push\(\{ id: "call102", warn: true/.test(msrc), "mother: the 'call 102 now' line is a board stage, pushed only when the chain says so");
ok(/has\("prealert"\)/.test(msrc), "mother: ?prealert=... switches the line off");
ok(!/ui\.actions\([^)]*prealert/i.test(msrc), "mother: the chain adds no action button to her screens");

// ---- records
const r = P.recordFor("prealert_sent", "c_r1", { id: "a1", at: T0, by: "asha_rekha", detail: "x".repeat(200) });
ok(r.kind === "actions" && r.data.type === "prealert_sent" && r.data.detail.length === 80, "record: an actions row, detail capped at 80");
let threw = false; try { P.recordFor("followups", "c_r1", { id: "a2", at: T0, by: "x" }); } catch { threw = true; }
ok(threw, "record: it refuses any type that is not a pre-alert action (cannot write a followup)");

console.log(`\n${failed ? "FAIL" : "PASS"} — ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
