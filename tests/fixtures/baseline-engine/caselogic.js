// Suno Saheli — case status, risk ordering and escalation rules.
// Isomorphic: imported by the browser (ASHA / dashboard) AND by the Node server (escalation tick).
// Pure functions only. No DOM, no Node APIs.

export const HOUR = 3600 * 1000;

// Escalation policy (APPROVED_IDEA §3). RED is time-critical; YELLOW is a 24h follow-up.
export const POLICY = {
  RED: { ackHours: 2, reachHours: 6 },
  YELLOW: { followupHours: 24, escalateHours: 48 },
};

export const LEVEL_RANK = { RED: 3, YELLOW: 2, GREEN: 1 };

const byCase = (map, caseId) =>
  Object.values(map || {}).filter((r) => r.caseId === caseId).sort((a, b) => a.at - b.at);

/** Latest follow-up for a case (ASHA said reached / not reached). */
export function lastFollowup(state, caseId) {
  const list = byCase(state.followups, caseId);
  return list.length ? list[list.length - 1] : null;
}

export function barriersFor(state, caseId) {
  return byCase(state.barriers, caseId);
}

export function actionsFor(state, caseId) {
  return byCase(state.actions, caseId);
}

export function hasAction(state, caseId, type) {
  return actionsFor(state, caseId).some((a) => a.type === type);
}

/** A case closes ONLY when she reached a facility (our differentiator). */
export function isReached(state, caseId) {
  const f = lastFollowup(state, caseId);
  return !!(f && f.reached === true);
}

export function escalationsFor(state, caseId) {
  return byCase(state.escalations, caseId);
}

/**
 * Status shown to ASHA / ANM:
 *  reached   – she reached care (case closed)
 *  escalated – ANM has been alerted
 *  due       – ASHA follow-up is due now
 *  open      – waiting
 *  info      – GREEN, nothing to follow
 */
export function caseStatus(state, c, now) {
  if (isReached(state, c.id)) return "reached";
  if (c.level === "GREEN") return "info";
  if (escalationsFor(state, c.id).length) return "escalated";
  const age = now - c.createdAt;
  if (c.level === "RED") return "due";
  if (c.level === "YELLOW" && age >= POLICY.YELLOW.followupHours * HOUR) return "due";
  return "open";
}

/**
 * Deterministic escalation records. Ids are stable (e_<caseId>_<reason>) so the
 * client and the server can both compute them without creating duplicates.
 */
export function computeEscalations(state, now) {
  const out = [];
  for (const c of Object.values(state.cases || {})) {
    if (isReached(state, c.id)) continue;
    const age = now - c.createdAt;
    const mk = (reason, dueAfterH, note) => ({
      id: `e_${c.id}_${reason}`,
      caseId: c.id,
      reason,
      to: "ANM",
      at: c.createdAt + dueAfterH * HOUR,
      note,
      ...(c.demo ? { demo: true } : {}), // C-05(b): prune keeps seed escalations
    });
    if (c.level === "RED") {
      // C-05(a): any ASHA follow-up or barrier on the case also counts as an acknowledgement.
      const acked = hasAction(state, c.id, "asha_ack") ||
        byCase(state.followups, c.id).some((f) => f.by?.startsWith("asha_")) ||
        byCase(state.barriers, c.id).some((b) => b.by?.startsWith("asha_"));
      if (!acked && age >= POLICY.RED.ackHours * HOUR)
        out.push(mk("red_no_ack", POLICY.RED.ackHours, "RED case not acknowledged by ASHA within 2 hours"));
      if (age >= POLICY.RED.reachHours * HOUR)
        out.push(mk("red_not_reached", POLICY.RED.reachHours, "RED case has not reached a facility within 6 hours"));
    } else if (c.level === "YELLOW") {
      if (age >= POLICY.YELLOW.escalateHours * HOUR)
        out.push(mk("yellow_48h", POLICY.YELLOW.escalateHours, "YELLOW case not confirmed at care within 48 hours"));
    }
    // Family refused twice on loudspeaker -> immediate escalation.
    const refusals = actionsFor(state, c.id).filter((a) => a.type === "family_no").length;
    if (refusals >= 2) out.push({ ...mk("family_refused", 0, "Family refused twice on loudspeaker"), at: c.createdAt });
    // Nobody answered on loudspeaker (alone, asleep, hard of hearing) -> the ASHA must call now.
    if (c.level === "RED" && hasAction(state, c.id, "family_no_answer"))
      out.push({ ...mk("family_no_answer", 0, "No one answered on loudspeaker"), at: c.createdAt });
  }
  return out;
}

/** Risk order for the ASHA's morning list: level, then escalated, then oldest first. */
export function riskSort(state, cases, now) {
  const statusRank = { escalated: 4, due: 3, open: 2, info: 1, reached: 0 };
  return [...cases].sort((a, b) => {
    const sa = caseStatus(state, a, now), sb = caseStatus(state, b, now);
    if ((sa === "reached") !== (sb === "reached")) return sa === "reached" ? 1 : -1;
    const lv = (LEVEL_RANK[b.level] || 0) - (LEVEL_RANK[a.level] || 0);
    if (lv) return lv;
    const st = statusRank[sb] - statusRank[sa];
    if (st) return st;
    return a.createdAt - b.createdAt;
  });
}

/** Barrier statistics for the dashboard: { money: 3, transport: 2, ... } */
export function barrierStats(state) {
  const counts = {};
  for (const b of Object.values(state.barriers || {})) counts[b.type] = (counts[b.type] || 0) + 1;
  return counts;
}

/** Extended PMSMA incentive estimate for an ASHA (₹100 x up to 3 visits + ₹500 at day 45). */
export function incentiveFor(state, ashaId) {
  let rupees = 0;
  for (const c of Object.values(state.cases || {})) {
    if (c.ashaId !== ashaId || c.level === "GREEN") continue;
    const visits = byCase(state.followups, c.id).length;
    rupees += Math.min(visits, 3) * 100;
    if (isReached(state, c.id)) rupees += 0; // ₹500 is paid at day 45 after delivery; tracked, not promised
  }
  return rupees;
}

export function hoursAgo(ts, now) {
  const h = Math.max(0, (now - ts) / HOUR);
  return h < 1 ? `${Math.round(h * 60)} min` : `${Math.round(h)} ghante`;
}
