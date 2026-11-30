"""Render prompt lines to MP3 with one consistent neural Hindi voice (edge-tts), then write manifest.json.
Usage: python tools/render_prompts.py lines.json public/audio [voice]
The recordings are SYNTHETIC (labelled so in the README). ASHA_REKHA_MSG is never rendered: it is a human recording."""
import asyncio, json, os, subprocess, sys
import edge_tts

lines = json.load(open(sys.argv[1], encoding="utf-8"))
out_dir = sys.argv[2]
voice = sys.argv[3] if len(sys.argv) > 3 else "hi-IN-SwaraNeural"

async def one(item, sem):
    async with sem:
        raw = os.path.join(out_dir, f"{item['id']}.raw.mp3")
        final = os.path.join(out_dir, f"{item['id']}.mp3")
        # family lines are slower (an elder, maybe hard of hearing); everything else at the normal pace
        await edge_tts.Communicate(item["text"], voice, rate=item.get("rate", "-8%")).save(raw)
        # mono, 48 kbps, trim leading/trailing silence so turns feel snappy
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af",
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                        "-ac", "1", "-b:a", "48k", final], check=True)
        os.remove(raw)

async def main():
    sem = asyncio.Semaphore(6)
    await asyncio.gather(*(one(i, sem) for i in lines))
    files = sorted(f for f in os.listdir(out_dir) if f.endswith(".mp3"))
    json.dump({"files": files, "voice": voice, "synthetic": True, "note": "Pre-rendered prompts (synthetic voice). ASHA_REKHA_MSG.mp3, if present, is a human role-play recording."},
              open(os.path.join(out_dir, "manifest.json"), "w"), indent=1)
    print(len(files), "files")

asyncio.run(main())
