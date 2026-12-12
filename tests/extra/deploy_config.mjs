#!/usr/bin/env node
// P3-1: a SHARED deployment must start with PIN login on and the demo routes off. Static check of the config files + `docker compose config`
// (which builds and pulls nothing). It does NOT start Docker: the Docker run in this mode is NOT TESTED.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const plain = read("docker-compose.yml"), judge = read("docker-compose.judge.yml"), render = read("render.yaml");
const live = (t) => t.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
ok(/SS_SECURE=1/.test(live(judge)) && /DEMO_ADMIN=false/.test(live(judge)), "the judge override turns on PIN login and turns the demo routes off");
ok(/SARVAM_API_KEY=\s*$/m.test(live(judge)), "the judge override sets no Sarvam key");
ok(/\.\/tools:\/app\/tools:ro/.test(live(judge)), "tools are mounted read-only so logins can be created inside the container");
ok(!/SS_SECURE/.test(live(plain)), "the plain compose file does not change: it still starts the open demo that needs no key (REQ 1.1.2)");
ok(/key:\s*DEMO_ADMIN[^\n]*\n\s*value:\s*"false"/.test(render), "render.yaml keeps the demo routes off on the public link");
ok(/OPEN DEMO/.test(plain) && /docker-compose\.judge\.yml/.test(plain), "the plain compose file says it is the open demo and points to the judge override");
ok(!/[A-Za-z0-9_-]{24,}/.test(live(judge).replace(/\.\/tools:\/app\/tools:ro/g, "")), "no long token-like string in the override");
const d = spawnSync("docker", ["compose", "-f", "docker-compose.yml", "-f", "docker-compose.judge.yml", "config", "--format", "json"], { cwd: fileURLToPath(new URL("../../", import.meta.url)), encoding: "utf8" });
if (d.status === 0) {
  const env = JSON.parse(d.stdout).services.app.environment;
  ok(env.SS_SECURE === "1" && env.DEMO_ADMIN === "false" && env.SARVAM_API_KEY === "", "merged config: SS_SECURE=1, DEMO_ADMIN=false, no Sarvam key");
} else console.log("  (docker not available: merged-config check skipped)");
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} deploy-config checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
