// Suno Saheli: offline shell worker (HF5). FLAGGED OFF: public/js/sw-register.js registers this file only after an opt-in
// (localStorage "ss.sw" = "1", or ?sw=on). ?sw=off unregisters it and clears these caches.
//
// What it does: keeps the app shell (pages, JS, CSS, icons, the manifest) and the pre-rendered prompt audio under /audio/ on this phone,
// so that after one online visit the mother's page can be reopened with no network and still give a verdict by tile or typed words.
// What it does NOT do: it never touches /api/ (no case data, pairing code, session, clip or SSE stream is ever stored or answered by
// this worker), it does not make speech recognition work offline (that needs the network; the page says so itself), and it is not a
// native app. Anything it does not recognise is passed straight to the network, untouched.
//
// Staleness (the main risk): html, js, css, json and the manifest are NETWORK-FIRST, revalidated with cache: "no-cache", so an edit shows
// as soon as the phone is online. The cached copy is used only when the network fails, answers 5xx, or is silent for NET_WAIT_MS.
// Only the /audio/*.mp3 files are cache-first (they are pre-rendered and do not change within a build); bump VERSION to refresh them.
const VERSION = "v1";
const PREFIX = "ss-sw-";
const SHELL = `${PREFIX}shell-${VERSION}`;
const AUDIO = `${PREFIX}audio-${VERSION}`;
const NET_WAIT_MS = 4000;
const PAGES = ["/", "/asha", "/safety", "/depth"];                       // html entry points (missing ones are skipped, not an error)
const EXTRA = ["/manifest.webmanifest", ...["mother-belly", "mother-phone", "family-elder", "greeting", "home-door", "night-phone"].map((n) => `/img/ph-${n}.jpg`), "/icons/favicon.svg", ...["logo", "night", "sunita", "family", "asha", "red", "yellow", "green", "clinic", "empty-wait", "empty-cases"].map((n) => `/icons/il-${n}.svg`)];

/** The one gate for everything this worker stores or answers. Returns "shell", "audio" or null (= not ours: network, untouched). */
function classify(url) {
  if (url.origin !== self.location.origin) return null;
  const p = url.pathname;
  if (p === "/api" || p.startsWith("/api/")) return null;              // case data, session, pairing, clips, events: NEVER
  if (p === "/sw.js") return null;
  if (PAGES.includes(p) || p === "/manifest.webmanifest") return "shell";
  if (p.startsWith("/js/") && p.endsWith(".js")) return "shell";
  if (p.startsWith("/css/") && p.endsWith(".css")) return "shell";
  if (p.startsWith("/icons/")) return "shell";
  if (p.startsWith("/audio/")) return "audio";
  return null;
}
const keyOf = (url) => url.origin + url.pathname;                       // the query string is not part of the key (/?app=1 and / share a page)
const cacheable = (res) => res && res.status === 200 && res.type === "basic";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    // Find the shell by reading the pages and following their script / link / import references, so a new file never needs a list edit.
    const seen = new Set(); const queue = [...PAGES, ...EXTRA];
    while (queue.length) {
      const p = queue.shift();
      if (seen.has(p)) continue; seen.add(p);
      const url = new URL(p, self.location.origin);
      if (classify(url) !== "shell") continue;
      let res; try { res = await fetch(url.href, { cache: "no-cache", credentials: "same-origin" }); } catch { continue; }
      if (!cacheable(res)) continue;
      const clone = res.clone(); await shell.put(keyOf(url), res);
      const text = await clone.text().catch(() => "");
      for (const ref of refsIn(text, p)) queue.push(ref);
    }
    // pre-rendered prompt audio (small files); one failure never stops the install
    const audio = await caches.open(AUDIO);
    const names = new Set();
    const lists = async (p) => { try { const r = await fetch(p, { cache: "no-cache", credentials: "same-origin" }); if (!cacheable(r)) return {}; await audio.put(keyOf(new URL(p, self.location.origin)), r.clone()); return await r.json(); } catch { return {}; } };
    for (const f of (await lists("/audio/manifest.json")).files || []) names.add("/audio/" + f);
    for (const c of Object.values((await lists("/audio/human/manifest.json")).clips || {})) if (c.file) names.add("/audio/human/" + c.file);
    const list = [...names];
    for (let i = 0; i < list.length; i += 8) {
      await Promise.allSettled(list.slice(i, i + 8).map(async (p) => {
        const r = await fetch(p, { cache: "no-cache", credentials: "same-origin" });
        if (cacheable(r)) await audio.put(keyOf(new URL(p, self.location.origin)), r);
      }));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== SHELL && k !== AUDIO) await caches.delete(k);   // old versions only
    await self.clients.claim();
  })());
});

/** Same-origin paths a page, script or stylesheet points to (so the install can store the whole shell). */
function refsIn(text, from) {
  const out = new Set();
  const add = (s) => {
    if (!s || !/^(\.|\/)/.test(s) || s.startsWith("//")) return;
    try { const u = new URL(s, new URL(from, self.location.origin)); if (u.origin === self.location.origin) out.add(u.pathname); } catch { /* ignore */ }
  };
  if (/\.js$/.test(from)) {
    for (const m of text.matchAll(/\b(?:import|export)\b[^'"`;]*?\bfrom\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g)) add(m[1] || m[2] || m[3]);
  } else if (/\.css$/.test(from)) {
    for (const m of text.matchAll(/@import\s+(?:url\()?["']?([^"')\s]+)|url\(\s*["']?([^"')]+)/g)) add(m[1] || m[2]);
  } else {
    for (const m of text.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)) add(m[1]);
  }
  return out;
}

async function networkFirst(req, url, cacheName) {
  const cache = await caches.open(cacheName), key = keyOf(url);
  const net = fetch(url.href, { cache: "no-cache", credentials: "same-origin" }).then(async (res) => {
    if (cacheable(res)) await cache.put(key, res.clone());
    return res;
  });
  const hit = () => cache.match(key);
  try {
    const res = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), NET_WAIT_MS))]);
    if (res.status >= 500) { const c = await hit(); if (c) return c; }
    return res;
  } catch {
    net.catch(() => {});                                                // a late answer still refreshes the cache; its error is ignored
    const c = await hit(); if (c) return c;
    return net.catch(() => Response.error());                           // nothing stored: wait for the network (or fail the way it would have)
  }
}

async function audioFirst(req, url) {
  const cache = await caches.open(AUDIO), key = keyOf(url);
  if (/\.json$/.test(url.pathname)) return networkFirst(req, url, AUDIO);   // lists of files are never served stale
  let res = await cache.match(key);
  if (!res) {
    try { res = await fetch(url.href, { cache: "no-cache", credentials: "same-origin" }); } catch { return Response.error(); }
    if (!cacheable(res)) return res;
    await cache.put(key, res.clone());
  }
  const range = req.headers.get("range");
  if (!range) return res;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range);                          // audio elements ask for byte ranges: answer them from the whole file
  if (!m || (m[1] === "" && m[2] === "")) return res;
  const buf = await res.arrayBuffer(), total = buf.byteLength;
  let start = m[1] === "" ? Math.max(0, total - Number(m[2])) : Number(m[1]);
  let end = m[1] === "" || m[2] === "" ? total - 1 : Math.min(Number(m[2]), total - 1);
  if (start > end || start >= total) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  return new Response(buf.slice(start, end + 1), { status: 206, headers: { "Content-Type": res.headers.get("Content-Type") || "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(end - start + 1) } });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;                                     // POSTs (records, pairing, login, tts) are never ours
  const url = new URL(req.url);
  const kind = classify(url);
  if (!kind) return;
  if (url.searchParams.get("sw") === "off") return;                     // the kill switch page always comes from the network
  event.respondWith(kind === "audio" ? audioFirst(req, url) : networkFirst(req, url, SHELL));
});
