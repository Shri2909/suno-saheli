#!/usr/bin/env node
// Stock photographs (5, Pexels): files exist and are small, every one is credited as illustrative stock, CSS only (no inline style), and NONE is used on a
// RED/YELLOW/GREEN verdict rule. Playbook 1.2.18 "Honesty is rewarded." Pure file checks, no browser.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "public");
let passed = 0, failed = 0;
const ok = (c, n, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${n}${d ? " — " + d : ""}`); } };
const dir = path.join(ROOT, "img");
const photos = fs.readdirSync(dir).filter((f) => f.endsWith(".jpg"));
const credits = fs.readFileSync(path.join(dir, "CREDITS.md"), "utf8");
ok(photos.length === 5, "exactly 5 photographs", String(photos.length));
let total = 0;
for (const p of photos) { const sz = fs.statSync(path.join(dir, p)).size; total += sz; ok(sz < 80 * 1024, `${p} under 80 KB`, String(sz)); ok(credits.includes(p), `${p} is credited`); }
ok(total < 250 * 1024, "photos under 250 KB in total", String(total));
ok(/NOT users, patients, ASHAs/.test(credits) && /pexels\.com\/photo\//.test(credits), "credits say they are stock and link the Pexels pages");
const css = ["app.css", "try.css", "product.css"].map((f) => fs.readFileSync(path.join(ROOT, "css", f), "utf8")).join("\n");
const rules = css.split("}").filter((r) => /\/img\/ph-/.test(r));
ok(rules.length >= 5, "photos are wired through CSS", String(rules.length));
ok(rules.every((r) => !/data-level|il-red|il-yellow|il-green|verdict|resume/.test(r)), "no photo on a verdict or resume rule");
for (const r of rules) for (const m of r.matchAll(/\/img\/(ph-[a-z-]+\.jpg)/g)) ok(photos.includes(m[1]), `${m[1]} referenced by CSS exists`);
const html = ["index.html", "try.html", "asha.html", "demo.html", "mentor.html"].map((f) => { try { return fs.readFileSync(path.join(ROOT, f), "utf8"); } catch { return ""; } }).join("\n");
ok(!/\/img\/ph-/.test(html), "no photo is hard-wired into html (css only)");
ok(/stock images, not users/.test(fs.readFileSync(path.join(ROOT, "index.html"), "utf8")), "mother page footer says photos are stock images, not users");
console.log(failed ? `FAIL — ${passed} passed, ${failed} failed` : `PASS — ${passed} checks passed, 0 failed`);
process.exit(failed ? 1 : 0);
