// RB2 mentor entry (rewritten 2026-12-13: two-window connection, lane E): one tap starts a throwaway demo sandbox (one fictional ASHA, one fictional mother) with no PIN and no keys.
// The server answers 404 to /api/try unless it was started with SS_MENTOR=1; this page then says so plainly and links to the normal pages.
// DRAFT wording (no native speaker has read the Hindi lines).
import { ownershipBlock } from "./ownership.js";
import { roleName, otherRole, otherPhoneUrl, copyText, OTHER_ADDRESS_HELP } from "./demolink.js";
const $ = (id) => document.getElementById(id);
const root = $("try");
const qs = new URLSearchParams(location.search);
const need = qs.get("need") === "asha" ? "asha" : qs.get("need") === "mother" ? "mother" : null;   // which view the visitor was trying to open (set by the / and /asha redirect)
const joinCode = (qs.get("join") || "").trim().toUpperCase().slice(0, 5);                       // /try?join=CODE&as=mother|asha : the "open the other phone" link
const joinAs = qs.get("as") === "asha" ? "asha" : "mother";
const ended = qs.get("why") === "ended";                                                        // this tab had a demo that is gone
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

// B1: a free server sleeps when idle and can take about a minute to answer. Say so after 3.5 s, and give up with a plain sentence after WAIT_MS (never a blank page).
const WAIT_MS = 70000, WAKE_AFTER_MS = 3500;
function wakeNote(on) {
  let w = $("try-wake");
  if (!on) { w?.remove(); return; }
  if (!w) { w = el("p", "c-try__wake"); w.id = "try-wake"; w.setAttribute("role", "status"); root.prepend(w); }
  w.textContent = "The demo server is waking up (the free server sleeps when nobody uses it). This can take up to a minute. Please wait; do not tap again.";
}
async function timedFetch(path, init) {
  const ctl = new AbortController(), t1 = setTimeout(() => wakeNote(true), WAKE_AFTER_MS), t2 = setTimeout(() => ctl.abort(), WAIT_MS);
  try { return await fetch(path, { ...init, signal: ctl.signal }); } finally { clearTimeout(t1); clearTimeout(t2); wakeNote(false); }
}
async function post(path, body) {
  let r; try { r = await timedFetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); } catch (e) { return { ok: false, status: 0, json: { message: e?.name === "AbortError" ? "The server did not answer in time. Wait a minute and tap again, or open the story page and use the recorded video." : "Cannot reach the server. Check the network and try again." } }; }
  let j = null; try { j = await r.json(); } catch { /* not json */ }
  return { ok: r.ok, status: r.status, json: j };
}
async function get(path) { try { const r = await timedFetch(path, { cache: "no-store" }); return { ok: r.ok, json: r.ok ? await r.json() : null }; } catch { return { ok: false, json: null }; } }
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function rememberDemo(code) { try { sessionStorage.setItem("ssDemo", code); } catch { /* ignore */ } }
async function start(role, extra = {}, replace = false) {
  const r = await post("/api/try", { role, ...extra });
  if (r.ok) { rememberDemo(r.json.sandbox.code); if (replace) location.replace(r.json.next); else location.href = r.json.next; return { ok: true }; }
  const msg = r.json?.message || "Could not start the demo. Try again in a moment.";
  showError(msg);
  return { ok: false, status: r.status, msg };
}
function showError(msg) { let e = $("try-err"); if (!e) { e = el("p", "c-try__err"); e.id = "try-err"; e.setAttribute("role", "alert"); root.prepend(e); } e.textContent = msg; }

function btn(id, text, cls = "c-btn c-btn--ghost") { const b = el("button", cls, text); b.type = "button"; b.id = id; return b; }

/** A big "start" button for a role. `warn` (a code) = a demo is already running on this computer: the first tap only explains, the second creates a NEW one. */
function roleButton(role, hi, en, sub, extra = {}, warn = null) {
  const b = el("button", "c-try__role"); b.type = "button"; b.id = `try-${role}`;
  const label = el("span"); label.textContent = `${hi} · ${en}`;
  const subEl = el("small", null, sub);
  b.append(label, subEl);
  if (need === role) b.dataset.need = "1";
  let armed = false;
  b.addEventListener("click", () => {
    if (warn && !armed) {
      armed = true; label.textContent = `Yes, start a NEW demo as the ${roleName(role)}`;
      subEl.textContent = `This is a separate demo from ${warn}. To join the demo that is already running, use the code ${warn} in the join box instead.`;
      b.dataset.need = "1"; return;
    }
    b.disabled = true; start(role, extra).finally(() => { b.disabled = false; });
  });
  return b;
}

function joinNow(code, role) {
  return start(role, { join: code }, true).then((r) => { if (!r.ok) showJoinFailed(code, r); });
}
function showJoinFailed(code, r) {
  root.replaceChildren();
  root.append(el("h1", "c-try__h", "That demo is not there"));
  const e = el("p", "c-try__err", r.status === 404 ? `The code ${code} is wrong, or that demo has ended (a demo lasts 3 hours and is erased if the server restarts or someone taps Start over).` : r.msg); e.id = "try-join-failed"; e.setAttribute("role", "alert"); root.append(e);
  root.append(el("p", "c-try__p", "Open a new demo here. Then use its code (or its \"open the other phone\" link) for the second window."));
  const again = btn("try-new-demo", `Start a new demo as the ${roleName(joinAs)}`, "c-try__go");
  again.addEventListener("click", () => { again.disabled = true; start(joinAs).finally(() => { again.disabled = false; }); });
  const back = el("a", "c-btn c-btn--ghost", "Back to the start page"); back.href = need ? `/try?need=${need}` : "/try"; back.id = "try-back";
  root.append(again, back);
}

function notice() {
  const d = el("details"); d.id = "try-notice"; d.open = true;
  d.append(el("summary", null, "Before you start · शुरू करने से पहले"));
  const ul = el("ul");
  for (const t of [
    "Everyone here is fictional. Do not type real names or real health details. · यहाँ सब लोग काल्पनिक हैं।",
    "Your demo is deleted after 3 hours. This demo does not save your voice recordings on the server.",
    "When you speak, your browser's own speech service (in Chrome, Google's) hears the audio. The verdict is then worked out by fixed rules, with no AI model.",
    "This is a demo, not medical advice. In an emergency dial 102 from your own phone.",
  ]) ul.append(el("li", null, t));
  d.append(ul);
  return d;
}

/** The window already holds demo `me.sandbox`: show the code big, the one link that opens the other phone, and Start over. */
function renderHolding(me) {
  const sb = me.sandbox, role = me.role === "mother" ? "mother" : "asha", other = otherRole(role);
  document.title = `${role === "mother" ? "Mother's phone" : "ASHA's phone"} · demo ${sb.code} · Suno Saheli`;
  rememberDemo(sb.code);
  const hero = el("div", "c-try__hero"); hero.id = "try-sandbox";
  hero.append(el("div", null, `This window is the ${roleName(role)}'s phone, in demo:`));
  const code = el("div", "c-try__codebig", sb.code); code.id = "try-code"; hero.append(code, el("div", "c-try__small", `Expires about ${clock(sb.expiresAt)}.`));
  const go = el("a", "c-try__go", `Go to the ${roleName(role)}'s screen ▸`); go.href = role === "asha" ? "/asha" : "/"; go.id = "try-continue"; hero.append(go);
  const cp = btn("try-copy", "Copy the code"); cp.addEventListener("click", async () => { cp.textContent = (await copyText(sb.code)) ? "Copied" : "Select the code and copy it"; }); hero.append(cp);
  root.append(hero);
  const card = el("div", "c-try__card"); card.append(el("h2", null, `Second window: the ${roleName(other)}'s phone`));
  const url = otherPhoneUrl(sb.code, other);
  if (url) {
    const a = el("a", "c-try__go", `Open the ${roleName(other)}'s phone ▸ (new window)`); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.id = "try-other";
    card.append(a, el("p", "c-try__small", "It opens this same demo on the other address of this laptop (localhost and 127.0.0.1 keep separate logins), so you do not need a private window."));
  } else { const p = el("p", "c-try__p", OTHER_ADDRESS_HELP); p.id = "try-other-help"; card.append(p, el("p", "c-try__small", `The code is ${sb.code}.`)); }
  root.append(card);
  const roles = el("div", "c-try__roles");
  roles.append(el("p", "c-try__small", "Careful: windows on the same address share one login. Switching here switches all of them. To see both phones at once use the button above."));
  roles.append(roleButton("mother", "इस विंडो को माँ बनाइए", "Switch this window to the mother", "Same demo, same code."), roleButton("asha", "इस विंडो को आशा बनाइए", "Switch this window to the ASHA", "Same demo, same code."));
  root.append(roles);
  const so = btn("try-fresh", "Start over: a new demo, a new code · नया डेमो"); let armed = false;
  so.addEventListener("click", () => {
    if (!armed) { armed = true; so.textContent = `Tap again to end demo ${sb.code} for ALL windows and start a new one`; return; }
    so.disabled = true; start(role, { fresh: true }).finally(() => { so.disabled = false; });
  });
  root.append(so, notice());
}

/** The window holds a demo and a link says "join demo X as role": never switch it silently (same address = same login). */
function renderJoinGuard(me) {
  const have = me.sandbox.code, role = me.role === "mother" ? "mother" : "asha";
  root.append(el("h1", "c-try__h", "This window is already in a demo"));
  const same = have === joinCode;
  const w = el("p", "c-try__warn", same
    ? `This window is already the ${roleName(role)}'s phone in demo ${have}. A second phone cannot be in the same window: it shares this window's login.`
    : `This window is in demo ${have}. The link is for demo ${joinCode}.`); w.id = "try-guard"; root.append(w);
  const url = otherPhoneUrl(joinCode, joinAs);
  if (same && url) { const a = el("a", "c-try__go", `Open the ${roleName(joinAs)}'s phone on the other address ▸`); a.href = url; a.id = "try-other"; root.append(a); }
  const sw = btn("try-guard-switch", `Use THIS window as the ${roleName(joinAs)} in demo ${joinCode} instead`, "c-try__go"); sw.addEventListener("click", () => { sw.disabled = true; joinNow(joinCode, joinAs); });
  const keep = el("a", "c-btn c-btn--ghost", "Keep this window as it is"); keep.href = role === "asha" ? "/asha" : "/"; keep.id = "try-guard-keep";
  root.append(sw, keep);
}

function renderStart(recent) {
  const warnCode = recent?.code || null;
  // B1: ONE big button first (playbook 2.3.11 "too many entry points"). Everything else stays below it.
  const be = roleButton("mother", "🎤 सुनीता बनिए", "Be Sunita: try it with your voice", "One tap. You are the mother at 2 am. Speak or tap. Everyone is fictional.", {}, warnCode);
  be.id = "try-be-sunita"; be.classList.add("c-try__be"); root.append(be);
  get("/depth.json").then((r) => { if (r.json?.ownership && !$("ownership")) be.after(ownershipBlock(r.json.ownership)); });   // A1: compact line + collapsed details under the button
  root.append(el("p", "c-try__small", "Sample case in the ASHA's list is labelled SAMPLE: fictional, not from you. Below: the full two-window demo."));
  if (ended) { const e = el("p", "c-try__warn", "Your demo has ended (the server was restarted, 3 hours passed, or someone tapped Start over). Start a new one below."); e.id = "try-ended"; root.append(e); }
  if (need) root.append(el("p", "c-try__p", need === "mother" ? "This window opens the mother's phone. First choose how to connect it:" : "This window opens the ASHA's phone. First choose how to connect it:"));
  else root.append(el("p", "c-try__p", "Easiest: the big orange button above is enough on a laptop (one window; the ASHA's phone appears beside the mother once she has spoken). Want two separate phones? Start the first phone in box 1. It shows a 5-letter code at the top. On the second phone, TYPE that code in box 2."));
  if (warnCode) {
    const hero = el("div", "c-try__hero"); hero.id = "try-recent";
    hero.append(el("div", null, `A demo is already running on this computer: code ${warnCode}.`));
    const jr = need || "mother";
    const j = btn("try-recent-join", `Join demo ${warnCode} as the ${roleName(jr)} ▸`, "c-try__go"); j.addEventListener("click", () => { j.disabled = true; joinNow(warnCode, jr).finally(() => { j.disabled = false; }); });
    hero.append(j); root.append(hero);
  }
  const c1 = el("div", "c-try__card"); c1.id = "try-box1";
  c1.append(el("h2", null, "1. Start here (first window)"), el("p", "c-try__small", warnCode ? "Starts a separate NEW demo." : "Starts a new demo. You then get a code and a button for the second window."));
  c1.append(
    roleButton("mother", "माँ बनकर देखिए", "I am the mother", "Speak or tap a danger sign. You hear what to do next.", {}, warnCode),
    roleButton("asha", "आशा दीदी बनकर देखिए", "I am the ASHA", "See the mother's alert, ask the family, close only when she reaches care.", {}, warnCode),
  );
  root.append(c1);
  const c2 = el("div", "c-try__card c-try__card--join"); c2.id = "try-box2";
  c2.append(el("h2", null, "2. Join with a code (second window)"), el("p", "c-try__small", "On the SECOND phone: choose mother or ASHA, TYPE the 5-letter code shown at the top of the first phone, then tap Join. (On the same laptop you do not need the code: use the yellow button in the first window.)"));
  let jrole = need || "mother";
  const seg = el("div", "c-try__seg"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "join as");
  const bm = btn("try-join-mother", "Join as the mother", ""), ba = btn("try-join-asha", "Join as the ASHA", "");
  const paint = () => { bm.setAttribute("aria-pressed", String(jrole === "mother")); ba.setAttribute("aria-pressed", String(jrole === "asha")); };
  bm.addEventListener("click", () => { jrole = "mother"; paint(); }); ba.addEventListener("click", () => { jrole = "asha"; paint(); }); paint(); seg.append(bm, ba);
  const row = el("div", "c-try__row");
  const input = el("input", "c-try__input"); input.id = "try-join"; input.maxLength = 5; input.autocomplete = "off"; input.placeholder = "CODE"; input.setAttribute("aria-label", "demo code from the first window");
  const jb = el("button", "c-btn c-btn--ghost", "Join a demo · कोड से जुड़िए"); jb.type = "button"; jb.id = "try-join-go";
  const go = () => { const c = input.value.trim(); if (!c) { showError("Type the 5-letter demo code first."); return; } jb.disabled = true; joinNow(c.toUpperCase(), jrole).finally(() => { jb.disabled = false; }); };
  jb.addEventListener("click", go); input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  row.append(input, jb); c2.append(seg, row); root.append(c2);
  root.append(notice());
  const pres = el("details"); pres.append(el("summary", null, "Presenter login (PIN) · प्रस्तुतकर्ता"));
  const pid = el("input", "c-try__input"); pid.id = "pres-id"; pid.placeholder = "asha_rekha"; pid.setAttribute("aria-label", "presenter id");
  const ppin = el("input", "c-try__input"); ppin.id = "pres-pin"; ppin.type = "password"; ppin.inputMode = "numeric"; ppin.maxLength = 6; ppin.setAttribute("aria-label", "6 digit PIN");
  const pgo = el("button", "c-btn c-btn--ghost", "Log in"); pgo.type = "button"; pgo.id = "pres-go";
  pgo.addEventListener("click", async () => { const r = await post("/api/login", { id: pid.value.trim(), pin: ppin.value }); if (r.ok) location.href = "/asha"; else showError(r.json?.message || "Wrong id or PIN."); });
  const prow = el("div", "c-try__row"); prow.append(pid, ppin, pgo); pres.append(prow);
  root.append(pres);
}

async function main() {
  const cfg = (await get("/api/config")).json;
  root.replaceChildren();
  root.append(el("h1", "c-try__h", "सुनो सहेली आज़माइए"));
  root.querySelector("h1").append(el("span", "c-try__en", "Try Suno Saheli: a voice-first danger-sign loop for a mother, her family and her ASHA"));
  if (!cfg || cfg.mentor !== true) {
    root.append(el("p", "c-try__p", "The one-tap demo is not switched on on this server."));
    const a = el("a", "c-btn c-btn--primary", "Open the app · ऐप खोलिए"); a.href = "/"; a.id = "try-off-link"; root.append(a);
    return;
  }
  const me = (await get("/api/me")).json;
  const holding = me?.sandbox ? me : null;
  if (joinCode) {
    if (holding && holding.sandbox.code === joinCode && holding.role === joinAs) { location.replace(joinAs === "asha" ? "/asha" : "/"); return; }   // reload of the link: already there
    if (holding) { renderJoinGuard(holding); return; }
    root.append(el("p", "c-try__p", `Joining demo ${joinCode} as the ${roleName(joinAs)}…`));
    const r = await start(joinAs, { join: joinCode }, true);
    if (!r.ok) showJoinFailed(joinCode, r);
    return;
  }
  if (holding) { renderHolding(holding); return; }
  renderStart((await get("/api/try/recent")).json);
}
main();
