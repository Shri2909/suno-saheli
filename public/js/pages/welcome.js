// /welcome: the first page. Two doors (mother, ASHA), one tap each, no codes, no forms.
// A tap is the browser's required gesture for sound, so each door unlocks audio and then goes straight in.
// In a server started with the mentor sandbox (SS_SECURE=1 + SS_MENTOR=1) a door first starts the throwaway demo (POST /api/try); otherwise it just opens the app.
// The self-check below can only ADD a plain sentence about this device; it never hides a door and never blocks one (tiles and typing always work in the app).
// DRAFT wording: no native Hindi speaker has read it. Playbook 2.3.11 "too many entry points"; 2.3.2 "If approvals aren't given, it should tell you what to do."
import { loadConfig } from "../config.js";
import { detect, activeBanners, BANNERS } from "../capabilities.js";
import { unlock } from "../voice/audio.js";

const $ = (id) => document.getElementById(id);
const doors = [$("door-mother"), $("door-asha")];
const errBox = $("w-err");

function showErr(msg) { errBox.textContent = msg; errBox.hidden = false; }
function busy(on) { for (const d of doors) d.disabled = on; }

async function tryStart(role) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch("/api/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role }), signal: ctl.signal });
    let j = null; try { j = await r.json(); } catch { /* not json */ }
    return { ok: r.ok, json: j };
  } catch (e) {
    return { ok: false, json: { message: e?.name === "AbortError" ? "The server did not answer in time. Wait a minute and tap again, or use 'Watch it run by itself'." : "Cannot reach the server. Check the network and tap again." } };
  } finally { clearTimeout(t); }
}

async function enter(role, cfg) {
  errBox.hidden = true; busy(true);
  try { unlock(); } catch { /* audio unlock is best effort */ }
  if (cfg?.mentor === true) {
    const r = await tryStart(role);
    if (r.ok && r.json?.next) { try { sessionStorage.setItem("ssDemo", r.json.sandbox?.code || ""); } catch { /* ignore */ } location.assign(r.json.next); return; }
    showErr(r.json?.message || "Could not start the demo. Tap again in a moment.");
    busy(false); return;
  }
  location.assign(role === "asha" ? "/asha" : "/?app=1&calm=1");
}

const cfg = await loadConfig();
$("door-mother").addEventListener("click", () => enter("mother", cfg));
$("door-asha").addEventListener("click", () => enter("asha", cfg));

// Self-check: one calm sentence about THIS device.
await detect();
const box = $("w-check");
const list = activeBanners();
const say = (key) => `${BANNERS[key].hi} · ${BANNERS[key].en}`;
if (!list.length) { box.textContent = "🎤 तैयार — बोलकर चलेगा · Ready: speaking works on this device."; box.dataset.state = "ok"; }
else {
  const main = list.find((k) => k !== "no_voice") || list[0];
  box.textContent = `👆 ${say(main)}`;
  if (list.includes("no_voice") && main !== "no_voice") box.textContent += ` ${BANNERS.no_voice.en}`;
  box.dataset.state = "warn";
}
document.body.dataset.ready = "1";
