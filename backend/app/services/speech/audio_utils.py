import io
import shutil
import struct
import tempfile
import wave
from pathlib import Path

import numpy as np

from app.core.exceptions import BadRequestError, ServiceUnavailableError
from app.utils.audio_chunking import convert_to_16k_mono_wav, ffmpeg_available

TARGET_LIVE_SAMPLE_RATE = 16000


def pcm16_bytes_to_float32(raw_bytes: bytes) -> list[float]:
    """Convert little-endian signed 16-bit PCM bytes into normalized [-1.0, 1.0] float32 samples."""
    if not raw_bytes:
        return []
    usable = len(raw_bytes) - (len(raw_bytes) % 2)
    if usable <= 0:
        return []
    arr = np.frombuffer(raw_bytes[:usable], dtype="<i2").astype(np.float32) / 32768.0
    return np.clip(arr, -1.0, 1.0).tolist()


def resample_float32_mono(
    samples: np.ndarray, src_sr: int, dst_sr: int = TARGET_LIVE_SAMPLE_RATE
) -> np.ndarray:
    if samples.size == 0 or src_sr <= 0 or src_sr == dst_sr:
        return samples.astype(np.float32, copy=False)
    out_len = max(1, int(round(samples.size * float(dst_sr) / float(src_sr))))
    src_idx = np.linspace(0.0, float(samples.size - 1), num=samples.size, dtype=np.float64)
    dst_idx = np.linspace(0.0, float(samples.size - 1), num=out_len, dtype=np.float64)
    return np.interp(dst_idx, src_idx, samples).astype(np.float32)


def parse_wav_bytes_to_float32_mono(
    raw_bytes: bytes, target_sr: int = TARGET_LIVE_SAMPLE_RATE
) -> tuple[list[float], int]:
    """Parse WAV bytes purely in Python/NumPy without requiring FFmpeg."""
    if len(raw_bytes) < 12 or raw_bytes[:4] != b"RIFF" or raw_bytes[8:12] != b"WAVE":
        raise BadRequestError("Audio payload is not a valid WAV container.")

    try:
        with wave.open(io.BytesIO(raw_bytes), "rb") as wf:
            channels = wf.getnchannels() or 1
            sampwidth = wf.getsampwidth()
            src_sr = wf.getframerate() or target_sr
            frames = wf.readframes(wf.getnframes())
    except wave.Error as exc:
        raise BadRequestError(f"Corrupted WAV audio payload: {exc}") from exc

    if not frames:
        return [], target_sr

    if sampwidth == 1:
        samples = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    elif sampwidth == 2:
        usable = len(frames) - (len(frames) % 2)
        samples = np.frombuffer(frames[:usable], dtype="<i2").astype(np.float32) / 32768.0
    elif sampwidth == 3:
        raw_u8 = np.frombuffer(frames[: len(frames) - (len(frames) % 3)], dtype=np.uint8).reshape(-1, 3)
        signed = (
            raw_u8[:, 0].astype(np.int32)
            | (raw_u8[:, 1].astype(np.int32) << 8)
            | (raw_u8[:, 2].astype(np.int8).astype(np.int32) << 16)
        )
        samples = signed.astype(np.float32) / 8388608.0
    elif sampwidth == 4:
        usable = len(frames) - (len(frames) % 4)
        samples = np.frombuffer(frames[:usable], dtype="<i4").astype(np.float32) / 2147483648.0
    else:
        raise BadRequestError(f"Unsupported WAV sample width: {sampwidth * 8}-bit.")

    if channels > 1:
        usable_ch = samples.size - (samples.size % channels)
        samples = samples[:usable_ch].reshape(-1, channels).mean(axis=1)

    resampled = resample_float32_mono(samples, src_sr, target_sr)
    return np.clip(resampled, -1.0, 1.0).tolist(), target_sr


def decode_audio_to_float32_mono(
    raw_bytes: bytes, filename: str = "voice.wav", target_sr: int = TARGET_LIVE_SAMPLE_RATE
) -> tuple[list[float], int]:
    """Decode WAV natively or transcode compressed formats (WebM/MP3/M4A/OGG) with FFmpeg if present."""
    if not raw_bytes:
        raise BadRequestError("Uploaded voice audio is empty.")

    if len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE":
        return parse_wav_bytes_to_float32_mono(raw_bytes, target_sr=target_sr)

    if not ffmpeg_available():
        raise ServiceUnavailableError(
            "Compressed live audio requires FFmpeg on the server, or send 16kHz WAV/PCM audio from the browser."
        )

    work_dir = Path(tempfile.mkdtemp(prefix="tn_live_audio_"))
    try:
        ext = Path(filename or "voice.webm").suffix or ".webm"
        src = work_dir / f"input{ext}"
        src.write_bytes(raw_bytes)
        wav_path = convert_to_16k_mono_wav(src, work_dir)
        return parse_wav_bytes_to_float32_mono(wav_path.read_bytes(), target_sr=target_sr)
    except RuntimeError as exc:
        raise BadRequestError(f"Unable to decode uploaded audio: {exc}") from exc
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def wav_stream_header(sample_rate: int, channels: int = 1, sampwidth: int = 2) -> bytes:
    """Build a standard 44-byte RIFF/WAVE header suitable for progressive HTTP audio streaming."""
    byte_rate = sample_rate * channels * sampwidth
    block_align = channels * sampwidth
    placeholder_data_size = 0x7FFFFFFF
    riff_size = 36 + placeholder_data_size
    return struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        riff_size,
        b"WAVE",
        b"fmt ",
        16,
        1,  # PCM
        channels,
        sample_rate,
        byte_rate,
        block_align,
        sampwidth * 8,
        b"data",
        placeholder_data_size,
    )


def float32_to_pcm16_bytes(audio_data) -> bytes:
    if hasattr(audio_data, "detach"):
        arr = audio_data.detach().cpu().numpy()
    else:
        arr = np.asarray(audio_data, dtype=np.float32)
    arr = np.asarray(arr, dtype=np.float32).reshape(-1)
    if arr.size == 0:
        return b""
    pcm16 = (np.clip(arr, -1.0, 1.0) * 32767.0).astype("<i2")
    return pcm16.tobytes()


def float32_to_wav_bytes(audio_data, sample_rate: int) -> bytes:
    pcm = float32_to_pcm16_bytes(audio_data)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sample_rate))
        wf.writeframes(pcm)
    return buf.getvalue()
