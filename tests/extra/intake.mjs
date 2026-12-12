#!/usr/bin/env node
// R-97: the recordings intake publishes only with consent, labels every clip role-play, skips bad files, and an empty folder is not an error.
import { spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const run = (dir, out) => spawnSync(process.execPath, ["tools/intake-recordings.mjs", "--dir", dir, "--out", out], { cwd: ROOT, encoding: "utf8" });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ss-intake-")), inc = path.join(tmp, "in"), out = path.join(tmp, "out"); fs.mkdirSync(inc);
const bytes = (n) => Buffer.alloc(n, 7);
let r = run(inc, out);
ok(r.status === 0 && /No recordings found/.test(r.stdout) && !fs.existsSync(out), "an empty folder is fine: nothing published, the app keeps its text lines");
fs.writeFileSync(path.join(inc, "REC1_asha_family_message.mp3"), bytes(20000));
r = run(inc, out);
ok(r.status === 1 && /no consent note/.test(r.stderr) && !fs.existsSync(path.join(out, "REC1.mp3")), "a clip WITHOUT a consent note is refused and nothing is published");
fs.writeFileSync(path.join(inc, "consent_test.txt"), "Name: Test, Date: today, I agree.");
r = run(inc, out);
ok(r.status === 1, "a consent note that does not contain the permission sentence is not accepted");
fs.writeFileSync(path.join(inc, "consent_test.txt"), "Test, 2026-12-09. I do NOT give permission."); r = run(inc, out);
ok(r.status === 1, "a note that says the speaker does NOT give permission is refused (review defect D6)");
fs.writeFileSync(path.join(inc, "consent_test.txt"), "Test, 2026-12-09. मैं अपनी आवाज़ की रिकॉर्डिंग इस प्रोजेक्ट में, सार्वजनिक रिपॉज़िटरी सहित, इस्तेमाल करने की अनुमति देती हूँ।");
fs.writeFileSync(path.join(inc, "REC3_family_howto.m4a"), bytes(30000));
fs.writeFileSync(path.join(inc, "REC2_asha_pairing_greeting.mp3"), bytes(10));              // cut off
fs.writeFileSync(path.join(inc, "REC4_whisper_hook.mp3"), bytes(2 * 1024 * 1024));          // too big
r = run(inc, out);
const man = JSON.parse(fs.readFileSync(path.join(out, "manifest.json"), "utf8"));
ok(r.status === 0 && Object.keys(man.clips).sort().join() === "REC1,REC3", "with consent: REC1 and REC3 are published; the cut-off REC2 and the oversized REC4 are skipped", Object.keys(man.clips).join());
ok(Object.values(man.clips).every((c) => c.label === "role-play recording" && /^[0-9a-f]{64}$/.test(c.sha256)), "every published clip is labelled 'role-play recording' and carries its sha256");
ok(fs.existsSync(path.join(out, "REC1.mp3")) && fs.existsSync(path.join(out, "REC3.m4a")), "files are copied under their role names");
// ".mpeg" is a recorder's name for an MP3: published as .mp3 only when the bytes are really MPEG audio
{ const t2 = fs.mkdtempSync(path.join(os.tmpdir(), "ss-intake2-")), i2 = path.join(t2, "in"), o2 = path.join(t2, "out"); fs.mkdirSync(i2);
  fs.writeFileSync(path.join(i2, "consent_t.txt"), "Test, 2026-12-09. मैं अपनी आवाज़ की रिकॉर्डिंग इस प्रोजेक्ट में, सार्वजनिक रिपॉज़िटरी सहित, इस्तेमाल करने की अनुमति देती हूँ।");
  const mp3 = Buffer.alloc(20000, 0); mp3[0] = 0xff; mp3[1] = 0xfb;
  fs.writeFileSync(path.join(i2, "REC2_x.mpeg"), mp3); fs.writeFileSync(path.join(i2, "REC3_x.mpeg"), Buffer.alloc(20000, 7));
  const r2 = run(i2, o2); const m2 = JSON.parse(fs.readFileSync(path.join(o2, "manifest.json"), "utf8"));
  ok(r2.status === 0 && Object.keys(m2.clips).join() === "REC2" && m2.clips.REC2.file === "REC2.mp3" && fs.existsSync(path.join(o2, "REC2.mp3")), "a real MPEG-audio file named .mpeg is published as REC2.mp3", r2.stderr);
  ok(/REC3_x\.mpeg.*not MP3/.test(r2.stderr) && !fs.existsSync(path.join(o2, "REC3.mp3")) && !fs.existsSync(path.join(o2, "REC3.mpeg")), "a .mpeg file that is not MPEG audio is skipped, not published");
  fs.rmSync(t2, { recursive: true, force: true }); }
const real = JSON.parse(fs.readFileSync(path.join(ROOT, "public/audio/human/manifest.json"), "utf8"));
ok(JSON.stringify(real.clips) === "{}" || Object.values(real.clips).every((c) => c.label === "role-play recording"), "the real manifest has no clips, or only labelled role-play ones");
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} intake checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
