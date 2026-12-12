// Mentor build only: small helpers shared by the /try page and the demo bar, so "open the other phone" is one link.
// Two windows of one browser share ONE login cookie per address. localhost and 127.0.0.1 are two addresses for the same laptop,
// so the second window on the OTHER one has its own login and needs no private window. DRAFT wording.
const SWAP = { "localhost": "127.0.0.1", "127.0.0.1": "localhost", "[::1]": "127.0.0.1" };

export const roleName = (r) => (r === "mother" ? "mother" : "ASHA");
export const otherRole = (r) => (r === "mother" ? "asha" : "mother");

/** True when this page is on the presenter's own laptop (a loopback address), where the address swap works. */
export const onLoopback = () => Object.prototype.hasOwnProperty.call(SWAP, location.hostname === "::1" ? "[::1]" : location.hostname);

/** The link that opens THIS demo as `role` on the other loopback address (own cookie, no private window needed); null on any other address. */
export function otherPhoneUrl(code, role) {
  const h = location.hostname === "::1" ? "[::1]" : location.hostname;
  const other = SWAP[h];
  if (!other) return null;
  return `${location.protocol}//${other}${location.port ? ":" + location.port : ""}/try?join=${encodeURIComponent(code)}&as=${role === "asha" ? "asha" : "mother"}`;
}

/** Copy text; returns true if the browser allowed it. */
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no clipboard permission: fall through */ }
  try {
    const t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.className = "c-try__offscreen"; document.body.append(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return !!ok;
  } catch { return false; }
}

/** The one plain sentence for any address where the swap does not work. */
export const OTHER_ADDRESS_HELP = "To add the other phone: open this same address in a private window, or on another phone, tap \"Join with a code\" and type the code.";
