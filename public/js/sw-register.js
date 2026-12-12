// HF5 offline shell registration. FLAGGED OFF: nothing happens unless this phone opted in (localStorage "ss.sw" = "1", or ?sw=on).
// ?sw=off is the kill switch: it unregisters every worker for this origin, deletes this app's caches ("ss-sw-*") and clears the flag.
// The worker (public/sw.js) stores only the app shell and the pre-rendered prompt audio, never anything under /api/. Speech recognition
// still needs the network; this does not change that.
const FLAG = "ss.sw";
const store = { get() { try { return localStorage.getItem(FLAG); } catch { return null; } }, set(v) { try { localStorage.setItem(FLAG, v); } catch { /* blocked: stays off */ } }, del() { try { localStorage.removeItem(FLAG); } catch { /* ignore */ } } };

async function kill() {
  store.del();
  try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch { /* none */ }
  try { for (const k of await caches.keys()) if (k.startsWith("ss-sw-")) await caches.delete(k); } catch { /* none */ }
}

function dropParam() {
  try { const u = new URL(location.href); if (!u.searchParams.has("sw")) return; u.searchParams.delete("sw"); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch { /* ignore */ }
}

async function start() {
  if (!("serviceWorker" in navigator) || !globalThis.isSecureContext) return;       // http on a LAN address has no service workers: stay as before
  const q = new URLSearchParams(location.search).get("sw");
  if (q === "off") { await kill(); dropParam(); return; }
  if (q === "on") { store.set("1"); dropParam(); }
  if (store.get() !== "1") return;                                                   // default: off, nothing changes
  if (!document.querySelector('link[rel="manifest"]')) {
    const l = document.createElement("link"); l.rel = "manifest"; l.href = "/manifest.webmanifest"; document.head.append(l);
  }
  try { const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }); reg.update().catch(() => {}); } catch { /* a failed register changes nothing */ }
}
start();
