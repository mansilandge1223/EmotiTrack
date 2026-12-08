"""Aggregate DAIC-WOZ frame-level features into session-level features.

Reads pre-extracted OpenSMILE eGeMAPS, OpenFace, MFCC, and transcript CSVs
for each participant, aggregates to session-level, and produces a single
CSV with one row per participant. Feature names match our extractor output.
"""
import csv
import logging
import re
from pathlib import Path

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

_FIRST_PERSON_PRONOUNS = {
    "i", "me", "my", "mine", "myself",
    "we", "us", "our", "ours", "ourselves",
}


def _aggregate_audio(egemaps_path: Path, mfcc_path: Path | None) -> dict[str, float]:
    """Aggregate frame-level audio features to session-level."""
    features = {}

    # Read eGeMAPS (semicolon-separated)
    df = pd.read_csv(egemaps_path, sep=";")

    # Pitch (F0) — only voiced frames (non-zero)
    f0_col = "F0semitoneFrom27.5Hz_sma3nz"
    if f0_col in df.columns:
        f0 = df[f0_col].astype(float)
        voiced = f0[f0 > 0]
        if len(voiced) > 0:
            features["audio_pitch_mean"] = float(voiced.mean())
            features["audio_pitch_std"] = float(voiced.std())
            features["audio_pitch_range"] = float(voiced.max() - voiced.min())
        else:
            features["audio_pitch_mean"] = 0.0
            features["audio_pitch_std"] = 0.0
            features["audio_pitch_range"] = 0.0

    # Loudness
    if "Loudness_sma3" in df.columns:
        loud = df["Loudness_sma3"].astype(float)
        features["audio_loudness_mean"] = float(loud.mean())
        features["audio_loudness_std"] = float(loud.std())

    # Jitter
    if "jitterLocal_sma3nz" in df.columns:
        jit = df["jitterLocal_sma3nz"].astype(float)
        voiced_jit = jit[jit > 0]
        features["audio_jitter"] = float(voiced_jit.mean()) if len(voiced_jit) > 0 else 0.0

    # Shimmer
    if "shimmerLocaldB_sma3nz" in df.columns:
        shim = df["shimmerLocaldB_sma3nz"].astype(float)
        voiced_shim = shim[shim > 0]
        features["audio_shimmer"] = float(voiced_shim.mean()) if len(voiced_shim) > 0 else 0.0

    # MFCCs from eGeMAPS (1-4)
    for i in range(1, 5):
        col = f"mfcc{i}_sma3"
        if col in df.columns:
            vals = df[col].astype(float)
            features[f"audio_mfcc_{i:02d}_mean"] = float(vals.mean())
            features[f"audio_mfcc_{i:02d}_std"] = float(vals.std())

    # MFCCs 5-13 from separate MFCC file (pcm_fftMag_mfcc[N] format)
    if mfcc_path and mfcc_path.exists():
        try:
            mfcc_df = pd.read_csv(mfcc_path, sep=";")
            for i in range(5, 14):
                # MFCC file uses pcm_fftMag_mfcc[N] where N is 0-indexed
                col = f"pcm_fftMag_mfcc[{i - 1}]"
                if col in mfcc_df.columns:
                    vals = mfcc_df[col].astype(float)
                    features[f"audio_mfcc_{i:02d}_mean"] = float(vals.mean())
                    features[f"audio_mfcc_{i:02d}_std"] = float(vals.std())
                else:
                    features[f"audio_mfcc_{i:02d}_mean"] = 0.0
                    features[f"audio_mfcc_{i:02d}_std"] = 0.0
        except Exception as e:
            logger.warning("MFCC file read failed: %s", e)
            for i in range(5, 14):
                features[f"audio_mfcc_{i:02d}_mean"] = 0.0
                features[f"audio_mfcc_{i:02d}_std"] = 0.0
    else:
        for i in range(5, 14):
            features[f"audio_mfcc_{i:02d}_mean"] = 0.0
            features[f"audio_mfcc_{i:02d}_std"] = 0.0

    # Spectral features from eGeMAPS
    for col_name, feat_name in [
        ("spectralFlux_sma3", "audio_spectral_flux_mean"),
        ("alphaRatio_sma3", "audio_alpha_ratio_mean"),
        ("hammarbergIndex_sma3", "audio_hammarberg_mean"),
    ]:
        if col_name in df.columns:
            features[feat_name] = float(df[col_name].astype(float).mean())

    return features


def _aggregate_face(openface_path: Path) -> dict[str, float]:
    """Aggregate frame-level OpenFace features to session-level."""
    df = pd.read_csv(openface_path)

    # Strip whitespace from column names
    df.columns = df.columns.str.strip()

    features = {}

    # Detection rate (confidence > 0.5 and success == 1)
    if "confidence" in df.columns and "success" in df.columns:
        total = len(df)
        detected = len(df[(df["confidence"] > 0.5) & (df["success"] == 1)])
        features["face_detection_rate"] = float(detected / total) if total > 0 else 0.0
    else:
        features["face_detection_rate"] = 1.0

    features["face_quality_warning"] = 1.0 if features["face_detection_rate"] < 0.5 else 0.0

    # Filter to confident frames only
    if "confidence" in df.columns:
        good = df[df["confidence"] > 0.5]
    else:
        good = df

    # Action Units (our targets: AU04, AU06, AU12, AU15)
    target_aus = ["AU04", "AU06", "AU12", "AU15"]
    au_cols_all = [c for c in good.columns if c.startswith("AU") and c.endswith("_r")]

    for au in target_aus:
        col = f"{au}_r"
        if col in good.columns:
            vals = good[col].astype(float)
            features[f"face_{au.lower()}_mean"] = float(vals.mean())
            features[f"face_{au.lower()}_std"] = float(vals.std())
        else:
            features[f"face_{au.lower()}_mean"] = 0.0
            features[f"face_{au.lower()}_std"] = 0.0

    # Total AU activity
    if au_cols_all:
        au_sums = good[au_cols_all].astype(float).sum(axis=1)
        features["face_au_total_activity"] = float(au_sums.mean())
    else:
        features["face_au_total_activity"] = 0.0

    # Head movement velocity (from pose changes)
    pose_cols = ["pose_Rx", "pose_Ry", "pose_Rz"]
    if all(c in good.columns for c in pose_cols):
        poses = good[pose_cols].astype(float).values
        if len(poses) >= 2:
            diffs = np.diff(poses, axis=0)
            velocities = np.sqrt((diffs ** 2).sum(axis=1))
            features["face_head_movement_velocity"] = float(velocities.mean())
        else:
            features["face_head_movement_velocity"] = 0.0
    else:
        features["face_head_movement_velocity"] = 0.0

    # Blink rate from AU45 (eye closure)
    if "AU45_r" in good.columns and "timestamp" in good.columns:
        au45 = good["AU45_r"].astype(float).values
        timestamps = good["timestamp"].astype(float).values
        duration_min = (timestamps[-1] - timestamps[0]) / 60.0 if len(timestamps) >= 2 else 0
        # Count blink events (threshold crossings)
        blink_count = 0
        was_closed = False
        for v in au45:
            if v > 2.0 and not was_closed:
                blink_count += 1
                was_closed = True
            elif v <= 1.0:
                was_closed = False
        features["face_blink_rate_per_min"] = float(blink_count / duration_min) if duration_min > 0 else 0.0
    else:
        features["face_blink_rate_per_min"] = 0.0

    # Gaze variance
    if "gaze_angle_x" in good.columns and "gaze_angle_y" in good.columns:
        gx = good["gaze_angle_x"].astype(float)
        gy = good["gaze_angle_y"].astype(float)
        features["face_gaze_direction_variance"] = float(gx.var() + gy.var())
    else:
        features["face_gaze_direction_variance"] = 0.0

    return features


def _aggregate_text(transcript_path: Path) -> dict[str, float]:
    """Aggregate transcript into text features."""
    rows = []
    with open(transcript_path, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            rows.append(row)

    if not rows:
        return {
            "text_word_count": 0.0,
            "text_first_person_pronoun_ratio": 0.0,
            "text_mean_utterance_length": 0.0,
            "text_lexical_diversity": 0.0,
            "text_speaking_time_seconds": 0.0,
        }

    # Combine all participant speech (filter out interviewer if tagged)
    all_text = " ".join(row.get("Text", "") for row in rows)
    words = all_text.lower().split()
    word_count = len(words)

    features = {"text_word_count": float(word_count)}

    if word_count > 0:
        pronoun_count = sum(1 for w in words if w.strip(".,!?;:'\"") in _FIRST_PERSON_PRONOUNS)
        features["text_first_person_pronoun_ratio"] = float(pronoun_count / word_count)

        # Each row in transcript is one utterance
        utterance_lengths = [len(row.get("Text", "").split()) for row in rows if row.get("Text", "").strip()]
        if utterance_lengths:
            features["text_mean_utterance_length"] = float(np.mean(utterance_lengths))
        else:
            features["text_mean_utterance_length"] = float(word_count)

        features["text_lexical_diversity"] = float(len(set(words)) / word_count)
    else:
        features["text_first_person_pronoun_ratio"] = 0.0
        features["text_mean_utterance_length"] = 0.0
        features["text_lexical_diversity"] = 0.0

    # Speaking time from timestamps
    total_time = 0.0
    for row in rows:
        try:
            start = float(row.get("Start_Time", 0))
            end = float(row.get("End_Time", 0))
            total_time += end - start
        except (ValueError, TypeError):
            pass
    features["text_speaking_time_seconds"] = total_time

    # Pause features from transcript gaps
    gaps = []
    for i in range(1, len(rows)):
        try:
            prev_end = float(rows[i - 1].get("End_Time", 0))
            curr_start = float(rows[i].get("Start_Time", 0))
            gap = curr_start - prev_end
            if gap > 0.3:
                gaps.append(gap)
        except (ValueError, TypeError):
            pass

    features["audio_pause_count"] = float(len(gaps))
    if gaps:
        features["audio_pause_mean_duration"] = float(np.mean(gaps))
        features["audio_pause_max_duration"] = float(np.max(gaps))
    else:
        features["audio_pause_mean_duration"] = 0.0
        features["audio_pause_max_duration"] = 0.0

    # Total session time
    try:
        session_start = float(rows[0].get("Start_Time", 0))
        session_end = float(rows[-1].get("End_Time", 0))
        session_duration = session_end - session_start
    except (ValueError, TypeError):
        session_duration = total_time

    features["audio_speech_duration"] = total_time
    pause_ratio = float(1.0 - total_time / session_duration) if session_duration > 0 else 0.0
    features["audio_pause_ratio"] = max(0.0, min(1.0, pause_ratio))

    # Speech rate (words per second of speech)
    features["audio_speech_rate"] = float(word_count / total_time) if total_time > 0 else 0.0

    return features


def aggregate_participant(pid_dir: Path) -> dict[str, float] | None:
    """Aggregate all features for a single participant."""
    transcript = list(pid_dir.glob("*_Transcript.csv"))
    egemaps = list(pid_dir.glob("*_egemaps.csv"))
    openface = list(pid_dir.glob("*_Pose_gaze_AUs.csv"))
    mfcc_files = list(pid_dir.glob("*_mfcc.csv"))

    if not transcript or not egemaps:
        return None

    features = {}

    # Audio features
    mfcc_path = mfcc_files[0] if mfcc_files else None
    try:
        features.update(_aggregate_audio(egemaps[0], mfcc_path))
    except Exception as e:
        logger.warning("Audio aggregation failed for %s: %s", pid_dir.name, e)

    # Face features
    if openface:
        try:
            features.update(_aggregate_face(openface[0]))
        except Exception as e:
            logger.warning("Face aggregation failed for %s: %s", pid_dir.name, e)

    # Text features (also produces pause/speech rate features)
    try:
        text_feats = _aggregate_text(transcript[0])
        # Text features (don't overwrite audio features already set)
        for k, v in text_feats.items():
            if k.startswith("text_") or k not in features:
                features[k] = v
    except Exception as e:
        logger.warning("Text aggregation failed for %s: %s", pid_dir.name, e)

    return features


def aggregate_all(data_dir: Path, labels_path: Path, output_path: Path) -> None:
    """Aggregate features for all participants and merge with labels."""
    # Read labels
    labels = pd.read_csv(labels_path)
    pid_col = "Participant" if "Participant" in labels.columns else "Participant_ID"

    # Aggregate features
    rows = []
    pid_dirs = sorted(data_dir.iterdir())
    for pid_dir in pid_dirs:
        if not pid_dir.is_dir() or not pid_dir.name.endswith("_P"):
            continue
        pid = int(pid_dir.name.replace("_P", ""))
        feats = aggregate_participant(pid_dir)
        if feats is not None:
            feats["participant_id"] = pid
            rows.append(feats)
            logger.info("Aggregated %d features for %d", len(feats), pid)
        else:
            logger.warning("Skipped %d — missing files", pid)

    if not rows:
        print("No participants processed!")
        return

    features_df = pd.DataFrame(rows)

    # Merge with labels
    merged = features_df.merge(
        labels[[pid_col, "PHQ8_1_NoInterest", "PHQ8_2_Depressed", "PHQ8_3_Sleep",
                "PHQ8_4_Tired", "PHQ8_5_Appetite", "PHQ8_6_Failure",
                "PHQ8_7_Concentration", "PHQ8_8_Psychomotor",
                "Depression_severity", "Depression_label", "PTSD_label",
                "PTSD_severity", "gender", "split"]],
        left_on="participant_id",
        right_on=pid_col,
        how="inner",
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    merged.to_csv(output_path, index=False)
    print(f"Saved {len(merged)} participants × {len(merged.columns)} columns to {output_path}")
    print(f"  Train: {len(merged[merged['split'] == 'train'])}")
    print(f"  Dev:   {len(merged[merged['split'] == 'dev'])}")
    print(f"  Test:  {len(merged[merged['split'] == 'test'])}")


if __name__ == "__main__":
    import argparse

    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

    parser = argparse.ArgumentParser(description="Aggregate DAIC-WOZ features")
    parser.add_argument("--data-dir", default="data/raw/daic-woz/data")
    parser.add_argument("--labels", default="data/raw/daic-woz/labels/detailed_lables.csv")
    parser.add_argument("--output", default="data/features/daic_features.csv")
    args = parser.parse_args()

    aggregate_all(Path(args.data_dir), Path(args.labels), Path(args.output))
