"""
TalkNotes AI — TTS Research Comparison Benchmark
Compares three TTS options across latency, audio size, and multilingual quality:
  1. Cartesia Sonic-3.6 (Production TTS in backend/app/ai/tts.py)
  2. Edge-TTS (Microsoft Neural Voices)
  3. gTTS (Google Translate TTS baseline)

Usage:
    python tests/tts_compare.py
"""

import asyncio
import json
import os
import time
from pathlib import Path

import edge_tts
import httpx
from dotenv import load_dotenv
from gtts import gTTS

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / "backend" / ".env")

OUT_DIR = Path(__file__).resolve().parent / "tts_outputs"
OUT_DIR.mkdir(parents=True, exist_ok=True)

TEST_SENTENCES = [
    ("en_budget", "en", "The client approved a budget of 15,000 dollars for Q3 campaigns."),
    ("en_deadline", "en", "Priya will send the revised proposal by Friday, December 5th."),
    ("en_refusal", "en", "This was not discussed in the recording."),
    ("mr_summary", "mr", "मीटिंगमधील महत्त्वाचे निर्णय आणि कामे खालीलप्रमाणे आहेत."),
]


def benchmark_cartesia() -> list[dict]:
    api_key = (os.getenv("CARTESIA_API_KEY") or "").strip()
    if not api_key:
        print("\n[Cartesia] Skipped: CARTESIA_API_KEY not set in backend/.env")
        return []

    voice_id = (os.getenv("CARTESIA_VOICE_ID") or "3945925b-9143-4b7d-9ab5-cc4878001106").strip()
    model_id = (os.getenv("CARTESIA_MODEL_ID") or "sonic-3.6").strip()
    base_url = (os.getenv("CARTESIA_BASE_URL") or "https://api.cartesia.ai").rstrip("/")
    api_version = (os.getenv("CARTESIA_API_VERSION") or "2025-04-16").strip()

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Cartesia-Version": api_version,
        "Content-Type": "application/json",
    }

    print(f"\n--- Option 1: Cartesia ({model_id}) ---")
    results = []
    with httpx.Client(timeout=60.0) as client:
        for label, lang, text in TEST_SENTENCES:
            out_path = OUT_DIR / f"cartesia_{label}.mp3"
            payload = {
                "model_id": model_id,
                "transcript": text,
                "voice": {"mode": "id", "id": voice_id},
                "output_format": {"container": "mp3", "bit_rate": 128000, "sample_rate": 44100},
                "language": lang,
            }
            start = time.perf_counter()
            resp = client.post(f"{base_url}/tts/bytes", headers=headers, json=payload)
            elapsed = round(time.perf_counter() - start, 3)
            if resp.status_code >= 400:
                print(f"{label}: ERROR HTTP {resp.status_code} ({resp.text[:120]})")
                results.append({"provider": "Cartesia", "case": label, "latency_s": elapsed, "bytes": 0, "ok": False})
                continue
            out_path.write_bytes(resp.content)
            size_kb = round(len(resp.content) / 1024, 1)
            print(f"{label}: {elapsed}s | {size_kb} KB -> {out_path.name}")
            results.append({"provider": "Cartesia", "case": label, "latency_s": elapsed, "bytes": len(resp.content), "ok": True})
    return results


async def benchmark_edge_tts() -> list[dict]:
    print("\n--- Option 2: Edge-TTS (Microsoft Neural) ---")
    results = []
    for label, lang, text in TEST_SENTENCES:
        voice = "mr-IN-AarohiNeural" if lang == "mr" else "en-IN-NeerjaNeural"
        out_path = OUT_DIR / f"edge_{label}.mp3"
        start = time.perf_counter()
        communicate = edge_tts.Communicate(text, voice=voice)
        await communicate.save(str(out_path))
        elapsed = round(time.perf_counter() - start, 3)
        size_bytes = out_path.stat().st_size
        print(f"{label}: {elapsed}s | {round(size_bytes / 1024, 1)} KB -> {out_path.name}")
        results.append({"provider": "Edge-TTS", "case": label, "latency_s": elapsed, "bytes": size_bytes, "ok": True})
    return results


def benchmark_gtts() -> list[dict]:
    print("\n--- Option 3: gTTS (Google Translate TTS) ---")
    results = []
    for label, lang, text in TEST_SENTENCES:
        out_path = OUT_DIR / f"gtts_{label}.mp3"
        start = time.perf_counter()
        tts = gTTS(text=text, lang=lang)
        tts.save(str(out_path))
        elapsed = round(time.perf_counter() - start, 3)
        size_bytes = out_path.stat().st_size
        print(f"{label}: {elapsed}s | {round(size_bytes / 1024, 1)} KB -> {out_path.name}")
        results.append({"provider": "gTTS", "case": label, "latency_s": elapsed, "bytes": size_bytes, "ok": True})
    return results


def print_summary(all_results: list[dict]) -> None:
    print("\n=== TTS Benchmark Summary ===")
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
        avg_kb = round(sum(r["bytes"] for r in rows) / len(rows) / 1024, 1)
        print(f"{prov:10s} | ok={len(rows)}/{len(TEST_SENTENCES)} | avg_latency={avg_lat}s | avg_size={avg_kb} KB")

    summary_path = OUT_DIR / "tts_benchmark_results.json"
    summary_path.write_text(json.dumps(all_results, indent=2), encoding="utf-8")
    print(f"Saved raw results to {summary_path}")


if __name__ == "__main__":
    results: list[dict] = []
    results.extend(benchmark_cartesia())
    results.extend(asyncio.run(benchmark_edge_tts()))
    results.extend(benchmark_gtts())
    print_summary(results)
