// H-B "Rules & sources" panel on /safety (PROPOSALS_V9_PROACTIVE 5.2). Reads the registry built from the citations already inside the lexicon data.
// Read-only: it applies nothing, fetches nothing, and Approve is DISABLED with the reasons shown. The "newer edition" is a SYNTHETIC change.
// Playbook 1.2.16 "a curated proprietary knowledge base"; 1.2.26 exposing the knowledge library; 1.2.18 "Honesty is rewarded."
import DATA from "../shared/lexicon-data.js";
import { VERSION } from "../shared/lexicon.js";
import { buildRegistry, coverage, diff, simulatedChange, gate, rollback, asOfLine } from "../shared/registry.js";

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
export const CHECKED = "13 Dec 2026";
export const rulesOff = () => /[?&]registry=off\b/.test(location.search);

export function rulesPanel(mount) {
  if (rulesOff()) return null;
  const base = buildRegistry(DATA, { asOf: "2026-12-13", lexVersion: VERSION, version: 1 });
  const cov = coverage(base);
  const d = el("details", "c-bench__details"); d.id = "rules-panel";
  d.append(el("summary", null, "Rules & sources: where each danger sign comes from, and how a change would be reviewed"));
  d.append(el("p", "c-bench__label", asOfLine(base, CHECKED)));
  d.append(el("p", "c-bench__sub", `Honest numbers, computed from the lexicon in this browser: ${cov.signs} signs; ${cov.cited} name a known source; ${cov.located} also give a page or section; ${cov.mapped} are wired to the live engine (the rest are postpartum signs the antenatal engine does not use yet). Uncited: ${cov.uncited.join(", ") || "none"}. No page or section given: ${cov.unlocated.join(", ") || "none"}. This shows where a rule was copied from, not that its level is clinically right.`));
  const sources = el("ul", "c-bench__limits"); sources.id = "rules-sources";
  for (const s of base.sources) { const li = el("li"); li.dataset.src = s.key; li.append(el("span", null, `${s.key}: `), Object.assign(el("a", null, s.url), { href: s.url, rel: "noopener noreferrer" })); sources.append(li); }
  d.append(sources);
  const t = el("table", "c-bench__table"); t.id = "rules-table";
  const hr = el("tr"); for (const h of ["Sign", "Level", "Cited from", "Wired"]) hr.append(el("th", null, h)); t.append(hr);
  for (const e of base.entries) { const tr = el("tr"); tr.dataset.sign = e.id; tr.append(el("td", null, e.label.en || e.id), el("td", null, e.level || "?"), el("td", null, !e.citation ? "NOT CITED" : e.sources.length ? e.citation : `NOT CITED to a listed source. Says: ${e.citation}`), el("td", null, e.code ? "yes" : "not yet")); t.append(tr); }
  d.append(t);

  // simulated newer edition -> diff -> gate (Approve disabled) -> rollback
  const out = el("div"); out.id = "rules-change";
  const run = el("button", "c-chip c-chip--try", "Check for a newer edition (SIMULATED)"); run.type = "button"; run.id = "rules-check";
  const history = [base];
  run.addEventListener("click", () => {
    const cand = simulatedChange(base); history.push(cand);
    const df = diff(base, cand), g = gate({ diffResult: df });
    out.replaceChildren(el("p", "c-bench__label", "SIMULATED CHANGE: a made-up new edition, to show the review steps. No real document was fetched; nothing was changed."));
    for (const c of df.changed) out.append(el("p", "c-bench__sub", `Changed: ${c.id}. Was: “${c.citationFrom}”. Now: “${c.citationTo}”.`));
    const ap = el("button", "c-btn c-btn--ghost", "Approve"); ap.type = "button"; ap.id = "rules-approve"; ap.disabled = !g.canApprove; ap.setAttribute("aria-disabled", String(!g.canApprove));
    const why = el("ul", "c-bench__limits"); why.id = "rules-why"; for (const r of g.reasons) why.append(el("li", null, `${r.en} / ${r.hi}`));
    const rb = el("button", "c-chip c-chip--try", "Roll back"); rb.type = "button"; rb.id = "rules-rollback";
    rb.addEventListener("click", () => { const prev = rollback(history); if (prev) { history.pop(); out.replaceChildren(el("p", "c-bench__sub", `Rolled back to registry v${prev.version}. Nothing had been applied, so nothing else changed.`)); } });
    out.append(ap, why, rb, el("span", "c-bench__tag c-bench__tag--pending", "PENDING CLINICIAN"));
  });
  d.append(run, out);
  d.append(el("p", "c-bench__sub", "Rule: a change may only ADD or RAISE (never lower a level), must pass the golden, adversarial and fuzz tests with 0 false GREEN, and needs a named clinician. Today no clinician has reviewed any rule, so nothing here can be approved."));
  const anchor = mount.querySelector("#repair-bench");
  if (anchor) anchor.after(d); else mount.append(d);
  return d;
}
