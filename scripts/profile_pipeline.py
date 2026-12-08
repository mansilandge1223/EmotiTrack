"""Profile the extraction pipeline — timing and memory for each stage.

Creates a synthetic test video and measures processing time per stage,
peak memory usage, and total throughput.
"""

import os
import subprocess
import tempfile
import time
from pathlib import Path

import cv2
import numpy as np
import psutil


def _create_test_video(path: str, duration: int = 60, fps: int = 30) -> None:
    """Create a synthetic test video with a face-like circle and tone audio."""
    w, h = 640, 480
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    out = cv2.VideoWriter(path, fourcc, fps, (w, h))

    for i in range(duration * fps):
        frame = np.ones((h, w, 3), dtype=np.uint8) * 200
        # Draw a moving circle (face placeholder)
        cx = w // 2 + int(30 * np.sin(i * 0.02))
        cy = h // 2
        cv2.circle(frame, (cx, cy), 80, (180, 160, 140), -1)
        cv2.circle(frame, (cx - 25, cy - 15), 10, (60, 60, 60), -1)
        cv2.circle(frame, (cx + 25, cy - 15), 10, (60, 60, 60), -1)
        cv2.ellipse(frame, (cx, cy + 25), (25, 10), 0, 0, 180, (60, 60, 60), 2)
        out.write(frame)

    out.release()

    # Add audio track with ffmpeg
    with_audio = path.replace(".mp4", "_av.mp4")
    subprocess.run([
        "ffmpeg", "-y",
        "-i", path,
        "-f", "lavfi", "-i", f"sine=frequency=200:duration={duration}",
        "-c:v", "copy", "-c:a", "aac", "-shortest",
        with_audio,
    ], capture_output=True)

    if os.path.exists(with_audio):
        os.replace(with_audio, path)


def profile_pipeline(video_duration: int = 60) -> dict:
    """Profile the pipeline on a synthetic video.

    Args:
        video_duration: Duration of test video in seconds.

    Returns:
        Dict with timing and memory metrics.
    """
    process = psutil.Process()
    results = {}

    # Create test video
    tmp = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False)
    tmp.close()
    video_path = tmp.name

    print(f"Creating {video_duration}s test video...")
    t0 = time.time()
    _create_test_video(video_path, duration=video_duration)
    results["video_creation"] = round(time.time() - t0, 1)
    print(f"  Created in {results['video_creation']}s")

    mem_before = process.memory_info().rss / (1024 * 1024)

    # Stage 1: Audio split
    print("\n[1/5] Splitting audio...")
    t0 = time.time()
    audio_path = tempfile.NamedTemporaryFile(suffix=".wav", delete=False).name
    subprocess.run([
        "ffmpeg", "-y", "-i", video_path, "-vn",
        "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", audio_path,
    ], capture_output=True)
    results["audio_split"] = round(time.time() - t0, 1)
    print(f"  {results['audio_split']}s")

    # Stage 2: Audio features
    print("[2/5] Audio extraction...")
    t0 = time.time()
    try:
        from ml.extractors.audio import extract as extract_audio
        audio_feats = extract_audio(audio_path)
        results["audio_extraction"] = round(time.time() - t0, 1)
        results["audio_features"] = len(audio_feats) if audio_feats else 0
    except Exception as e:
        results["audio_extraction"] = round(time.time() - t0, 1)
        results["audio_error"] = str(e)
    print(f"  {results['audio_extraction']}s — {results.get('audio_features', 'error')} features")

    # Stage 3: Face features
    print("[3/5] Face extraction...")
    t0 = time.time()
    try:
        from ml.extractors.face import extract as extract_face
        face_feats = extract_face(video_path)
        results["face_extraction"] = round(time.time() - t0, 1)
        results["face_features"] = len(face_feats) if face_feats else 0
    except Exception as e:
        results["face_extraction"] = round(time.time() - t0, 1)
        results["face_error"] = str(e)
    print(f"  {results['face_extraction']}s — {results.get('face_features', 'error')} features")

    # Stage 4: Text features
    print("[4/5] Text extraction...")
    t0 = time.time()
    try:
        from ml.extractors.text import extract as extract_text
        text_feats = extract_text(audio_path)
        results["text_extraction"] = round(time.time() - t0, 1)
        results["text_features"] = len(text_feats) if text_feats else 0
    except Exception as e:
        results["text_extraction"] = round(time.time() - t0, 1)
        results["text_error"] = str(e)
    print(f"  {results['text_extraction']}s — {results.get('text_features', 'error')} features")

    # Stage 5: Screening model
    print("[5/5] Screening model...")
    t0 = time.time()
    try:
        from ml.fusion import predict_screening
        all_feats = {}
        if audio_feats:
            all_feats.update(audio_feats)
        if face_feats:
            all_feats.update(face_feats)
        if text_feats:
            all_feats.update(text_feats)
        screening = predict_screening(all_feats)
        results["screening_inference"] = round(time.time() - t0, 2)
    except Exception as e:
        results["screening_inference"] = round(time.time() - t0, 2)
        results["screening_error"] = str(e)
    print(f"  {results['screening_inference']}s")

    # Memory
    mem_peak = process.memory_info().rss / (1024 * 1024)
    results["memory_before_mb"] = round(mem_before, 0)
    results["memory_peak_mb"] = round(mem_peak, 0)
    results["memory_increase_mb"] = round(mem_peak - mem_before, 0)

    # Total
    total = sum(v for k, v in results.items()
                if k.endswith("_extraction") or k in ("audio_split", "screening_inference"))
    results["total_pipeline_seconds"] = round(total, 1)

    # Extrapolate for 5-minute video
    scale = 300 / video_duration
    results["estimated_5min_seconds"] = round(total * scale, 0)

    # Cleanup
    Path(video_path).unlink(missing_ok=True)
    Path(audio_path).unlink(missing_ok=True)

    print(f"\n{'='*50}")
    print(f"SUMMARY ({video_duration}s test video)")
    print(f"{'='*50}")
    print(f"  Audio split:       {results.get('audio_split', '?')}s")
    print(f"  Audio extraction:  {results.get('audio_extraction', '?')}s")
    print(f"  Face extraction:   {results.get('face_extraction', '?')}s")
    print(f"  Text extraction:   {results.get('text_extraction', '?')}s")
    print(f"  Screening model:   {results.get('screening_inference', '?')}s")
    print(f"  TOTAL:             {results['total_pipeline_seconds']}s")
    print(f"  Est. for 5-min:    {results['estimated_5min_seconds']}s")
    print(f"  Memory peak:       {results['memory_peak_mb']:.0f} MB")

    return results


if __name__ == "__main__":
    import sys
    sys.path.insert(0, ".")
    duration = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    profile_pipeline(duration)
