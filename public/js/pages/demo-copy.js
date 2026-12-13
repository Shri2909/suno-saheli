// Shared presenter copy for /demo and /mentor. DRAFT: written by the team, no native speaker or presenter coach has reviewed it.
// Three fallback sentences (DRAFT presenter lines, one per failure the founder can see coming).
export const FALLBACKS = [
  "Speech needs the venue network and a microphone. The pictures and the typed box give the same verdict, so I will tap.",
  "There is no sound on this laptop. Every spoken line is also written on screen, so I will read it.",
  "The server is slow. This is the same app running on this laptop. The recorded story page is the backup, and I can hand you the laptop.",
];

// Five honesty sentences: what a mentor may rely on, and what they may not. Each is checked against the repository by tests/extra/pagescards.mjs where it can be.
export const HONESTY = [
  "Everyone in this demo is fictional: Sunita, Rekha didi and the sample case. No real mother, ASHA or clinician has used it.",
  "The 102 call and the SMS are simulated: no call is placed and no message is sent.",
  "No clinician has reviewed the rules or the Hindi lines. The rules are plain code with no AI model deciding RED, YELLOW or GREEN.",
  "The speech recogniser is the browser's own (in Chrome the audio goes to Google); we did not build it, and it is weak for some dialects.",
  "Three things are known wrong or open and are shown on the Safety page, not hidden.",
];
