// Suno Saheli: what the mother's status board may say, from the facts only (V4 R-17 / R-63). Pure: no DOM, no network.
// A stage is lit ONLY for something that really happened for THIS case. Nothing here claims a phone call, SMS or push reached anyone.
const byCase = (tbl, id) => Object.values(tbl || {}).filter((r) => r.caseId === id);

/**
 * @param {{caseId:string, state:object, outbox:Array, ashaName?:string}} a
 * @returns {{status:"ok"|"pending"|"partial"|"rejected", stages:Array}}
 *  status: ok = nothing waiting; pending = the case itself is still only on this phone; partial = the case is on the server but some
 *  later update is waiting; rejected = the server refused the case itself.
 */
export function boardStages({ caseId, state, outbox = [], ashaName = "रेखा दीदी" }) {
  const acts = byCase(state.actions, caseId);
  const has = (t) => acts.some((a) => a.type === t);
  const rows = outbox.filter((x) => x.data?.id === caseId || x.data?.caseId === caseId);
  const caseRow = rows.find((x) => x.kind === "cases");
  const caseRejected = caseRow?.st === "rejected";
  const casePending = !!caseRow && !caseRejected;
  const childRejected = rows.some((x) => x.st === "rejected" && x.kind !== "cases");
  const childQueued = rows.some((x) => x.st !== "rejected" && x.kind !== "cases");
  const status = caseRejected ? "rejected" : casePending ? "pending" : childQueued ? "partial" : "ok";
  const stored = status === "ok" || status === "partial";
  const reached = byCase(state.followups, caseId).some((f) => f.reached === true);   // a "not yet" follow-up never lights this
  const seen = has("notification_seen") || has("asha_ack");
  const stages = [
    { id: "told", on: true, hi: "आपने बताया", en: "You told us" },
    caseRejected ? { id: "stored", warn: true, hi: "भेजने में दिक्कत — सर्वर ने आपकी बात नहीं ली", en: "Problem: the server did not accept your report" }
      : { id: "stored", on: stored, hi: stored ? "सर्वर तक पहुँचा" : "फ़ोन में सुरक्षित — नेटवर्क का इंतज़ार", en: stored ? "Reached the server" : "Saved on the phone, waiting for the network" },
    { id: "seen", on: seen, hi: `${ashaName} की स्क्रीन पर है`, en: "Shown on your ASHA's screen" },
    { id: "ack", on: has("asha_ack"), hi: `${ashaName} ने देख लिया`, en: "Your ASHA has seen it" },
    { id: "arrived", on: has("mother_arrived"), hi: has("mother_arrived") ? "आपने बताया: अस्पताल पहुँचे" : "अस्पताल पहुँचने पर यहाँ दबाइए", en: has("mother_arrived") ? "You said you arrived (not yet confirmed)" : "Tap here when you reach hospital" },
    { id: "confirmed", on: reached, hi: `${ashaName} ने पुष्टि की`, en: "Your ASHA confirmed the facility" },
  ];
  // the case itself is fine but a later detail was refused: say exactly that, not "your report was refused"
  if (childRejected && !caseRejected) stages.splice(2, 0, { id: "detail", warn: true, hi: "कुछ जानकारी सर्वर ने नहीं ली", en: "Some details were not accepted" });
  return { status, stages };
}

/**
 * What the status board says, as sentences to be SPOKEN (a woman who cannot read must be able to hear where her report stands).
 * Only lit stages are stated; the next unlit one is named as "not yet". Pure: tested exactly in tests/extra/status.mjs.
 */
export function boardSpeech(stages, ashaName = "आशा दीदी") {
  const on = (id) => stages.find((s) => s.id === id)?.on === true;
  const warn = (id) => stages.find((s) => s.id === id)?.warn === true;
  const out = [];
  if (warn("stored")) return { hi: `भेजने में दिक्कत है। सर्वर ने आपकी बात नहीं ली। ${ashaName} को बताइए।`, ro: "", en: "There is a problem. The server did not accept your report. Tell your ASHA." };
  out.push(on("stored") ? "आपकी बात सर्वर तक पहुँच गई है।" : "आपकी बात अभी फ़ोन में सुरक्षित है। नेटवर्क का इंतज़ार है।");
  if (warn("detail")) out.push("कुछ जानकारी सर्वर ने नहीं ली।");
  if (on("ack")) out.push(`${ashaName} ने देख लिया है।`);
  else if (on("seen")) out.push(`यह ${ashaName} की स्क्रीन पर है, पर उन्होंने अभी देखा नहीं है।`);
  else if (on("stored")) out.push(`${ashaName} ने अभी नहीं देखा है।`);
  if (on("arrived")) out.push("आपने बताया कि आप पहुँच गए हैं।");
  if (on("confirmed")) out.push(`${ashaName} ने अस्पताल की पुष्टि कर दी है।`);
  return { hi: out.join(" "), ro: "", en: "Where your report stands (read aloud)." };
}
