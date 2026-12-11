// Suno Saheli: the founder-recorded human clips (V4 R-97). Role-play recordings, labelled as such. A missing clip is an honest text fallback.
import { playUrl } from "./audio.js";
let man = null;
async function manifest() {
  if (man) return man;
  try { const r = await fetch("/audio/human/manifest.json", { cache: "no-store" }); man = r.ok ? await r.json() : { clips: {} }; } catch { man = { clips: {} }; }
  return man;
}
/** {url, label} for REC1 (ASHA family message), REC2 (pairing greeting), REC3 (how to answer), ... or null when not recorded yet. */
export async function humanClip(role) {
  const c = (await manifest()).clips?.[role];
  return c?.file ? { url: `/audio/human/${c.file}`, label: c.label || "role-play recording" } : null;
}
/** Play a recorded clip. {ok:false, missing:true} when there is none, so the caller can speak the text line instead. */
export async function playHuman(role, opts = {}) {
  const c = await humanClip(role);
  if (!c) return { ok: false, missing: true };
  const r = await playUrl(c.url, { timeoutMs: 20000, ...opts });
  return { ok: !!r.ok, label: c.label };
}
