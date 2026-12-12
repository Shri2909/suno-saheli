#!/usr/bin/env node
// Suno Saheli: the JUDGE BUILD launcher (bridge item B-01). DRAFT. Adds no product code: it only configures and starts the existing server.
//   node tools/judge-build.mjs [--port 3000] [--data <fresh dir>] [--clip <mp3>] [--no-enrol]
// What it does, in order:
//   1. makes a FRESH data directory (never the repo's ./data, so no stale cases or clips: privacy audit P-15);
//   2. creates two FICTIONAL ASHA logins (Rekha Devi, Sunaina Kumari) and prints each PIN once;
//   3. starts the server in PRODUCT mode: SS_SECURE=1 (PIN login, pairing, scoped data), DEMO_ADMIN=false (reset/seed/clock routes closed),
//      no Sarvam key, so nothing leaves the machine except the browser's own speech service;
//   4. enrols one fictional mother (consent recorded as fictional), saves her ASHA's recorded message, and prints a one-time pairing code.
// Everything is labelled fictional. The recorded ASHA message is a role-play recording (see round3/DEMO_LINE_AUDIT.md for what it promises).
// The mic needs a secure context: localhost is fine; a phone needs `adb reverse tcp:PORT tcp:PORT` (round3/baselines/G0_5_phone_check.md).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes(`--${k}`);
const port = String(arg("port", process.env.PORT || "3000"));
const dataDir = arg("data") ? path.resolve(arg("data")) : fs.mkdtempSync(path.join(os.tmpdir(), "ss-judge-"));
if (dataDir === path.join(ROOT, "data")) { console.error("Refusing: the judge build never uses the repo's ./data (stale cases, P-15). Omit --data for a fresh temp folder."); process.exit(2); }
fs.mkdirSync(dataDir, { recursive: true });
if (fs.readdirSync(dataDir).length) { console.error(`Refusing: ${dataDir} is not empty. Use a fresh folder.`); process.exit(2); }

const tool = (script, args) => spawnSync(process.execPath, [script, ...args], { cwd: ROOT, env: { ...process.env, DATA_DIR: dataDir }, encoding: "utf8" });
const prov = (id, name) => {
  const r = tool("tools/provision.mjs", ["--user", id, "--role", "asha", "--name", name]);
  const pin = /PIN: (\d{6})\b/.exec(r.stdout)?.[1];
  if (!pin) { console.error("could not create", id, r.stderr || r.stdout); process.exit(1); }
  return pin;
};
const pinRekha = prov("asha_rekha", "Rekha Devi");
const pinSunaina = prov("asha_sunaina", "Sunaina Kumari");

const server = spawn(process.execPath, ["server/server.js"], {
  cwd: ROOT, stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, PORT: port, DATA_DIR: dataDir, SS_SECURE: "1", DEMO_ADMIN: "false", SEED_DEMO: "true", SARVAM_API_KEY: "" },
});
const stop = () => { try { server.kill(); } catch { /* already gone */ } };
process.on("SIGINT", () => { stop(); process.exit(0); });
process.on("SIGTERM", () => { stop(); process.exit(0); });
server.on("exit", (c) => { if (c) console.error(`server exited with code ${c}`); process.exit(c || 0); });

const base = `http://localhost:${port}`;
let up = false;
for (let i = 0; i < 100 && !up; i++) { try { up = (await fetch(base + "/health")).ok; } catch { await new Promise((r) => setTimeout(r, 100)); } }
if (!up) { console.error("server did not start"); stop(); process.exit(1); }

let pairing = null;
if (!flag("no-enrol")) {
  const en = tool("tools/enrol.mjs", ["--server", base, "--asha", "asha_rekha", "--pin", pinRekha, "--name", "Sunita", "--village", "Bakraur", "--months", "8", "--share", "yes", "--speech", "yes", "--fictional", "yes"]);
  pairing = /Pairing code: (\d{6})/.exec(en.stdout)?.[1];
  if (en.status !== 0 || !pairing) { console.error("enrolment failed:", en.stderr || en.stdout); stop(); process.exit(1); }
  const clipFile = path.resolve(arg("clip", path.join(ROOT, "public/audio/ASHA_REKHA_MSG.mp3")));
  const cl = tool("tools/add-clip.mjs", ["--server", base, "--asha", "asha_rekha", "--pin", pinRekha, "--file", clipFile, "--mime", "audio/mpeg"]);
  if (cl.status !== 0) { console.error("could not save her message:", cl.stderr || cl.stdout); stop(); process.exit(1); }
}

console.log(`
=== SUNO SAHELI JUDGE BUILD (product mode, fictional people, demo ribbon on) ===
  Mother's phone : ${base}/            (pair it with the code below)
  ASHA's phone   : ${base}/asha        (tap "Rekha", enter her PIN)
  Safety Bench   : ${base}/safety
  Rekha Devi PIN : ${pinRekha}   Sunaina Kumari PIN : ${pinSunaina}   (shown once; only hashes are stored)
  Pairing code   : ${pairing ? pairing + "  (one use, 15 minutes; to make a new one, tap her name on the ASHA page)" : "(skipped: --no-enrol)"}
  Data folder    : ${dataDir}   (fresh; delete it after the demo)
  Closed in this build: demo reset, seed and +24 h clock routes (DEMO_ADMIN=false); no Sarvam key.
  Still simulated and labelled: the 102 call, SMS, consent. Speech goes to the browser vendor's online recogniser.
  BEFORE THE FAMILY STEP read round3/DEMO_LINE_AUDIT.md section 4: the recorded ASHA message promises "I'll come in the morning" and one reply says 102 comes at night.
JUDGE_BUILD_READY port=${port}
`);
