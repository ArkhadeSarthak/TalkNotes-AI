from pathlib import Path

from app.ai.diarization import SpeakerTurn, get_diarization_provider

SPEAKER_PALETTE = ["#9177FF", "#77C8FF", "#45D6AD", "#F5B86B", "#CBD5E1"]


def run_optional_diarization(wav_path: Path) -> list[SpeakerTurn] | None:
    provider = get_diarization_provider()
    return provider.diarize(wav_path)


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

