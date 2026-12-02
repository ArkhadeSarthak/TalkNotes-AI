import json
import shutil
import subprocess
import wave
from dataclasses import dataclass
from pathlib import Path


@dataclass
class AudioChunk:
    index: int
    path: Path
    offset_seconds: float
    duration_seconds: float


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None


def probe_audio_metadata(audio_path: Path) -> tuple[float, int, int]:
    """Return (duration_seconds, sample_rate, channels) using ffprobe or wave fallback."""
    if shutil.which("ffprobe"):
        try:
            proc = subprocess.run(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration:stream=sample_rate,channels",
                    "-of",
                    "json",
                    str(audio_path),
                ],
                capture_output=True,
                text=True,
                check=True,
                timeout=30,
            )
            data = json.loads(proc.stdout or "{}")
            duration = float(data.get("format", {}).get("duration", 0.0) or 0.0)
            streams = data.get("streams") or [{}]
            sr = int(streams[0].get("sample_rate") or 16000)
            ch = int(streams[0].get("channels") or 1)
            return duration, sr, ch
        except Exception:
            pass

    if audio_path.suffix.lower() == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                frames = wf.getnframes()
                sr = wf.getframerate() or 16000
                ch = wf.getnchannels() or 1
                return frames / float(sr), sr, ch
        except Exception:
            pass

    return 0.0, 16000, 1


def convert_to_16k_mono_wav(source_path: Path, work_dir: Path) -> Path:
    work_dir.mkdir(parents=True, exist_ok=True)
    target = work_dir / f"{source_path.stem}_16k.wav"
    if not shutil.which("ffmpeg"):
        if source_path.suffix.lower() == ".wav":
            return source_path
        raise RuntimeError("FFmpeg binary is required to transcode non-WAV audio files.")

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(source_path),
            "-vn",
            "-acodec",
            "pcm_s16le",
            "-ar",
            "16000",
            "-ac",
            "1",
            str(target),
        ],
        capture_output=True,
        check=True,
        timeout=300,
    )
    return target


def chunk_wav_audio(
    wav_path: Path, work_dir: Path, chunk_seconds: int = 300
) -> list[AudioChunk]:
    """Split long audio into bounded chunks (default 5 minutes) for resilient STT."""
    duration, _, _ = probe_audio_metadata(wav_path)
    if duration <= chunk_seconds or not shutil.which("ffmpeg"):
        return [AudioChunk(index=0, path=wav_path, offset_seconds=0.0, duration_seconds=duration)]

    chunks: list[AudioChunk] = []
    idx = 0
    offset = 0.0
    while offset < duration:
        chunk_path = work_dir / f"{wav_path.stem}_chunk_{idx:03d}.wav"
        seg_len = min(float(chunk_seconds), duration - offset)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-ss",
                f"{offset:.3f}",
                "-t",
                f"{seg_len:.3f}",
                "-i",
                str(wav_path),
                "-ar",
                "16000",
                "-ac",
                "1",
                str(chunk_path),
            ],
            capture_output=True,
            check=True,
            timeout=180,
        )
        chunks.append(
            AudioChunk(index=idx, path=chunk_path, offset_seconds=offset, duration_seconds=seg_len)
        )
        offset += seg_len
        idx += 1
    return chunks

