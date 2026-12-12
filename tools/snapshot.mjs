#!/usr/bin/env node
// Suno Saheli RB3: known-good snapshot and copy-only restore (playbook 1.2.19 "I have a backup in case my build doesn't work").
//   node tools/snapshot.mjs [--label name] [--out dir] [--dry-run]     copy the app to <out>/<UTC>[-label]/suno-saheli with a sha256 manifest
//   node tools/snapshot.mjs --verify <snapshot dir>                    check every file against the manifest
//   node tools/snapshot.mjs --restore <snapshot dir> [--target dir] [--dry-run]
//        copies manifest files back over the target. It NEVER deletes anything: files in the target that are not in
//        the snapshot are only listed. It refuses to run if the snapshot fails its own hash check.
// Not copied: data/ (live case data), node_modules/, .git/, .env, *.log. Default out dir: <project root>/round3/_snapshots.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const EXCLUDE_DIRS = new Set(["data", "node_modules", ".git"]);
const skipFile = (name) => name === ".env" || name.endsWith(".log") || name === ".DS_Store";
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

export function listFiles(root) {
  const out = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!EXCLUDE_DIRS.has(e.name)) walk(path.join(dir, e.name), path.posix.join(rel, e.name)); }
      else if (e.isFile() && !skipFile(e.name)) out.push(path.posix.join(rel, e.name));
    }
  };
  walk(root, "");
  return out.sort();
}

export function makeSnapshot({ app = APP, outDir, label = "", dry = false, now = new Date() }) {
  const stamp = now.toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19) + "Z";
  const dir = path.join(outDir, label ? `${stamp}-${label.replace(/[^A-Za-z0-9_-]/g, "")}` : stamp);
  const files = listFiles(app);
  const manifest = { created: now.toISOString(), source: "suno-saheli", node: process.version, count: files.length, files: [] };
  for (const f of files) {
    const src = path.join(app, f);
    manifest.files.push({ path: f, sha256: sha(src), size: fs.statSync(src).size });
    if (!dry) { const dst = path.join(dir, "suno-saheli", f); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); }
  }
  if (!dry) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "MANIFEST.json"), JSON.stringify(manifest, null, 2)); }
  return { dir, manifest };
}

export function verifySnapshot(dir) {
  const mp = path.join(dir, "MANIFEST.json");
  if (!fs.existsSync(mp)) return { ok: false, problems: ["MANIFEST.json missing"], checked: 0 };
  const manifest = JSON.parse(fs.readFileSync(mp, "utf8"));
  const problems = [];
  for (const f of manifest.files) {
    const p = path.join(dir, "suno-saheli", f.path);
    if (!fs.existsSync(p)) problems.push(`missing ${f.path}`);
    else if (sha(p) !== f.sha256) problems.push(`hash mismatch ${f.path}`);
  }
  return { ok: problems.length === 0, problems, checked: manifest.files.length, manifest };
}

export function restoreSnapshot({ dir, target = APP, dry = false }) {
  const v = verifySnapshot(dir);
  if (!v.ok) return { ok: false, refused: true, problems: v.problems, copied: [], unchanged: 0, extras: [] };
  const copied = []; let unchanged = 0;
  for (const f of v.manifest.files) {
    const src = path.join(dir, "suno-saheli", f.path), dst = path.join(target, f.path);
    if (fs.existsSync(dst) && sha(dst) === f.sha256) { unchanged++; continue; }
    copied.push(f.path);
    if (!dry) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); }
  }
  const inSnap = new Set(v.manifest.files.map((f) => f.path));
  const extras = listFiles(target).filter((f) => !inSnap.has(f));
  return { ok: true, refused: false, problems: [], copied, unchanged, extras };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dry = flag("--dry-run");
  if (flag("--verify")) {
    const r = verifySnapshot(path.resolve(val("--verify") || "."));
    console.log(r.ok ? `PASS: ${r.checked} files match the manifest` : `FAIL: ${r.problems.length} problem(s)\n  ${r.problems.slice(0, 20).join("\n  ")}`);
    process.exit(r.ok ? 0 : 1);
  } else if (flag("--restore")) {
    const dir = path.resolve(val("--restore") || ".");
    const r = restoreSnapshot({ dir, target: path.resolve(val("--target") || APP), dry });
    if (r.refused) { console.error(`REFUSED: the snapshot fails its own hash check:\n  ${r.problems.slice(0, 20).join("\n  ")}`); process.exit(1); }
    console.log(`${dry ? "DRY RUN: would copy" : "Copied"} ${r.copied.length} file(s); ${r.unchanged} already identical.`);
    for (const f of r.copied.slice(0, 40)) console.log("  " + f);
    if (r.copied.length > 40) console.log(`  ...and ${r.copied.length - 40} more`);
    console.log(`${r.extras.length} file(s) in the target are not in the snapshot; NOT deleted (copy-only restore).`);
    for (const f of r.extras.slice(0, 40)) console.log("  extra: " + f);
    process.exit(0);
  } else {
    const outDir = path.resolve(val("--out") || path.join(APP, "..", "round3", "_snapshots"));
    const { dir, manifest } = makeSnapshot({ outDir, label: val("--label") || "", dry });
    console.log(`${dry ? "DRY RUN: would snapshot" : "Snapshot written:"} ${manifest.count} files -> ${dir}`);
    if (!dry) { const v = verifySnapshot(dir); console.log(v.ok ? `verified: ${v.checked} files match the manifest` : `VERIFY FAILED: ${v.problems.join("; ")}`); process.exit(v.ok ? 0 : 1); }
  }
}
