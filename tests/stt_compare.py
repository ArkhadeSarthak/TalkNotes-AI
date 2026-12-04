"""
TalkNotes AI — STT Research Comparison Benchmark
Compares two Speech-to-Text providers on generated spoken meeting clips:
  1. Groq Whisper Large V3 Turbo (Production STT in backend/app/ai/stt.py)
  2. Google Gemini Multimodal Audio STT (google-genai)

Usage:
    python tests/stt_compare.py
"""

import asyncio
import json
import os
import re
import time
from pathlib import Path

import edge_tts
import httpx
from dotenv import load_dotenv
from google import genai
from google.genai import types

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / "backend" / ".env")

OUT_DIR = Path(__file__).resolve().parent / "stt_outputs"
OUT_DIR.mkdir(parents=True, exist_ok=True)

TEST_PROMPTS = [
    ("en_budget", "en-US-AriaNeural", "What total budget did David approve for H100 compute?"),
    ("en_soc2", "en-IN-NeerjaNeural", "Summarize Sarah's SOC2 Type Two compliance requirements."),
    ("en_deadline", "en-US-GuyNeural", "When will Priya finalize the multi speaker diarization benchmarks?"),
]


def _normalize_words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", (text or "").lower())


def word_error_rate(reference: str, hypothesis: str) -> float:
    ref = _normalize_words(reference)
    hyp = _normalize_words(hypothesis)
    if not ref:
        return 0.0
    dp = [[0] * (len(hyp) + 1) for _ in range(len(ref) + 1)]
    for i in range(len(ref) + 1):
        dp[i][0] = i
    for j in range(len(hyp) + 1):
        dp[0][j] = j
    for i in range(1, len(ref) + 1):
        for j in range(1, len(hyp) + 1):
            cost = 0 if ref[i - 1] == hyp[j - 1] else 1
            dp[i][j] = min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    return round(dp[len(ref)][len(hyp)] / len(ref), 3)


async def generate_sample_audio() -> list[tuple[str, str, Path]]:
    clips: list[tuple[str, str, Path]] = []
    for label, voice, text in TEST_PROMPTS:
        audio_path = OUT_DIR / f"{label}.mp3"
        if not audio_path.exists():
            comm = edge_tts.Communicate(text, voice=voice)
            await comm.save(str(audio_path))
        clips.append((label, text, audio_path))
    return clips


def benchmark_groq_stt(clips: list[tuple[str, str, Path]]) -> list[dict]:
    api_key = (os.getenv("GROQ_API_KEY") or "").strip()
    if not api_key:
        print("\n[Groq STT] Skipped: GROQ_API_KEY not set in backend/.env")
        return []

    url = os.getenv("GROQ_STT_URL", "https://api.groq.com/openai/v1/audio/transcriptions")
    model = os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo")

    print(f"\n--- Option 1: Groq Whisper ({model}) ---")
    results = []
    headers = {"Authorization": f"Bearer {api_key}"}
    with httpx.Client(timeout=60.0) as client:
        for label, reference, audio_path in clips:
            start = time.perf_counter()
            with audio_path.open("rb") as fh:
                resp = client.post(
                    url,
                    headers=headers,
                    data={"model": model, "response_format": "verbose_json"},
                    files={"file": (audio_path.name, fh, "audio/mpeg")},
                )
            elapsed = round(time.perf_counter() - start, 3)
            if resp.status_code >= 400:
                print(f"{label}: ERROR HTTP {resp.status_code}")
                results.append({"provider": "Groq Whisper", "case": label, "latency_s": elapsed, "wer": 1.0, "ok": False})
                continue
            payload = resp.json()
            hyp = (payload.get("text") or "").strip()
            wer = word_error_rate(reference, hyp)
            segs = len(payload.get("segments") or [])
            print(f"{label}: {elapsed}s | WER={wer} | segments={segs} | '{hyp}'")
            results.append({
                "provider": "Groq Whisper",
                "case": label,
                "latency_s": elapsed,
                "wer": wer,
                "segments": segs,
                "transcript": hyp,
                "ok": True,
            })
    return results


def benchmark_gemini_stt(clips: list[tuple[str, str, Path]]) -> list[dict]:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        print("\n[Gemini STT] Skipped: GEMINI_API_KEY not set in backend/.env")
        return []

    client = genai.Client(api_key=api_key)
    candidates = [
        (os.getenv("GEMINI_MODEL") or "gemini-flash-lite-latest").strip(),
        "gemini-flash-lite-latest",
        "gemini-3-flash-preview",
    ]
    print("\n--- Option 2: Google Gemini Multimodal Audio STT ---")
    results = []
    for label, reference, audio_path in clips:
        audio_bytes = audio_path.read_bytes()
        hyp = ""
        used_model = ""
        start = time.perf_counter()
        for model_name in dict.fromkeys(candidates):
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=[
                        "Transcribe this audio verbatim. Return ONLY the spoken text.",
                        types.Part.from_bytes(data=audio_bytes, mime_type="audio/mpeg"),
                    ],
                )
                hyp = (resp.text or "").strip()
                used_model = model_name
                break
            except Exception:
                continue
        elapsed = round(time.perf_counter() - start, 3)
        if not hyp:
            print(f"{label}: ERROR (all Gemini models failed or quota exceeded)")
            results.append({"provider": "Gemini STT", "case": label, "latency_s": elapsed, "wer": 1.0, "ok": False})
            continue
        wer = word_error_rate(reference, hyp)
        print(f"{label} ({used_model}): {elapsed}s | WER={wer} | '{hyp}'")
        results.append({
            "provider": "Gemini STT",
            "case": label,
            "latency_s": elapsed,
            "wer": wer,
            "segments": 0,
            "transcript": hyp,
            "model": used_model,
            "ok": True,
        })
    return results


def print_summary(all_results: list[dict]) -> None:
    print("\n=== STT Benchmark Summary ===")
    providers = []
    for r in all_results:
        if r["provider"] not in providers:
            providers.append(r["provider"])
    for prov in providers:
        rows = [r for r in all_results if r["provider"] == prov and r["ok"]]
        if not rows:
            print(f"{prov}: 0 successful runs")
            continue
        avg_lat = round(sum(r["latency_s"] for r in rows) / len(rows), 3)
        avg_wer = round(sum(r["wer"] for r in rows) / len(rows), 3)
        print(f"{prov:14s} | ok={len(rows)}/{len(TEST_PROMPTS)} | avg_latency={avg_lat}s | avg_WER={avg_wer}")

    summary_path = OUT_DIR / "stt_benchmark_results.json"
    summary_path.write_text(json.dumps(all_results, indent=2), encoding="utf-8")
    print(f"Saved raw results to {summary_path}")


if __name__ == "__main__":
    sample_clips = asyncio.run(generate_sample_audio())
    results: list[dict] = []
    results.extend(benchmark_groq_stt(sample_clips))
    results.extend(benchmark_gemini_stt(sample_clips))
    print_summary(results)
