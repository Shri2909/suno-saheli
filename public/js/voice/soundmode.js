// Suno Saheli — V8 S2: pure helpers for the sound check and the "no sound" warning (no DOM, so node can test them).
// Playbook 2.3.3 "test the exact hardware setup" (PB line 156): the phone tells the truth about what it can do. Every line here is DRAFT (not reviewed by a native speaker).

/** What did the last spoken line actually use? tier comes from tts.say(): "mp3" | "sarvam" | "synth" | "text" | "locked". */
export function outputMode({ tier, hindiVoice = false } = {}) {
  if (tier === "mp3") return { key: "recorded", hi: "रिकॉर्ड की हुई आवाज़ चल रही है।", en: "Recorded voice: this line played from a recording." };
  if (tier === "sarvam") return { key: "sarvam", hi: "ऑनलाइन आवाज़ चल रही है।", en: "Online voice (Sarvam) is speaking." };
  if (tier === "synth") return { key: "hindi_voice", hi: "इस फ़ोन की हिंदी आवाज़ चल रही है।", en: "This phone's own Hindi voice is speaking." };
  if (tier === "locked") return { key: "locked", hi: "आवाज़ चालू करने के लिए एक बार स्क्रीन दबाइए।", en: "Tap the screen once to switch sound on." };
  return hindiVoice
    ? { key: "text_only", hi: "आवाज़ नहीं निकली। पंक्ति सिर्फ़ पढ़ने के लिए है। आवाज़ बढ़ाइए, फिर दोबारा कोशिश कीजिए।", en: "No sound came out. The line is shown to read. Turn the volume up and try again." }
    : { key: "text_only", hi: "इस फ़ोन में हिंदी आवाज़ नहीं है और इस पंक्ति की रिकॉर्डिंग भी नहीं। पंक्ति पढ़िए।", en: "This phone has no Hindi voice and this line has no recording. Read the line on screen." };
}

/** Should the visible "this was not spoken" warning show? Only when the line fell all the way to text, there is no Hindi voice AND no recording. */
export const silentWarning = ({ tier, hindiVoice, mp3 }) => tier === "text" && !hindiVoice && !mp3;
export const SILENT_NOTE = Object.freeze({ hi: "इस फ़ोन पर हिंदी आवाज़ नहीं है, इसलिए यह पंक्ति बोली नहीं गई। इसे पढ़िए।", en: "No Hindi voice on this phone, so this line is shown, not spoken. Please read it." });

/** Mic peak 0..1 (the same scale as stt.micLevel) -> a word. thresholds are voicerepair.T (SILENT, QUIET, LOUD). */
export function levelWord(peak, T = { SILENT: 0.03, QUIET: 0.12, LOUD: 0.92 }) {
  if (!(peak > T.SILENT)) return "silent";
  if (peak < T.QUIET) return "quiet";
  if (peak > T.LOUD) return "loud";
  return "ok";
}
export const LEVEL_TEXT = Object.freeze({
  silent: { hi: "आवाज़ नहीं आई। माइक्रोफ़ोन चालू है? थोड़ा पास आकर बोलिए।", en: "I heard nothing. Is the microphone on? Speak a little closer." },
  quiet: { hi: "आवाज़ धीमी है। फ़ोन के पास आकर बोलिए।", en: "Your voice is quiet. Move closer to the phone." },
  ok: { hi: "आवाज़ ठीक आ रही है।", en: "Your voice comes through well." },
  loud: { hi: "आवाज़ बहुत तेज़ है। थोड़ा दूर होकर बोलिए।", en: "Very loud. Move a little away." },
});
export const NO_METER = Object.freeze({ hi: "यह फ़ोन आवाज़ का स्तर नहीं दिखाता। बोलिए और देखिए कि शब्द स्क्रीन पर आते हैं या नहीं।", en: "This phone gives no level meter. Speak and see whether your words appear on screen." });
export const HEADSET_HINT = Object.freeze({ hi: "ईयरफ़ोन लगा हो तो घर वाले नहीं सुनेंगे। परिवार से बात के समय निकाल दीजिए, स्पीकर चालू रखिए।", en: "With earphones in, the family will not hear. Take them out for the family step and use the speaker." });
