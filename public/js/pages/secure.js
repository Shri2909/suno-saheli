// Suno Saheli: login (ASHA) and pairing (mother) screens for secure mode (SS_SECURE=1), plus the DEMO ribbon. V4 Phase 2. DRAFT copy.
// In the default (legacy) mode this module does nothing except add the ribbon. No credential is ever kept in JavaScript: the session
// is an HttpOnly cookie that only the server sets.
import { ui } from "../ui.js";
import { otherPhoneUrl, copyText, OTHER_ADDRESS_HELP } from "./demolink.js";

const el = ui.el;

/** A permanent, plain ribbon: every screen of this build shows fictional people only (plan §4.B, environments E0/E1). */
export function showRibbon() {
  if (document.getElementById("demo-ribbon")) return;
  const r = el("p", "c-demo-ribbon", "डेमो · काल्पनिक नाम · DEMO · names are fictional");
  r.id = "demo-ribbon";
  document.body.prepend(r);
}

/** Mentor mode only: a bar at the TOP of every demo screen: which phone this window is, the demo code (large, with Copy), ONE link that opens the other phone, and a safe "Start over". */
function mentorBar(kind, sandbox) {
  if (document.getElementById("try-bar")) return;
  if (!document.getElementById("try-css")) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/css/try.css"; l.id = "try-css"; document.head.append(l); }
  const mine = kind === "mother" ? "Mother's phone" : "ASHA's phone", other = kind === "mother" ? "asha" : "mother";
  try { sessionStorage.setItem("ssDemo", sandbox.code); } catch { /* private mode: the "ended" message is then just generic */ }
  document.title = `${mine} · demo ${sandbox.code} · Suno Saheli`;
  const bar = el("div", "c-try-bar"); bar.id = "try-bar"; bar.dataset.mentorBar = "1"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Demo controls");
  const who = el("div", "c-try-bar__who"); who.id = "try-who";
  who.append(el("strong", null, mine), el("span", null, " · demo code "));
  const code = el("span", "c-try-bar__code", sandbox.code); code.id = "try-bar-code"; who.append(code);
  const cp = el("button", "c-try-bar__btn", "Copy"); cp.type = "button"; cp.id = "try-copy";
  cp.addEventListener("click", async () => { cp.textContent = (await copyText(sandbox.code)) ? "Copied" : "Select the code and copy it"; });
  who.append(cp);
  bar.append(who);
  const how = el("p", "c-try-bar__how", `Another phone? Open ${location.host}/try, find box 2 "Join with a code", and type ${sandbox.code}. Same laptop? Use the yellow button instead: no code needed.`); how.id = "try-how"; bar.append(how);
  const url = otherPhoneUrl(sandbox.code, other);
  if (url) {
    const a = el("a", "c-try-bar__go", kind === "mother" ? "Open the ASHA phone ▸ (new window)" : "Open the mother's phone ▸ (new window)");
    a.href = url; a.target = "_blank"; a.rel = "noopener"; a.id = "try-other"; bar.append(a);
  } else {
    const p = el("p", "c-try-bar__help", OTHER_ADDRESS_HELP); p.id = "try-other-help"; bar.append(p);
  }
  const row = el("div", "c-try-bar__row");
  const sw = el("a", "c-try-bar__link", kind === "mother" ? "Switch this window to the ASHA" : "Switch this window to the mother"); sw.href = `/try?need=${other}`; sw.id = "try-switch";
  const so = el("button", "c-try-bar__btn", "Start over (new demo)"); so.type = "button"; so.id = "try-startover";
  let armed = false;
  so.addEventListener("click", async () => {
    if (!armed) { armed = true; so.textContent = "Tap again: ends this demo and starts a new one"; setTimeout(() => { armed = false; so.textContent = "Start over (new demo)"; }, 6000); return; }
    so.disabled = true;
    const r = await api("/api/try", { role: kind, fresh: true });
    if (r.ok) { try { sessionStorage.setItem("ssDemo", r.json.sandbox.code); } catch { /* ignore */ } location.replace(r.json.next); } else { so.disabled = false; so.textContent = r.json?.message || "Could not start over. Try again."; }
  });
  row.append(sw, so); bar.append(row);
  const ribbon = document.getElementById("demo-ribbon");
  if (ribbon) { ribbon.textContent = "डेमो सैंडबॉक्स · सिम्युलेटेड · Demo sandbox · simulated · names fictional"; ribbon.dataset.sandbox = "1"; }   // B1: permanent, stays when the bar slims
  if (ribbon) ribbon.after(bar); else document.body.prepend(bar);
  setTimeout(() => bar.classList.add("is-slim"), 5000);   // B1: after 5 s the bar keeps the code and Start over only; the ribbon never goes away
}

/** "&why=ended" when this tab HAD a demo (server restarted, 3 hours passed, or "Start over" in the other window), so /try can say so. */
function endedFlag() { try { return sessionStorage.getItem("ssDemo") ? "&why=ended" : ""; } catch { return ""; } }

async function api(path, body) {
  const r = await fetch(path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* not json */ }
  return { ok: r.ok, status: r.status, json: j };
}

function gate(kind, cfg, note, closable = false, onDone = null) {
  document.getElementById("gate")?.remove();
  const root = el("div", "c-gate"); root.id = "gate"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true");
  const card = el("div", "c-gate__card");
  const h = el("h1", "c-gate__h", kind === "mother" ? "अपनी आशा दीदी का कोड डालिए" : "आशा दीदी: लॉगिन");
  const en = el("span", "c-gate__en", kind === "mother" ? "Enter the code your ASHA gives you" : "ASHA login");
  h.append(en);
  const err = el("p", "c-gate__err"); err.hidden = true; err.setAttribute("role", "alert");
  if (note) { err.textContent = note; err.hidden = false; }
  card.append(h);
  card.append(el("p", "c-gate__p c-gate__911", "आपातकाल में अपने फ़ोन से 102 मिलाइए · In an emergency, dial 102 from your own phone."));   // plain text only: this build has no dial link at all
  card.append(el("p", "c-gate__p", kind === "mother" ? "पहले अपनी आशा दीदी का नाम दबाइए, फिर 6 अंक का कोड लिखिए। कोड वे ख़ुद आपके फ़ोन पर डालेंगी।" : "अपना नाम दबाइए और 6 अंक का PIN लिखिए।"));
  let chosen = null;
  const tiles = el("div", "c-gate__asha");
  const list = (cfg.ashas || []);
  for (const a of list) {
    const b = el("button", "c-gate__tile"); b.type = "button"; b.setAttribute("aria-pressed", "false");
    b.append(el("span", null, a.name), el("small", null, a.village || ""));
    b.addEventListener("click", () => { chosen = a.id; for (const x of tiles.children) x.setAttribute("aria-pressed", String(x === b)); input.focus(); });
    tiles.append(b);
  }
  if (list.length === 1) { chosen = list[0].id; tiles.firstChild.setAttribute("aria-pressed", "true"); }
  const input = el("input", "c-gate__input"); input.type = "password"; input.inputMode = "numeric"; input.maxLength = 6; input.autocomplete = "off"; input.id = "gate-code";
  input.setAttribute("aria-label", kind === "mother" ? "6 digit code" : "6 digit PIN");
  const go = el("button", "c-gate__go", kind === "mother" ? "जोड़ें · Pair this phone" : "अंदर जाइए · Log in"); go.type = "button"; go.id = "gate-go";
  if (kind === "asha" && !list.length) { /* ids can be typed by the admin tool: show a text id field */ }
  card.append(tiles, input, go, err);
  if (closable) { const later = el("button", "c-gate__tile", "बाद में · Later"); later.type = "button"; later.id = "gate-later"; later.addEventListener("click", () => root.remove()); card.append(later); }
  root.append(card); document.body.append(root); input.focus();
  const submit = async () => {
    err.hidden = true;
    if (!chosen) { err.textContent = kind === "mother" ? "पहले अपनी आशा दीदी का नाम दबाइए · Tap your ASHA's name first" : "पहले अपना नाम दबाइए · Tap your name first"; err.hidden = false; return; }
    if (!/^\d{6}$/.test(input.value)) { err.textContent = "6 अंक लिखिए · Enter 6 digits"; err.hidden = false; return; }
    go.disabled = true;
    const r = kind === "mother" ? await api("/api/pair/redeem", { ashaId: chosen, code: input.value }) : await api("/api/login", { id: chosen, pin: input.value });
    go.disabled = false;
    if (r.ok) {
      if (!onDone) { location.reload(); return; }                // re-pairing from the bar: a reload is fine
      // first pairing: NO reload. The page keeps the tap that just happened, so the browser allows sound and the greeting plays at once.
      const me = await api("/api/me"); if (!me.ok || (kind === "mother" && !me.json?.motherId)) { err.textContent = "जुड़ गया, पर फ़ोन तैयार नहीं हुआ। पन्ना दोबारा खोलिए। · Paired, but the phone is not ready. Reload the page."; err.hidden = false; return; } root.remove(); onDone({ ...me.json, justPaired: true }); return;
    }
    input.value = "";
    err.textContent = r.json?.message || "कुछ गड़बड़ हुई · Something went wrong";
    err.hidden = false;
  };
  go.addEventListener("click", submit);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
}

/**
 * Boot gate. Legacy mode: returns {legacy:true} at once. Secure mode: returns /api/me when the right kind of session exists,
 * otherwise shows the pairing (mother) or login (ASHA) screen and never returns (the page waits for the reload after success).
 */
export async function secureBoot(kind, cfg) {
  showRibbon();
  if (cfg.mode !== "secure") return { legacy: true };
  document.body.dataset.product = "1";
  const r = await api("/api/me");
  if (r.ok && (kind === "mother" ? r.json.role === "mother" : ["asha", "admin"].includes(r.json.role))) { if (cfg.mentor && r.json.sandbox) mentorBar(kind, r.json.sandbox); return r.json; }
  if (cfg.mentor) { location.replace(`/try?need=${kind}${endedFlag()}`); return await new Promise(() => {}); }   // mentor mode: one tap on /try instead of a PIN
  return await new Promise((resolve) => gate(kind, cfg, r.status === 401 || r.ok ? null : "सर्वर से बात नहीं हो पा रही · Cannot reach the server", false, resolve));
}

/** Called when a request comes back 401 later (her pairing was revoked, or the session ended): ask again, keep what is queued. */
export function sessionLost(kind, cfg) {
  if (cfg.mentor) { location.replace(`/try?need=${kind}${endedFlag()}`); return; }                         // a finished or removed demo sandbox: start a new one
  if (kind === "mother") {
    // NOT a screen that blocks her: a bar at the top, and the verdict, the family step and 102 keep working (the triage runs in the browser)
    if (document.getElementById("reauth")) return;
    const bar = el("div", "c-reauth"); bar.id = "reauth"; bar.setAttribute("role", "alert");
    const b = el("button", "c-btn c-btn--primary", "नया कोड · New code"); b.type = "button"; b.id = "btn-reauth";
    b.addEventListener("click", () => gate("mother", cfg, null, true));
    bar.append(el("span", null, "फ़ोन जुड़ा नहीं। आपकी बात सुरक्षित है। · Not paired. Your report is saved."), b);
    document.body.prepend(bar);
    return;
  }
  gate(kind, cfg, kind === "mother" ? "यह फ़ोन अब जुड़ा नहीं है। आपकी बात फ़ोन में सुरक्षित है; दोबारा कोड डालिए। · This phone is no longer paired. Your report is still saved on the phone; enter a new code." : "सत्र ख़त्म हो गया। दोबारा लॉगिन कीजिए। · Session ended. Please log in again.");
}
