#!/usr/bin/env node
// Tier I (playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."): pictures carry meaning for a woman who does not read.
// Static checks: every <img> has alt/width/height, every file referenced from html/css exists, no external URL, original SVGs only (no script/style/foreignObject/image),
// per-file under 8 KB, set under 80 KB, the green picture never says "safe". SS_APP_ROOT=<dir> runs a mutated copy.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = process.env.SS_APP_ROOT ? path.resolve(process.env.SS_APP_ROOT) : ROOT;
const PUB = path.join(APP, "public");
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const files = fs.readdirSync(path.join(PUB, "icons")).filter((f) => f.startsWith("il-") && f.endsWith(".svg"));
ok(files.length >= 14, `at least 14 il-*.svg illustrations exist (${files.length})`);
for (const need of ["logo", "night", "sunita", "family", "asha", "phone-speak", "red", "yellow", "green", "clinic", "empty-cases", "empty-wait", "bench", "depth"]) ok(files.includes(`il-${need}.svg`), `il-${need}.svg exists`);
let total = 0;
for (const f of files) {
  const t = fs.readFileSync(path.join(PUB, "icons", f), "utf8"); total += Buffer.byteLength(t);
  ok(Buffer.byteLength(t) < 8192, `${f} is under 8 KB`, String(Buffer.byteLength(t)));
  ok(!/<(script|style|foreignObject|image)\b|\son[a-z]+=|javascript:/i.test(t), `${f} has no script, style, foreignObject, image or handler`);
  const urls = (t.match(/(?:https?:)?\/\/[^\s"'<>)]+/g) || []).filter((u) => u !== "http://www.w3.org/2000/svg");
  ok(urls.length === 0 && !/href=|url\(\s*["']?(?!#)/i.test(t), `${f} has no external reference`, urls.join(","));
  ok(/<svg [^>]*viewBox=/.test(t) && /<title>[^<]+<\/title>/.test(t), `${f} has a viewBox and a title`);
}
ok(total < 80 * 1024, `the set is under 80 KB (${total} bytes)`);
ok(!/safe/i.test(fs.readFileSync(path.join(PUB, "icons", "il-green.svg"), "utf8")), "the green picture's text never says 'safe'");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (["audio", "node_modules"].includes(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const text = walk(PUB).filter((f) => /\.(html|css|js)$/.test(f));
for (const f of text) {
  const t = fs.readFileSync(f, "utf8"), rel = path.relative(PUB, f);
  if (f.endsWith(".html")) for (const m of t.matchAll(/<img\b[^>]*>/gi)) ok(/\balt=/.test(m[0]) && /\bwidth=/.test(m[0]) && /\bheight=/.test(m[0]) && !/\sstyle=/.test(m[0]), `${rel}: <img> has alt, width, height, no style`, m[0].slice(0, 80));
  for (const m of t.matchAll(/(?:src=|href=|url\()\s*["']?(\/icons\/il-[a-z-]+\.svg)/g)) ok(fs.existsSync(path.join(PUB, m[1])), `${rel} references ${m[1]} and it exists`);
  if (!f.endsWith(".js")) ok(!/(?:src=|url\()\s*["']?https?:/i.test(t), `${rel}: no external image URL`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
