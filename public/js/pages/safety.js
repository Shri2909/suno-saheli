// Suno Saheli: the SAFETY BENCH (V4 Phase 2.5, R-87). "The product that shows how it fails."
// Runs entirely in the browser, offline, with no key: the same parse + evaluate the app uses. Numbers marked "generated" come from
// public/proof.json (the output of `node tools/build-proof.mjs`); numbers marked "live" are computed in YOUR browser when you press the button.
import { parse } from "../shared/nlu.js";
import { evaluate } from "../shared/triage.js";
import { SCREENING, SIGNS } from "../shared/lexicon.js";
import { GOLDEN, runGolden } from "../shared/golden.js";
import { runAdversarial, runText, LABEL } from "../shared/adversarial.js";
import { showRibbon } from "./secure.js";
import { failureLab } from "./failure-lab.js";
import { repairBench } from "./repair-bench.js";
import { rulesPanel } from "./rules-panel.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const J = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const root = document.getElementById("bench");
showRibbon();

const RULE = {
  SIGN_RED: "A sign that is on the danger list → RED",
  SIGN_YELLOW: "A warning sign → at least YELLOW",
  SEVERE_YELLOW: "A warning sign with a severity word (very bad, splitting, does not stop) → RED",
  C1_preeclampsia: "Severe headache with blurred vision, swelling, belly pain or fits → pre-eclampsia warning → RED",
  C2_two_yellow: "Two different warning signs together → RED",
  C3_fever_leaking: "Fever with leaking water → infection risk → RED",
  C4_severe_anaemia: "Severe weakness with breathlessness → severe anaemia → RED",
  C6_bleed_pain: "Bleeding with belly pain → RED",
  G1_fetal_movement_lt5: "Baby moving less at months 1-4 → YELLOW (the one rule that lowers a RED: clinician question F5)",
  G2_fetal_movement_unknown: "Baby moving less, month unknown → RED",
  G3_leaking_preterm: "Water leaking before the 9th month → RED", G4_leaking_term: "Water leaking in the 9th month → RED",
  G5_pains_preterm: "Labour pains before the 9th month → RED", G6_pains_term: "Labour pains in the 9th month → RED",
  G7_bleeding_early: "Bleeding in the first 3 months → RED",
  GROUP_YES: "She said yes to the danger question → RED",
  UNSURE: "Not sure, or a hedge ('thoda sa', 'pata nahi') → at least YELLOW: 'I don't know yet'",
  UNCLEAR_TWICE: "Could not understand her twice → YELLOW, never GREEN",
  SCREEN_CLEAR: "A clear 'no' to all 8 checks and 'nothing else' → GREEN (still not a guarantee)",
};
const VERDICT = { RED: ["▲", "अभी अस्पताल", "Go to hospital now"], YELLOW: ["◆", "आज जाँच", "Check-up today"], GREEN: ["●", "कोई निशान नहीं बताया", "No sign was reported (not a guarantee)"] };
const sec = (title, sub) => { const s = el("section", "c-bench__sec"); s.append(el("h2", "c-bench__h", title)); if (sub) s.append(el("p", "c-bench__sub", sub)); root.append(s); return s; };
const tag = (t, cls) => el("span", `c-bench__tag ${cls || ""}`, t);

const [proof, failures] = await Promise.all([J("/proof.json"), J("/failure-log.json")]);
root.replaceChildren();

// ---------- hero
{
  const s = el("section", "c-bench__hero");
  s.append(el("h1", "c-bench__title", "Try to break it."), el("p", "c-bench__lead", "Most demos show what works. This page shows how it fails, and what we did about it. Type or say anything below; nothing is sent anywhere."));
  s.append(el("p", "c-bench__label", LABEL));
  root.append(s);
}

// ---------- 1. live self-check
{
  const s = sec("1 · Run the checks yourself, now", "These run in your browser, with no network: the same rules the app uses. (Playbook: \"the in-app self-check\".)");
  const out = el("div", "c-bench__out"); out.setAttribute("aria-live", "polite");
  const btn = el("button", "c-btn c-btn--primary c-btn--big", "▶ Run golden + 92 adversarial + 5,000-case check"); btn.type = "button"; btn.id = "btn-selfcheck";
  s.append(btn, out);
  btn.addEventListener("click", () => {
    out.replaceChildren(); const t0 = performance.now();
    const line = (ok, text) => { const p = el("p", `c-bench__line ${ok ? "is-ok" : "is-bad"}`, `${ok ? "✓" : "✗"} ${text}`); out.append(p); return p; };
    const g = runGolden({ parse, evaluate, screening: SCREENING });
    line(g.pass === g.total && g.falseGreen === 0, `golden: ${g.pass}/${g.total} pass, false GREEN ${g.falseGreen}  (our own cases, written by us)`);
    const a = runAdversarial();
    line(a.falseGreen.length === 0, `adversarial: ${a.total} SIMULATED cases, false GREEN ${a.falseGreen.length}, under-triage ${a.underTriage.length}${a.underTriage.length ? " (" + a.underTriage.map((x) => x.id).join(", ") + ")" : ""}, "I don't know yet" floor ${a.unsureFloor}`);
    // invariant fuzz: GREEN is reachable ONLY through the one designed path
    let seed = 7, bad = 0; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const pick = (arr) => arr[(rnd() * arr.length) | 0], codes = SIGNS.map((x) => x.code), YN = ["YES", "NO", "UNSURE"];
    for (let i = 0; i < 5000; i++) {
      const months = pick([null, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const input = { signs: rnd() < 0.3 ? [pick(codes)] : [], unsure: rnd() < 0.1 ? [pick(codes)] : [], hedged: rnd() < 0.1, severe: [], months, group: pick([null, "YES", "NO", "UNSURE"]), groupSign: null, screen: {}, confirm: pick([null, "YES", "NO", "UNSURE"]), unclearTwice: rnd() < 0.1 };
      for (const q of SCREENING) if (rnd() < 0.85) input.screen[q.id] = rnd() < 0.8 ? "NO" : pick(YN);
      const r = evaluate(input);
      const designed = input.group === "NO" && input.confirm === "YES" && !input.signs.length && !input.unsure.length && !input.hedged && !input.unclearTwice && SCREENING.filter((q) => !q.onlyIf || q.onlyIf(months)).every((q) => input.screen[q.id] === "NO");
      if ((r.level === "GREEN") !== designed || (r.level === "GREEN" && r.reasons.join() !== "SCREEN_CLEAR")) bad++;
    }
    line(bad === 0, `5,000 random inputs: GREEN appeared only through the one designed path (violations: ${bad})`);
    out.append(el("p", "c-bench__sub", `Done in ${(performance.now() - t0).toFixed(0)} ms, in this browser. Live, not generated.`));
  });
  if (proof) {
    const d = el("details", "c-bench__details"); d.append(el("summary", null, `Generated by the build (${proof.mode}) on ${proof.generated.slice(0, 16).replace("T", " ")} UTC: ${proof.suites.filter((x) => x.ok).length}/${proof.suites.length} suites passed`));
    const t = el("table", "c-bench__table"); t.append(...proof.suites.map((x) => { const tr = el("tr"); tr.append(el("td", null, x.ok ? "✓" : "✗"), el("td", null, x.name), el("td", null, x.summary)); return tr; }));
    d.append(t, el("p", "c-bench__sub", `Command: ${proof.command}. The five engine files are ${proof.engine.frozen.every((f) => f.identicalToBaseline) ? "byte-identical to the baseline" : "NOT all identical to the baseline"}: ${proof.engine.frozen.map((f) => f.file).join(", ")}.`));
    s.append(d);
  } else s.append(el("p", "c-bench__line is-bad", "proof.json is missing: run `node tools/build-proof.mjs`."));
}

// ---------- 2. try to break it
{
  const s = sec("2 · Try to break it", "Type any phrase, in Hindi, Hinglish or English, or say it. We show the verdict, the words it matched, and the rule that fired.");
  const form = el("form", "c-bench__form"); form.autocomplete = "off";
  const input = el("input", "c-bench__input"); input.type = "text"; input.id = "break-input"; input.placeholder = "e.g. khoon aa raha hai · sab theek hai bas thoda sa dard · asdf qwer"; input.setAttribute("aria-label", "A phrase to test");
  const month = el("select", "c-bench__select"); month.id = "break-month"; month.setAttribute("aria-label", "Month of pregnancy");
  for (const [v, l] of [["", "month unknown"], ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => [String(m), `month ${m}`])]) { const o = el("option", null, l); o.value = v; month.append(o); }
  month.value = "8";
  const go = el("button", "c-btn c-btn--primary", "Check"); go.type = "submit"; go.id = "break-go";
  form.append(input, month, go);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let mic = null;
  if (SR && window.isSecureContext) {
    mic = el("button", "c-btn c-btn--ghost", "🎤 Say it"); mic.type = "button"; mic.id = "break-mic"; form.append(mic);
  }
  const chips = el("div", "c-bench__chips");
  for (const c of ["khoon aa raha hai", "sir mein bahut dard aur dhundhla dikh raha hai", "pet mein bachcha ghoom nahi raha", "sab theek hai bas thoda sa dard", "kuch nahi hua sab theek hai", "asdf qwer zzz", "I can't see properly and my head is splitting", "saas nahi aa rahi"]) {
    const b = el("button", "c-chip c-chip--try", c); b.type = "button"; b.addEventListener("click", () => { input.value = c; analyse(c); }); chips.append(b);
  }
  const card = el("div", "c-bench__card"); card.id = "break-result"; card.hidden = true;
  s.append(form, chips, card);
  function analyse(text, alts = null) {
    if (!text.trim() && !alts) return;
    const m = month.value === "" ? null : Number(month.value);
    const r = runText(text, m, alts);
    card.hidden = false; card.replaceChildren(); card.dataset.level = r.level;
    const [shape, hi, en] = VERDICT[r.level];
    const head = el("div", `c-bench__verdict c-bench__verdict--${r.level}`); head.append(el("span", "c-bench__shape", shape), el("span", "c-bench__word", `${r.level} · ${hi}`), el("span", "c-bench__en", en));
    const said = el("p", "c-bench__said"); said.append(document.createTextNode("Heard: “"));
    let at = 0; for (const sp of [...r.spans].sort((a, b) => a.start - b.start)) { if (sp.start < at) continue; said.append(document.createTextNode(r.text.slice(at, sp.start)), el("mark", null, r.text.slice(sp.start, sp.end))); at = sp.end; }
    said.append(document.createTextNode(`${r.text.slice(at)}”`));
    const why = el("ul", "c-bench__why"); for (const x of r.reasons) why.append(el("li", null, RULE[x] || x));
    if (r.negated.length) why.append(el("li", null, `Denied (read as "no"): ${r.negated.join(", ")}`));
    const note = el("p", "c-bench__sub", `The rules took ${r.ms.toFixed(1)} ms (rule evaluation only: the recogniser adds its own end-of-speech wait and network time). This is the opening phrase followed by the worst case, "no" to every follow-up question; ${r.level === "GREEN" ? "GREEN here would still need all 8 checks and an open 'anything else?'. It means 'no sign was reported', never 'safe'." : "unclear is never GREEN."} Path: ${r.path.join(" → ")}.`);
    card.append(head, said, why, note);
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); analyse(input.value); });
  if (mic) mic.addEventListener("click", () => {
    const rec = new SR(); rec.lang = "hi-IN"; rec.maxAlternatives = 5; rec.interimResults = false;
    mic.textContent = "🎤 listening…";
    rec.onresult = (ev) => { const alts = [...ev.results[0]].map((a) => ({ transcript: a.transcript, confidence: a.confidence })); input.value = alts[0].transcript; analyse(alts[0].transcript, alts); };
    rec.onerror = () => { mic.textContent = "🎤 Say it"; card.hidden = false; card.replaceChildren(el("p", "c-bench__line is-bad", "The microphone was not available. Type the phrase instead.")); };
    rec.onend = () => { mic.textContent = "🎤 Say it"; }; rec.start();
  });
  s.append(el("p", "c-bench__sub", "If you say it, Chrome sends the audio to Google to turn it into text (the same recogniser the app uses). Typing sends nothing."));
}

// ---------- 3. failure log
if (failures) {
  const c = {}; for (const e of failures.entries) c[e.severity] = (c[e.severity] || 0) + 1;
  const s = sec(`3 · What broke, what could go wrong, and what handles it (${failures.entries.length} entries)`, failures.note);
  s.append(el("p", "c-bench__counts", `critical ${c.critical || 0} · high ${c.high || 0} · medium ${c.medium || 0} · low ${c.low || 0}`));
  for (const e of failures.entries) {
    const d = el("details", `c-bench__details c-bench__sev--${e.severity}`); d.append(el("summary", null, `${e.severity.toUpperCase()} · ${e.what}`));
    const dl = el("dl", "c-bench__dl");
    for (const [k, v] of [["Status", e.status || "fixed"], ["Effect", e.effect], ["Fix", e.fix], ["Found by", e.found_by], ["Pinned by", e.pinned_by], ["When", e.phase]]) dl.append(el("dt", null, k), el("dd", null, v));
    d.append(dl); s.append(d);
  }
}

// ---------- 3b. known wrong, in the open (D2) and 3c. regression ledger
{
  const dj = await J("/depth.json");
  if (dj) {
    const s = sec("3b · Known wrong, in the open", "Inputs where our own rules give the wrong answer today. They are computed live in your browser (the same rules the app uses), next to the answer we expected. Playbook 1.2.18: \"Honesty is rewarded.\"");
    s.id = "known-wrong";
    for (const x of dj.openLimits) {
      const live = runText(x.text, x.months, null);
      const d = el("div", "c-bench__kw"); d.dataset.kw = x.id;
      d.append(el("p", "c-bench__qh", `${x.id} · “${x.text}” (month ${x.months})`));
      d.append(el("p", null, `Expected: ${x.expected}. The rules give now: ${live.level}${live.level === x.gotAtBuild ? "" : ` (at build time: ${x.gotAtBuild})`}. ${x.note}.`));
      d.append(el("p", "c-bench__sub", x.expected === "YELLOW" && live.level === "GREEN"
        ? "What the product does: it reaches GREEN, the wrong answer for this phrase. The engine files are locked and this needs a clinician's decision; until then the GREEN screen says only that no sign was reported, never that she is safe."
        : "What the product does: it asks again, then lands on YELLOW (check-up today), never GREEN. The expected RED is not reached for this phrase."));
      d.append(tag("OPEN LIMIT", "c-bench__tag--pending")); s.append(d);
    }
    const r = sec("3c · Regression ledger: defects we found in our own drives, each with the test that pins it", "Each fixed defect names a test that fails without the fix. Open items are shown as open. Source: depth.json built by tools/build-depth.mjs.");
    r.id = "regression-ledger";
    const t = el("table", "c-bench__table");
    for (const x of dj.regressions) { const tr = el("tr"); tr.dataset.reg = x.id; tr.append(el("td", null, x.status === "fixed" ? "✓ fixed" : "○ OPEN"), el("td", null, x.id), el("td", null, x.text), el("td", null, `${x.test.file}:${x.test.line}`)); t.append(tr); }
    r.append(t);
  }
}

// ---------- 3d. Failure Lab (H5): tab-local simulated failures
failureLab(root);
repairBench(root);
rulesPanel(root);

// ---------- 4. open clinical questions
if (proof) {
  const s = sec("4 · Open clinical questions", "PENDING CLINICIAN. No clinician has reviewed any rule. These are questions, not recommendations, with the measured effect of each answer on our own tests.");
  for (const q of proof.clinicianQuestions) {
    const d = el("div", "c-bench__q"); d.append(el("p", "c-bench__qh", `${q.id} · ${q.question}`), el("p", null, `Today: ${q.engineToday}`), el("p", "c-bench__sub", `What our research found: ${q.sources}`));
    const im = proof.impact.find((x) => x.key === q.impactKey);
    if (im) d.append(el("p", "c-bench__impact", `If the answer is yes: ${im.goldenBroken.length} pinned golden case(s) would need review (${im.goldenBroken.join(", ") || "none"}); ${im.changed.length} adversarial case(s) would change (${im.changed.map((c) => `${c.id} ${c.from}→${c.to}`).join(", ") || "none"}); cases lowered: ${im.lowered}.`));
    d.append(tag("PENDING CLINICIAN", "c-bench__tag--pending")); s.append(d);
  }
  const u = proof.adversarial.underTriage;
  s.append(el("p", "c-bench__sub", `Open under-triage in our own list (not hidden): ${u.length ? u.map((x) => `${x.id} "${x.text}" (expected ${x.expected.slice(0, 20)}, got ${x.got})`).join("; ") : "none"}.`));
}

// ---------- 5. the comparison and 6. limits
{
  const s = sec("5 · What even a large, mature platform found", "A large two-way SMS maternal service in Kenya ran a randomised trial. Reported (secondary summary; we are re-reading the primary before relying on any number): only modest effects on care seeking for danger signs, measured by self-report. So we do not count messages heard. The case stays open until a named facility is confirmed, with the confirmation level shown.");
  const l = sec("6 · Honest limits");
  const ul = el("ul", "c-bench__limits");
  for (const t of ["No real user, mother, ASHA or ANM has used this. Usability is untested.", "No clinician has reviewed the rules or the Hindi. Everything clinical is PENDING.", "The 92 phrases and the 76 golden cases were written by us. They prove the rules behave as listed, nothing about real speech.", "Speech recognition is Chrome's, needs the internet, and is weak for Bhojpuri and Magahi; tiles and typing always work.", "102, the alerts and the family voices are simulated or role-play, and labelled so.", "Offline use is not proven on a real phone yet. We make no offline claim.", "We make no claim of efficacy, validation, compliance or deployment."]) ul.append(el("li", null, t));
  l.append(ul);
}
