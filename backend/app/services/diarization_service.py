from pathlib import Path
from typing import Sequence

from app.ai.diarization import (
    PyannoteDiarizationProvider,
    SpeakerTurn,
    get_acoustic_diarizer,
    get_diarization_provider,
)

SPEAKER_PALETTE = ["#9177FF", "#77C8FF", "#45D6AD", "#F5B86B", "#CBD5E1"]


def run_optional_diarization(
    wav_path: Path, segments: Sequence[object] | None = None
) -> list[SpeakerTurn] | None:
    if PyannoteDiarizationProvider.is_configured():
        turns = get_diarization_provider().diarize(wav_path)
        if turns:
            return turns
    return get_acoustic_diarizer().diarize(wav_path, segments=segments)


def match_speaker_for_interval(
    start_time: float, end_time: float, turns: list[SpeakerTurn] | None
) -> str:
    if not turns:
        return "Unknown Speaker"
    best_label = "Unknown Speaker"
    best_overlap = 0.0
    for turn in turns:
        overlap = max(0.0, min(end_time, turn.end_time) - max(start_time, turn.start_time))
        if overlap > best_overlap:
            best_overlap = overlap
            best_label = turn.speaker_label
    return best_label
