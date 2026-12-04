# TalkNotes AI — Module 3 STT & TTS Research Comparison

**Author / Owner:** Member 3 (AI Chat & Voice Intelligence)  
**Benchmark Scripts:** [`tests/tts_compare.py`](./tts_compare.py) & [`tests/stt_compare.py`](./stt_compare.py)

---

## 1. Text-to-Speech (TTS) Comparison

Evaluated across 4 representative TalkNotes AI test sentences covering numbers/currency, dates/names, the strict grounded refusal message (`"This was not discussed in the recording."`), and Marathi (`mr`) text:

| Provider | Model / Voice | Cases Passed | Avg Latency | Avg MP3 Size | Strengths | Limitations |
|---|---|---:|---:|---:|---|---|
| **Cartesia (`sonic-3.6`)** | `sonic-3.6` (44.1 kHz, 128 kbps MP3) | 4 / 4 | **0.365 s** | 62.3 KB | Fastest synthesis (`0.212s–0.553s`), natural neural prosody, `/tts/bytes` streaming support, voice catalog & speaking-rate control | Requires `CARTESIA_API_KEY` |
| **gTTS** | Google Translate TTS (`en`, `mr`) | 4 / 4 | 0.437 s | 34.8 KB | Zero config, fast, multi-language support | Robotic prosody, no voice selection, no official streaming API |
| **Edge-TTS** | Microsoft Neural (`en-IN-NeerjaNeural`, `mr-IN-AarohiNeural`) | 4 / 4 | 1.843 s | **28.2 KB** | Free natural neural voices, strong Indian English & Marathi accent | ~5x slower than Cartesia (`1.063s–2.974s`), unofficial WebSocket endpoint |

### Per-Sentence TTS Measurements (`tts_compare.py`)
| Test Case | Cartesia (`sonic-3.6`) | Edge-TTS | gTTS |
|---|---:|---:|---:|
| `en_budget` | 0.553 s (82.1 KB) | 2.974 s (33.9 KB) | 0.553 s (45.8 KB) |
| `en_deadline` | 0.370 s (65.8 KB) | 1.900 s (29.5 KB) | 0.498 s (35.2 KB) |
| `en_refusal` | 0.212 s (31.9 KB) | 1.063 s (18.7 KB) | 0.201 s (22.1 KB) |
| `mr_summary` | 0.326 s (69.4 KB) | 1.434 s (30.8 KB) | 0.495 s (36.2 KB) |

### TTS Selection Decision
* **Selected for Production (`backend/app/ai/tts.py`):** **Cartesia (`sonic-3.6`)** — delivers the lowest average latency (**0.365 s**), consistent streaming audio output, and natural voice quality required for responsive Voice Q&A.
* **Best Free Local/Prototyping Alternative:** **Edge-TTS** for natural Indian English & Marathi voices when no commercial API key is used (whereas `gTTS` is faster at 0.437 s but sounds noticeably flatter).

---

## 2. Speech-to-Text (STT) Comparison

Evaluated on 3 spoken English voice-assistant queries generated via Edge-TTS (`en_budget`, `en_soc2`, `en_deadline`), measuring wall-clock latency, Word Error Rate (WER), and segment timestamp support:

| Provider | Model | Cases Passed | Avg Latency | Avg WER | Segment Timestamps | Strengths | Limitations |
|---|---|---:|---:|---:|---|---|---|
| **Groq Whisper** | `whisper-large-v3-turbo` | 3 / 3 | **0.215 s** | 0.162 | Yes (`verbose_json`) | Ultra-fast (`~0.21s`), native timestamped segments + logprob confidence, handles long recordings via chunking | Occasional proper-noun spelling slips (e.g., `"PREA"`, `"SOC to"`) |
| **Google Gemini STT** | Multimodal Audio (`gemini-4-hydrogen`) | 3 / 3 | 5.456 s | **0.125** | No (plain text) | Strong contextual spelling (`"Priya"`, `"SOC 2 Type 2"`), handles mixed prompts natively | ~25x higher latency (`2.22s–9.37s`), no native segment timestamps, free-tier rate/quota limits |

### Per-Query STT Measurements (`stt_compare.py`)
| Query Case | Groq Whisper Latency & Output | Gemini STT Latency & Output |
|---|---|---|
| `en_budget` | **0.230 s** \| WER `0.000` \| `"What total budget did David approve for H100 Compute?"` | 4.773 s \| WER `0.000` \| `"What total budget did David approve for H100 compute?"` |
| `en_soc2` | **0.189 s** \| WER `0.375` \| `"Summarize Sarah's SOC to type 2 compliance requirements."` | 9.373 s \| WER `0.375` \| `"Summarize Sarah's SOC 2 Type 2 compliance requirements."` |
| `en_deadline` | **0.225 s** \| WER `0.111` \| `"When will PREA finalize the multi-speaker diarization benchmarks?"` | 2.223 s \| WER `0.000` \| `"When will Priya finalize the multi-speaker diarization benchmarks?"` |

### STT Selection Decision
* **Selected for Production (`backend/app/ai/stt.py`):** **Groq Whisper (`whisper-large-v3-turbo`)** — ~25x faster (**0.215 s** avg vs 5.456 s) and returns structured `segments` with timestamps and confidence scores needed for meeting transcript indexing and voice Q&A.
* **Key Insight:** Both engines showed `0.375` normalized WER on `"SOC2 Type Two"` simply because `"SOC2"` / `"Two"` normalized differently from `"SOC 2"` / `"2"`, while Gemini scored slightly cleaner spelling on `"Priya"`.

---

## 3. Reproducing the Benchmarks

```powershell
# Run TTS comparison (Cartesia vs Edge-TTS vs gTTS)
python tests/tts_compare.py

# Run STT comparison (Groq Whisper vs Google Gemini)
python tests/stt_compare.py
```
