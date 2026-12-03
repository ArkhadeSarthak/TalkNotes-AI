import json
import shutil
import subprocess
import wave
from dataclasses import dataclass
from pathlib import Path

from app.core.exceptions import ServiceUnavailableError

AUDIO_MIME_TYPES: dict[str, str] = {
    ".mp3": "audio/mpeg",
    ".mpga": "audio/mpeg",
    ".mpeg": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".webm": "audio/webm",
}

# MPEG bitrate & sample-rate tables for pure-Python MP3 frame-boundary chunking
_MP3_BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
_MP3_BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
_MP3_SAMPLE_RATES = {
    3: [44100, 48000, 32000, 0],  # MPEG 1
    2: [22050, 24000, 16000, 0],  # MPEG 2
    0: [11025, 12000, 8000, 0],   # MPEG 2.5
}


@dataclass
class AudioChunk:
    index: int
    path: Path
    offset_seconds: float
    duration_seconds: float


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None


def detect_audio_mime(audio_path: Path) -> str:
    return AUDIO_MIME_TYPES.get(audio_path.suffix.lower(), "application/octet-stream")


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

    if audio_path.suffix.lower() == ".mp3":
        mp3_meta = _probe_mp3_metadata(audio_path)
        if mp3_meta is not None:
            return mp3_meta

    return 0.0, 16000, 1


def _probe_mp3_metadata(audio_path: Path) -> tuple[float, int, int] | None:
    """Estimate duration, sample rate, and channels from MP3 frame headers without ffprobe."""
    try:
        raw = audio_path.read_bytes()
    except Exception:
        return None

    end = len(raw) - 128 if len(raw) >= 128 and raw[-128:-125] == b"TAG" else len(raw)
    data = raw[:end]
    pos = 0
    if end >= 10 and data[:3] == b"ID3":
        tag_size = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        pos = min(end, 10 + tag_size)

    while pos + 4 <= end and _parse_mp3_frame_header(data, pos) is None:
        pos += 1
    if pos + 4 > end:
        return None

    b1, b2, b3 = data[pos + 1], data[pos + 2], data[pos + 3]
    version = (b1 >> 3) & 0x03
    sr_idx = (b2 >> 2) & 0x03
    sr = _MP3_SAMPLE_RATES[version][sr_idx]
    channel_mode = (b3 >> 6) & 0x03
    channels = 1 if channel_mode == 3 else 2

    total_duration = 0.0
    frame_count = 0
    while pos + 4 <= end:
        parsed = _parse_mp3_frame_header(data, pos)
        if parsed is None:
            pos += 1
            continue
        frame_len, frame_dur = parsed
        total_duration += frame_dur
        frame_count += 1
        pos += frame_len

    if frame_count == 0 or total_duration <= 0:
        return None
    return round(total_duration, 2), sr, channels


def convert_to_16k_mono_wav(source_path: Path, work_dir: Path) -> Path:
    work_dir.mkdir(parents=True, exist_ok=True)
    target = work_dir / f"{source_path.stem}_16k.wav"
    if not shutil.which("ffmpeg"):
        if source_path.suffix.lower() == ".wav":
            return source_path
        raise ServiceUnavailableError(
            f"FFmpeg is required to convert '{source_path.suffix}' audio."
        )

    try:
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
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(
            f"FFmpeg failed to process '{source_path.name}': corrupted or unreadable audio stream."
        ) from exc
    return target


def _split_wav_for_size(wav_path: Path, work_dir: Path, target_bytes: int) -> list[AudioChunk]:
    work_dir.mkdir(parents=True, exist_ok=True)
    chunks: list[AudioChunk] = []
    with wave.open(str(wav_path), "rb") as src:
        params = src.getparams()
        bytes_per_frame = max(1, params.nchannels * params.sampwidth)
        frames_per_chunk = max(1, (target_bytes - 1024) // bytes_per_frame)
        idx = 0
        frames_written = 0
        while True:
            raw_frames = src.readframes(frames_per_chunk)
            if not raw_frames:
                break
            n_frames = len(raw_frames) // bytes_per_frame
            chunk_path = work_dir / f"{wav_path.stem}_part_{idx:03d}.wav"
            with wave.open(str(chunk_path), "wb") as dst:
                dst.setparams(params)
                dst.writeframes(raw_frames)
            chunks.append(
                AudioChunk(
                    index=idx,
                    path=chunk_path,
                    offset_seconds=round(frames_written / float(params.framerate), 3),
                    duration_seconds=round(n_frames / float(params.framerate), 3),
                )
            )
            frames_written += n_frames
            idx += 1
    return chunks


def _parse_mp3_frame_header(data: bytes, pos: int) -> tuple[int, float] | None:
    if pos + 4 > len(data):
        return None
    b0, b1, b2 = data[pos], data[pos + 1], data[pos + 2]
    if b0 != 0xFF or (b1 & 0xE0) != 0xE0:
        return None
    version = (b1 >> 3) & 0x03
    layer = (b1 >> 1) & 0x03
    bitrate_idx = (b2 >> 4) & 0x0F
    sr_idx = (b2 >> 2) & 0x03
    padding = (b2 >> 1) & 0x01
    if version == 1 or layer != 1 or bitrate_idx in (0, 15) or sr_idx == 3:
        return None
    sr = _MP3_SAMPLE_RATES[version][sr_idx]
    if sr <= 0:
        return None
    if version == 3:
        bitrate = _MP3_BITRATES_V1_L3[bitrate_idx] * 1000
        samples = 1152
        frame_len = (144 * bitrate) // sr + padding
    else:
        bitrate = _MP3_BITRATES_V2_L3[bitrate_idx] * 1000
        samples = 576
        frame_len = (72 * bitrate) // sr + padding
    if frame_len < 4 or pos + frame_len > len(data):
        return None
    return frame_len, samples / float(sr)


def _split_mp3_for_size(mp3_path: Path, work_dir: Path, target_bytes: int) -> list[AudioChunk]:
    """Pure-Python MPEG frame-boundary splitter keeping every chunk <= target_bytes."""
    work_dir.mkdir(parents=True, exist_ok=True)
    raw = mp3_path.read_bytes()
    end = len(raw) - 128 if len(raw) >= 128 and raw[-128:-125] == b"TAG" else len(raw)

    pos = 0
    if end >= 10 and raw[:3] == b"ID3":
        tag_size = (
            ((raw[6] & 0x7F) << 21)
            | ((raw[7] & 0x7F) << 14)
            | ((raw[8] & 0x7F) << 7)
            | (raw[9] & 0x7F)
        )
        pos = min(end, 10 + tag_size)

    while pos + 4 <= end and _parse_mp3_frame_header(raw, pos) is None:
        pos += 1

    chunks: list[AudioChunk] = []
    idx = 0
    chunk_start = pos
    chunk_dur = 0.0
    total_offset = 0.0

    while pos + 4 <= end:
        parsed = _parse_mp3_frame_header(raw, pos)
        if parsed is None:
            pos += 1
            continue
        frame_len, frame_dur = parsed
        if (pos - chunk_start) + frame_len > target_bytes and pos > chunk_start:
            chunk_path = work_dir / f"{mp3_path.stem}_part_{idx:03d}.mp3"
            chunk_path.write_bytes(raw[chunk_start:pos])
            chunks.append(
                AudioChunk(
                    index=idx,
                    path=chunk_path,
                    offset_seconds=round(total_offset, 3),
                    duration_seconds=round(chunk_dur, 3),
                )
            )
            idx += 1
            total_offset += chunk_dur
            chunk_start = pos
            chunk_dur = 0.0
        chunk_dur += frame_dur
        pos += frame_len

    if pos > chunk_start:
        chunk_path = work_dir / f"{mp3_path.stem}_part_{idx:03d}.mp3"
        chunk_path.write_bytes(raw[chunk_start:pos])
        chunks.append(
            AudioChunk(
                index=idx,
                path=chunk_path,
                offset_seconds=round(total_offset, 3),
                duration_seconds=round(chunk_dur, 3),
            )
        )

    return chunks


def split_audio_for_max_bytes(
    audio_path: Path,
    work_dir: Path,
    max_bytes: int,
    target_bytes: int,
) -> list[AudioChunk]:
    """
    Keep files <= max_bytes untouched. Split larger files cleanly into <= target_bytes chunks
    via FFmpeg when installed, or pure-Python WAV/MP3 splitters when FFmpeg is absent.
    """
    file_size = audio_path.stat().st_size
    duration, _, _ = probe_audio_metadata(audio_path)
    if file_size <= max_bytes:
        return [AudioChunk(index=0, path=audio_path, offset_seconds=0.0, duration_seconds=duration)]

    ext = audio_path.suffix.lower()
    if ext == ".mp3":
        mp3_chunks = _split_mp3_for_size(audio_path, work_dir, target_bytes)
        if mp3_chunks:
            return mp3_chunks
    if ext == ".wav":
        wav_chunks = _split_wav_for_size(audio_path, work_dir, target_bytes)
        if wav_chunks:
            return wav_chunks

    if shutil.which("ffmpeg") and duration > 0:
        n_parts = max(2, int((file_size // target_bytes) + 1))
        seg_seconds = max(30, int(duration / n_parts))
        work_dir.mkdir(parents=True, exist_ok=True)
        chunks: list[AudioChunk] = []
        offset = 0.0
        idx = 0
        while offset < duration:
            seg_len = min(float(seg_seconds), duration - offset)
            out_chunk = work_dir / f"{audio_path.stem}_part_{idx:03d}.mp3"
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-ss",
                    f"{offset:.3f}",
                    "-t",
                    f"{seg_len:.3f}",
                    "-i",
                    str(audio_path),
                    "-vn",
                    "-acodec",
                    "libmp3lame",
                    "-b:a",
                    "128k",
                    str(out_chunk),
                ],
                capture_output=True,
                check=True,
                timeout=180,
            )
            chunks.append(
                AudioChunk(
                    index=idx,
                    path=out_chunk,
                    offset_seconds=round(offset, 3),
                    duration_seconds=round(seg_len, 3),
                )
            )
            offset += seg_len
            idx += 1
        return chunks

    raise ServiceUnavailableError(
        f"Audio file '{audio_path.name}' ({file_size // (1024 * 1024)} MB) exceeds the API upload limit "
        f"({max_bytes // (1024 * 1024)} MB) and requires FFmpeg to split '{ext}' containers."
    )
