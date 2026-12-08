"""Download and extract DAIC-WOZ features for training.

Downloads each participant's tar.gz, extracts only the files we need
(transcript, eGeMAPS, OpenFace, MFCC CSVs), then deletes the archive
to save disk space. Resumable — skips already-extracted participants.
"""
import argparse
import subprocess
import sys
import tarfile
from pathlib import Path

BASE_URL = "https://dcapswoz.ict.usc.edu/wwwedaic/data"
NEEDED_PATTERNS = [
    "_Transcript.csv",
    "_OpenSMILE2.3.0_egemaps.csv",
    "_OpenFace2.1.0_Pose_gaze_AUs.csv",
    "_OpenSMILE2.3.0_mfcc.csv",
]


def get_participant_ids(labels_dir: Path) -> list[int]:
    """Read participant IDs from the detailed labels file."""
    labels_file = labels_dir / "detailed_lables.csv"
    ids = []
    with open(labels_file) as f:
        next(f)  # skip header
        for line in f:
            pid = int(line.split(",")[0])
            ids.append(pid)
    return sorted(ids)


def is_extracted(out_dir: Path, pid: int) -> bool:
    """Check if a participant's features are already extracted."""
    pid_dir = out_dir / f"{pid}_P"
    if not pid_dir.exists():
        return False
    transcript = list(pid_dir.glob("*_Transcript.csv"))
    egemaps = list(pid_dir.glob("*_egemaps.csv"))
    return len(transcript) > 0 and len(egemaps) > 0


def download_and_extract(pid: int, out_dir: Path) -> bool:
    """Download a participant's tar.gz and extract needed files."""
    archive_name = f"{pid}_P.tar.gz"
    url = f"{BASE_URL}/{archive_name}"
    archive_path = out_dir / archive_name

    # Download
    result = subprocess.run(
        ["curl", "-L", "-o", str(archive_path), "--progress-bar", url],
        capture_output=False,
    )
    if result.returncode != 0 or not archive_path.exists():
        print(f"  FAILED to download {archive_name}")
        return False

    # Extract only needed files
    pid_dir = out_dir / f"{pid}_P"
    pid_dir.mkdir(exist_ok=True)

    try:
        with tarfile.open(archive_path, "r:gz") as tar:
            for member in tar.getmembers():
                if any(member.name.endswith(pat) for pat in NEEDED_PATTERNS):
                    # Extract to flat structure (no nested features/ dir)
                    member_name = Path(member.name).name
                    target = pid_dir / member_name
                    with tar.extractfile(member) as src:
                        target.write_bytes(src.read())
    except Exception as e:
        print(f"  FAILED to extract {archive_name}: {e}")
        archive_path.unlink(missing_ok=True)
        return False

    # Delete archive to save space
    archive_path.unlink(missing_ok=True)
    return True


def main():
    parser = argparse.ArgumentParser(description="Download DAIC-WOZ features")
    parser.add_argument(
        "--output-dir",
        default="data/raw/daic-woz/data",
        help="Directory to store extracted features",
    )
    parser.add_argument(
        "--labels-dir",
        default="data/raw/daic-woz/labels",
        help="Directory containing label CSVs",
    )
    parser.add_argument("--limit", type=int, help="Download only N participants")
    parser.add_argument("--start", type=int, help="Start from participant ID")
    args = parser.parse_args()

    out_dir = Path(args.output_dir)
    labels_dir = Path(args.labels_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    all_ids = get_participant_ids(labels_dir)
    if args.start:
        all_ids = [pid for pid in all_ids if pid >= args.start]
    if args.limit:
        all_ids = all_ids[: args.limit]

    # Check which are already done
    todo = [pid for pid in all_ids if not is_extracted(out_dir, pid)]
    done = len(all_ids) - len(todo)
    print(f"Participants: {len(all_ids)} total, {done} already done, {len(todo)} to download")

    for i, pid in enumerate(todo):
        print(f"\n[{i + 1}/{len(todo)}] Downloading {pid}_P.tar.gz ...")
        ok = download_and_extract(pid, out_dir)
        status = "OK" if ok else "FAILED"
        files = list((out_dir / f"{pid}_P").glob("*.csv")) if ok else []
        print(f"  {status} — {len(files)} files extracted")

    total_done = sum(1 for pid in all_ids if is_extracted(out_dir, pid))
    print(f"\nDone. {total_done}/{len(all_ids)} participants ready.")


if __name__ == "__main__":
    main()
