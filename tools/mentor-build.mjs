#!/usr/bin/env node
// Suno Saheli RB2: the MENTOR BUILD launcher. A thin wrapper around tools/judge-build.mjs: same locked product mode (SS_SECURE=1,
// DEMO_ADMIN=false, no Sarvam key, fresh data folder, fictional ASHAs) PLUS SS_MENTOR=1, so a mentor opens /try, taps once, and gets a
// throwaway sandbox (one fictional ASHA, one fictional mother) with no PIN, no keys, and no way to wipe anyone else's data.
//   node tools/mentor-build.mjs [--port 3000] [--data <fresh dir>]      (extra flags go to judge-build)
// The presenter's PIN logins (printed once by judge-build) still work, under "Presenter login" on /try.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const portArg = args.indexOf("--port");
const port = portArg > -1 ? args[portArg + 1] : process.env.PORT || "3000";
const child = spawn(process.execPath, ["tools/judge-build.mjs", ...args], { cwd: ROOT, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, SS_MENTOR: "1" } });
let buf = "";
child.stdout.on("data", (d) => {
  process.stdout.write(d);
  buf += d;
  if (buf.includes("JUDGE_BUILD_READY")) {
    buf = "";
    console.log(`
=== MENTOR ENTRY IS ON ===
  Mentor start page : http://localhost:${port}/try   (box 1 "Start here (first window)": tap "I am the ASHA" or "I am the mother"; no PIN)
  Second window     : in the first window tap the yellow "Open the mother's phone" (or "ASHA phone") link. It opens the SAME demo on 127.0.0.1, already joined.
                      Or open /try anywhere and use box 2 "Join with a code" with the big code shown at the top of the first window.
  Start over        : the "Start over (new demo)" button at the top of any demo screen (two taps). Use it between rehearsals.
  Kill switch       : restart with SS_KILL=try to switch the mentor entry off (the PIN logins above keep working).
  Each sandbox is fictional, capped, and deleted after 3 hours; at most 30 are live. This server stores no audio from a sandbox visitor.
MENTOR_BUILD_READY port=${port}`);
  }
});
const stop = () => { try { child.kill("SIGINT"); } catch { /* gone */ } };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
child.on("exit", (c) => process.exit(c || 0));
