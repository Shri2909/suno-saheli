// V4 Voice Repair Bench (lane P2). One row per failure kind of public/js/shared/voicerepair.js; a one-tap SYNTHETIC signal is run through the REAL assess()/lineFor()/safeDefault()
// in this browser, and the live result is shown: the corrective line, tiles, and the SAFE DEFAULT. Nothing is recorded, sent or stored; no microphone is used.
// SIMULATED signals, DRAFT lines (unreviewed by a native speaker). Playbook 1.1.1 "The tool must be voice-first, so end users give it input by voice."
import { assess, lineFor, safeDefault, REPAIR } from "../shared/voicerepair.js";
import { prompt } from "../voice/prompts.js";

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

/** The synthetic signal for each failure kind (a question that can be a danger question: G_YN). `said` = what Saheli just said, for ECHO. */
export const SIGNALS = (() => {
  const said = prompt("V_UNCLEAR");
  return [
    { kind: "SILENT", note: "no words, no sound (level 0.00)", sig: { text: "", level: 0, grammar: "G_YN" } },
    { kind: "TOO_QUIET", note: "no words, a very soft sound (level 0.06)", sig: { text: "", level: 0.06, grammar: "G_YN" } },
    { kind: "TOO_LOUD", note: "no words, a clipped loud sound (level 0.97)", sig: { text: "", level: 0.97, grammar: "G_YN" } },
    { kind: "NOISY", note: "sound but no words (level 0.50)", sig: { text: "", level: 0.5, grammar: "G_YN" } },
    { kind: "WRONG_SCRIPT", note: "words in a script we do not read (Japanese text)", sig: { text: "こんにちは", grammar: "G_YN" } },
    { kind: "UNINTELLIGIBLE", note: "letters that are no word of ours (\"mmq zzt\")", sig: { text: "mmq zzt", grammar: "G_YN" } },
    { kind: "OFF_SCRIPT", note: "a question back (\"kya\")", sig: { text: "kya", grammar: "G_YN" } },
    { kind: "CONTRADICTION", note: "a yes and a no in one breath (\"haan nahi\")", sig: { text: "haan nahi", grammar: "G_YN" } },
    { kind: "AMBIGUOUS", note: "\"pata nahi\" (I do not know)", sig: { text: "pata nahi", grammar: "G_YN" } },
    { kind: "ECHO", note: "the phone's own speaker leaking into the mic (Saheli's last line, repeated)", sig: { text: said.ro, grammar: "G_YN", said: [said.hi, said.ro, said.en] } },
  ];
})();

/** Run one synthetic signal through the real module and describe the live outcome. */
export function runSignal(sig) {
  const a = assess(sig);
  const id = lineFor(a.kind);
  const p = prompt(id);
  return { a, id, p, safe: safeDefault(sig.grammar), takenYes: ["YES", "FAMILY_YES", "REACHED"].includes(a.intent) };
}

/** Three role-play examples as TEXT transcripts (the recorded clips are role-play by relatives) through the real matcher. */
export const ROLEPLAY = [
  { id: "ROLE_SAAS_NO", label: "the elder objects", text: "अरे, सुबह दिखा देंगे। रात में कहाँ जाओगी?", grammar: "G_FAM", clip: "ROLE_SAAS_NO.mp3" },
  { id: "ROLE_SAAS_YES", label: "the elder agrees", text: "ठीक है, हाँ, ले जा रहे हैं", grammar: "G_FAM", clip: "ROLE_SAAS_YES.mp3" },
  { id: "TEXT_HAAN_NAHI", label: "a yes and a no together on a danger question", text: "haan nahi", grammar: "G_YN", clip: null },
];

export function repairBench(mount) {
  const host = mount.querySelector("#failure-lab") || mount;
  const d = el("details", "c-bench__details"); d.id = "repair-bench"; d.open = true;
  d.append(el("summary", null, "Voice Repair Bench: ten ways a voice turn goes wrong, and what the app does"));
  d.append(el("p", "c-bench__label", "SIMULATED signals, DRAFT lines. Each button runs a made-up signal through the real repair module in this browser. No microphone, nothing sent or saved. The Hindi lines are unreviewed by a native speaker."));
  const t = el("table", "c-bench__table"); t.id = "repair-table";
  const head = el("tr"); for (const h of ["Failure", "Signal (synthetic)", "Run", "Live result"]) head.append(el("th", null, h)); t.append(head);
  for (const row of SIGNALS) {
    const tr = el("tr"); tr.dataset.kind = row.kind;
    const out = el("td", "c-bench__sub"); out.dataset.out = row.kind; out.setAttribute("aria-live", "polite"); out.textContent = "not run yet";
    const b = el("button", "c-chip c-chip--try", "Run"); b.type = "button"; b.dataset.run = row.kind; b.setAttribute("aria-label", `Run the ${row.kind} signal`);
    b.addEventListener("click", () => {
      const r = runSignal(row.sig); out.replaceChildren();
      const rep = REPAIR[r.a.kind];
      const parts = [
        ["kind", `Classified: ${r.a.kind}`],
        ["answer", r.a.intent ? `Answer taken: ${r.a.intent}${r.a.suppress ? " (a match was thrown away)" : ""}` : "Answer taken: none (never a guessed yes)"],
        ["line", r.a.kind === "AMBIGUOUS" ? "Corrective line: none (an unsure answer is accepted as UNSURE)" : `Corrective line (${r.id}): ${r.p.en} / ${r.p.ro}`],
        ["tiles", rep.tiles ? "Picture tiles: offered at once" : "Picture tiles: after the second try"],
        ["ring", rep.ring ? "Level ring: shown" : "Level ring: unchanged"],
        ["safe", `Safe default if it stays unclear: ${r.safe}${r.safe === "UNSURE" ? " (on a danger question this escalates)" : ""}`],
      ];
      for (const [k, v] of parts) { const p = el("p", null, v); p.dataset.part = k; out.append(p); }
      tr.dataset.done = "1";
    });
    const c1 = el("td", null, row.kind), c2 = el("td", "c-bench__sub", row.note), c3 = el("td"); c3.append(b);
    tr.append(c1, c2, c3, out); t.append(tr);
  }
  const all = el("button", "c-btn c-btn--ghost", "Run all ten"); all.type = "button"; all.id = "repair-run-all";
  all.addEventListener("click", () => t.querySelectorAll("button[data-run]").forEach((b) => b.click()));
  d.append(all, t);

  d.append(el("h3", "c-bench__h", "Role-play examples through the real matcher"));
  d.append(el("p", "c-bench__label", "ROLE-PLAY by relatives, not real users. Only the typed transcript is pushed through the matcher here; the recorded clip is named, not played."));
  const rl = el("div"); rl.id = "repair-roleplay";
  for (const ex of ROLEPLAY) {
    const a = assess({ text: ex.text, grammar: ex.grammar });
    const box = el("div", "c-bench__kw"); box.dataset.role = ex.id;
    box.append(el("p", "c-bench__qh", `${ex.id}: ${ex.label}${ex.clip ? ` (clip ${ex.clip})` : ""}`));
    box.append(el("p", null, `Transcript: “${ex.text}” through ${ex.grammar}`));
    const taken = a.intent ? `answer ${a.intent}` : "no answer taken";
    const safe = a.kind === "CONTRADICTION" ? `Safe result: neither word is taken; it asks once more with tiles, and if still unclear it is ${safeDefault(ex.grammar)} (escalates).`
      : a.intent === "FAMILY_YES" ? "Result: the family says yes; the case still closes only on a named facility."
      : a.intent ? "Result: counts as a refusal, never as a yes; the reason is kept for the ASHA." : "Result: no answer taken.";
    box.append(el("p", "c-bench__sub", `Matcher: ${a.kind}, ${taken}. ${safe}`));
    box.append(el("span", "c-bench__tag c-bench__tag--pending", "SIMULATED"));
    rl.append(box);
  }
  d.append(rl);
  host.append(d);
}
