#!/usr/bin/env node
// Suno Saheli: provision logins for secure mode (SS_SECURE=1). V4 plan Phase 1 (R-08, R-64). DRAFT.
//   node tools/provision.mjs --user asha_rekha --role asha --name "Rekha"     create or replace a user, prints the PIN ONCE
//   node tools/provision.mjs --user admin1 --role admin --name "Admin"
//   node tools/provision.mjs --reset asha_rekha                                new PIN, lockout cleared, sessions ended (PIN recovery, aim: under 60 s)
//   node tools/provision.mjs --list                                            ids, roles, locked or not (never PINs or hashes)
// Uses DATA_DIR like the server (default ./data). The PIN is shown once and never stored in clear text.
import fs from "node:fs";
import path from "node:path";
import { Auth } from "../server/auth.js";

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : undefined; };
const dir = path.resolve(process.env.DATA_DIR || "data");
fs.mkdirSync(dir, { recursive: true });
const auth = new Auth(dir);
try {
  if (process.argv.includes("--list")) {
    for (const u of auth.listUsers()) console.log(`${u.id}\t${u.role}\t${u.name}${u.ashaId ? "\tasha=" + u.ashaId : ""}${u.locked ? "\tLOCKED" : ""}`);
  } else if (arg("reset")) {
    const pin = auth.resetPin(arg("reset"));
    console.log(`PIN reset for ${arg("reset")}: ${pin}\n(shown once; give it to her in person. Her old sessions were ended.)`);
  } else if (arg("user") && arg("role")) {
    const pin = auth.provision({ id: arg("user"), role: arg("role"), name: arg("name"), ashaId: arg("asha") });
    console.log(`Created ${arg("role")} ${arg("user")}. PIN: ${pin}\n(shown once; only a hash is stored in ${path.join(dir, "auth.json")})`);
  } else {
    console.log("usage: node tools/provision.mjs --user <id> --role asha|anm|admin --name <name> [--asha <ashaId>] | --reset <id> | --list");
    process.exit(2);
  }
} catch (e) { console.error("error:", e.message); process.exit(1); }
