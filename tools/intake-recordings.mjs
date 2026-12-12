#!/usr/bin/env node
// Suno Saheli: bring the founder's role-play recordings into the app (V4 Phase 2.5, R-97). DRAFT.
//   node tools/intake-recordings.mjs [--dir ../round3/recordings/incoming] [--out public/audio/human]
// Expected names (any of mp3, m4a, webm, ogg, mp4): REC1_asha_family_message, REC2_asha_pairing_greeting, REC3_family_howto,
// REC4_whisper_hook, REC5_elder_subah, REC6_family_message_dialect. A speaker's consent note is REQUIRED: a text file named consent*.txt
// that contains the consent sentence (it must contain "अनुमति" or "permission"). Without it nothing is published.
// Every clip is labelled "role-play recording" in the manifest and in the app. A missing clip is not an error: the app falls back to text.
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const dir = path.resolve(arg("dir", "../round3/recordings/incoming")), out = path.resolve(arg("out", "public/audio/human"));
const ROLES = { REC1: "asha_family_message", REC2: "asha_pairing_greeting", REC3: "family_howto", REC4: "whisper_hook", REC5: "elder_subah", REC6: "family_message_dialect" };
const EXT = [".mp3", ".m4a", ".webm", ".ogg", ".mp4", ".mpeg", ".mpga"];
// ".mpeg" / ".mpga" are what some recorders call an MP3. They are published as ".mp3" ONLY if the bytes really are MPEG audio (an ID3 tag or an MPEG frame sync).
const RENAMED = new Set([".mpeg", ".mpga"]);
const isMpegAudio = (b) => (b.length > 3 && b.toString("latin1", 0, 3) === "ID3") || (b.length > 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
if (!fs.existsSync(dir)) { console.error(`No folder ${dir}`); process.exit(2); }
const files = fs.readdirSync(dir);
const consent = files.filter((f) => /^consent.*\.txt$/i.test(f)).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).filter((t) => /अनुमति|permission/i.test(t) && !/\b(not|no|never|don't|do not)\b|नहीं/i.test(t) && /\d{4}|\d{1,2}[\/-]\d{1,2}/.test(t));   // must name a date and contain no negation; a human still checks it matches the speaker
const found = {};
for (const role of Object.keys(ROLES)) {
  const f = files.find((x) => x.toUpperCase().startsWith(role + "_") && EXT.includes(path.extname(x).toLowerCase()));
  if (f) found[role] = f;
}
if (!Object.keys(found).length) { console.log("No recordings found yet. Nothing published; the app keeps using its text lines."); process.exit(0); }
if (!consent.length) { console.error(`Refusing: ${Object.keys(found).length} clip(s) found but no consent note (consent*.txt containing the permission sentence). Nothing published.`); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const manifest = { note: "Filled by tools/intake-recordings.mjs. Every clip is a role-play recording and is labelled so in the app. A missing clip falls back to a spoken text line; nothing is faked.", updated: new Date().toISOString(), clips: {} };
for (const [role, f] of Object.entries(found)) {
  const buf = fs.readFileSync(path.join(dir, f));
  if (buf.length < 1000) { console.error(`Skipping ${f}: only ${buf.length} bytes (empty or cut off).`); continue; }
  if (buf.length > 1.5 * 1024 * 1024) { console.error(`Skipping ${f}: ${(buf.length / 1048576).toFixed(1)} MB is more than 1.5 MB. Record about 15 seconds.`); continue; }
  const ext0 = path.extname(f).toLowerCase();
  if (RENAMED.has(ext0) && !isMpegAudio(buf)) { console.error(`Skipping ${f}: the name says MPEG audio but the bytes are not MP3 (no ID3 tag or frame sync).`); continue; }
  const name = `${role}${RENAMED.has(ext0) ? ".mp3" : ext0}`;
  fs.copyFileSync(path.join(dir, f), path.join(out, name));
  manifest.clips[role] = { file: name, bytes: buf.length, sha256: crypto.createHash("sha256").update(buf).digest("hex"), label: "role-play recording", purpose: ROLES[role], consentNotes: consent.length };
  console.log(`published ${role}: ${f} (${(buf.length / 1024).toFixed(0)} KB)`);
}
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(`manifest written with ${Object.keys(manifest.clips).length} clip(s). Each is labelled "role-play recording".`);
