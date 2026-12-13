// Suno Saheli — V8 S2: after the FIRST unlock (a tap), fetch the demo recordings into the browser cache so a slow network does not make the first spoken line stall.
// Never plays anything (fetch only, no autoplay). Skipped on a data-saver or a 2G link. Server sends Cache-Control: public, max-age=300 for /audio, so a later play is a cache hit.
export const PREWARM_RE = /^(ROLE_|ASHA_REKHA_MSG|M_|F_|S_)/;   // the mother's path, the family step and the role-play clips; the ASHA's A_ and E_ lines wait until she needs them
const LIMIT = 3;
export const prewarmList = (files = []) => files.filter((f) => /\.mp3$/.test(f) && PREWARM_RE.test(f)).map((f) => `/audio/${f}`);

/** Returns {n, bytes, failed, skipped}. fetchImpl is injectable. */
export async function prewarm({ fetchImpl = globalThis.fetch.bind(globalThis), body = globalThis.document?.body, nav = globalThis.navigator } = {}) {
  const set = (v) => { if (body) body.dataset.prewarm = v; };
  const c = nav?.connection;
  if (c?.saveData || /(^|-)2g$/.test(c?.effectiveType || "")) { set("skipped"); return { n: 0, bytes: 0, failed: 0, skipped: true }; }
  let files = [];
  try { files = (await (await fetchImpl("/audio/manifest.json")).json()).files || []; } catch { set("failed"); return { n: 0, bytes: 0, failed: 1, skipped: false }; }
  const urls = prewarmList(files);
  set("running");
  let n = 0, bytes = 0, failed = 0, i = 0;
  const worker = async () => {
    while (i < urls.length) {
      const u = urls[i++];
      try { const r = await fetchImpl(u); if (r.ok) { bytes += (await r.arrayBuffer()).byteLength; n++; } else failed++; } catch { failed++; }
    }
  };
  await Promise.all(Array.from({ length: LIMIT }, worker));
  set(failed && !n ? "failed" : "done");
  if (body) body.dataset.prewarmN = String(n);
  return { n, bytes, failed, skipped: false };
}
