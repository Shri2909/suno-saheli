// Suno Saheli — ids (isomorphic). Formats must equal server/db.js ID_RE and server.js CLIP_ID (D09 §2.2).
export const ID_RE = /^[a-z]{1,3}_[A-Za-z0-9_]{4,80}$/;
export const CLIP_ID = /^v_[A-Za-z0-9]{8,32}$/;
const A36 = "0123456789abcdefghijklmnopqrstuvwxyz";

function rand36(n) {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += A36[b % 36];
  return s;
}

/** New record id. prefix: "c" case, "f" followup, "b" barrier, "a" action, "k" consent. "e_" is server-only. */
export function newId(prefix, now = Date.now()) {
  if (!/^[a-df-z]{1,3}$/.test(prefix)) throw new Error("bad id prefix");
  return `${prefix}_${Math.floor(now).toString(36)}${rand36(6)}`;
}
export function clipId(now = Date.now()) { return `v_${Math.floor(now).toString(36)}${rand36(8)}`; }
export const isId = (s) => typeof s === "string" && ID_RE.test(s);
export const isClipId = (s) => typeof s === "string" && CLIP_ID.test(s);
