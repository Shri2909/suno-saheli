#!/usr/bin/env node
// V8 S2: static assets are gzip'd (text only), carry a weak ETag, answer 304, never compress audio, and serve identical bytes once decoded.
import { spawn } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import zlib from "node:zlib"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0, failed = 0;
const ok = (c, n, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${n}${d ? " — " + d : ""}`); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-gz-"));
const child = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: "3993", DATA_DIR: dir, SEED_DEMO: "false", SARVAM_API_KEY: "" }, stdio: "ignore" });
const base = "http://localhost:3993";
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/health")).ok) break; } catch { /* */ } await new Promise((r) => setTimeout(r, 100)); }
try {
  const raw = (p, h = {}) => new Promise((res, rej) => { import("node:http").then(({ default: http }) => http.get(base + p, { headers: h }, (r) => { const c = []; r.on("data", (d) => c.push(d)); r.on("end", () => res({ status: r.statusCode, headers: r.headers, body: Buffer.concat(c) })); }).on("error", rej)); });
  const js = "/js/flows/mother.js";
  const plain = await raw(js);
  const gz = await raw(js, { "accept-encoding": "gzip" });
  ok(plain.status === 200 && !plain.headers["content-encoding"], "no Accept-Encoding: plain bytes");
  ok(gz.status === 200 && gz.headers["content-encoding"] === "gzip" && gz.body.length < plain.body.length, "gzip when asked, and smaller", `${gz.body.length} vs ${plain.body.length}`);
  ok(zlib.gunzipSync(gz.body).equals(plain.body), "gunzipped bytes are identical");
  ok(Number(gz.headers["content-length"]) === gz.body.length, "Content-Length matches the gzip body");
  ok(/Accept-Encoding/.test(gz.headers.vary || ""), "Vary: Accept-Encoding");
  const et = gz.headers.etag; ok(/^W\//.test(et || ""), "weak ETag present", et);
  const nm = await raw(js, { "if-none-match": et, "accept-encoding": "gzip" });
  ok(nm.status === 304 && nm.body.length === 0, "If-None-Match -> 304 with no body", String(nm.status));
  const mp3 = (fs.readdirSync(path.join(ROOT, "public/audio")).find((f) => f.endsWith(".mp3")));
  const au = await raw(`/audio/${mp3}`, { "accept-encoding": "gzip" });
  ok(au.status === 200 && !au.headers["content-encoding"], "audio is never gzip'd");
  const html = await raw("/", { "accept-encoding": "gzip" });
  ok(html.status === 200 && html.headers["content-encoding"] === "gzip" && /no-cache/.test(html.headers["cache-control"]), "html gzip'd and still no-cache");
  const miss = await raw("/js/nope.js", { "accept-encoding": "gzip" }); ok(miss.status === 404, "missing file still 404");
  const trav = await raw("/..%2f..%2fetc/passwd"); ok(trav.status !== 200 || !/root:/.test(trav.body.toString()), "traversal still refused");
} finally { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
