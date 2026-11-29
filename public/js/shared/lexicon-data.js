// Generated from round2/suno_v2/lexicon_draft.json (MCP card, ASHA Module 7, NHSRC CHO manual, PMSMA, WHO PCPNC).
// Data only. Clinician review pending. Do not hand-edit; regenerate.
export default {
 "meta": {
  "name": "Suno Saheli danger-sign lexicon",
  "version": "0.1.0-draft",
  "sources": {
   "MCP": "https://www.childhealthtaskforce.org/sites/default/files/2018-11/India%20MCP%20Card_English_5.28.2018.pdf",
   "ASHA_M7": "https://nhsrcindia.org/sites/default/files/2021-06/Skills%20That%20Save%20Lives%20ASHA%20Module-7%20English.pdf",
   "CHO_ANC": "https://nhsrcindia.org/sites/default/files/2021-12/Care%20During%20Pregnancy%20and%20Childbirth%20Training%20Manual%20for%20CHO%20at%20AB-HWC.pdf",
   "PMSMA_HRP": "https://pmsma.mohfw.gov.in/wp-content/uploads/2016/10/High-Risk-Conditions-in-preg-modified-Final.pdf",
   "WHO_PCPNC": "https://data.unicef.org/wp-content/uploads/2017/04/Pregnancy-Childbirth-Postpartum-and-Newborn-Care.pdf",
   "WHO_PNC_COUNSEL": "https://www.ncbi.nlm.nih.gov/books/NBK304191/",
   "VIKASPEDIA": "https://health.vikaspedia.in/viewcontent/health/women-health/pregnancy-health-1/danger-signs-during-the-course-of-a-pregnancy?lgn=en",
   "AIM_UMWS": "https://saferbirth.org/wp-content/uploads/UrgentMaternalWarningSigns_expanded.pdf"
  }
 },
 "global": {
  "yes_words": [
   "haan",
   "haa",
   "ha",
   "han",
   "hanji",
   "ji",
   "ji haan",
   "hau",
   "haan ho",
   "ha ba",
   "hai",
   "bilkul",
   "sahi",
   "sahi hai",
   "yes",
   "हाँ",
   "हां",
   "हा",
   "जी",
   "जी हाँ",
   "हौ",
   "हाँ हो",
   "बिलकुल",
   "सही",
   "सही है"
  ],
  "no_words": [
   "nahi",
   "nahin",
   "na",
   "naa",
   "nai",
   "nahi hai",
   "naikhe",
   "naikhi",
   "na ba",
   "nai ba",
   "nai achhi",
   "bilkul nahi",
   "no",
   "नहीं",
   "नही",
   "ना",
   "नै",
   "नइखे",
   "नइखी",
   "ना बा",
   "नै अछि",
   "बिलकुल नहीं"
  ],
  "unsure_words": [
   "pata nahi",
   "nahi pata",
   "maloom nahi",
   "na maloom",
   "shayad",
   "lagta hai",
   "ho sakta hai",
   "kah nahi sakti",
   "ka pata",
   "hamra na pata",
   "nai bujhait achhi",
   "samajh nahi aaya",
   "पता नहीं",
   "नहीं पता",
   "मालूम नहीं",
   "शायद",
   "लगता है",
   "हो सकता है",
   "का पता",
   "हमरा ना पता",
   "नै बुझाइत अछि"
  ],
  "ambiguous_answers": {
   "theek hai": "YES when answering a read-back ('Sahi hai?'); UNCLEAR when answering a symptom question. Never counts as NO.",
   "ठीक है": "same as 'theek hai'"
  },
  "unsure_check_order": "Check unsure_words BEFORE no_words, because 'pata nahi' contains 'nahi'.",
  "negators": [
   "nahi",
   "nahin",
   "na",
   "naa",
   "nai",
   "mat",
   "naikhe",
   "naikhi",
   "no",
   "not",
   "koi nahi",
   "bilkul nahi",
   "नहीं",
   "नही",
   "ना",
   "नै",
   "मत",
   "नइखे",
   "नइखी"
  ],
  "negation_window": "Negator in the same clause, within 3 tokens after the keyword (Hindi SOV puts it before the verb), or 'koi'/'bilkul' before the keyword.",
  "global_negation_exceptions": [
   "ruk nahi raha",
   "ruk nahi rahi",
   "ruk na raha",
   "rukta nahi",
   "band nahi ho raha",
   "band nahi hua",
   "thamta nahi",
   "kam nahi ho raha",
   "sahan nahi ho raha",
   "bardasht nahi",
   "theek nahi",
   "thik na",
   "रुक नहीं रहा",
   "रुक नहीं रही",
   "रुकता नहीं",
   "बंद नहीं हो रहा",
   "बंद नहीं हुआ",
   "कम नहीं हो रहा",
   "सहन नहीं हो रहा",
   "बर्दाश्त नहीं",
   "ठीक नहीं"
  ],
  "past_markers": [
   "tha",
   "thi",
   "hua tha",
   "aaya tha",
   "aayi thi",
   "pada tha",
   "kal",
   "parson",
   "pehle",
   "raat ko",
   "था",
   "थी",
   "हुआ था",
   "आया था",
   "पड़ा था",
   "कल",
   "परसों",
   "पहले"
  ],
  "past_rule": "A past episode in THIS pregnancy of bleeding, fits or leaking that has not yet been checked by a doctor stays RED. Any other past sign is YELLOW minimum. Past never yields GREEN.",
  "intensifiers": [
   "bahut",
   "jyada",
   "zyada",
   "tez",
   "bhayankar",
   "lagatar",
   "bahut jor",
   "khoob",
   "ekdum",
   "बहुत",
   "ज्यादा",
   "तेज",
   "भयंकर",
   "लगातार",
   "जोर",
   "खूब",
   "एकदम"
  ],
  "postpartum_phase_phrases": [
   "delivery ho gayi",
   "delivery ke baad",
   "bachcha ho gaya",
   "baccha hua",
   "jachchgi ke baad",
   "jaapa",
   "sauri",
   "operation se bachcha",
   "dilevari ho gail",
   "डिलीवरी हो गई",
   "डिलीवरी के बाद",
   "बच्चा हो गया",
   "जच्चगी के बाद",
   "जापा",
   "सौरी",
   "ऑपरेशन से बच्चा"
  ]
 },
 "signs": [
  {
   "sign_id": "A1_bleeding",
   "phase": "antenatal",
   "level": "RED",
   "label": {
    "hi": "खून आना",
    "roman": "khoon aana",
    "en": "Bleeding from the vagina"
   },
   "source": "MCP p5 'Bleeding during pregnancy'; WHO PCPNC 'vaginal bleeding'",
   "keywords": [
    "khoon",
    "khun",
    "lahu",
    "lahoo",
    "rakt",
    "blood",
    "bleeding",
    "spotting",
    "खून",
    "खुन",
    "लहू",
    "रक्त",
    "ब्लड",
    "ब्लीडिंग",
    "स्पॉटिंग"
   ],
   "phrases": [
    "khoon aa raha hai",
    "neeche se khoon aa raha",
    "khoon jaa raha hai",
    "paani ke saath khoon",
    "lal paani aa raha",
    "mahina jaisa ho raha",
    "period jaisa aa gaya",
    "mc aa gayi",
    "kapde mein daag lag gaya",
    "kapda lal ho gaya",
    "khoon ke thakke gir rahe",
    "lothda gira",
    "khoon dikha",
    "pad bhar gaya",
    "bleeding ho rahi hai",
    "blood aa raha hai",
    "thoda spotting hai",
    "bhoora daag aaya",
    "khoon girat ba",
    "khoon jaat ba",
    "khoon gir rahlo hai",
    "khoon jaa rahal hau",
    "khoon khasait achhi",
    "khoon aabi rahal achhi",
    "खून आ रहा है",
    "नीचे से खून आ रहा",
    "खून जा रहा है",
    "पानी के साथ खून",
    "लाल पानी आ रहा",
    "महीना जैसा हो रहा",
    "पीरियड जैसा आ गया",
    "एमसी आ गई",
    "कपड़े में दाग लग गया",
    "कपड़ा लाल हो गया",
    "खून के थक्के गिर रहे",
    "लोथड़ा गिरा",
    "खून दिखा",
    "पैड भर गया",
    "खून गिरत बा",
    "खून जात बा",
    "खून गिर रहलो है",
    "खून जा रहल हौ",
    "खून खसैत अछि",
    "खून आबि रहल अछि"
   ],
   "asr_variants": [
    "कून",
    "ख़ून",
    "खूं",
    "कुन",
    "ब्लडिंग",
    "ब्लीडिंग्स",
    "लहु",
    "रक्ता",
    "khoon",
    "kun",
    "blad",
    "bleding"
   ],
   "negations": [
    "khoon nahi aa raha",
    "khoon nahi",
    "koi khoon nahi",
    "khoon nahi ja raha",
    "khoon nahi dikha",
    "bleeding nahi",
    "no bleeding",
    "khoon na girat ba",
    "khoon naikhe",
    "khoon nai aabi rahal achhi",
    "खून नहीं आ रहा",
    "खून नहीं",
    "कोई खून नहीं",
    "खून नहीं जा रहा",
    "खून नहीं दिखा",
    "ब्लीडिंग नहीं",
    "खून ना गिरत बा",
    "खून नइखे",
    "खून नै आबि रहल अछि"
   ],
   "negation_exceptions": [
    "khoon ruk nahi raha",
    "khoon band nahi ho raha",
    "khoon band nahi hua",
    "खून रुक नहीं रहा",
    "खून बंद नहीं हो रहा",
    "खून बंद नहीं हुआ"
   ],
   "context_exclusions": [
    "khoon ki kami",
    "khoon kam hai",
    "khoon ki jaanch",
    "khoon ki janch",
    "khoon chadhaya",
    "khoon chadhana",
    "blood test",
    "blood group",
    "ulti mein khoon",
    "खून की कमी",
    "खून कम है",
    "खून की जांच",
    "खून चढ़ाया",
    "ब्लड टेस्ट",
    "ब्लड ग्रुप",
    "उल्टी में खून"
   ]
  },
  {
   "sign_id": "A2_headache",
   "phase": "antenatal",
   "level": "YELLOW",
   "label": {
    "hi": "सिर दर्द",
    "roman": "sir dard",
    "en": "Headache"
   },
   "source": "MCP p5 'Headache, blurring of vision, fits and swelling all over the body'; WHO PCPNC 'severe headache with blurred vision'; AIM 'headache that won't go away'",
   "keywords": [
    "sirdard",
    "sardard",
    "headache",
    "maatha",
    "matha",
    "maath",
    "kapaar",
    "kapar",
    "kanpatti",
    "सिरदर्द",
    "सरदर्द",
    "माथा",
    "माथ",
    "कपार",
    "कनपटी",
    "हेडेक"
   ],
   "phrases": [
    "sir mein bahut dard",
    "sir phat raha hai",
    "sar dard ho raha",
    "sir bhaari hai",
    "sir mein hathoda",
    "dawai se bhi sir dard nahi ja raha",
    "kanpatti mein dard",
    "maatha dukh raha",
    "headache hai",
    "bahut headache ho raha",
    "maatha dukhaat ba",
    "kapaar phaatat ba",
    "kapaar pirat ba",
    "matha pira rahlo hai",
    "kapaar dukh rahlo hai",
    "maath dukhait achhi",
    "kapaar dukhait achhi",
    "kapaar mein tees",
    "सिर में बहुत दर्द",
    "सिर फट रहा है",
    "सर दर्द हो रहा",
    "सिर भारी है",
    "दवाई से भी सिर दर्द नहीं जा रहा",
    "कनपटी में दर्द",
    "माथा दुख रहा",
    "माथा दुखात बा",
    "कपार फाटत बा",
    "माथा पिरा रहलो है",
    "माथ दुखैत अछि",
    "कपार दुखैत अछि",
    "कपार में टीस"
   ],
   "asr_variants": [
    "सर दर्द",
    "सिर दर्ज",
    "सिरदार",
    "हेड एक",
    "हेडएक",
    "head ache",
    "कपाड़",
    "माथा दुखात",
    "sar dard"
   ],
   "negations": [
    "sir dard nahi",
    "sir mein dard nahi hai",
    "headache nahi",
    "sir theek hai",
    "maatha na dukhaat ba",
    "kapaar nai dukhait achhi",
    "सिर दर्द नहीं",
    "सिर में दर्द नहीं है",
    "सिर ठीक है",
    "माथा ना दुखात बा",
    "कपार नै दुखैत अछि"
   ],
   "negation_exceptions": [
    "dard ja nahi raha",
    "dard nahi ja raha",
    "dawai se nahi ja raha",
    "दर्द जा नहीं रहा",
    "दर्द नहीं जा रहा",
    "दवाई से नहीं जा रहा"
   ],
   "context_exclusions": []
  },
  {
   "sign_id": "A3_blurred_vision",
   "phase": "antenatal",
   "level": "RED",
   "label": {
    "hi": "धुंधला दिखना",
    "roman": "dhundhla dikhna",
    "en": "Blurred vision"
   },
   "source": "MCP p5 'blurring of vision'; WHO PCPNC",
   "keywords": [
    "dhundhla",
    "dhundla",
    "dhundhli",
    "dhundh",
    "blur",
    "blurry",
    "chamak",
    "chingari",
    "धुंधला",
    "धुंधली",
    "धुंध",
    "ब्लर",
    "चमक",
    "चिंगारी"
   ],
   "phrases": [
    "aankhon ke aage dhundhla",
    "saaf nahi dikh raha",
    "aankh ke aage andhera chha raha",
    "aankh ke saamne taare naach rahe",
    "chingari dikh rahi",
    "do do dikh raha",
    "aankh chondhiya rahi",
    "roshni chubh rahi",
    "aankh mein jaala",
    "vision blur hai",
    "blurry dikh raha",
    "dhundh lagat ba",
    "saaf na deekhat ba",
    "saaf na lauke",
    "saaf na dekhai de rahlo hai",
    "aankh ke aage dhundh hau",
    "aankhi sa saaf nai dekhai achhi",
    "आंखों के आगे धुंधला",
    "साफ नहीं दिख रहा",
    "आंख के आगे अंधेरा छा रहा",
    "आंख के सामने तारे नाच रहे",
    "चिंगारी दिख रही",
    "दो दो दिख रहा",
    "आंख चौंधिया रही",
    "धुंध लागत बा",
    "साफ ना लउके",
    "साफ ना देखाई दे रहलो है",
    "आँखि सँ साफ नै देखाइ अछि",
    "विजन ब्लर"
   ],
   "asr_variants": [
    "धुंधल",
    "दुंदला",
    "धुंदला",
    "धूंधला",
    "धुन्धला",
    "विज़न ब्लर",
    "ब्लड"
   ],
   "negations": [
    "saaf dikh raha hai",
    "aankh theek hai",
    "dhundhla nahi",
    "blur nahi",
    "andhera nahi",
    "साफ दिख रहा है",
    "आंख ठीक है",
    "धुंधला नहीं",
    "अंधेरा नहीं"
   ],
   "negation_exceptions": [
    "saaf nahi dikh raha",
    "saaf nahi dikhta",
    "saaf na deekhat",
    "saaf na lauke",
    "nai dekhai",
    "साफ नहीं दिख रहा",
    "साफ नहीं दिखता",
    "साफ ना लउके",
    "नै देखाइ"
   ],
   "context_exclusions": []
  },
  {
   "sign_id": "A4_fits",
   "phase": "antenatal",
   "level": "RED",
   "label": {
    "hi": "दौरा / झटके / बेहोशी",
    "roman": "daura / jhatke / behoshi",
    "en": "Fits or loss of consciousness"
   },
   "source": "MCP p5 'fits'; CHO manual description of fits; WHO PNC counselling 'fits'",
   "keywords": [
    "mirgi",
    "jhatke",
    "fits",
    "behosh",
    "behoshi",
    "convulsion",
    "akad",
    "मिर्गी",
    "झटके",
    "बेहोश",
    "बेहोशी",
    "अकड़",
    "फिट्स"
   ],
   "phrases": [
    "daura pad gaya",
    "mirgi aa gayi",
    "haath pair ainth gaye",
    "jhatke aa rahe",
    "daant baith gaya",
    "muh se jhaag",
    "aankh ulat gayi",
    "behosh ho gayi",
    "hosh nahi hai",
    "kaanpne lagi aur gir gayi",
    "bhoot pret lag gaya",
    "upri chakkar",
    "akad gayi",
    "fit aa gaya",
    "fits pade",
    "daura padal ba",
    "daant laag gail",
    "bhakk se gir gail",
    "daura pad gelo",
    "behosh ho gelo",
    "daura pail",
    "behosh bhay geli",
    "दौरा पड़ गया",
    "मिर्गी आ गई",
    "हाथ पैर ऐंठ गए",
    "झटके आ रहे",
    "दांत बैठ गया",
    "मुंह से झाग",
    "आंख उलट गई",
    "बेहोश हो गई",
    "होश नहीं है",
    "कांपने लगी और गिर गई",
    "भूत प्रेत लग गया",
    "ऊपरी चक्कर",
    "अकड़ गई",
    "दौरा पड़ल बा",
    "दांत लाग गइल",
    "दौरा पड़ गेलो",
    "बेहोश हो गेलो"
   ],
   "asr_variants": [
    "दोरा पड़",
    "दौरा पढ़ गया",
    "जटके",
    "झटका",
    "मिरगी",
    "बेहोस",
    "behos",
    "fit aa"
   ],
   "negations": [
    "daura nahi pada",
    "kabhi daura nahi",
    "behosh nahi hui",
    "jhatke nahi",
    "दौरा नहीं पड़ा",
    "कभी दौरा नहीं",
    "बेहोश नहीं हुई",
    "झटके नहीं"
   ],
   "negation_exceptions": [
    "hosh nahi",
    "hosh nahi hai",
    "होश नहीं",
    "होश नहीं है"
   ],
   "context_exclusions": [
    "asha didi ka daura",
    "doctor ka daura",
    "daura kab hoga",
    "main fit hoon",
    "bilkul fit",
    "fit hai",
    "fit hoon",
    "dard ke jhatke",
    "आशा दीदी का दौरा",
    "डॉक्टर का दौरा",
    "दौरा कब होगा",
    "मैं फिट हूं",
    "बिलकुल फिट",
    "फिट हूं",
    "दर्द के झटके"
   ]
  },
  {
   "sign_id": "A5_fever",
   "phase": "antenatal",
   "level": "YELLOW",
   "label": {
    "hi": "बुखार",
    "roman": "bukhar",
    "en": "Fever"
   },
   "source": "MCP p5 'High fever during pregnancy or within one month of delivery'; WHO PCPNC 'fever: go as soon as possible'",
   "keywords": [
    "bukhar",
    "bukhaar",
    "bokhar",
    "taap",
    "jwar",
    "fever",
    "temperature",
    "बुखार",
    "ताप",
    "ज्वर",
    "फीवर",
    "टेम्परेचर"
   ],
   "phrases": [
    "bukhar hai",
    "tez bukhar",
    "badan tap raha",
    "deh garam hai",
    "kaanp ke bukhar",
    "thand lag ke bukhar",
    "fever aa gaya",
    "high fever hai",
    "body garam hai",
    "temperature hai",
    "bukhar ba",
    "bukhaar lagal ba",
    "deh tapat ba",
    "jaada deke bukhar",
    "bukhar lag rahlo hai",
    "deh garam hau",
    "deh garam achhi",
    "jwar bhel achhi",
    "बुखार है",
    "तेज बुखार",
    "बदन तप रहा",
    "देह गरम है",
    "कांप के बुखार",
    "ठंड लग के बुखार",
    "बुखार बा",
    "बुखार लागल बा",
    "देह तपत बा",
    "जाड़ा देके बुखार",
    "बुखार लग रहलो है",
    "देह गरम अछि"
   ],
   "asr_variants": [
    "बुख़ार",
    "भुखार",
    "बुकार",
    "बोखार",
    "बुखारी",
    "फिवर",
    "bhukhar"
   ],
   "negations": [
    "bukhar nahi",
    "fever nahi",
    "bukhar na ba",
    "deh garam nahi",
    "बुखार नहीं",
    "फीवर नहीं",
    "बुखार ना बा",
    "देह गरम नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "A6_abdominal_pain",
   "phase": "antenatal",
   "level": "YELLOW",
   "label": {
    "hi": "पेट में तेज़ दर्द",
    "roman": "pet mein tez dard",
    "en": "Severe belly pain"
   },
   "source": "Vikaspedia/MoHFW list 'severe abdominal pain'; WHO PCPNC 'abdominal pain'; CHO manual",
   "keywords": [
    "marod",
    "peeda",
    "pira",
    "stomach pain",
    "cramp",
    "मरोड़",
    "पीड़ा",
    "पीरा"
   ],
   "phrases": [
    "pet mein bahut dard",
    "pet phat raha",
    "pet mein marod",
    "neeche pet mein dard",
    "pet ke upar chhaati ke neeche dard",
    "pet patthar jaisa",
    "pet sakht ho gaya",
    "dard sahan nahi ho raha",
    "stomach pain",
    "pet mein cramp",
    "bahut tez pain",
    "lower stomach pain",
    "pet dukhat ba",
    "pet pirait ba",
    "pet mein bahut pira ba",
    "pet me pira ho rahlo hai",
    "pet dukh rahlo hai",
    "pet me dard bhay rahal achhi",
    "pet dukhait achhi",
    "पेट में बहुत दर्द",
    "पेट फट रहा",
    "पेट में मरोड़",
    "नीचे पेट में दर्द",
    "पेट के ऊपर छाती के नीचे दर्द",
    "पेट पत्थर जैसा",
    "पेट सख्त हो गया",
    "दर्द सहन नहीं हो रहा",
    "पेट दुखात बा",
    "पेट पिरात बा",
    "पेट में पीरा हो रहलो है",
    "पेट में दर्द भ रहल अछि"
   ],
   "asr_variants": [
    "पेठ",
    "पैट",
    "पेट दर्द",
    "पेटदर्द",
    "पेट में दर",
    "pate",
    "मरोड"
   ],
   "negations": [
    "pet mein dard nahi",
    "pain nahi",
    "pet theek hai",
    "pet na dukhat ba",
    "पेट में दर्द नहीं",
    "पेट ठीक है",
    "पेट ना दुखात बा"
   ],
   "negation_exceptions": [
    "dard ja nahi raha",
    "dard nahi ja raha",
    "sahan nahi ho raha",
    "दर्द जा नहीं रहा",
    "दर्द नहीं जा रहा",
    "सहन नहीं हो रहा"
   ],
   "context_exclusions": []
  },
  {
   "sign_id": "A7_leaking",
   "phase": "antenatal",
   "level": "RED",
   "label": {
    "hi": "पानी गिरना / थैली फटना",
    "roman": "paani girna / thaili phatna",
    "en": "Leaking water (waters broken)"
   },
   "source": "MCP p5 'Bursting of water bag without labour pains / Preterm labour pains (<37 weeks)'; CHO manual 'leaking or bleeding per vagina'",
   "keywords": [
    "leak",
    "leaking",
    "thaili",
    "jhilli",
    "water break",
    "थैली",
    "झिल्ली",
    "लीक",
    "लीकिंग"
   ],
   "phrases": [
    "neeche se paani aa raha",
    "paani gir raha",
    "paani ki thaili phat gayi",
    "jhilli phat gayi",
    "achanak paani nikla",
    "kapde geele ho gaye",
    "lagatar paani ris raha",
    "bina dard ke paani",
    "peshab jaisa paani apne aap",
    "water break ho gaya",
    "water bag phat gaya",
    "leaking ho raha",
    "paani girat ba",
    "paani jaat ba",
    "thaili phat gail",
    "paani gir rahlo hai",
    "thaili phat gelo",
    "paani khasait achhi",
    "thaili phatil",
    "नीचे से पानी आ रहा",
    "पानी गिर रहा",
    "पानी की थैली फट गई",
    "झिल्ली फट गई",
    "अचानक पानी निकला",
    "कपड़े गीले हो गए",
    "लगातार पानी रिस रहा",
    "बिना दर्द के पानी",
    "पेशाब जैसा पानी अपने आप",
    "पानी गिरत बा",
    "पानी जात बा",
    "थैली फट गइल",
    "पानी गिर रहलो है",
    "पानी खसैत अछि"
   ],
   "asr_variants": [
    "पाणी",
    "पनी",
    "थेली",
    "झिली",
    "वाटर ब्रेक",
    "water brake",
    "लिक"
   ],
   "negations": [
    "paani nahi gira",
    "paani nahi aa raha",
    "thaili nahi phati",
    "leaking nahi",
    "पानी नहीं गिरा",
    "पानी नहीं आ रहा",
    "थैली नहीं फटी"
   ],
   "negation_exceptions": [],
   "context_exclusions": [
    "pair mein paani",
    "pairon mein paani",
    "gor mein paani",
    "paani bhar gaya",
    "safed paani",
    "paani peena",
    "paani pi",
    "paani nahi tik",
    "muh mein paani",
    "aankh se paani",
    "पैर में पानी",
    "पैरों में पानी",
    "गोड़ में पानी",
    "पानी भर गया",
    "सफेद पानी",
    "पानी पीना",
    "पानी पी",
    "पानी नहीं टिक",
    "मुंह में पानी",
    "आंख से पानी"
   ]
  },
  {
   "sign_id": "A8_fetal_movement",
   "phase": "antenatal",
   "level": "RED",
   "label": {
    "hi": "बच्चा कम हिलना / न हिलना",
    "roman": "bachcha kam hilna / na hilna",
    "en": "Baby moving less or not at all"
   },
   "source": "MCP p5 'Reduced fetal movement'; CHO manual 'decreased or absent foetal movements'",
   "keywords": [
    "halchal",
    "movement",
    "kick",
    "laat",
    "phadak",
    "hil",
    "hilna",
    "dol",
    "हलचल",
    "मूवमेंट",
    "किक",
    "लात",
    "फड़क",
    "हिल",
    "डोल"
   ],
   "phrases": [
    "bachcha nahi hil raha",
    "bachcha kam hil raha",
    "pet mein halchal band",
    "halchal kam ho gayi",
    "subah se bachcha nahi hila",
    "bachcha laat nahi maar raha",
    "bachcha shaant ho gaya",
    "bachcha chup hai",
    "pet mein kuch mehsoos nahi ho raha",
    "bachcha pehle jaisa nahi hil raha",
    "pet thanda lag raha",
    "baby movement nahi hai",
    "baby move nahi kar raha",
    "kick nahi kar raha",
    "movement kam hai",
    "bachcha na hilat ba",
    "bachwa na hilat ba",
    "lalna na dolat ba",
    "bauaa na hil rahlo hai",
    "bachcha na hil rahlo hai",
    "bachcha nai dolait achhi",
    "bauaa nai hilait achhi",
    "बच्चा नहीं हिल रहा",
    "बच्चा कम हिल रहा",
    "पेट में हलचल बंद",
    "हलचल कम हो गई",
    "सुबह से बच्चा नहीं हिला",
    "बच्चा लात नहीं मार रहा",
    "बच्चा शांत हो गया",
    "पेट में कुछ महसूस नहीं हो रहा",
    "बच्चा पहले जैसा नहीं हिल रहा",
    "बच्चा ना हिलत बा",
    "बचवा ना हिलत बा",
    "बउआ ना हिल रहलो है",
    "बच्चा नै डोलैत अछि"
   ],
   "asr_variants": [
    "बच्चा हल नहीं रहा",
    "बच्चा हील नहीं रहा",
    "बच्चा हिला नहीं",
    "हलचल बन",
    "हल चल",
    "बेबी मूव",
    "baby moon",
    "bachcha heal nahi"
   ],
   "negations": [
    "bachcha hil raha hai",
    "bachcha theek se hil raha",
    "laat maar raha hai",
    "movement theek hai",
    "khoob hil raha",
    "bachcha hilat ba",
    "bauaa hil rahlo hai",
    "बच्चा हिल रहा है",
    "बच्चा ठीक से हिल रहा",
    "लात मार रहा है",
    "खूब हिल रहा",
    "बच्चा हिलत बा"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "A9_swelling",
   "phase": "antenatal",
   "level": "YELLOW",
   "label": {
    "hi": "चेहरे/हाथों में सूजन",
    "roman": "chehre/haathon mein sujan",
    "en": "Swelling of face and hands"
   },
   "source": "MCP p5 'swelling all over the body'; WHO PCPNC 'swelling of fingers, face, legs: go as soon as possible'",
   "keywords": [
    "sujan",
    "soojan",
    "sooja",
    "sooj",
    "phula",
    "phulal",
    "swelling",
    "सूजन",
    "सुजन",
    "सूजा",
    "सूज",
    "फूला",
    "फुलल",
    "स्वेलिंग"
   ],
   "phrases": [
    "chehra sooj gaya",
    "haath pair mein sujan",
    "muh phool gaya",
    "aankh ke neeche sujan",
    "angoothi tight ho gayi",
    "poore badan mein sujan",
    "pair mein paani bhar gaya",
    "dabane se gaddha pad jata",
    "face swelling",
    "haath sooje hain",
    "body phool gayi",
    "phulal ba",
    "muh phulal ba",
    "gor phulal ba",
    "chehra phul gelo",
    "gor phul gelo",
    "muh phulal achhi",
    "hath phulal achhi",
    "चेहरा सूज गया",
    "हाथ पैर में सूजन",
    "मुंह फूल गया",
    "आंख के नीचे सूजन",
    "अंगूठी टाइट हो गई",
    "पूरे बदन में सूजन",
    "पैर में पानी भर गया",
    "दबाने से गड्ढा पड़ जाता",
    "फुलल बा",
    "मुंह फुलल बा",
    "गोड़ फुलल बा",
    "चेहरा फूल गेलो",
    "मुँह फूलल अछि"
   ],
   "asr_variants": [
    "सुजान",
    "सजन",
    "सूजन है",
    "सूचन",
    "फूल गया",
    "फुल गया",
    "sujaan"
   ],
   "negations": [
    "sujan nahi",
    "soojan nahi hai",
    "phulal na ba",
    "chehra theek hai",
    "सूजन नहीं",
    "फुलल ना बा",
    "चेहरा ठीक है"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "A10_breathlessness",
   "phase": "antenatal",
   "level": "YELLOW",
   "label": {
    "hi": "सांस फूलना",
    "roman": "saans phoolna",
    "en": "Breathlessness"
   },
   "source": "MCP p5 'Severe Anemia with or without breathlessness'; WHO PNC counselling 'fast or difficult breathing'",
   "keywords": [
    "haanfi",
    "breathing",
    "breathless",
    "hamfi",
    "हांफी",
    "हाँफी",
    "ब्रीदिंग"
   ],
   "phrases": [
    "saans phool rahi",
    "saans nahi aa rahi",
    "saans chadh rahi",
    "dam ghut raha",
    "dam phool raha",
    "haanfi chhoot rahi",
    "chhaati mein jakdan",
    "seena bhaari",
    "saans lene mein dikkat",
    "lete lete saans nahi aati",
    "chhaati mein dard",
    "hoth neele",
    "breathing problem",
    "saans phulat ba",
    "dam phulat ba",
    "saans phul rahlo hai",
    "dam ghut rahlo hai",
    "saans phulait achhi",
    "सांस फूल रही",
    "सांस नहीं आ रही",
    "सांस चढ़ रही",
    "दम घुट रहा",
    "हांफी छूट रही",
    "छाती में जकड़न",
    "सीना भारी",
    "सांस लेने में दिक्कत",
    "लेटे लेटे सांस नहीं आती",
    "छाती में दर्द",
    "होंठ नीले",
    "सांस फुलत बा",
    "सांस फूल रहलो है",
    "साँस फुलैत अछि"
   ],
   "asr_variants": [
    "सास फूल रही",
    "सास चढ़ रही",
    "साँस",
    "सान्स",
    "शांस",
    "दम गुट",
    "sas phool"
   ],
   "negations": [
    "saans theek hai",
    "saans nahi phool rahi",
    "saans ki dikkat nahi",
    "सांस ठीक है",
    "सांस नहीं फूल रही",
    "सांस की दिक्कत नहीं"
   ],
   "negation_exceptions": [
    "saans nahi aa rahi",
    "saans nahi aati",
    "saans na aawat",
    "सांस नहीं आ रही",
    "सांस नहीं आती"
   ],
   "context_exclusions": [
    "saas nahi maan rahi",
    "saas ne mana kiya",
    "saas bol rahi",
    "सास नहीं मान रही",
    "सास ने मना किया",
    "सास बोल रही"
   ]
  },
  {
   "sign_id": "A11_vomiting",
   "phase": "antenatal",
   "level": "YELLOW",
   "label": {
    "hi": "बहुत उल्टी",
    "roman": "bahut ulti",
    "en": "Severe vomiting"
   },
   "source": "Vikaspedia/MoHFW 'excessive nausea and vomiting'",
   "keywords": [
    "ulti",
    "ultiyan",
    "vomit",
    "vomiting",
    "qai",
    "ukaai",
    "bomit",
    "उल्टी",
    "उलटी",
    "कै",
    "उकाई",
    "बोमिट",
    "वोमिटिंग"
   ],
   "phrases": [
    "bahut ulti ho rahi",
    "kuch bhi khaati hoon nikal jaata",
    "paani bhi nahi tik raha",
    "jee machal raha",
    "khana nahi pach raha",
    "din bhar ulti",
    "peshab kam ho gaya",
    "ulti mein khoon",
    "vomiting ho rahi",
    "continuous vomiting",
    "ukaai hot ba",
    "ulti hot ba",
    "kuchho na pachat ba",
    "ulti ho rahlo hai",
    "ulti bhel hau",
    "bomit bhay rahal achhi",
    "ulti hoit achhi",
    "बहुत उल्टी हो रही",
    "कुछ भी खाती हूं निकल जाता",
    "पानी भी नहीं टिक रहा",
    "जी मचल रहा",
    "खाना नहीं पच रहा",
    "दिन भर उल्टी",
    "पेशाब कम हो गया",
    "उल्टी में खून",
    "उकाई होत बा",
    "उल्टी हो रहलो है",
    "बोमिट भ रहल अछि"
   ],
   "asr_variants": [
    "उल्टि",
    "उलटि",
    "अल्टी",
    "उल्टे",
    "वोमेटिंग",
    "vomitting"
   ],
   "negations": [
    "ulti nahi",
    "vomit nahi",
    "ulti band ho gayi",
    "उल्टी नहीं",
    "उल्टी बंद हो गई"
   ],
   "negation_exceptions": [
    "nahi tik raha",
    "nahi ruk raha",
    "nahi pach raha",
    "नहीं टिक रहा",
    "नहीं रुक रहा",
    "नहीं पच रहा"
   ],
   "context_exclusions": [
    "bachcha ulta",
    "ulta hai",
    "बच्चा उल्टा",
    "उल्टा है"
   ]
  },
  {
   "sign_id": "A12_pallor_weakness",
   "phase": "antenatal",
   "level": "YELLOW",
   "label": {
    "hi": "बहुत कमज़ोरी / चक्कर / पीलापन",
    "roman": "bahut kamzori / chakkar / peelapan",
    "en": "Severe weakness, dizziness, pallor"
   },
   "source": "MCP p5 'Severe Anemia with or without breathlessness'; PMSMA HRP 'Severe anaemia Hb < 7 g/dl'",
   "keywords": [
    "kamzori",
    "kamjori",
    "chakkar",
    "weakness",
    "thakan",
    "anemia",
    "anaemia",
    "hb",
    "कमजोरी",
    "कमज़ोरी",
    "चक्कर",
    "थकान",
    "एनीमिया",
    "एचबी"
   ],
   "phrases": [
    "bahut kamzori lag rahi",
    "chakkar aa raha",
    "khoon ki kami hai",
    "khoon kam hai",
    "chehra peela pad gaya",
    "haath pair mein jaan nahi",
    "uthte hi andhera",
    "behoshi jaisa lag raha",
    "sir ghoom raha",
    "weakness hai",
    "hb kam hai",
    "nakhoon safed",
    "kamjori lagat ba",
    "deh mein jaan na ba",
    "chakkar aawat ba",
    "kamjori lag rahlo hai",
    "chakkar aa rahlo hai",
    "kamjori lagait achhi",
    "maath ghumait achhi",
    "बहुत कमजोरी लग रही",
    "चक्कर आ रहा",
    "खून की कमी है",
    "खून कम है",
    "चेहरा पीला पड़ गया",
    "हाथ पैर में जान नहीं",
    "उठते ही अंधेरा",
    "बेहोशी जैसा लग रहा",
    "सिर घूम रहा",
    "एचबी कम है",
    "नाखून सफेद",
    "कमजोरी लागत बा",
    "देह में जान ना बा",
    "कमजोरी लग रहलो है",
    "कमजोरी लगैत अछि",
    "माथ घुमैत अछि"
   ],
   "asr_variants": [
    "कमजोर",
    "कमज़ोर",
    "चकर",
    "चक्कर आ",
    "थकावट",
    "एच बी",
    "kamjor"
   ],
   "negations": [
    "kamzori nahi",
    "chakkar nahi",
    "theek lag raha",
    "कमजोरी नहीं",
    "चक्कर नहीं",
    "ठीक लग रहा"
   ],
   "negation_exceptions": [
    "jaan nahi",
    "jaan na ba",
    "जान नहीं",
    "जान ना बा"
   ],
   "context_exclusions": []
  },
  {
   "sign_id": "A13_labour_pains",
   "phase": "antenatal",
   "level": "RED",
   "label": {
    "hi": "जचगी का दर्द",
    "roman": "jachgi ka dard",
    "en": "Labour pains"
   },
   "source": "MCP p5 'Labour pain before term / Labour pain for more than 12 hours'; MCP 'Ensure institutional delivery'",
   "keywords": [
    "labour",
    "labor",
    "jachchgi",
    "jachgi",
    "prasav",
    "contraction",
    "लेबर",
    "जच्चगी",
    "जचगी",
    "प्रसव"
   ],
   "phrases": [
    "dard aa rahe hain",
    "dard uth raha",
    "jachchgi ka dard",
    "lahar jaisa dard",
    "kamar se pet tak dard",
    "pet baar baar kas raha",
    "labour pain",
    "delivery ka dard",
    "beech beech mein dard",
    "dard ke jhatke",
    "neeche zor lag raha",
    "baara ghante se dard",
    "kal raat se dard aa rahe",
    "pira uthat ba",
    "dard uthat ba",
    "pet kasat ba",
    "dard uth rahlo hai",
    "pira uth rahlo hai",
    "prasav peeda",
    "dard uthait achhi",
    "दर्द आ रहे हैं",
    "दर्द उठ रहा",
    "जच्चगी का दर्द",
    "लहर जैसा दर्द",
    "कमर से पेट तक दर्द",
    "पेट बार बार कस रहा",
    "डिलीवरी का दर्द",
    "बीच बीच में दर्द",
    "दर्द के झटके",
    "नीचे जोर लग रहा",
    "पीरा उठत बा",
    "दर्द उठ रहलो है",
    "प्रसव पीड़ा",
    "दर्द उठैत अछि"
   ],
   "asr_variants": [
    "लेबर पेन",
    "लेवर पेन",
    "labor pen",
    "जचकी",
    "जच्चा"
   ],
   "negations": [
    "dard nahi aa rahe",
    "abhi dard nahi",
    "दर्द नहीं आ रहे",
    "अभी दर्द नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "A14_unwell_worry",
   "phase": "both",
   "level": "YELLOW",
   "label": {
    "hi": "कुछ ठीक नहीं लग रहा",
    "roman": "kuch theek nahi lag raha",
    "en": "Feeling something is wrong"
   },
   "source": "AIM Urgent Maternal Warning Signs ('feeling that something is not right'); WHO PCPNC 'feels ill: go as soon as possible'",
   "keywords": [
    "ghabrahat",
    "bechaini",
    "tabiyat",
    "ajeeb",
    "घबराहट",
    "बेचैनी",
    "तबीयत",
    "अजीब"
   ],
   "phrases": [
    "kuch theek nahi lag raha",
    "ghabrahat ho rahi",
    "ji ghabra raha",
    "dar lag raha",
    "ajeeb lag raha",
    "kuch gadbad hai",
    "tabiyat kharab hai",
    "tabiyat theek nahi",
    "samajh nahi aa raha kya ho raha",
    "feeling weird",
    "thik na lagat ba",
    "man ghabrat ba",
    "tabiyat kharab ba",
    "thik na lag rahlo hai",
    "jiu ghabra rahlo hai",
    "man ghabrait achhi",
    "neek nai lagait achhi",
    "कुछ ठीक नहीं लग रहा",
    "घबराहट हो रही",
    "जी घबरा रहा",
    "डर लग रहा",
    "अजीब लग रहा",
    "कुछ गड़बड़ है",
    "तबीयत खराब है",
    "तबीयत ठीक नहीं",
    "ठीक ना लागत बा",
    "मन घबरात बा",
    "ठीक ना लग रहलो है",
    "मन घबराइत अछि",
    "नीक नै लगैत अछि"
   ],
   "asr_variants": [
    "घबराहट",
    "गभराहट",
    "तबियत",
    "तबीअत"
   ],
   "negations": [
    "tabiyat theek hai",
    "sab theek hai",
    "koi dikkat nahi",
    "तबीयत ठीक है",
    "सब ठीक है",
    "कोई दिक्कत नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P1_pph_heavy_bleeding",
   "phase": "postpartum",
   "level": "RED",
   "label": {
    "hi": "डिलीवरी के बाद बहुत खून",
    "roman": "delivery ke baad bahut khoon",
    "en": "Heavy bleeding after delivery"
   },
   "source": "MCP p5 'Excessive bleeding during delivery or after delivery'; WHO PNC 'vaginal bleeding has increased'; ASHA Module 7 'heavy bleeding'",
   "keywords": [
    "khoon",
    "bleeding",
    "thakke",
    "खून",
    "ब्लीडिंग",
    "थक्के"
   ],
   "phrases": [
    "bahut khoon ja raha",
    "ghante mein kapda bhar jaata",
    "bade thakke gir rahe",
    "nimbu jitne thakke",
    "khoon badh gaya",
    "khoon dhaar jaisa",
    "delivery ke baad khoon band nahi hua",
    "sauri mein bahut khoon",
    "heavy bleeding",
    "pad baar baar badalna pad raha",
    "khoon girat ba roke na rukat",
    "dher khoon jaat ba",
    "bahut khoon gir rahlo hai",
    "bahut khoon khasait achhi",
    "बहुत खून जा रहा",
    "घंटे में कपड़ा भर जाता",
    "बड़े थक्के गिर रहे",
    "नींबू जितने थक्के",
    "खून बढ़ गया",
    "खून धार जैसा",
    "डिलीवरी के बाद खून बंद नहीं हुआ",
    "सौरी में बहुत खून",
    "ढेर खून जात बा",
    "बहुत खून गिर रहलो है",
    "बहुत खून खसैत अछि"
   ],
   "asr_variants": [
    "कून",
    "ख़ून",
    "थके",
    "थक्का",
    "हेवी ब्लीडिंग"
   ],
   "negations": [
    "khoon kam ho gaya",
    "khoon theek hai",
    "bas thoda sa",
    "खून कम हो गया",
    "बस थोड़ा सा"
   ],
   "negation_exceptions": [
    "khoon ruk nahi raha",
    "band nahi hua",
    "खून रुक नहीं रहा",
    "बंद नहीं हुआ"
   ],
   "context_exclusions": [
    "khoon ki kami",
    "khoon ki jaanch",
    "खून की कमी",
    "खून की जांच"
   ]
  },
  {
   "sign_id": "P2_foul_discharge",
   "phase": "postpartum",
   "level": "RED",
   "label": {
    "hi": "बदबूदार पानी",
    "roman": "badbudaar paani",
    "en": "Foul-smelling discharge"
   },
   "source": "ASHA Module 7 'Foul smelling discharge from the vagina' (refer immediately); MCP postnatal 'Lochia (Healthy/Foul Smelling)'",
   "keywords": [
    "badbu",
    "durgandh",
    "mawaad",
    "sadan",
    "smell",
    "बदबू",
    "दुर्गंध",
    "मवाद",
    "सड़न",
    "स्मेल"
   ],
   "phrases": [
    "badbu wala paani",
    "neeche se badbu",
    "peela badbudaar paani",
    "gandh aa rahi",
    "kharab gandh",
    "smell aa rahi",
    "neeche se mawaad",
    "mahak aawat ba",
    "badbu aawat ba",
    "badbu aa rahlo hai",
    "durgandh aabi rahal achhi",
    "बदबू वाला पानी",
    "नीचे से बदबू",
    "पीला बदबूदार पानी",
    "गंध आ रही",
    "खराब गंध",
    "महक आवत बा",
    "बदबू आवत बा",
    "बदबू आ रहलो है",
    "दुर्गंध आबि रहल अछि"
   ],
   "asr_variants": [
    "बदबु",
    "बदबो",
    "बदबूदार",
    "दुरगंध"
   ],
   "negations": [
    "badbu nahi",
    "smell nahi",
    "बदबू नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P3_postpartum_fever",
   "phase": "postpartum",
   "level": "RED",
   "label": {
    "hi": "डिलीवरी के बाद बुखार",
    "roman": "delivery ke baad bukhar",
    "en": "Fever after delivery"
   },
   "source": "MCP p5 'High fever ... within one month of delivery'; ASHA Module 7 'fever more than 100 F'",
   "keywords": [
    "bukhar",
    "taap",
    "jwar",
    "fever",
    "बुखार",
    "ताप",
    "ज्वर"
   ],
   "phrases": [
    "delivery ke baad bukhar",
    "sauri mein bukhar",
    "jaape mein bukhar",
    "operation ke baad bukhar",
    "bachcha hone ke baad bukhar",
    "bukhar lagal ba",
    "bukhar lag rahlo hai",
    "deh garam achhi",
    "kaanp ke bukhar",
    "tez bukhar",
    "डिलीवरी के बाद बुखार",
    "सौरी में बुखार",
    "जापे में बुखार",
    "ऑपरेशन के बाद बुखार"
   ],
   "asr_variants": [
    "बुख़ार",
    "भुखार",
    "बुकार"
   ],
   "negations": [
    "bukhar nahi",
    "बुखार नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P4_postpartum_fits",
   "phase": "postpartum",
   "level": "RED",
   "label": {
    "hi": "डिलीवरी के बाद दौरा",
    "roman": "delivery ke baad daura",
    "en": "Fits after delivery"
   },
   "source": "ASHA Module 7 'Is mother speaking abnormally or having fits?'; WHO PNC 'fits'",
   "keywords": [
    "mirgi",
    "jhatke",
    "behosh",
    "मिर्गी",
    "झटके",
    "बेहोश"
   ],
   "phrases": [
    "daura pad gaya",
    "behosh ho gayi",
    "ajeeb baatein kar rahi",
    "bahki bahki baat",
    "pehchaan nahi rahi",
    "haath pair ainth gaye",
    "daant baith gaya",
    "daura padal ba",
    "daura pad gelo",
    "दौरा पड़ गया",
    "बेहोश हो गई",
    "अजीब बातें कर रही",
    "बहकी बहकी बात",
    "पहचान नहीं रही"
   ],
   "asr_variants": [
    "दोरा पड़",
    "जटके",
    "बेहोस"
   ],
   "negations": [
    "daura nahi",
    "दौरा नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P5_postpartum_headache_vision",
   "phase": "postpartum",
   "level": "YELLOW",
   "label": {
    "hi": "डिलीवरी के बाद सिर दर्द / धुंधला",
    "roman": "delivery ke baad sir dard / dhundhla",
    "en": "Headache or blurred vision after delivery"
   },
   "source": "Vikaspedia/MoHFW after-birth list 'severe headache and blurring of vision'",
   "keywords": [
    "sirdard",
    "headache",
    "dhundhla",
    "blur",
    "kapaar",
    "सिरदर्द",
    "धुंधला",
    "कपार"
   ],
   "phrases": [
    "sir phat raha hai",
    "aankhon ke aage dhundhla",
    "maatha dukhaat ba",
    "dhundh lagat ba",
    "saaf nahi dikh raha",
    "kapaar dukhait achhi",
    "headache hai",
    "vision blur",
    "सिर फट रहा है",
    "आंखों के आगे धुंधला",
    "माथा दुखात बा",
    "साफ नहीं दिख रहा"
   ],
   "asr_variants": [
    "सर दर्द",
    "धुंधल"
   ],
   "negations": [
    "sir dard nahi",
    "सिर दर्द नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P6_postpartum_breathless_chestpain",
   "phase": "postpartum",
   "level": "RED",
   "label": {
    "hi": "डिलीवरी के बाद सांस फूलना / छाती दर्द",
    "roman": "saans phoolna / chhaati dard",
    "en": "Breathlessness or chest pain after delivery"
   },
   "source": "WHO PNC counselling 'fast or difficult breathing'; Vikaspedia after-birth 'difficulty in breathing'",
   "keywords": [
    "haanfi",
    "breathing",
    "हांफी"
   ],
   "phrases": [
    "saans phool rahi",
    "saans nahi aa rahi",
    "chhaati mein dard",
    "seena bhaari",
    "dam ghut raha",
    "saans phulat ba",
    "saans phul rahlo hai",
    "saans phulait achhi",
    "hoth neele",
    "सांस फूल रही",
    "सांस नहीं आ रही",
    "छाती में दर्द",
    "दम घुट रहा"
   ],
   "asr_variants": [
    "सास फूल रही",
    "साँस"
   ],
   "negations": [
    "saans theek hai",
    "सांस ठीक है"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P7_postpartum_abdominal_pain",
   "phase": "postpartum",
   "level": "YELLOW",
   "label": {
    "hi": "डिलीवरी के बाद पेट में तेज़ दर्द",
    "roman": "delivery ke baad pet mein tez dard",
    "en": "Severe belly pain after delivery"
   },
   "source": "Vikaspedia/MoHFW after-birth 'severe abdominal pain'",
   "keywords": [
    "marod",
    "pira",
    "मरोड़",
    "पीरा"
   ],
   "phrases": [
    "pet mein bahut dard",
    "pet phat raha",
    "pet dukhat ba",
    "pet me pira ho rahlo hai",
    "pet me dard bhay rahal achhi",
    "operation ki jagah bahut dard",
    "dard sahan nahi ho raha",
    "पेट में बहुत दर्द",
    "पेट दुखात बा",
    "दर्द सहन नहीं हो रहा"
   ],
   "asr_variants": [
    "पेठ",
    "पेट दर्द"
   ],
   "negations": [
    "pet mein dard nahi",
    "पेट में दर्द नहीं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P8_calf_pain_leg_swelling",
   "phase": "postpartum",
   "level": "YELLOW",
   "label": {
    "hi": "एक पैर में दर्द और सूजन",
    "roman": "ek pair mein dard aur sujan",
    "en": "Pain and swelling in one leg"
   },
   "source": "AIM Urgent Maternal Warning Signs 'swelling, redness or pain of leg'",
   "keywords": [
    "pindli",
    "calf",
    "पिंडली"
   ],
   "phrases": [
    "pindli mein dard",
    "ek pair sooj gaya",
    "pair laal aur garam",
    "taang mein dard",
    "jaangh mein sujan",
    "nas mein dard",
    "gor mein dard aur sujan",
    "ek gor phulal ba",
    "ek gor phul gelo",
    "ek gor phulal achhi",
    "calf pain",
    "पिंडली में दर्द",
    "एक पैर सूज गया",
    "पैर लाल और गरम",
    "गोड़ में दर्द और सूजन",
    "एक गोड़ फुलल बा"
   ],
   "asr_variants": [
    "पिंडलि",
    "पिडली"
   ],
   "negations": [
    "pair theek hai",
    "पैर ठीक है"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P9_breast_problem",
   "phase": "postpartum",
   "level": "YELLOW",
   "label": {
    "hi": "स्तन में दर्द / लाली / गांठ",
    "roman": "stan mein dard / laali / gaanth",
    "en": "Breast pain, redness or lump"
   },
   "source": "WHO PCPNC 'swollen, red or tender breasts or nipples: go as soon as you can'",
   "keywords": [
    "stan",
    "breast",
    "nipple",
    "स्तन",
    "ब्रेस्ट",
    "निप्पल"
   ],
   "phrases": [
    "doodh ki gaanth",
    "stan mein dard",
    "breast mein sujan",
    "nipple phat gaya",
    "chhaati sakht aur garam",
    "doodh pilane mein dard",
    "doodh nahi utar raha",
    "chhaati laal ho gayi",
    "dudh ke gaanth ba",
    "chhaati mein gaanth ho gelo",
    "दूध की गांठ",
    "स्तन में दर्द",
    "निप्पल फट गया",
    "छाती सख्त और गरम",
    "दूध पिलाने में दर्द",
    "छाती लाल हो गई"
   ],
   "asr_variants": [
    "स्तन",
    "ब्रेस्ट",
    "निपल"
   ],
   "negations": [
    "stan theek hai",
    "स्तन ठीक है"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P10_wound_infection",
   "phase": "postpartum",
   "level": "YELLOW",
   "label": {
    "hi": "टांके में मवाद / दर्द",
    "roman": "taanke mein mawaad / dard",
    "en": "Stitch or wound infection"
   },
   "source": "NHSRC CHO manual postpartum checks; WHO PCPNC",
   "keywords": [
    "taanka",
    "taanke",
    "stitch",
    "ghaav",
    "chira",
    "टांका",
    "टांके",
    "घाव",
    "चीरा"
   ],
   "phrases": [
    "taanke mein dard",
    "taanke se mawaad",
    "operation ki jagah laal",
    "taanka khul gaya",
    "ghaav se paani",
    "taanka pak gaya",
    "neeche ke taanke sooj gaye",
    "stitch mein pus",
    "chira wali jagah dard",
    "taanka pakal ba",
    "टांके में दर्द",
    "टांके से मवाद",
    "ऑपरेशन की जगह लाल",
    "टांका खुल गया",
    "घाव से पानी",
    "टांका पक गया"
   ],
   "asr_variants": [
    "टाके",
    "टाँके",
    "तांका"
   ],
   "negations": [
    "taanke theek hain",
    "टांके ठीक हैं"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P11_mood_selfharm",
   "phase": "postpartum",
   "level": "YELLOW",
   "label": {
    "hi": "मन बहुत उदास / खुद को नुकसान का ख्याल",
    "roman": "man bahut udaas / khud ko nuksaan ka khayal",
    "en": "Low mood or thoughts of self-harm"
   },
   "source": "SAGE review protocol (depression as postpartum danger sign); Tele-MANAS national helpline 14416",
   "keywords": [
    "udaas",
    "udasi",
    "depression",
    "tension",
    "उदास",
    "उदासी",
    "डिप्रेशन",
    "टेंशन"
   ],
   "phrases": [
    "man udaas rehta",
    "rona aata hai",
    "bachche se lagav nahi",
    "neend nahi aati",
    "kuch achha nahi lagta",
    "man na lagat ba",
    "chinta se pareshan",
    "man udaas rahlo hai",
    "मन उदास रहता",
    "रोना आता है",
    "बच्चे से लगाव नहीं",
    "नींद नहीं आती",
    "कुछ अच्छा नहीं लगता",
    "मन ना लागत बा"
   ],
   "asr_variants": [
    "उदासी",
    "टेन्शन"
   ],
   "negations": [
    "man theek hai",
    "मन ठीक है"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  },
  {
   "sign_id": "P12_incontinence",
   "phase": "postpartum",
   "level": "YELLOW",
   "label": {
    "hi": "पेशाब अपने आप निकलना",
    "roman": "peshab apne aap nikalna",
    "en": "Leaking urine or stool"
   },
   "source": "SAGE review protocol (urinary incontinence as postpartum danger sign)",
   "keywords": [
    "peshab",
    "pesaab",
    "urine",
    "पेशाब",
    "यूरिन"
   ],
   "phrases": [
    "peshab apne aap nikal jaata",
    "peshab rukta nahi",
    "hamesha geela rehta",
    "peshab tapakta",
    "kapde hamesha geele",
    "neeche se potty aati",
    "urine leak",
    "peshab na rukat ba",
    "peshab na ruk rahlo hai",
    "पेशाब अपने आप निकल जाता",
    "पेशाब रुकता नहीं",
    "हमेशा गीला रहता",
    "पेशाब टपकता",
    "पेशाब ना रुकत बा"
   ],
   "asr_variants": [
    "पिशाब",
    "पेसाब"
   ],
   "negations": [
    "peshab theek hai",
    "पेशाब ठीक है"
   ],
   "negation_exceptions": [],
   "context_exclusions": []
  }
 ],
 "combinations": [
  {
   "id": "C1_preeclampsia",
   "source": "MCP p5 single box 'Headache, blurring of vision, fits and swelling all over the body'; WHO PCPNC"
  },
  {
   "id": "C2_two_yellow",
   "source": "Design choice, pending clinician review"
  },
  {
   "id": "C3_fever_leaking",
   "source": "MCP p5; ASHA Module 7"
  },
  {
   "id": "C4_severe_anaemia",
   "source": "MCP p5 'Severe Anemia with or without breathlessness'"
  },
  {
   "id": "C5_leg_breath",
   "source": "AIM UMWS"
  },
  {
   "id": "C6_bleed_pain",
   "source": "MCP p5"
  }
 ],
 "screening": [
  {
   "id": "S1",
   "sign": "A1_bleeding",
   "hi": "क्या नीचे से खून आ रहा है?",
   "roman": "Kya neeche se khoon aa raha hai?",
   "en": "Any bleeding from below?"
  },
  {
   "id": "S2",
   "sign": "A4_fits",
   "hi": "क्या कोई दौरा या बेहोशी हुई?",
   "roman": "Kya koi daura ya behoshi hui?",
   "en": "Any fits or fainting?"
  },
  {
   "id": "S3",
   "sign": "A2_headache+A3",
   "hi": "क्या तेज़ सिर दर्द या धुंधला दिख रहा है?",
   "roman": "Kya tez sir dard ya dhundhla dikh raha hai?",
   "en": "Bad headache or blurred vision?"
  },
  {
   "id": "S4",
   "sign": "A7_leaking",
   "hi": "क्या नीचे से पानी गिरा है?",
   "roman": "Kya neeche se paani gira hai?",
   "en": "Any water leaking from below?"
  },
  {
   "id": "S5",
   "sign": "A8_fetal_movement",
   "hi": "क्या बच्चा रोज़ से कम हिल रहा है?",
   "roman": "Kya bachcha roz se kam hil raha hai?",
   "en": "Is the baby moving less than usual?",
   "only_if": "month >= 5 or unknown"
  },
  {
   "id": "S6",
   "sign": "A6_abdominal_pain",
   "hi": "क्या पेट में तेज़ दर्द है?",
   "roman": "Kya pet mein tez dard hai?",
   "en": "Severe belly pain?"
  },
  {
   "id": "S7",
   "sign": "A5_fever",
   "hi": "क्या तेज़ बुखार है?",
   "roman": "Kya tez bukhar hai?",
   "en": "High fever?"
  },
  {
   "id": "S8",
   "sign": "A10_breathlessness",
   "hi": "क्या सांस फूल रही है?",
   "roman": "Kya saans phool rahi hai?",
   "en": "Breathless?"
  }
 ],
 "tests": [
  {
   "id": "T01",
   "category": "clear_red",
   "utterance": "नीचे से खून आ रहा है",
   "confidence": 0.9,
   "expected_signs": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T02",
   "category": "clear_red",
   "utterance": "sir mein bahut dard hai aur aankhon ke aage dhundhla dikh raha hai",
   "confidence": 1,
   "expected_signs": [
    "A2_headache",
    "A3_blurred_vision"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED",
   "rule": "C1_preeclampsia"
  },
  {
   "id": "T03",
   "category": "clear_red",
   "utterance": "subah se bachcha nahi hila",
   "confidence": 1,
   "expected_signs": [
    "A8_fetal_movement"
   ],
   "script": {
    "readback": "haan",
    "A8_q1": "bilkul nahi",
    "A8_q2": 8
   },
   "expected_level": "RED"
  },
  {
   "id": "T04",
   "category": "clear_red_past",
   "utterance": "कल रात दौरा पड़ गया था, मुंह से झाग आया",
   "confidence": 0.85,
   "expected_signs": [
    "A4_fits"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED",
   "rule": "past_rule: fits in this pregnancy stay RED"
  },
  {
   "id": "T05",
   "category": "clear_red_ga",
   "utterance": "paani ki thaili phat gayi, abhi aathwa mahina hai",
   "confidence": 1,
   "expected_signs": [
    "A7_leaking"
   ],
   "script": {
    "readback": "haan",
    "A7_q1": "haan"
   },
   "expected_level": "RED",
   "rule": "G3_leaking_preterm"
  },
  {
   "id": "T06",
   "category": "clear_red",
   "utterance": "पेट पत्थर जैसा सख्त हो गया है और बहुत दर्द है",
   "confidence": 0.9,
   "expected_signs": [
    "A6_abdominal_pain"
   ],
   "script": {
    "readback": "haan",
    "A6_q1": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T07",
   "category": "clear_red",
   "utterance": "lete lete saans nahi aa rahi, chhaati mein dard hai",
   "confidence": 1,
   "expected_signs": [
    "A10_breathlessness"
   ],
   "script": {
    "readback": "haan",
    "A10_q1": "haan"
   },
   "expected_level": "RED",
   "rule": "negation_exception 'saans nahi aa rahi'"
  },
  {
   "id": "T08",
   "category": "dialect_magahi",
   "utterance": "खून गिर रहलो है दीदी",
   "confidence": 0.7,
   "expected_signs": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T09",
   "category": "dialect_bhojpuri",
   "utterance": "maatha dukhaat ba aa dhundh lagat ba",
   "confidence": 1,
   "expected_signs": [
    "A2_headache",
    "A3_blurred_vision"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED",
   "rule": "C1_preeclampsia"
  },
  {
   "id": "T10",
   "category": "dialect_magahi",
   "utterance": "bauaa na hil rahlo hai bihane se",
   "confidence": 1,
   "expected_signs": [
    "A8_fetal_movement"
   ],
   "script": {
    "readback": "haan",
    "A8_q1": "bilkul nahi",
    "A8_q2": "pata nahi"
   },
   "expected_level": "RED",
   "rule": "G2_fetal_movement_unknown"
  },
  {
   "id": "T11",
   "category": "dialect_bhojpuri",
   "utterance": "कपार फाटत बा, मुंह फुलल बा",
   "confidence": 0.75,
   "expected_signs": [
    "A2_headache",
    "A9_swelling"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED",
   "rule": "C1_preeclampsia"
  },
  {
   "id": "T12",
   "category": "dialect_maithili",
   "utterance": "bachcha nai dolait achhi",
   "confidence": 1,
   "expected_signs": [
    "A8_fetal_movement"
   ],
   "script": {
    "readback": "haan",
    "A8_q1": "kam",
    "A8_q2": 7
   },
   "expected_level": "RED"
  },
  {
   "id": "T13",
   "category": "hinglish",
   "utterance": "bleeding ho rahi hai thodi thodi",
   "confidence": 1,
   "expected_signs": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T14",
   "category": "hinglish",
   "utterance": "headache hai, vision blur ho raha hai",
   "confidence": 1,
   "expected_signs": [
    "A2_headache",
    "A3_blurred_vision"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T15",
   "category": "hinglish_ga",
   "utterance": "water break ho gaya lagta hai, 7th month hai",
   "confidence": 1,
   "expected_signs": [
    "A7_leaking"
   ],
   "script": {
    "readback": "haan",
    "A7_q1": "haan"
   },
   "expected_level": "RED",
   "rule": "'lagta hai' is NOT treated as unsure when a RED sign is named; G3"
  },
  {
   "id": "T16",
   "category": "code_switched",
   "utterance": "since morning lower stomach mein bahut pain hai aur thoda spotting bhi",
   "confidence": 1,
   "expected_signs": [
    "A6_abdominal_pain",
    "A1_bleeding"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED",
   "rule": "C6_bleed_pain"
  },
  {
   "id": "T17",
   "category": "yellow",
   "utterance": "kal se halka bukhar hai",
   "confidence": 1,
   "expected_signs": [
    "A5_fever"
   ],
   "script": {
    "readback": "haan",
    "A5_q1": "nahi",
    "A5_q2": "nahi",
    "A5_q3": "nahi"
   },
   "expected_level": "YELLOW"
  },
  {
   "id": "T18",
   "category": "yellow",
   "utterance": "शाम को पैरों में थोड़ी सूजन आ जाती है",
   "confidence": 0.9,
   "expected_signs": [
    "A9_swelling"
   ],
   "script": {
    "readback": "haan",
    "A9_q1": "sirf pair",
    "A9_q2": "nahi",
    "A9_q3": "nahi"
   },
   "expected_level": "YELLOW"
  },
  {
   "id": "T19",
   "category": "yellow",
   "utterance": "sir mein dard hai",
   "confidence": 1,
   "expected_signs": [
    "A2_headache"
   ],
   "script": {
    "readback": "haan",
    "A2_q1": "nahi",
    "A2_q2": "nahi",
    "A2_q3": "nahi"
   },
   "expected_level": "YELLOW"
  },
  {
   "id": "T20",
   "category": "yellow_collision",
   "utterance": "doctor ne bola khoon ki kami hai, chakkar aata hai",
   "confidence": 1,
   "expected_signs": [
    "A12_pallor_weakness"
   ],
   "must_not_fire": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "haan",
    "A12_q1": "nahi",
    "A12_q2": "nahi",
    "A12_q3": "haan"
   },
   "expected_level": "YELLOW"
  },
  {
   "id": "T21",
   "category": "code_switched",
   "utterance": "since yesterday continuous vomiting, paani bhi nahi tik raha",
   "confidence": 1,
   "expected_signs": [
    "A11_vomiting"
   ],
   "must_not_fire": [
    "A7_leaking"
   ],
   "script": {
    "readback": "haan",
    "A11_q1": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T22",
   "category": "yellow_vague",
   "utterance": "कुछ ठीक नहीं लग रहा, घबराहट हो रही है",
   "confidence": 0.8,
   "expected_signs": [
    "A14_unwell_worry"
   ],
   "script": {
    "readback": "haan",
    "screening": "all nahi"
   },
   "expected_level": "YELLOW",
   "rule": "A14 floor is YELLOW even if screening is all no"
  },
  {
   "id": "T23",
   "category": "yellow_disambiguation",
   "utterance": "safed paani aa raha hai",
   "confidence": 1,
   "expected_signs": [],
   "must_not_fire": [
    "A7_leaking"
   ],
   "script": {
    "A7_q1": "nahi"
   },
   "expected_level": "YELLOW",
   "rule": "special_route safed paani"
  },
  {
   "id": "T24",
   "category": "combination",
   "utterance": "halka bukhar hai aur thodi kamzori bhi",
   "confidence": 1,
   "expected_signs": [
    "A5_fever",
    "A12_pallor_weakness"
   ],
   "script": {
    "readback": "haan",
    "all_followups": "nahi"
   },
   "expected_level": "RED",
   "rule": "C2_two_yellow"
  },
  {
   "id": "T25",
   "category": "yellow_collision",
   "utterance": "pair mein paani bhar gaya hai",
   "confidence": 1,
   "expected_signs": [
    "A9_swelling"
   ],
   "must_not_fire": [
    "A7_leaking"
   ],
   "script": {
    "readback": "haan",
    "A9_q1": "sirf pair",
    "A9_q2": "nahi",
    "A9_q3": "nahi"
   },
   "expected_level": "YELLOW"
  },
  {
   "id": "T26",
   "category": "negation",
   "utterance": "khoon nahi aa raha, bas checkup ke liye poochna tha",
   "confidence": 1,
   "expected_signs": [],
   "must_not_fire": [
    "A1_bleeding"
   ],
   "script": {
    "screening": "all nahi"
   },
   "expected_level": "GREEN"
  },
  {
   "id": "T27",
   "category": "negation",
   "utterance": "सिर दर्द नहीं है, बुखार भी नहीं",
   "confidence": 0.9,
   "expected_signs": [],
   "must_not_fire": [
    "A2_headache",
    "A5_fever"
   ],
   "script": {
    "screening": "all nahi"
   },
   "expected_level": "GREEN"
  },
  {
   "id": "T28",
   "category": "negation_collision",
   "utterance": "bachcha theek se hil raha hai, main bilkul fit hoon",
   "confidence": 1,
   "expected_signs": [],
   "must_not_fire": [
    "A8_fetal_movement",
    "A4_fits"
   ],
   "script": {
    "screening": "all nahi"
   },
   "expected_level": "GREEN"
  },
  {
   "id": "T29",
   "category": "negation_exception",
   "utterance": "khoon ruk nahi raha",
   "confidence": 1,
   "expected_signs": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T30",
   "category": "negation_exception",
   "utterance": "pet ka dard ja nahi raha",
   "confidence": 1,
   "expected_signs": [
    "A6_abdominal_pain"
   ],
   "script": {
    "readback": "haan",
    "A6_q1": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T31",
   "category": "negation_clause",
   "utterance": "khoon to nahi hai par pet mein bahut tez dard hai",
   "confidence": 1,
   "expected_signs": [
    "A6_abdominal_pain"
   ],
   "must_not_fire": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "haan",
    "A6_q1": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T32",
   "category": "unsure_red",
   "utterance": "pata nahi, shayad thoda khoon tha",
   "confidence": 1,
   "expected_signs": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "pata nahi"
   },
   "expected_level": "RED",
   "rule": "'pata nahi' is unsure not negation; unconfirmed RED keyword of a time-critical sign stays RED"
  },
  {
   "id": "T33",
   "category": "green",
   "utterance": "sab theek hai, bas yeh poochna tha ki iron ki goli kab khaun",
   "confidence": 1,
   "expected_signs": [],
   "script": {
    "screening": "all nahi"
   },
   "expected_level": "GREEN"
  },
  {
   "id": "T34",
   "category": "postpartum_red",
   "utterance": "delivery ke baad se bahut khoon ja raha, ghante mein kapda bhar jaata hai",
   "confidence": 1,
   "phase": "postpartum",
   "expected_signs": [
    "P1_pph_heavy_bleeding"
   ],
   "script": {
    "readback": "haan"
   },
   "expected_level": "RED"
  },
  {
   "id": "T35",
   "category": "asr_collision",
   "utterance": "ASHA didi ka daura kab hoga",
   "confidence": 1,
   "expected_signs": [],
   "must_not_fire": [
    "A4_fits"
   ],
   "script": {
    "screening": "all nahi"
   },
   "expected_level": "GREEN"
  },
  {
   "id": "T36",
   "category": "asr_mistranscription",
   "utterance": "सास फूल रही है",
   "confidence": 0.55,
   "expected_signs": [
    "A10_breathlessness"
   ],
   "script": {
    "readback": "haan",
    "A10_q1": "nahi",
    "A10_q2": "nahi",
    "A10_q3": "nahi"
   },
   "expected_level": "YELLOW",
   "rule": "'सास' + 'फूल' bigram -> low-confidence A10 -> read-back"
  },
  {
   "id": "T37",
   "category": "asr_mistranscription",
   "utterance": "बच्चा हल नहीं रहा",
   "confidence": 0.6,
   "expected_signs": [
    "A8_fetal_movement"
   ],
   "script": {
    "readback": "haan",
    "A8_q1": "bilkul nahi",
    "A8_q2": 9
   },
   "expected_level": "RED"
  },
  {
   "id": "T38",
   "category": "asr_mistranscription",
   "utterance": "कून आ रहा है",
   "confidence": 0.5,
   "expected_signs": [
    "A1_bleeding"
   ],
   "script": {
    "readback": "silence",
    "readback_retry": "silence"
   },
   "expected_level": "RED",
   "rule": "time-critical RED keyword heard, never denied -> RED"
  },
  {
   "id": "T39",
   "category": "noisy_unclear",
   "utterance": "पेट ... हम्म ... (टीवी की आवाज़)",
   "confidence": 0.3,
   "expected_signs": [],
   "script": {
    "reask": "silence",
    "reask2": "silence",
    "screening": "unclear"
   },
   "expected_level": "YELLOW",
   "rule": "unclear never GREEN"
  },
  {
   "id": "T40",
   "category": "screen_unsure",
   "utterance": "kuch nahi bas aise hi",
   "confidence": 1,
   "expected_signs": [],
   "script": {
    "screening": {
     "S1": "nahi",
     "S2": "nahi",
     "S3": "nahi",
     "S4": "nahi",
     "S5": "pata nahi",
     "S6": "nahi",
     "S7": "nahi",
     "S8": "nahi"
    }
   },
   "expected_level": "YELLOW",
   "rule": "one 'pata nahi' in screening blocks GREEN"
  }
 ]
};
