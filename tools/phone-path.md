# Phone path: get a mentor's phone onto the demo with the microphone working (RB8; DRAFT; founder steps are marked FOUNDER)

Why this matters: the microphone and speech recognition need a secure context (https or localhost). A phone opening `http://<laptop-IP>:3000` is NOT a secure context, so speech coverage would be 0% and only tiles would work [U on your exact phone; a platform rule, see round3/baselines/G0_5_phone_check.md]. Playbook 2.3.3 "test the exact hardware setup" (line 156 of the playbook file).

Three ways, best first. Pick one before you leave home and rehearse it once.

1. **The team laptop is the mentor device** (always works, nothing to set up). Run `node tools/mentor-build.mjs` and open `http://localhost:3000/try`. Hand the laptop over. Speech needs the venue network (Chrome sends audio to its own speech service); if it is blocked, say: "Speech needs the venue network; the tiles still give the same verdict."
2. **Your own phone, over USB, as "localhost"** (FOUNDER, 10 minutes): phone Settings > Developer options > USB debugging on; plug in; accept the prompt; on the laptop `adb devices` then `adb reverse tcp:3000 tcp:3000`; on the phone open `http://localhost:3000/try`. The phone now sees the laptop's server as localhost, so the mic works. Two screens at once: laptop = ASHA view, phone = mother (use the 5-letter demo code on the second device).
3. **A hosted link** (FOUNDER: a deploy is your decision and needs your Render login; I have not deployed anything). `render.mentor.yaml` is the locked blueprint (secure mode, one-tap sandboxes, demo routes closed, no speech key). After deploying, run `node tools/deploy-check.mjs --url https://<your-service>.onrender.com`; it must print PASS. Free Render sleeps when idle: open /try once about 2 minutes before the demo. The playbook calls a live link only a bonus: 1.1.7 "You get a small bonus if it works. Not having one never counts against you."

Quick self-test on any phone before the demo: open /try, tap "I am the mother", allow the microphone, say "saans nahi aa rahi" (or tap a chip). Expected: a RED verdict and the 102 button. If the microphone prompt does not appear, use the tiles and say the sentence above.
Hotspot note: if the venue Wi-Fi blocks Chrome's speech service, test on your phone's hotspot; I have not run this on a real phone [U].
