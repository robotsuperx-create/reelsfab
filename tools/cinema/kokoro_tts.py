"""Narration with Kokoro (82M, Apache-2.0 weights) running locally on the CPU through ONNX — no network, no per-use
licence question, safe for monetized channels. English voices (American "a…", British "b…").

stdin: {"voice": "am_michael", "speed": 1.0, "lines": ["...", ...], "out": "dir"}
writes out/line<i>.wav and prints JSON [{"seconds": 3.2}, ...]. The model files are downloaded once into
tools/cinema/models (≈115 MB) from the kokoro-onnx releases on GitHub.
"""
import json, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "models")
FILES = {
    "kokoro-v1.0.int8.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx",
    "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
}


def ensure_models():
    os.makedirs(MODELS, exist_ok=True)
    for name, url in FILES.items():
        path = os.path.join(MODELS, name)
        if os.path.exists(path) and os.path.getsize(path) > 1_000_000:
            continue
        tmp = path + ".part"
        urllib.request.urlretrieve(url, tmp)
        os.replace(tmp, path)


def main():
    job = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    ensure_models()
    from kokoro_onnx import Kokoro
    import soundfile as sf

    kokoro = Kokoro(os.path.join(MODELS, "kokoro-v1.0.int8.onnx"), os.path.join(MODELS, "voices-v1.0.bin"))
    voice = job.get("voice") or "am_michael"
    lang = "en-gb" if voice.startswith("b") else "en-us"
    out = []
    for i, text in enumerate(job["lines"]):
        samples, rate = kokoro.create(text, voice=voice, speed=float(job.get("speed", 1.0)), lang=lang)
        path = os.path.join(job["out"], f"line{i}.wav")
        sf.write(path, samples, rate)
        out.append({"seconds": round(len(samples) / rate, 3)})
    sys.stdout.buffer.write(json.dumps(out).encode("utf-8"))


main()
