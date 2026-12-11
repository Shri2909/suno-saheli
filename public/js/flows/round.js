// Suno Saheli — ASHA A2 round + A3 voice close (D09 §3.3). A case closes ONLY with "reached" + a facility.
import { engine } from "./engine.js";
import { earcon } from "../voice/earcons.js";
import { say as ttsSay } from "../voice/tts.js";
import { store } from "../store.js";
import { newId } from "../shared/ids.js";
import { SIGN_BY_CODE } from "../shared/lexicon.js";
import { hasAction, riskSort, caseStatus, escalationsFor, incentiveFor, hoursAgo } from "../shared/caselogic.js";
import { ui } from "../ui.js";
import { config } from "../config.js";

// Who is using this screen. The open demo is Rekha; in product mode asha.js sets the logged-in ASHA (live bindings: importers see the change).
export let ASHA_ID = "asha_rekha";
export let ASHA_NAME = { hi: "रेखा", en: "Rekha" };
export function setAsha(id, name) { ASHA_ID = id; if (name) ASHA_NAME = { hi: name, en: name }; }
export const FACILITY = { phc: ["PHC", "PHC"], chc: ["CHC", "CHC"], sdh: ["अनुमंडल अस्पताल", "Sub-divisional hospital"], district_hospital: ["सदर अस्पताल", "District hospital"], medical_college: ["मेडिकल कॉलेज", "Medical college"], private: ["निजी", "Private"], other: ["दूसरी जगह", "Other facility"] };
export const BARRIER = { money: ["पैसे नहीं", "No money"], transport: ["गाड़ी नहीं", "No vehicle"], family_refused: ["घर वाले मना", "Family refused"], no_one_home: ["घर पर कोई नहीं", "No one home"], fear: ["डर", "Afraid"], other: ["दूसरी वजह", "Other reason"] };
const TIP = { money: "A_TIP_MONEY", transport: "A_TIP_TRANSPORT", family_refused: "A_TIP_FAMILY", no_one_home: "A_TIP_NOONE", fear: "A_TIP_FEAR", other: "A_TIP_OTHER" };
const LEVEL = { RED: { hi: "लाल", ro: "laal", en: "RED" }, YELLOW: { hi: "पीला", ro: "peela", en: "YELLOW" }, GREEN: { hi: "हरा", ro: "hara", en: "GREEN" } };
const txt = (hi, en) => ({ hi, ro: hi, en });

const signsText = (c) => {
  const list = (c.signs || []).map((s) => SIGN_BY_CODE[s]);
  return { hi: list.map((s) => s?.hi).filter(Boolean).join(", ") || "बताया गया लक्षण", ro: list.map((s) => s?.ro).filter(Boolean).join(", "), en: list.map((s) => s?.en).filter(Boolean).join(", ") || "reported symptom" };
};

async function ack(c) {
  if (c.level === "RED" && !hasAction(store.state, c.id, "asha_ack"))
    await store.putMany([{ kind: "actions", data: { id: newId("a", store.now()), caseId: c.id, at: store.now(), type: "asha_ack", by: ASHA_ID } }]);
}

/** A3: ask whether she reached care; write a followup (+ barrier). Returns "closed" | "open" | "next" | "stop". */
export async function closeCase(c) {
  const name = c.motherName || "माँ";
  await ack(c);
  const a = await engine.ask("A_CLOSE_ASK", "G_CLOSE", {
    slots: { name }, speaker: "saheli",
    tiles: [
      { value: "reached", intent: "REACHED", hi: "हाँ, पहुँच गई", en: "Yes, reached care", icon: "✅", key: "1", tone: "go" },
      { value: "not", intent: "NOT_REACHED", hi: "नहीं पहुँची", en: "Not yet", icon: "⏳", key: "2", tone: "stop" },
      { value: "next", intent: "NEXT", hi: "अगला", en: "Next case", icon: "⏭", key: "9" },
    ],
    showTilesAtStart: true,
  });
  if (a.intent === "STOP") return "stop";
  if (a.intent === "NEXT" || !a.intent) return "next";
  const now = () => store.now();
  if (a.intent === "REACHED") {
    let facility = a.slot;
    if (!facility) {
      const f = await engine.ask("A_CLOSE_WHERE", "G_FACILITY", {
        tiles: [
          { value: "phc", intent: "FACILITY", slot: "phc", hi: "PHC", en: "Primary health centre", icon: "🏥", key: "1" },
          { value: "chc", intent: "FACILITY", slot: "chc", hi: "CHC", en: "Community health centre", icon: "🏥", key: "2" },
          { value: "district_hospital", intent: "FACILITY", slot: "district_hospital", hi: "सदर अस्पताल", en: "District hospital", icon: "🏨", key: "3" },
          // "other" needs a typed name; that screen is not built yet, so product mode offers only the named facilities (honest, not a dead end)
          ...(config()?.mode === "secure" ? [] : [{ value: "other", intent: "FACILITY", slot: "other", hi: "दूसरी जगह", en: "Other facility", icon: "📍", key: "4" }]),
        ],
        showTilesAtStart: true,
      });
      facility = f.intent === "FACILITY" ? f.slot : null;
      if (!facility) return "open"; // no facility named -> the case stays open (APPROVED_IDEA §9 inversion)
    }
    // READ-BACK before anything closes (N2): she must hear and confirm "name, facility". "pahunch gayi nahi" can be heard as REACHED,
    // so the words alone never close a case. Anything but a clear yes leaves it open and writes nothing.
    const fac = txt(...(FACILITY[facility] || [facility, facility]));
    const rb = await engine.ask("A_READBACK_CLOSE", "G_YN", {
      slots: { name, facility: fac }, speaker: "saheli", allowStop: false,
      tiles: [
        { value: "yes", intent: "YES", hi: "हाँ, सही", en: "Yes, correct", icon: "✅", key: "1", tone: "go" },
        { value: "no", intent: "NO", hi: "नहीं", en: "No", icon: "❌", key: "2", tone: "stop" },
      ],
      showTilesAtStart: true,
    });
    if (rb.intent !== "YES") return "open";
    await store.putMany([{ kind: "followups", data: { id: newId("f", now()), caseId: c.id, at: now(), reached: true, facility, by: ASHA_ID, words: a.words || "" } }]);
    earcon("done");
    await engine.say("A_CLOSED", { name, facility: txt(...FACILITY[facility]) });
    return "closed";
  }
  // NOT_REACHED: record why (the barrier is the data no one else records)
  let barrier = a.slot;
  if (!barrier) {
    const b = await engine.ask("A_CLOSE_WHY", "G_BAR", {
      tiles: Object.entries(BARRIER).filter(([k]) => k !== "other").map(([k, [hi, en]], i) => ({ value: k, intent: "BARRIER", slot: k, hi, en, key: String(i + 1) })),
      showTilesAtStart: true,
    });
    barrier = b.intent === "BARRIER" ? b.slot : "other";
  }
  await store.putMany([
    { kind: "followups", data: { id: newId("f", now()), caseId: c.id, at: now(), reached: false, by: ASHA_ID, words: a.words || "" } },
    { kind: "barriers", data: { id: newId("b", now()), caseId: c.id, at: now(), type: barrier, by: ASHA_ID, words: a.words || "" } },
  ]);
  await engine.say("A_NOT_CLOSED", { name, barrier: txt(...BARRIER[barrier]) });
  await engine.say(TIP[barrier]);
  return "open";
}

/** A2: the eyes-free morning round over every open case, riskiest first. */
export async function runRound() {
  const now = store.now();
  const mine = Object.values(store.state.cases).filter((c) => c.ashaId === ASHA_ID);
  const queue = riskSort(store.state, mine, now).filter((c) => !["reached", "info"].includes(caseStatus(store.state, c, now)));
  if (!queue.length) { await engine.say("A_ROUND_EMPTY"); return; }
  const red = queue.filter((c) => c.level === "RED").length;
  const esc = queue.filter((c) => escalationsFor(store.state, c.id).length).length;
  await engine.say("A_ROUND_START", { asha: txt(ASHA_NAME.hi, ASHA_NAME.en), n: String(queue.length), red: String(red), esc: String(esc) });
  let closed = 0;
  for (const [i, c] of queue.entries()) {
    document.querySelector(`[data-case="${c.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    await engine.say("A_CASE_BRIEF", { ord: txt(`${i + 1}`, `${i + 1}`), name: c.motherName, level: LEVEL[c.level], signs: signsText(c), age: txt(hoursAgo(c.createdAt, now) + " पहले", hoursAgo(c.createdAt, now) + " ago") });
    if (c.herWords) { await engine.say("A_WORDS_INTRO"); ui.line({ hi: `“${c.herWords}”`, ro: "", en: "(her own words)" }); await ttsSay({ hi: c.herWords, ro: c.herWords, en: "her own words" }); }
    const r = await closeCase(c);
    if (r === "stop") { await engine.say("A_ROUND_PAUSED"); return; }
    if (r === "closed") closed++;
  }
  await engine.say("A_ROUND_END", { closed: String(closed), open: String(queue.length - closed), first: txt(queue[0].motherName, queue[0].motherName) });
  await engine.say("A_RUPEE", { amount: String(incentiveFor(store.state, ASHA_ID)) });
}
