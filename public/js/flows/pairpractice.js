// Suno Saheli — V8 P1 mother side: PRACTICE pairing on a big-digit keypad that READS EACH DIGIT BACK aloud.
// Sandbox only (the server refuses outside a sandbox). The code and the mother "Meena" are FICTIONAL and SIMULATED; nothing here pairs a real phone.
// Entry: ?pairpractice=1 on the mother page. On success the P2 onboarding follows (greeting -> sound check -> language -> consent (SIMULATED) -> how-to -> practice "haan").
// Honest limits: the digits live only in this function's memory (never in storage, URL or logs); every spoken line is DRAFT (not reviewed by a native speaker).
// Playbook 2.3.2: "If approvals aren't given, it should tell you what to do." (each failure speaks AND shows what to do next).
import { engine } from "./engine.js";
import { ui } from "../ui.js";
import { unlock } from "../voice/audio.js";
import { prefs } from "../config.js";

export const PAIR_KEY = "suno.pairpractice.v1";   // holds {done:true} only, never a code
export const CODE_LEN = 6;
const TILES = [
  ..."123456789".split("").map((d) => ({ value: d, hi: d, en: "", icon: "" })),
  { value: "back", hi: "⌫", en: "Erase · मिटाइए", tone: "stop" },
  { value: "0", hi: "0", en: "" },
  { value: "ok", hi: "OK", en: "Done · हो गया", tone: "go" },
];
/** error name (server) or condition -> {prompt id, keep: keep the digits on screen, retry}. */
export const FAILURES = {
  bad_code: { say: "P_PAIR_BAD", keep: true },
  pair_code_used: { say: "P_PAIR_USED", keep: false },
  pair_code_expired: { say: "P_PAIR_EXPIRED", keep: false },
  code_burned: { say: "P_PAIR_BURNED", keep: false },
  network: { say: "P_PAIR_NET", keep: true },
  other: { say: "P_PAIR_OTHER", keep: true },
};

/** Does practice pairing run now? Only on ?pairpractice=1, in a sandbox mother window, and not twice. */
export function pairDue(cfg) {
  if (!/[?&]pairpractice=1\b/.test(globalThis.location?.search || "")) return false;
  if (!cfg?.me?.sandbox && !cfg?.me?.sandboxId) return false;
  return !prefs.get(PAIR_KEY, null)?.done;
}

/** Classify one redeem attempt. fetchImpl is injectable for tests. Returns {ok:true} or {ok:false, kind}. */
export async function redeem(code, fetchImpl = globalThis.fetch) {
  let r;
  try { r = await fetchImpl("/api/pair/demo-redeem", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }); }
  catch { return { ok: false, kind: "network" }; }
  let j = null; try { j = await r.json(); } catch { /* not JSON */ }
  if (r.ok && j?.ok) return { ok: true };
  if (r.status >= 500 || r.status === 0) return { ok: false, kind: "network" };
  const kind = j?.error;
  return { ok: false, kind: kind in FAILURES ? kind : "other" };
}

const shown = (digits) => Array.from({ length: CODE_LEN }, (_, i) => digits[i] ?? "_").join(" ");

/** Run the keypad. Returns "paired" | "skipped". Nothing is stored except {done:true} after success. */
export async function runPairPractice(cfg, opts = {}) {
  ui.screen("pairpractice");
  ui.level(null); ui.mila([]); ui.chips([]); ui.transcript(""); ui.progress(null);
  ui.speaker("saheli");
  const doRedeem = opts.redeem || redeem;
  const skipBtn = () => ui.actions([{ id: "skip", hi: "छोड़िए", en: "Skip this", tone: "ghost" }]);
  const askLine = () => ui.line({ hi: "आशा दीदी का छह अंक का कोड दबाइए (अभ्यास, नकली कोड)", ro: "", en: "Press the 6-digit code from your ASHA (practice, a fictional code)" });
  const paint = (digits) => { ui.meta(`${shown(digits)}   ·   सिम्युलेटेड · SIMULATED practice code`); };
  const digits = [];
  ui.caption("**Practice pairing** · अभ्यास: फ़ोन जोड़ना (डेमो, नकली)");
  skipBtn(); ui.tiles(TILES); paint(digits);
  engine.say("P_PAIR_ASK").then(() => {}, () => {});   // not awaited: a tap is never held up behind a spoken line
  askLine();
  let seq = 0;
  const speak = (id) => { const my = ++seq; engine.say(id).then(() => { if (my === seq && document.body.dataset.screen === "pairpractice") askLine(); }, () => {}); };   // fire and forget: the next tap cancels it
  while (true) {
    const ev = await ui.input(["tile", "key", "button"]).promise;
    unlock();
    if (ev.kind === "button") { if (ev.value === "skip") { ui.tiles([]); ui.actions([]); ui.meta(""); ui.caption(null); return "skipped"; } continue; }
    const v = String(ev.value);
    if (/^\d$/.test(v)) {
      if (digits.length >= CODE_LEN) { speak("P_PAIR_PRESS_OK"); continue; }
      digits.push(v); paint(digits);
      speak(`P_D${v}`);   // READ BACK this digit, aloud and on screen, at once
      if (digits.length === CODE_LEN) setTimeout(() => speak("P_PAIR_PRESS_OK"), 1200);
    } else if (v === "back") {
      if (digits.length) { digits.pop(); paint(digits); speak("P_PAIR_ERASED"); }
    } else if (v === "ok") {
      if (digits.length < CODE_LEN) { speak("P_PAIR_SHORT"); continue; }
      ui.meta(`${shown(digits)}   ·   …`);
      const r = await doRedeem(digits.join(""));
      if (r.ok) {
        prefs.set(PAIR_KEY, { done: true, simulated: true });
        digits.length = 0; ui.tiles([]); ui.actions([]); ui.meta("");
        ui.line({ hi: "फ़ोन जुड़ गया (अभ्यास)", ro: "", en: "The phone is connected (practice, simulated)" });
        await engine.say("P_PAIR_OK");
        ui.caption(null);
        return "paired";
      }
      const f = FAILURES[r.kind] || FAILURES.other;
      ui.toast("कोड नहीं जुड़ा", "Code did not connect: " + ({ bad_code: "wrong code", pair_code_used: "already used", pair_code_expired: "expired", code_burned: "too many wrong codes", network: "no internet, your digits are kept" }[r.kind] || "try again or skip"));
      if (!f.keep) digits.length = 0;
      paint(digits);
      // the kind line is spoken AND shown (the text is on screen through engine.say's ui.line); it stays until her next tap
      seq++;
      engine.say(f.say).then(() => {}, () => {});   // NOT awaited: the keypad must stay live while the line is spoken (an awaited line swallowed her erase taps)
      paint(digits);
    }
  }
}
