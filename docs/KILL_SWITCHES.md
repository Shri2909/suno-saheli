# Client kill switches (RB4) and the speech-engine slot (HF4 adapter)

Playbook 2.2.13: "You can clearly see I hadn't tested it as well". These are URL switches for the presenter. They only ever make the product more cautious (voice off, tiles on); none can change a verdict. Server switch `SS_KILL` and `?sw=off` belong to other lanes.

| Switch | Effect | Presenter says (DRAFT wording) |
|---|---|---|
| `?voice=off` | The microphone is never opened or requested. Every question shows its picture tiles from the first second; keypad and typing work. Spoken lines still play. A banner says speaking is off. `engine.voiceOff = "killswitch"`. | "The room is noisy, so I switch speaking off. The tiles give the same verdict." |
| `?stt=off` | Same result for the page, and also blocks any plugged-in recogniser (the recogniser layer itself refuses: not supported, no listening, no mic request). | "Speech recognition is off; the pictures carry the whole flow." |
| `?stt=<name>` | Uses a plugged-in recogniser registered with `registerEngine(name, adapter)`. Never used unless named here (or in `C.STT_ENGINE`). Unknown name = default Chrome Web Speech. Its answers are marked low-trust: any NO becomes UNSURE. | "This is the optional second recogniser; a missed 'no' is treated as unsure." |
| `?coverage=1` | Shows the small live voice-coverage badge (counts only). | "This number is how much of today's input was spoken, not tapped." |
| `?coverage=off` | The meter records and stores nothing; `snapshot()` returns `enabled:false`. | "The meter is off; nothing is counted." |

Switch memory: `voice=off`, `stt=off`, `coverage=off` and `coverage=1` stick for the browser tab (sessionStorage key `ss.flags.v1`), so the ASHA pane inside the same tab obeys them. Clear with `?voice=on`, `?stt=default`, `?coverage=0`. An engine name is never remembered.

Limits: tested in desktop headless Chrome only [V, tests/extra/killswitch.mjs]. The hi/en banner text is DRAFT (no native speaker has read it).
