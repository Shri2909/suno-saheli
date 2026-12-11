#!/usr/bin/env node
// Suno Saheli: upload an ASHA's own family message (the "Do Awaazein" voice) as that ASHA, through the real secure API (V4 R-22a stand-in). DRAFT.
//   node tools/add-clip.mjs --server http://localhost:3000 --asha asha_rekha --pin 123456 --file message.mp3 --mime audio/mpeg
// The ASHA must say what she records: write a script of three sentences with NO promise of a time, money, a vehicle or a visit.
import fs from "node:fs";
import crypto from "node:crypto";
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const base = arg("server", "http://localhost:3000"), asha = arg("asha"), pin = arg("pin"), file = arg("file"), mime = arg("mime", "audio/mpeg");
if (!asha || !pin || !file) { console.error("usage: node tools/add-clip.mjs --asha <id> --pin <6 digits> --file <audio file> [--mime audio/mpeg|audio/webm|audio/ogg|audio/mp4] [--server url]"); process.exit(2); }
const login = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: asha, pin }) });
if (!login.ok) { console.error("login failed:", (await login.json()).message); process.exit(1); }
const cookie = login.headers.get("set-cookie").split(";")[0];
const id = "v_" + crypto.randomBytes(8).toString("hex");
const now = Date.now();
const c = await fetch(`${base}/api/records`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ records: [{ kind: "consents", data: { id: "k_" + crypto.randomBytes(6).toString("hex"), at: now, scope: "asha_message", granted: true, words: "recorded in person, for families" } }] }) });
const cj = await c.json();
if (!c.ok || cj.rejected?.length) { console.error("consent not saved:", JSON.stringify(cj)); process.exit(1); }
const r = await fetch(`${base}/api/clips/${id}?scope=asha_message`, { method: "POST", headers: { "content-type": mime, cookie }, body: fs.readFileSync(file) });
const rj = await r.json();
if (!r.ok) { console.error("upload failed:", rj.message || rj.error); process.exit(1); }
console.log(`Saved ${asha}'s message as ${id} (${fs.statSync(file).size} bytes). Families paired to her will now hear it.`);
