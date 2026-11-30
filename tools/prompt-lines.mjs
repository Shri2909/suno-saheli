// Lists the fixed lines to pre-record as MP3 (one consistent voice), filled for the demo mother's profile.
// Usage: node tools/prompt-lines.mjs > lines.json, then: python tools/render_prompts.py lines.json public/audio
// "mp3+slot" lines are recorded WITHOUT the sign fragment; the fragment (S_*) is its own file, played before/after.
import { PROMPTS, fill } from "../public/js/voice/prompts.js";
import { DEMO_MOTHER } from "../public/js/shared/seed.js";

const demo = {
  month: { hi: "आठवाँ", ro: "aathvaan", en: "eighth" },
  village: DEMO_MOTHER.village === "Bakraur" ? { hi: "बकरौर", ro: "Bakraur", en: "Bakraur" } : DEMO_MOTHER.village,
  landmark: { hi: DEMO_MOTHER.landmark, ro: "", en: "" },
};
const out = [];
for (const p of Object.values(PROMPTS)) {
  if (p.showOnly || !(p.src === "mp3" || p.src === "mp3+slot")) continue;
  if (p.id === "ASHA_REKHA_MSG") continue; // Rekha's message is a real human recording, never synthetic
  let hi = p.src === "mp3+slot" ? p.hi.replace(/\s*\{S_…\}\s*[—–-]?\s*/g, " ").replace(/[—–-]\s*$/g, "").trim() : p.hi;
  hi = fill({ ...p, hi, ro: "", en: "" }, demo).hi;
  if (/\{\w+\}/.test(hi) || !hi.replace(/[\s,।.—–-]/g, "")) continue; // a slot we can't fill for the demo: synth/text tier
  const text = hi.replace(/[—–]/g, ",").replace(/\s+/g, " ").replace(/\s*,\s*([।?.])/g, "$1").replace(/\s+,/g, ",")
    .replace(/^,\s*/, "").replace(/\b102\b/g, "एक सौ दो").trim(); // say the number the way the dispatcher hears it
  out.push({ id: p.id, text, ...(p.id.startsWith("F_") ? { rate: "-15%" } : {}) });
}
// optional: node tools/prompt-lines.mjs ID1,ID2 (or F_* prefixes) renders only those lines
const only = process.argv[2]?.split(",").filter(Boolean);
const pick = only ? out.filter((l) => only.some((o) => (o.endsWith("*") ? l.id.startsWith(o.slice(0, -1)) : l.id === o))) : out;
console.log(JSON.stringify(pick, null, 1));
