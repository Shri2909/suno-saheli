#!/usr/bin/env node
// Suno Saheli: enrol a (fictional) mother and print a one-time pairing code, as her ASHA, through the real secure API (V4 Phase 2). DRAFT.
// This stands in for the enrolment wizard (not built yet). It needs the ASHA's own PIN: it cannot do anything she could not do.
//   node tools/enrol.mjs --server http://localhost:3000 --asha asha_rekha --pin 123456 --name Meena --village Bakraur --months 8 \
//        --share yes --speech yes --method spoken --fictional yes
// All names must be fictional until the Horizon-2 gates are passed (plan §4.B); --fictional yes is how you confirm that.
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const base = arg("server", "http://localhost:3000"), asha = arg("asha"), pin = arg("pin");
if (!asha || !pin || !arg("name") || !arg("village")) { console.error("usage: node tools/enrol.mjs --asha <id> --pin <6 digits> --name <first name> --village <village> [--months 1-10] [--age 18_plus|under_18] [--share yes|no] [--speech yes|no] [--method spoken|tap|asha_assisted] [--fictional yes] [--server url]"); process.exit(2); }
if (arg("fictional") !== "yes") { console.error("Refusing: confirm that the name is fictional with --fictional yes (real data is not accepted in this build)."); process.exit(2); }
const login = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: asha, pin }) });
if (!login.ok) { console.error("login failed:", (await login.json()).message); process.exit(1); }
const cookie = login.headers.get("set-cookie").split(";")[0];
const post = (p, body) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
const yes = (k, d) => arg(k, d) === "yes";
const m = await post("/api/mothers", { firstName: arg("name"), village: arg("village"), months: arg("months") ? Number(arg("months")) : null, ageBand: arg("age", "18_plus"),
  consent: { share_asha: yes("share", "yes"), speech_processing: yes("speech", "yes"), triage: true, method: arg("method", "spoken"), fictional: true } });
const mj = await m.json();
if (!m.ok) { console.error("enrolment failed:", mj.message || mj.error); process.exit(1); }
const c = await post("/api/pair/code", { motherId: mj.id });
const cj = await c.json();
if (!c.ok) { console.error("code failed:", cj.message); process.exit(1); }
console.log(`Enrolled ${mj.firstName} (${mj.id}) for ${asha}. Consent text version ${mj.consent.textVersion}.`);
console.log(`Pairing code: ${cj.code}  (works once, ${Math.round(cj.expiresInSec / 60)} minutes). On her phone: tap "${asha}" then type it.`);
