import asyncio
import time
import os
import edge_tts
from gtts import gTTS

os.makedirs("tests/tts_outputs", exist_ok=True)

# 5 Test Sentences covering numbers, names, and Hindi/Marathi support
TEST_SENTENCES = [
    "The client approved a budget of 15,000 dollars for Q3 campaigns.",
    "Priya will send the revised proposal by Friday, December 5th.",
    "Not discussed in this recording.",
    "Aarav and Mrunal finalized the deployment timeline at 4:30 PM.",
    "मीटिंगमधील महत्त्वाचे निर्णय आणि कामे खालीलप्रमाणे आहेत."  # Marathi test sentence
]

async def benchmark_edge_tts():
    print("\n--- Testing Option 1: Edge-TTS (Microsoft Neural) ---")
    for i, text in enumerate(TEST_SENTENCES, 1):
        voice = "mr-IN-AarohiNeural" if i == 5 else "en-IN-NeerjaNeural"
        out_path = f"tests/tts_outputs/edge_s{i}.mp3"
        start = time.perf_counter()
        communicate = edge_tts.Communicate(text, voice=voice)
        await communicate.save(out_path)
        elapsed = round(time.perf_counter() - start, 3)
        print(f"Sentence {i}: {elapsed}s -> Saved {out_path}")

def benchmark_gtts():
    print("\n--- Testing Option 2: gTTS (Google Translate TTS) ---")
    for i, text in enumerate(TEST_SENTENCES, 1):
        lang = "mr" if i == 5 else "en"
        out_path = f"tests/tts_outputs/gtts_s{i}.mp3"
        start = time.perf_counter()
        tts = gTTS(text=text, lang=lang)
        tts.save(out_path)
        elapsed = round(time.perf_counter() - start, 3)
        print(f"Sentence {i}: {elapsed}s -> Saved {out_path}")

if __name__ == "__main__":
    asyncio.run(benchmark_edge_tts())
    benchmark_gtts()