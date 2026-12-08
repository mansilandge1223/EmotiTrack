"""Audio feature extractor. Extracts session-level vocal features from audio/video files."""

import logging
import subprocess
import tempfile
from pathlib import Path

import librosa
import numpy as np
import opensmile

from ml.config import get as cfg

logger = logging.getLogger(__name__)

# Minimum duration in seconds to attempt extraction
_MIN_DURATION = 1.0


def _load_audio(path: str) -> tuple[np.ndarray, int] | None:
    """Load audio from .wav or .mp4 file. Returns (signal, sample_rate) or None."""
    p = Path(path)
    if not p.exists():
        logger.error("File not found: %s", path)
        return None

    sr = cfg("audio", "sample_rate")

    # If mp4/video, extract audio to temp wav first
    if p.suffix.lower() in (".mp4", ".avi", ".mkv", ".mov"):
        try:
            tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
            tmp.close()
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(p), "-vn", "-acodec", "pcm_s16le",
                 "-ar", str(sr), "-ac", "1", tmp.name],
                capture_output=True, check=True,
            )
            y, sr_out = librosa.load(tmp.name, sr=sr)
            Path(tmp.name).unlink(missing_ok=True)
            return y, sr_out
        except (subprocess.CalledProcessError, Exception) as e:
            logger.error("Failed to extract audio from video %s: %s", path, e)
            Path(tmp.name).unlink(missing_ok=True)
            return None

    # Direct wav/audio load
    try:
        y, sr_out = librosa.load(str(p), sr=sr)
        return y, sr_out
    except Exception as e:
        logger.error("Failed to load audio %s: %s", path, e)
        return None


def _compute_vad_segments(y: np.ndarray, sr: int) -> list[dict]:
    """Energy-based VAD. Returns list of {'type': 'speech'|'pause', 'start': float, 'end': float}."""
    threshold = cfg("audio", "energy_threshold")
    min_pause = cfg("audio", "min_pause_duration")

    # Short-time energy with 25ms frames, 10ms hop
    frame_length = int(0.025 * sr)
    hop_length = int(0.010 * sr)
    energy = librosa.feature.rms(y=y, frame_length=frame_length, hop_length=hop_length)[0]

    # Binary speech/silence decision
    is_speech = energy > threshold
    times = librosa.frames_to_time(np.arange(len(energy)), sr=sr, hop_length=hop_length)

    segments = []
    current_type = "speech" if is_speech[0] else "pause"
    current_start = 0.0

    for i in range(1, len(is_speech)):
        frame_type = "speech" if is_speech[i] else "pause"
        if frame_type != current_type:
            segments.append({"type": current_type, "start": current_start, "end": times[i]})
            current_type = frame_type
            current_start = times[i]

    # Final segment
    segments.append({"type": current_type, "start": current_start, "end": times[-1]})

    # Merge short pauses (< min_pause_duration) into speech
    merged = []
    for seg in segments:
        if seg["type"] == "pause" and (seg["end"] - seg["start"]) < min_pause:
            if merged and merged[-1]["type"] == "speech":
                merged[-1]["end"] = seg["end"]
            else:
                seg["type"] = "speech"
                merged.append(seg)
        else:
            # Merge adjacent same-type segments
            if merged and merged[-1]["type"] == seg["type"]:
                merged[-1]["end"] = seg["end"]
            else:
                merged.append(seg)

    return merged


def _pause_features(segments: list[dict]) -> dict[str, float]:
    """Extract pause-related features from VAD segments."""
    pauses = [s for s in segments if s["type"] == "pause"]
    speech = [s for s in segments if s["type"] == "speech"]

    pause_durations = [p["end"] - p["start"] for p in pauses]
    speech_duration = sum(s["end"] - s["start"] for s in speech)
    total_duration = sum(s["end"] - s["start"] for s in segments)

    pause_total = sum(pause_durations) if pause_durations else 0.0

    return {
        "audio_pause_count": float(len(pauses)),
        "audio_pause_mean_duration": float(np.mean(pause_durations)) if pause_durations else 0.0,
        "audio_pause_max_duration": float(np.max(pause_durations)) if pause_durations else 0.0,
        # Share of the session that is silence (DAIC-WOZ: 1 - speaking time / session time)
        "audio_pause_ratio": pause_total / total_duration if total_duration > 0 else 0.0,
        "audio_pause_to_speech_ratio": pause_total / speech_duration if speech_duration > 0 else 0.0,
        "audio_speech_duration": speech_duration,
        "audio_total_duration": total_duration,
    }


def add_speech_rate(features: dict[str, float]) -> None:
    """Add speech-rate features once audio and text features are merged.

    audio_speech_rate     = words per second of speech (training definition)
    audio_speech_rate_wpm = the same rate in words per minute (shown on the dashboard)
    """
    words = features.get("text_word_count")
    speech = features.get("audio_speech_duration")
    if words is None or speech is None:
        return
    rate = float(words / speech) if speech > 0 else 0.0
    features["audio_speech_rate"] = rate
    features["audio_speech_rate_wpm"] = rate * 60.0


_EGEMAPS_ZERO = {
    "audio_pitch_mean": 0.0, "audio_pitch_std": 0.0, "audio_pitch_range": 0.0,
    "audio_f0_mean": 0.0, "audio_f0_std": 0.0, "audio_f0_range": 0.0,
    "audio_loudness_mean": 0.0, "audio_loudness_std": 0.0,
    "audio_jitter": 0.0, "audio_shimmer": 0.0,
    "audio_spectral_flux_mean": 0.0, "audio_alpha_ratio_mean": 0.0, "audio_hammarberg_mean": 0.0,
}
_smile = None


def _egemaps_features(path: str) -> tuple[dict[str, float], dict[str, float]]:
    """Frame-level eGeMAPS (openSMILE), aggregated exactly as ml/aggregate_daic.py does
    for the DAIC-WOZ training data.

    Returns (features, mfcc_1_to_4) where mfcc_1_to_4 overrides librosa MFCC 1-4.
    """
    global _smile
    try:
        if _smile is None:
            _smile = opensmile.Smile(
                feature_set=opensmile.FeatureSet.eGeMAPSv02,
                feature_level=opensmile.FeatureLevel.LowLevelDescriptors,
            )
        df = _smile.process_file(path)
    except Exception as e:
        logger.warning("openSMILE extraction failed: %s", e)
        return dict(_EGEMAPS_ZERO), {}

    f = dict(_EGEMAPS_ZERO)

    # Pitch: F0 in semitones from 27.5 Hz, voiced frames only
    st = df["F0semitoneFrom27.5Hz_sma3nz"].astype(float)
    st = st[st > 0]
    if len(st):
        f["audio_pitch_mean"] = float(st.mean())
        f["audio_pitch_std"] = float(st.std()) if len(st) > 1 else 0.0
        f["audio_pitch_range"] = float(st.max() - st.min())
        hz = 27.5 * np.power(2.0, st / 12.0)  # same frames in Hz, for the dashboard
        f["audio_f0_mean"] = float(hz.mean())
        f["audio_f0_std"] = float(hz.std()) if len(hz) > 1 else 0.0
        f["audio_f0_range"] = float(hz.max() - hz.min())

    loud = df["Loudness_sma3"].astype(float)
    f["audio_loudness_mean"] = float(loud.mean())
    f["audio_loudness_std"] = float(loud.std()) if len(loud) > 1 else 0.0

    for col, name in [("jitterLocal_sma3nz", "audio_jitter"), ("shimmerLocaldB_sma3nz", "audio_shimmer")]:
        v = df[col].astype(float)
        v = v[v > 0]
        f[name] = float(v.mean()) if len(v) else 0.0

    for col, name in [("spectralFlux_sma3", "audio_spectral_flux_mean"),
                      ("alphaRatio_sma3", "audio_alpha_ratio_mean"),
                      ("hammarbergIndex_sma3", "audio_hammarberg_mean")]:
        f[name] = float(df[col].astype(float).mean())

    mfcc = {}
    for i in range(1, 5):
        v = df[f"mfcc{i}_sma3"].astype(float)
        mfcc[f"audio_mfcc_{i:02d}_mean"] = float(v.mean())
        mfcc[f"audio_mfcc_{i:02d}_std"] = float(v.std()) if len(v) > 1 else 0.0
    return f, mfcc


def _mfcc_features(y: np.ndarray, sr: int) -> dict[str, float]:
    """Extract MFCC 1-13 mean and std."""
    mfccs = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
    features = {}
    for i in range(13):
        idx = f"{i + 1:02d}"
        features[f"audio_mfcc_{idx}_mean"] = float(np.mean(mfccs[i]))
        features[f"audio_mfcc_{idx}_std"] = float(np.std(mfccs[i]))
    return features


def extract(path: str, transcript: str | None = None) -> dict[str, float] | None:
    """Extract audio features from a .wav or .mp4 file.

    Args:
        path: Path to audio/video file.
        transcript: Optional transcript text for speech rate calculation.

    Returns:
        Dict of features prefixed with 'audio_', or None on failure.
    """
    result = _load_audio(path)
    if result is None:
        return None

    y, sr = result

    # Check minimum duration
    duration = len(y) / sr
    if duration < _MIN_DURATION:
        logger.warning("Audio too short (%.2fs < %.2fs): %s", duration, _MIN_DURATION, path)
        return None

    # Check if audio is silent
    if np.max(np.abs(y)) < 1e-6:
        logger.warning("Audio is silent: %s", path)
        return None

    features = {}

    # VAD and pause features
    segments = _compute_vad_segments(y, sr)
    pause_feats = _pause_features(segments)
    features.update(pause_feats)

    # Pitch, loudness, jitter, shimmer, spectral balance (openSMILE eGeMAPS, as in training)
    egemaps, mfcc_1_4 = _egemaps_features(path)
    features.update(egemaps)

    # MFCC 1-13 from librosa; 1-4 replaced by eGeMAPS MFCCs to match the training data
    features.update(_mfcc_features(y, sr))
    features.update(mfcc_1_4)

    # Speech rate needs the transcript word count; filled in by add_speech_rate()
    features["audio_speech_rate"] = 0.0
    features["audio_speech_rate_wpm"] = 0.0
    if transcript is not None:
        tmp = {**features, "text_word_count": float(len(transcript.split()))}
        add_speech_rate(tmp)
        features["audio_speech_rate"] = tmp["audio_speech_rate"]
        features["audio_speech_rate_wpm"] = tmp["audio_speech_rate_wpm"]

    logger.info("Extracted %d audio features from %s", len(features), path)
    return features
