// Suno Saheli — V8 W1: the prototype's own recordings, listed in ONE place with their transcripts and an honest label.
// These are ROLE-PLAY by relatives of the team (Round 2 prototype), SIMULATED, NOT a user and NOT a patient. The transcripts are what the actors were asked to say (team-written).
// The root-level WhatsApp audio is NOT here: it has not passed the consent gate (tools/intake-recordings.mjs).
// `expect` is what the REAL matcher must make of the transcript (tests/extra/recordings.mjs checks it): the safe outcome.
import { playUrl } from "./audio.js";

export const ROLE_LABEL = "role-play by relatives, not a user";
export const RECORDINGS = Object.freeze([
  { id: "ROLE_SUNITA", url: "/audio/ROLE_SUNITA.mp3", transcript: "सिर में बहुत तेज़ दर्द है और आँखों के आगे धुंधला दिख रहा है", label: ROLE_LABEL, who: "Sunita, the pregnant woman (role-play)", expect: { kind: "triage", level: "RED", months: 8 } },
  { id: "ROLE_SAAS_NO", url: "/audio/ROLE_SAAS_NO.mp3", transcript: "अरे, सुबह दिखा देंगे। रात में कहाँ जाओगी?", label: ROLE_LABEL, who: "the elder who objects (role-play)", expect: { kind: "grammar", grammar: "G_FAM", intent: "OBJ_MORNING" } },
  { id: "ROLE_SAAS_YES", url: "/audio/ROLE_SAAS_YES.mp3", transcript: "ठीक है, हाँ, ले जा रहे हैं", label: ROLE_LABEL, who: "the elder who agrees (role-play)", expect: { kind: "grammar", grammar: "G_FAM", intent: "FAMILY_YES" } },
]);
export const recording = (id) => RECORDINGS.find((r) => r.id === id) || null;

/**
 * Play one recording with karaoke captions into `mount` (an element). The words light up with the audio (an estimate from progress, not forced alignment).
 * With no sound (locked audio, a missing file, no player) the whole transcript is simply shown: the caption is the product, the sound is the extra.
 * Returns {ok, played}. `play` is injectable for tests.
 */
export async function playWithCaptions(id, mount, { play = playUrl } = {}) {
  const r = recording(id);
  if (!r || !mount) return { ok: false, played: false };
  const words = r.transcript.split(/\s+/).filter(Boolean);
  mount.replaceChildren();
  const spans = words.map((w) => { const s = document.createElement("span"); s.className = "c-karaoke__w"; s.textContent = w + " "; mount.append(s); return s; });
  const tag = document.createElement("small"); tag.className = "c-karaoke__tag"; tag.textContent = `${r.who} · ${r.label} · SIMULATED`;
  mount.append(document.createElement("br"), tag);
  mount.hidden = false;
  const light = (p) => spans.forEach((s, i) => s.classList.toggle("is-on", i < Math.ceil(p * spans.length)));
  const res = await play(r.url, { timeoutMs: 20000, onProgress: light }).catch(() => ({ ok: false }));
  light(1);   // always end with the whole line lit
  return { ok: true, played: !!res?.ok };
}
