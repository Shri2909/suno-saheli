#!/usr/bin/env node
// DL-01 contract test (V4 plan section 6.2). Checks the fixtures in docs/contract/ are well-formed and that
// the CURRENT facts in docs/CONTRACT_V4.md still match the live code. Additive; never edits an existing test.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIR = path.join(ROOT, "docs", "contract");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const load = (n) => JSON.parse(fs.readFileSync(path.join(DIR, n), "utf8"));

// all ten items have a fixture or a doc section
const doc = fs.readFileSync(path.join(ROOT, "docs", "CONTRACT_V4.md"), "utf8");
for (let i = 1; i <= 10; i++) ok(new RegExp(`^## ${i}\\. `, "m").test(doc), `doc has section ${i}`);
for (const f of fs.readdirSync(DIR)) { let j; try { j = load(f); } catch { j = null; } ok(j && ["CURRENT", "PROPOSED"].includes(j._status), `${f} parses and is tagged CURRENT or PROPOSED`); }

// shapes
const rq = load("records_request.json"), rc = load("records_response_current.json"), r4 = load("records_response_v4.json");
ok(Array.isArray(rq.records) && rq.records.every((r) => r.kind && r.data?.id), "records request shape");
ok(Array.isArray(rc.accepted) && Array.isArray(rc.rejected) && rc.rejected.every((x) => "id" in x && x.reason), "current response {accepted, rejected[{id,reason}]}");
ok(Array.isArray(r4.duplicates) && r4.accepted && r4.rejected, "proposed response adds duplicates");
const er = load("error.json"); ok(typeof er.error === "string" && typeof er.message === "string" && typeof er.retryable === "boolean", "error shape {error,message,retryable}");
const nt = load("notification.json");
ok(nt.channel === "in_app" && nt.simulated === true && ["stored", "pending", "visible", "acknowledged"].includes(nt.state) && nt.dedupeKey, "notification is in-app, simulated, has a dedupeKey");
ok(!JSON.stringify(nt).toLowerCase().includes("delivered"), "notification never says delivered");
const pc = load("pair_code_response.json"); ok(/^\d{6}$/.test(pc.code) && pc.expiresInSec === 900 && pc.singleUse === true && pc.maxWrongAttempts === 5, "pairing code policy 6 digits / 15 min / single use / 5 attempts");
ok(!/token|url/i.test(load("pair_redeem_response.json").sessionCookie.replace(/never in the body or URL/, "")), "pairing session is not in a URL or body");
const ob = load("outbox_envelope.json"); ok(ob.states.join() === "queued,sending,accepted,rejected,failed" && ob.example.keptVisible === true, "outbox keeps rejected visible");
const lc = load("lifecycle.json");
ok(lc.legal.every(([a, b]) => lc.states.includes(a) && lc.states.includes(b)), "legal transitions use known states");
ok(lc.illegal.every(([a, b]) => lc.states.includes(a) && lc.states.includes(b) && !lc.legal.some(([x, y]) => x === a && y === b)), "illegal transitions are not legal");
ok(!lc.legal.some(([a, b]) => a === "ARRIVED_REPORTED" && b === "CONFIRMED"), "mother's arrival never confirms or closes alone");
const rm = load("roles_matrix.json"); ok(rm.kinds.every((k) => rm.rules[k]), "roles matrix covers every record kind"); ok(rm.rules.users.mother === "none" && rm.rules.users.asha === "none", "users kind is server-only");

// drift check against the live code (CURRENT facts)
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "contract-"));
const { Store, KINDS } = await import("../../server/db.js");
ok(KINDS.join() === "cases,followups,barriers,escalations,consents,actions,clips", "current KINDS unchanged");
const s = new Store();
const out = s.apply([...rq.records, { kind: "barriers", data: { id: "b_fixture99", caseId: "c_nope_0001" } }]);
ok(Array.isArray(out.accepted) && Array.isArray(out.rejected) && !("duplicates" in out), "live apply() returns exactly {accepted, rejected} today");
ok(out.rejected.some((x) => x.id === "b_fixture99" && x.reason === "unknown case"), "live apply() rejects an orphan child with a reason");
const again = s.apply([rq.records[1]]);
ok(again.accepted.includes("a_fixture01"), "KNOWN GAP (documented): a re-sent child record is counted as accepted today, not as a duplicate");
const src = fs.readFileSync(path.join(ROOT, "public/js/store.js"), "utf8");
ok(/sent:\s*true/.test(src), "KNOWN DEFECT (documented, R-19): store.flush still returns sent:true; this check must be inverted when fixed");
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} contract checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
