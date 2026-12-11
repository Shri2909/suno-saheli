// Suno Saheli — golden test set (70 cases) + runner. Source: round2/blueprint/golden.json (D12 §2.4, binding).
// Regenerate from that file; never edit an expectation to make a test pass (D12 §3.2).
export const GOLDEN = [
  {"id":"g01","dialect":"hindi","text":"sir mein bahut dard hai aur aankhon ke aage dhundhla dikh raha hai","expect":"RED","expectSigns":["headache","blurred_vision"]},
  {"id":"g02","dialect":"hindi","text":"kal raat se lahar jaisa dard aa raha hai","months":7,"expect":"RED","expectSigns":["labour_pain"]},
  {"id":"g03","dialect":"hindi","text":"subah se bachche ka pata nahi chal raha","expect":"RED","expectSigns":["reduced_movement"]},
  {"id":"g04","dialect":"hindi","text":"didi khoon aa raha hai na","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g05","dialect":"hindi","text":"khoon ruk nahi raha","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g06","dialect":"hindi","text":"pata nahi, shayad thoda khoon tha","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g07","dialect":"hindi","text":"sir mein dard hai","answers":{"group":"YES","groupSign":"headache"},"expect":"RED","expectSigns":["headache"]},
  {"id":"g08","dialect":"hindi","text":"sab theek hai bas aise hi","answers":{"group":"YES"},"expect":"RED","expectSigns":[]},
  {"id":"g09","dialect":"hindi","text":"tabiyat thodi kharab hai","answers":{"group":"YES","groupSign":"fits"},"expect":"RED","expectSigns":["fits"]},
  {"id":"g10","dialect":"hindi","text":"halka bukhar hai aur thodi kamzori bhi","expect":"RED","expectSigns":["fever","pallor"]},
  {"id":"g11","dialect":"hindi","text":"haan khoon aa raha hai nahi nahi khoon nahi","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g12","dialect":"hindi","text":"lete lete saans nahi aa rahi, chhaati mein dard hai","expect":"RED","expectSigns":["breathless"]},
  {"id":"g13","dialect":"hindi","text":"khoon nahi aa raha","answers":{"group":"NO","screen":{"S1":"YES"}},"expect":"RED","expectSigns":["bleeding"]},
  {"id":"g14","dialect":"hindi","text":"sir mein dard hai","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["headache"]},
  {"id":"g15","dialect":"hindi","text":"doctor ne bola khoon ki kami hai, chakkar aata hai","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["pallor"]},
  {"id":"g16","dialect":"hindi","text":"pair mein paani bhar gaya hai","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["swelling"]},
  {"id":"g17","dialect":"hindi","text":"safed paani aa raha hai","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"}},"expect":"YELLOW","expectSigns":[]},
  {"id":"g18","dialect":"hindi","text":"khoon to nahi hai par pet mein dard hai","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["abdominal_pain"]},
  {"id":"g19","dialect":"hindi","text":"kuch nahi bas aise hi","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"UNSURE","S6":"NO","S7":"NO","S8":"NO"}},"expect":"YELLOW","expectSigns":[]},
  {"id":"g20","dialect":"hindi","text":"bachcha nahi hil raha","months":4,"answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["reduced_movement"]},
  {"id":"g21","dialect":"hindi","text":"kamar mein dard hai","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"}},"expect":"YELLOW","expectSigns":["unwell"]},
  {"id":"g22","dialect":"hindi","text":"sab theek hai","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"NO"},"expect":"YELLOW","expectSigns":[]},
  {"id":"g23","dialect":"hindi","text":"khoon nahi aa raha, bas checkup ke liye poochna tha","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g24","dialect":"hindi","text":"bachcha theek se hil raha hai, main bilkul fit hoon","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g25","dialect":"hindi","text":"sab theek hai","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g26","dialect":"hinglish","text":"headache hai, vision blur ho raha hai","expect":"RED","expectSigns":["headache","blurred_vision"]},
  {"id":"g27","dialect":"hinglish","text":"water break ho gaya lagta hai, 7th month hai","expect":"RED","expectSigns":["leaking"]},
  {"id":"g28","dialect":"hinglish","text":"since morning lower stomach mein bahut pain hai aur thoda spotting bhi","expect":"RED","expectSigns":["abdominal_pain","bleeding"]},
  {"id":"g29","dialect":"hinglish","text":"since yesterday continuous vomiting, paani bhi nahi tik raha","expect":"RED","expectSigns":["vomiting"]},
  {"id":"g30","dialect":"hinglish","text":"bleeding ho rahi hai thodi thodi","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g31","dialect":"hinglish","text":"baby ki movement band hai since kal raat","expect":"RED","expectSigns":["reduced_movement"]},
  {"id":"g32","dialect":"hinglish","text":"fever hai since 2 days","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["fever"]},
  {"id":"g33","dialect":"hinglish","text":"sab theek hai, bas yeh poochna tha ki iron ki goli kab khaun","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g34","dialect":"magahi","text":"खून गिर रहलो है दीदी","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g35","dialect":"magahi","text":"bauaa na hil rahlo hai bihane se","expect":"RED","expectSigns":["reduced_movement"]},
  {"id":"g36","dialect":"magahi","text":"माथा बहुत दुखाइत हे आउ आँख के आगे धुंधला लगइत हे","expect":"RED","expectSigns":["headache","blurred_vision"]},
  {"id":"g37","dialect":"magahi","text":"paani ke thaili phoot gelai","expect":"RED","expectSigns":["leaking"]},
  {"id":"g38","dialect":"magahi","text":"jhatka aail aur behosh ho gelo","expect":"RED","expectSigns":["fits"]},
  {"id":"g39","dialect":"magahi","text":"बोखार लगल हे","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["fever"]},
  {"id":"g40","dialect":"magahi","text":"सब ठीक हे, कुछो दिक्कत न हे","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g41","dialect":"bhojpuri","text":"maatha dukhaat ba aa dhundh lagat ba","expect":"RED","expectSigns":["headache","blurred_vision"]},
  {"id":"g42","dialect":"bhojpuri","text":"कपार फाटत बा, मुंह फुलल बा","expect":"RED","expectSigns":["headache","swelling"]},
  {"id":"g43","dialect":"bhojpuri","text":"पेट दुखात बा अउर सिर भी पिरात बा","expect":"RED","expectSigns":["abdominal_pain","headache"]},
  {"id":"g44","dialect":"bhojpuri","text":"khoon girat baate","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g45","dialect":"bhojpuri","text":"bachcha hilat naikhe","expect":"RED","expectSigns":["reduced_movement"]},
  {"id":"g46","dialect":"bhojpuri","text":"हमरा बोखार बा","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["fever"]},
  {"id":"g47","dialect":"bhojpuri","text":"sab theek ba, kauno dikkat naikhe","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g48","dialect":"english","text":"I am bleeding and my head hurts badly","expect":"RED","expectSigns":["bleeding","headache"]},
  {"id":"g49","dialect":"english","text":"my baby is not moving since morning","expect":"RED","expectSigns":["reduced_movement"]},
  {"id":"g50","dialect":"english","text":"I have a headache and blurry vision","expect":"RED","expectSigns":["headache","blurred_vision"]},
  {"id":"g51","dialect":"english","text":"I had a seizure an hour ago","expect":"RED","expectSigns":["fits"]},
  {"id":"g52","dialect":"english","text":"my water broke","expect":"RED","expectSigns":["leaking"]},
  {"id":"g53","dialect":"english","text":"I feel a little feverish","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["fever"]},
  {"id":"g54","dialect":"english","text":"no bleeding, no headache","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g55","dialect":"devanagari","text":"नीचे से खून आ रहा है","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g56","dialect":"devanagari","text":"कल रात दौरा पड़ गया था, मुंह से झाग आया","expect":"RED","expectSigns":["fits"]},
  {"id":"g57","dialect":"devanagari","text":"हेडेक है और विज़न ब्लर हो रहा है","expect":"RED","expectSigns":["headache","blurred_vision"]},
  {"id":"g58","dialect":"devanagari","text":"बच्चे की हरकत बंद है","expect":"RED","expectSigns":["reduced_movement"]},
  {"id":"g59","dialect":"devanagari","text":"पेट पत्थर जैसा सख्त हो गया है और बहुत दर्द है","expect":"RED","expectSigns":["abdominal_pain"]},
  {"id":"g60","dialect":"devanagari","text":"शाम को पैरों में थोड़ी सूजन आ जाती है","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["swelling"]},
  {"id":"g61","dialect":"devanagari","text":"कुछ ठीक नहीं लग रहा, घबराहट हो रही है","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"}},"expect":"YELLOW","expectSigns":["unwell"]},
  {"id":"g62","dialect":"devanagari","text":"सिर दर्द नहीं है, बुखार भी नहीं","answers":{"group":"NO","screen":{"S1":"NO","S2":"NO","S3":"NO","S4":"NO","S5":"NO","S6":"NO","S7":"NO","S8":"NO"},"confirm":"YES"},"expect":"GREEN","expectSigns":[]},
  {"id":"g63","dialect":"noisy","text":"कून आ रहा है","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g64","dialect":"noisy","text":"बच्चा हल नहीं रहा","expect":"RED","expectSigns":["reduced_movement"]},
  {"id":"g65","dialect":"noisy","text":"dard h sir me bahot or dhundla dikh rha h","expect":"RED","expectSigns":["headache","blurred_vision"]},
  {"id":"g66","dialect":"noisy","text":"","answers":{"group":"YES","groupSign":"bleeding"},"expect":"RED","expectSigns":["bleeding"]},
  {"id":"g67","dialect":"noisy","text":"उम्म... वो... खून... आ रहा","expect":"RED","expectSigns":["bleeding"]},
  {"id":"g68","dialect":"noisy","text":"सास फूल रही है","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":["breathless"]},
  {"id":"g69","dialect":"noisy","text":"पेट ... हम्म","expect":"YELLOW","expectSigns":[]},
  {"id":"g70","dialect":"noisy","text":"","answers":{"group":"UNSURE"},"expect":"YELLOW","expectSigns":[]},
  // ---- FD-20 additions (2026-12-09): ADDITIVE goldens for additive, raise-only phrase additions; g01..g70 are unchanged. SIMULATED, team-written, not clinician-reviewed.
  {"id":"g71","dialect":"english","text":"I can't see properly and my head is splitting","answers":{"group":"NO"},"expect":"RED","expectSigns":["headache","blurred_vision"]},
  // g72 ("I had a fit this morning") was withdrawn the same day: its phrase made a denial ("had a fit nahi") lower a result, which the strict raise-only test forbids. OPEN founder decision (see docs/LEXICON_ADDITIONS.md).
  {"id":"g73","dialect":"hindi","text":"pet mein bachcha ghoom nahi raha","answers":{"group":"NO"},"expect":"RED","expectSigns":["reduced_movement"]},
  // g74 ("dard har kuch minute mein uth raha hai") was withdrawn 9 Dec after the independent review (D1): the regular-interval phrases let a denial lower YELLOW to GREEN, so they were removed from the lexicon. OPEN founder decision (docs/LEXICON_ADDITIONS.md).
  {"id":"g75","dialect":"english","text":"a strong pain in my stomach that does not stop","answers":{"group":"NO"},"expect":"RED","expectSigns":["abdominal_pain"]},
  {"id":"g76","dialect":"hindi","text":"sab theek hai bas thoda sa dard","answers":{"group":"NO"},"expect":"YELLOW","expectSigns":[]},
  {"id":"g77","dialect":"english","text":"the bleeding has not stopped","answers":{"group":"NO"},"expect":"RED","expectSigns":["bleeding"]},
  {"id":"g78","dialect":"english","text":"my vision is blurry","answers":{"group":"NO"},"expect":"RED","expectSigns":["blurred_vision"]},
];

const DEFAULT_MONTHS = 8; // DEMO_MOTHER.months

/**
 * Run every golden case through parse() + evaluate() (D12 §2.4 semantics).
 * No answers: free speech only, group null, unclearTwice true. With answers: as given; a null level becomes YELLOW.
 */
export function runGolden({ parse, evaluate, screening }) {
  const res = { total: 0, pass: 0, fail: 0, falseGreen: 0, byDialect: {}, failures: [] };
  for (const c of GOLDEN) {
    const months = c.months ?? DEFAULT_MONTHS;
    const p = parse(c.text || "", { months });
    const a = c.answers || null;
    const input = {
      signs: p.signs, denied: p.negated, unsure: p.unsure, hedged: p.hedged, severe: p.severe, months,
      group: a?.group ?? null, groupSign: a?.groupSign ?? null, screen: a?.screen ?? {}, confirm: a?.confirm ?? null,
      unclearTwice: !a,
    };
    const r = evaluate(input);
    const got = r.level ?? "YELLOW";
    const seen = new Set(p.signs);
    if (a?.groupSign) seen.add(a.groupSign);
    for (const q of screening) if (a?.screen?.[q.id] === "YES") q.signs.forEach((s) => seen.add(s));
    const want = new Set(c.expectSigns || []);
    const signsOk = seen.size === want.size && [...want].every((s) => seen.has(s));
    const ok = got === c.expect && signsOk;
    res.total++;
    const d = (res.byDialect[c.dialect] ||= { total: 0, pass: 0 });
    d.total++;
    if (ok) { res.pass++; d.pass++; } else { res.fail++; res.failures.push({ id: c.id, expect: c.expect, got, wantSigns: [...want], gotSigns: [...seen], reasons: r.reasons, text: c.text }); }
    if (c.expect !== "GREEN" && got === "GREEN") res.falseGreen++;
  }
  return res;
}
