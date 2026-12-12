#!/usr/bin/env node
// Suno Saheli RB8: is this deployment safe to hand to a stranger?  Playbook 1.1.7 "You get a small bonus if it works. Not having one never counts against you."
//   node tools/deploy-check.mjs                 static check of render.yaml and render.mentor.yaml (no network)
//   node tools/deploy-check.mjs --url <base>    ALSO probes a running server (yours, or the hosted link after the founder deploys it)
// It changes nothing. Exit 0 only if every check passes. It never prints a secret.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = process.argv.indexOf("--root") > -1 ? path.resolve(process.argv[process.argv.indexOf("--root") + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const urlArg = process.argv.indexOf("--url") > -1 ? process.argv[process.argv.indexOf("--url") + 1] : null;
let bad = 0;
const ok = (c, name, d = "") => { if (!c) bad++; console.log(`${c ? "✓" : "✗"} ${name}${!c && d ? " — " + d : ""}`); };
const live = (t) => t.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
const envOf = (t) => Object.fromEntries([...live(t).matchAll(/key:\s*(\w+)[^\n]*\n\s*value:\s*"?([^"\n#]*)"?/g)].map((m) => [m[1], m[2].trim()]));

for (const f of ["render.yaml", "render.mentor.yaml"]) {
  const p = path.join(ROOT, f); if (!fs.existsSync(p)) { ok(false, `${f} exists`); continue; }
  const t = fs.readFileSync(p, "utf8"), e = envOf(t);
  ok(e.DEMO_ADMIN === "false", `${f}: demo reset/seed/clock routes are closed (DEMO_ADMIN=false)`, JSON.stringify(e.DEMO_ADMIN));
  ok(!("SARVAM_API_KEY" in e) && !/sk_|api[_-]?key\s*[:=]\s*\S{12,}/i.test(live(t)), `${f}: no speech-provider key or token is committed`);
  ok(e.TRUST_PROXY === "1", `${f}: TRUST_PROXY=1 (real client address behind Render's proxy; Secure cookie over https)`);
  ok(/autoDeploy:\s*false/.test(t), `${f}: autoDeploy is off (no redeploy mid-pitch)`);
  ok(!/[A-Za-z0-9_-]{32,}/.test(live(t)), `${f}: no long token-like string`);
}
const m = envOf(fs.existsSync(path.join(ROOT, "render.mentor.yaml")) ? fs.readFileSync(path.join(ROOT, "render.mentor.yaml"), "utf8") : "");
ok(m.SS_SECURE === "1" && m.SS_MENTOR === "1" && m.SEED_DEMO === "false", "render.mentor.yaml: locked product mode + one-tap sandboxes, no seeded open demo data");

if (urlArg) {
  const base = urlArg.replace(/\/$/, "");
  const get = async (p, o) => { try { return await fetch(base + p, { redirect: "manual", ...o }); } catch (e) { return { status: 0, error: e.message, headers: new Headers() }; } };
  const h = await get("/health"); ok(h.status === 200, `${base}/health answers 200`, String(h.status || h.error));
  const cfg = h.status === 200 ? await (await get("/api/config")).json().catch(() => null) : null;
  ok(cfg && cfg.mode === "secure", "the server is in locked product mode (secure)", JSON.stringify(cfg?.mode));
  ok(cfg && cfg.demoMother === null, "no open demo mother is served to a stranger");
  ok(cfg && cfg.sarvam === "not set", "no billed speech key is active (sarvam: not set)", JSON.stringify(cfg?.sarvam));
  for (const p of ["/api/demo/reset", "/api/demo/seed", "/api/clock"]) { const r = await get(p, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); ok([401, 403].includes(r.status), `${p} refuses a stranger (${r.status})`); }
  for (const p of ["/api/stt", "/api/tts"]) { const r = await get(p, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); ok([401, 403].includes(r.status), `${p} refuses a stranger (${r.status})`); }
  ok((await get("/api/state")).status === 401, "a stranger reads no cases (401)");
  const t = await get("/try"); ok(t.status === 200 || cfg?.mentor !== true, "/try is served when mentor mode is on", String(t.status));
  const hdr = h.headers; ok(!!hdr.get?.("content-security-policy"), "the Content-Security-Policy header is present");
  ok(base.startsWith("https://") || /localhost|127\.0\.0\.1/.test(base), "the link is https (a phone needs a secure context for the microphone)", base);
}
console.log(`\n${bad ? "FAIL" : "PASS"} — ${bad ? bad + " check(s) failed" : "all deployment checks passed"}${urlArg ? "" : " (static only; add --url to probe a running server)"}`);
process.exit(bad ? 1 : 0);
