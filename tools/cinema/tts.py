"""Narration for cinema reels with free neural voices (Microsoft Edge, edge-tts), with word timings.

stdin: {"voice": "...", "rate": "+0%", "pitch": "-4Hz", "lines": ["...", ...], "out": "dir"}
writes out/line<i>.mp3 and prints JSON [{"words": [{"w","s","d"}...]}...] on stdout.
"""
import asyncio, json, os, sys

async def main():
    import edge_tts
    job = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    out = []
    for i, text in enumerate(job["lines"]):
        # The online voice sometimes answers with no audio (it throttles when two films are voiced at once): each line
        # is tried again after longer and longer pauses (about four minutes in all), then once more with symbols that
        # can trip it removed. A 255-line episode once died at line 237 after three quick tries.
        last = None
        pauses = [3, 10, 30, 60, 120, 0]
        for attempt in range(len(pauses)):
            say = text if attempt < len(pauses) - 1 else "".join(ch for ch in text if ch.isalnum() or ch in " ,.;:!?'-").strip()
            try:
                c = edge_tts.Communicate(say, job.get("voice") or "ar-SA-HamedNeural", rate=job.get("rate", "+0%"), pitch=job.get("pitch", "-4Hz"), boundary="WordBoundary")
                words = []
                with open(os.path.join(job["out"], f"line{i}.mp3"), "wb") as f:
                    async for ch in c.stream():
                        if ch["type"] == "audio":
                            f.write(ch["data"])
                        elif ch["type"] == "WordBoundary":
                            words.append({"w": ch["text"], "s": round(ch["offset"] / 1e7, 3), "d": round(ch["duration"] / 1e7, 3)})
                out.append({"words": words})
                last = None
                break
            except Exception as e:  # noqa: BLE001 — any failure of the online service is retried
                last = e
                print(f"line {i}: {type(e).__name__}, try {attempt + 2} in {pauses[attempt]} s", file=sys.stderr)
                await asyncio.sleep(pauses[attempt])
        if last is not None:
            raise last
    sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8"))

asyncio.run(main())
