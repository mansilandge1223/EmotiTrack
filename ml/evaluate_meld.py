"""Evaluate FER emotion model on MELD test set.

Downloads MELD labels, processes video clips with FER, and reports
accuracy and macro-F1 on the test split.
"""

import csv
import logging
import os
import tarfile
import urllib.request
from pathlib import Path

import cv2
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, f1_score, classification_report, confusion_matrix

logger = logging.getLogger(__name__)

MELD_RAW_URL = "https://huggingface.co/datasets/declare-lab/MELD/resolve/main/MELD.Raw.tar.gz"
MELD_DIR = Path("data/raw/meld")

MELD_EMOTIONS = {
    "anger": "angry",
    "disgust": "disgusted",
    "sadness": "sad",
    "joy": "happy",
    "neutral": "neutral",
    "surprise": "surprised",
    "fear": "fearful",
}


def _download_meld(meld_dir: Path) -> bool:
    """Download and extract MELD raw data."""
    meld_dir.mkdir(parents=True, exist_ok=True)
    archive = meld_dir / "MELD.Raw.tar.gz"

    if (meld_dir / "MELD.Raw").exists():
        print("MELD already extracted")
        return True

    if not archive.exists():
        print(f"Downloading MELD raw data (~4 GB)...")
        print(f"URL: {MELD_RAW_URL}")
        urllib.request.urlretrieve(MELD_RAW_URL, str(archive))
        print("Download complete")

    print("Extracting MELD archive...")
    with tarfile.open(archive, "r:gz") as tar:
        tar.extractall(meld_dir)
    print("Extraction complete")

    archive.unlink(missing_ok=True)
    return True


def _find_test_csv(meld_dir: Path) -> Path | None:
    """Find the MELD test CSV with labels."""
    candidates = [
        meld_dir / "MELD.Raw" / "test_sent_emo.csv",
        meld_dir / "MELD.Raw" / "test" / "test_sent_emo.csv",
        meld_dir / "test_sent_emo.csv",
    ]
    for c in candidates:
        if c.exists():
            return c
    # Search for it
    for f in meld_dir.rglob("*test*sent*emo*"):
        return f
    return None


def _find_test_videos(meld_dir: Path) -> Path | None:
    """Find the directory containing MELD test video clips."""
    candidates = [
        meld_dir / "MELD.Raw" / "test" / "output_repeated_splits_test",
        meld_dir / "MELD.Raw" / "output_repeated_splits_test",
    ]
    for c in candidates:
        if c.exists():
            return c
    # Search for video directory
    for d in meld_dir.rglob("output_repeated_splits_test"):
        if d.is_dir():
            return d
    return None


def evaluate_meld(meld_dir: Path | None = None, max_samples: int = 500,
                  output_dir: Path | None = None) -> dict:
    """Evaluate FER on MELD test set.

    Args:
        meld_dir: Path to MELD data directory.
        max_samples: Maximum number of test clips to evaluate (for speed).
        output_dir: Directory for plots. Defaults to data/models/plots.

    Returns:
        Dict with accuracy, macro_f1, per-class metrics.
    """
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from fer.fer import FER

    if meld_dir is None:
        meld_dir = MELD_DIR

    output_dir = output_dir or Path("data/models/plots")
    output_dir.mkdir(parents=True, exist_ok=True)

    # Find test labels
    test_csv = _find_test_csv(meld_dir)
    if test_csv is None:
        print("ERROR: Could not find MELD test CSV. Ensure MELD is downloaded.")
        return {}

    print(f"Test CSV: {test_csv}")

    # Read labels
    df = pd.read_csv(test_csv)
    print(f"MELD test set: {len(df)} utterances")
    print(f"Emotion distribution:\n{df['Emotion'].value_counts()}")

    # Find video clips directory
    video_dir = _find_test_videos(meld_dir)
    if video_dir is None:
        print("ERROR: Could not find MELD test video directory.")
        return {}

    print(f"Video directory: {video_dir}")

    # Map MELD emotions to FER emotion names
    detector = FER(mtcnn=False)
    y_true = []
    y_pred = []
    processed = 0
    failed = 0

    # Sample clips for evaluation
    sample_df = df.sample(n=min(max_samples, len(df)), random_state=42)

    for _, row in sample_df.iterrows():
        emotion = row["Emotion"].strip().lower()
        if emotion not in MELD_EMOTIONS:
            continue

        true_label = MELD_EMOTIONS[emotion]

        # Build video filename: dia{Dialogue_ID}_utt{Utterance_ID}.mp4
        dia_id = row["Dialogue_ID"]
        utt_id = row["Utterance_ID"]
        video_path = video_dir / f"dia{dia_id}_utt{utt_id}.mp4"

        if not video_path.exists():
            failed += 1
            continue

        # Read middle frame from clip
        cap = cv2.VideoCapture(str(video_path))
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if total_frames <= 0:
            cap.release()
            failed += 1
            continue

        cap.set(cv2.CAP_PROP_POS_FRAMES, total_frames // 2)
        ret, frame = cap.read()
        cap.release()

        if not ret:
            failed += 1
            continue

        # Run FER
        emotions = detector.detect_emotions(frame)
        if emotions:
            scores = emotions[0]["emotions"]
            pred_label = max(scores, key=scores.get)
        else:
            pred_label = "neutral"

        y_true.append(true_label)
        y_pred.append(pred_label)
        processed += 1

        if processed % 50 == 0:
            print(f"  Processed {processed}/{min(max_samples, len(sample_df))}...")

    if not y_true:
        print("No clips processed successfully")
        return {}

    print(f"\nResults: {processed} clips processed, {failed} failed")

    # Compute metrics
    all_labels = sorted(set(y_true + y_pred))
    acc = accuracy_score(y_true, y_pred)
    f1_macro = f1_score(y_true, y_pred, average="macro", zero_division=0)
    f1_weighted = f1_score(y_true, y_pred, average="weighted", zero_division=0)

    print(f"\nAccuracy: {acc:.3f}")
    print(f"Macro F1: {f1_macro:.3f}")
    print(f"Weighted F1: {f1_weighted:.3f}")
    print(f"\n{classification_report(y_true, y_pred, zero_division=0)}")

    # Confusion matrix plot
    cm = confusion_matrix(y_true, y_pred, labels=all_labels)
    fig, ax = plt.subplots(figsize=(8, 6))
    im = ax.imshow(cm, interpolation="nearest", cmap="Blues")
    ax.set_xticks(range(len(all_labels)))
    ax.set_yticks(range(len(all_labels)))
    ax.set_xticklabels(all_labels, rotation=45, ha="right", fontsize=9)
    ax.set_yticklabels(all_labels, fontsize=9)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("True")
    ax.set_title(f"FER on MELD Test Set (n={processed})\nAccuracy: {acc:.3f}, Macro F1: {f1_macro:.3f}")

    for i in range(len(all_labels)):
        for j in range(len(all_labels)):
            ax.text(j, i, str(cm[i, j]), ha="center", va="center",
                    color="white" if cm[i, j] > cm.max() / 2 else "black", fontsize=9)

    fig.colorbar(im)
    fig.tight_layout()
    fig.savefig(output_dir / "meld_emotion_confusion.png", dpi=150)
    plt.close(fig)
    print(f"\nConfusion matrix saved to {output_dir / 'meld_emotion_confusion.png'}")

    return {
        "accuracy": round(acc, 4),
        "f1_macro": round(f1_macro, 4),
        "f1_weighted": round(f1_weighted, 4),
        "n_samples": processed,
        "n_failed": failed,
    }


if __name__ == "__main__":
    import argparse

    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

    parser = argparse.ArgumentParser(description="Evaluate FER on MELD")
    parser.add_argument("--meld-dir", default="data/raw/meld")
    parser.add_argument("--max-samples", type=int, default=500)
    parser.add_argument("--download", action="store_true", help="Download MELD first")
    args = parser.parse_args()

    meld_dir = Path(args.meld_dir)
    if args.download:
        _download_meld(meld_dir)

    evaluate_meld(meld_dir, max_samples=args.max_samples)
