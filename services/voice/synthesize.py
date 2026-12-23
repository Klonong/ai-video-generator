"""Adapter Real-Time-Voice-Cloning: job JSON (stdin) -> WAV per scene + waktu per kata.

Dipanggil oleh apps/web/scripts/render.mjs. Teks hanya data; tidak pernah menjadi perintah shell.
Job: {"voice": "path/profil.json", "outDir": "...", "scenes": [{"key": "sha", "text": "..."}]}
"""
import json
import random
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
RTVC = HERE / "rtvc"
sys.path.insert(0, str(RTVC))

MAX_CHARS = 600
MIN_REFERENCE_S = 3


def decode_reference(path: Path, rate: int):
    """Lewat ffmpeg ke WAV. Loader bawaan repo diam-diam mengembalikan audio kosong bila MP3 gagal dibaca."""
    import soundfile as sf

    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "ref.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(rate), str(wav)], check=True)
        audio, _ = sf.read(str(wav), dtype="float32")
    if len(audio) < MIN_REFERENCE_S * rate or abs(audio).max() < 0.01:
        raise SystemExit(f"{path.name}: rekaman terlalu pendek atau sunyi, minimal {MIN_REFERENCE_S} detik")
    return audio


def load_profile(path: Path) -> Path:
    """Profil tanpa pernyataan izin pemilik suara ditolak (PRD §13)."""
    p = json.loads(path.read_text(encoding="utf-8"))
    if p.get("consent") is not True or not str(p.get("owner", "")).strip():
        raise SystemExit(f"{path.name}: isi 'owner' dan 'consent': true. Hanya pakai suara sendiri atau yang pemiliknya memberi izin.")
    audio = (path.parent / p["file"]).resolve()
    if not audio.is_file():
        raise SystemExit(f"File suara tidak ditemukan: {audio}")
    return audio


def word_starts(tokens, clean, focus):
    """Langkah decoder pertama yang memperhatikan tiap kata. `focus` = indeks karakter per langkah."""
    starts, char, step = [], 0, 0
    for tok in tokens:
        while step < len(focus) - 1 and focus[step] < char:
            step += 1
        starts.append(step)
        char += len(clean(tok)) + 1
    return starts


def main():
    job = json.load(sys.stdin)
    reference = load_profile(Path(job["voice"]))
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    todo = [s for s in job["scenes"] if not (out / f"{s['key']}.json").exists()]
    if not todo:
        return
    for s in todo:
        if not 0 < len(s["text"]) <= MAX_CHARS:
            raise SystemExit(f"Narasi harus 1 sampai {MAX_CHARS} karakter")

    import numpy as np
    import soundfile as sf
    import torch
    from encoder import inference as encoder
    from synthesizer.hparams import hparams
    from synthesizer.inference import Synthesizer
    from synthesizer.utils.cleaners import english_cleaners
    from utils.default_models import ensure_default_models
    from vocoder import inference as vocoder

    models = HERE / "models"
    ensure_default_models(models)
    encoder.load_model(models / "default" / "encoder.pt")
    synth = Synthesizer(models / "default" / "synthesizer.pt", verbose=False)
    vocoder.load_model(models / "default" / "vocoder.pt", verbose=False)
    embed = encoder.embed_utterance(encoder.preprocess_wav(decode_reference(reference, Synthesizer.sample_rate)))
    rate = Synthesizer.sample_rate

    for s in todo:
        seed = int(s["key"][:8], 16)
        random.seed(seed); np.random.seed(seed); torch.manual_seed(seed)
        specs, align = synth.synthesize_spectrograms([s["text"]], [embed], return_alignments=True)
        mel = specs[0]
        a = align[0].detach().cpu().numpy()  # (langkah decoder, karakter)
        frames_per_step = synth._model.r
        wav = vocoder.infer_waveform(mel, progress_callback=lambda *_: None)
        wav = wav / max(1e-6, np.abs(wav).max()) * 0.9
        ms = len(wav) / rate * 1000

        focus = np.maximum.accumulate(a.argmax(axis=1))
        tokens = s["text"].split()
        starts = [min(ms, k * frames_per_step * hparams.hop_size / rate * 1000) for k in word_starts(tokens, english_cleaners, focus)]
        ends = starts[1:] + [ms]
        sf.write(str(out / f"{s['key']}.wav"), wav.astype(np.float32), rate, subtype="PCM_16")
        # JSON ditulis terakhir: keberadaannya menandakan scene ini lengkap.
        (out / f"{s['key']}.json").write_text(json.dumps({"durationMs": round(ms), "words": [[round(x), round(y)] for x, y in zip(starts, ends)], "coverage": round(float(focus[-1] + 1) / a.shape[1], 2)}))
        print(f"Suara {s['key'][:8]} {ms / 1000:.1f} dtk", file=sys.stderr, flush=True)


if __name__ == "__main__":
    main()
