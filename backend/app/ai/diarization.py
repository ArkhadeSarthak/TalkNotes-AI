import importlib.util
import logging
import wave
from dataclasses import dataclass
from pathlib import Path
from threading import Lock
from typing import Sequence

import numpy as np

from app.config import get_settings

logger = logging.getLogger(__name__)


@dataclass
class SpeakerTurn:
    speaker_label: str
    start_time: float
    end_time: float


class PyannoteDiarizationProvider:
    """Optional Pyannote.audio speaker diarization provider. Never blocks transcription."""

    def __init__(self) -> None:
        self._pipeline = None
        self._lock = Lock()

    @staticmethod
    def is_configured() -> bool:
        settings = get_settings()
        return (
            settings.PYANNOTE_ENABLED
            and bool(settings.HUGGINGFACE_TOKEN)
            and importlib.util.find_spec("pyannote.audio") is not None
        )

    def _get_pipeline(self):
        if self._pipeline is not None:
            return self._pipeline
        with self._lock:
            if self._pipeline is not None:
                return self._pipeline
            from pyannote.audio import Pipeline  # type: ignore

            settings = get_settings()
            self._pipeline = Pipeline.from_pretrained(
                "pyannote/speaker-diarization-3.1",
                use_auth_token=settings.HUGGINGFACE_TOKEN,
            )
            return self._pipeline

    def diarize(self, wav_path: Path) -> list[SpeakerTurn] | None:
        if not self.is_configured():
            return None
        try:
            pipeline = self._get_pipeline()
            diarization = pipeline(str(wav_path))
            turns: list[SpeakerTurn] = []
            for turn, _, speaker in diarization.itertracks(yield_label=True):
                turns.append(
                    SpeakerTurn(
                        speaker_label=str(speaker),
                        start_time=round(float(turn.start), 2),
                        end_time=round(float(turn.end), 2),
                    )
                )
            return turns
        except Exception as exc:
            logger.warning("Pyannote diarization skipped due to runtime error: %s", exc)
            return None


class AcousticDiarizationProvider:
    """
    Lightweight local acoustic speaker diarizer using spectral/pitch features and
    cosine agglomerative clustering when Pyannote is unavailable.
    """

    @staticmethod
    def is_available() -> bool:
        return get_settings().DIARIZATION_ENABLED

    @staticmethod
    def _read_mono_float(wav_path: Path) -> tuple[np.ndarray, int]:
        with wave.open(str(wav_path), "rb") as wf:
            sr = wf.getframerate() or 16000
            channels = wf.getnchannels() or 1
            sampwidth = wf.getsampwidth()
            raw = wf.readframes(wf.getnframes())
        if sampwidth == 2:
            samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
        elif sampwidth == 4:
            samples = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
        else:
            samples = np.frombuffer(raw, dtype=np.uint8).astype(np.float32) / 128.0 - 1.0
        if channels > 1:
            samples = samples.reshape(-1, channels).mean(axis=1)
        return samples, sr

    @staticmethod
    def _extract_voice_signature(chunk: np.ndarray, sr: int) -> np.ndarray | None:
        if chunk.size < max(160, int(0.15 * sr)):
            return None
        energy = float(np.sqrt(np.mean(chunk ** 2)))
        if energy < 1e-4:
            return None

        # Normalize amplitude so clustering compares vocal timbre/pitch rather than volume
        norm = chunk / (np.max(np.abs(chunk)) + 1e-6)
        win_len = min(512, norm.size)
        window = np.hanning(win_len)
        hop = max(128, win_len // 2)
        frames = [
            norm[i : i + win_len] * window
            for i in range(0, max(1, norm.size - win_len + 1), hop)
        ]
        if not frames:
            return None
        spec = np.abs(np.fft.rfft(np.stack(frames), axis=1)) + 1e-8
        freqs = np.fft.rfftfreq(win_len, d=1.0 / sr)
        mean_spec = spec.mean(axis=0)

        # 6 logarithmically spaced voice frequency bands (80 Hz -> 4000 Hz)
        band_edges = [80, 200, 450, 900, 1600, 2600, 4000]
        band_feats = []
        total_spec = float(mean_spec.sum()) + 1e-8
        for lo, hi in zip(band_edges[:-1], band_edges[1:]):
            mask = (freqs >= lo) & (freqs < hi)
            band_feats.append(float(mean_spec[mask].sum()) / total_spec if np.any(mask) else 0.0)

        centroid = float((freqs * mean_spec).sum() / total_spec) / 4000.0
        zcr = float(np.mean(np.abs(np.diff(np.signbit(norm).astype(np.float32)))))
        vec = np.array(band_feats + [centroid, zcr], dtype=np.float32)
        vec_norm = float(np.linalg.norm(vec))
        return vec / vec_norm if vec_norm > 0 else None

    def diarize(self, wav_path: Path, segments: Sequence[object] | None = None) -> list[SpeakerTurn] | None:
        if not self.is_available() or not wav_path.exists():
            return None
        try:
            samples, sr = self._read_mono_float(wav_path)
            if samples.size == 0:
                return None

            windows: list[tuple[float, float]] = []
            if segments:
                for seg in segments:
                    st = float(getattr(seg, "start_time", 0.0))
                    en = float(getattr(seg, "end_time", st + 0.5))
                    if en > st:
                        windows.append((st, en))
            if not windows:
                dur = samples.size / float(sr)
                windows = [(round(t, 2), round(min(dur, t + 4.0), 2)) for t in np.arange(0.0, dur, 4.0)]

            sigs: list[tuple[int, np.ndarray]] = []
            for idx, (st, en) in enumerate(windows):
                s_idx = max(0, int(st * sr))
                e_idx = min(samples.size, int(en * sr))
                sig = self._extract_voice_signature(samples[s_idx:e_idx], sr)
                if sig is not None:
                    sigs.append((idx, sig))

            if not sigs:
                return [SpeakerTurn(speaker_label="Speaker 1", start_time=st, end_time=en) for st, en in windows]

            # Online cosine-similarity centroid clustering (no fixed speaker count required)
            centroids: list[np.ndarray] = []
            counts: list[int] = []
            assigned: dict[int, int] = {}
            similarity_threshold = 0.94

            for idx, sig in sigs:
                if not centroids:
                    centroids.append(sig.copy())
                    counts.append(1)
                    assigned[idx] = 0
                    continue
                sims = [float(np.dot(sig, c)) for c in centroids]
                best_cluster = int(np.argmax(sims))
                if sims[best_cluster] >= similarity_threshold or len(centroids) >= 6:
                    n = counts[best_cluster]
                    updated = (centroids[best_cluster] * n + sig) / (n + 1)
                    norm_u = float(np.linalg.norm(updated))
                    centroids[best_cluster] = updated / norm_u if norm_u > 0 else updated
                    counts[best_cluster] = n + 1
                    assigned[idx] = best_cluster
                else:
                    centroids.append(sig.copy())
                    counts.append(1)
                    assigned[idx] = len(centroids) - 1

            turns: list[SpeakerTurn] = []
            last_cluster = 0
            for idx, (st, en) in enumerate(windows):
                cluster_idx = assigned.get(idx, last_cluster)
                last_cluster = cluster_idx
                turns.append(
                    SpeakerTurn(
                        speaker_label=f"Speaker {cluster_idx + 1}",
                        start_time=round(st, 2),
                        end_time=round(en, 2),
                    )
                )
            return turns
        except Exception as exc:
            logger.warning("Acoustic diarization fallback skipped due to error: %s", exc)
            return None


_diarizer_singleton: PyannoteDiarizationProvider | None = None
_acoustic_diarizer_singleton: AcousticDiarizationProvider | None = None


def get_diarization_provider() -> PyannoteDiarizationProvider:
    global _diarizer_singleton
    if _diarizer_singleton is None:
        _diarizer_singleton = PyannoteDiarizationProvider()
    return _diarizer_singleton


def get_acoustic_diarizer() -> AcousticDiarizationProvider:
    global _acoustic_diarizer_singleton
    if _acoustic_diarizer_singleton is None:
        _acoustic_diarizer_singleton = AcousticDiarizationProvider()
    return _acoustic_diarizer_singleton
