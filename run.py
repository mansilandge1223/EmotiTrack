"""EmotiTrack: install everything and run the app with one command.

    python run.py              install what is missing, then start backend + frontend
    python run.py --setup      install only, do not start
    python run.py --no-install start only, skip all install checks
    python run.py --no-venv    use the current Python instead of ./venv

What it does:
  1. Checks system tools: Python 3.10-3.12, Node.js 18+, npm, ffmpeg.
  2. Creates ./venv (once) and installs requirements.txt into it. pip skips
     packages that are already installed at the pinned version; the whole step
     is skipped when requirements.txt has not changed since the last install.
  3. Runs `npm ci` in frontend/ only when node_modules is missing or
     package-lock.json changed.
  4. Starts the FastAPI backend (port 8000) and React frontend (port 3000),
     opens the browser, and stops both on Ctrl+C.

Uses only the Python standard library, so it runs before anything is installed.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
VENV = ROOT / "venv"
REQUIREMENTS = ROOT / "requirements.txt"
IS_WINDOWS = os.name == "nt"
BACKEND_PORT = 8000
FRONTEND_PORT = 3000

# Linux pip pulls the CUDA build of torch (~2 GB) by default; force the CPU build.
TORCH_CPU_INDEX = "https://download.pytorch.org/whl/cpu"


def info(msg: str) -> None:
    print(f"[EmotiTrack] {msg}", flush=True)


def fail(msg: str, hint: str = "") -> None:
    print(f"\n[EmotiTrack] ERROR: {msg}", file=sys.stderr)
    if hint:
        print(f"  How to fix: {hint}", file=sys.stderr)
    sys.exit(1)


def run(cmd: list[str], cwd: Path = ROOT) -> None:
    info("$ " + " ".join(cmd))
    result = subprocess.run(cmd, cwd=cwd, shell=IS_WINDOWS and cmd[0] in ("npm", "npx"))
    if result.returncode != 0:
        fail(f"command failed: {' '.join(cmd)}")


def file_hash(*paths: Path) -> str:
    h = hashlib.sha256()
    for p in paths:
        h.update(p.read_bytes() if p.exists() else b"")
    return h.hexdigest()


# ---------------------------------------------------------------- 1. system tools

def check_system_tools() -> None:
    v = sys.version_info
    if not ((3, 10) <= (v.major, v.minor) <= (3, 12)):
        fail(f"Python {v.major}.{v.minor} found; EmotiTrack needs Python 3.10, 3.11 or 3.12.",
             "Install Python 3.11 from https://www.python.org/downloads/ and run this script with it.")
    info(f"Python {platform.python_version()} OK")

    install_hint = {
        "node": "winget install OpenJS.NodeJS.LTS" if IS_WINDOWS else "https://nodejs.org (LTS) or your package manager",
        "ffmpeg": "winget install Gyan.FFmpeg" if IS_WINDOWS else "sudo apt install ffmpeg  /  brew install ffmpeg",
    }

    node = shutil.which("node")
    if not node:
        fail("Node.js is not installed.", install_hint["node"] + "  (then open a new terminal)")
    node_ver = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip()
    if int(node_ver.lstrip("v").split(".")[0]) < 18:
        fail(f"Node.js {node_ver} found; version 18 or newer is needed.", install_hint["node"])
    if not shutil.which("npm"):
        fail("npm is not on PATH.", "Reinstall Node.js; npm comes with it.")
    info(f"Node.js {node_ver} OK")

    if not shutil.which("ffmpeg"):
        fail("ffmpeg is not on PATH.", install_hint["ffmpeg"] + "  (then open a new terminal)")
    info("ffmpeg OK")


# ---------------------------------------------------------------- 2. Python packages

def venv_python() -> Path:
    return VENV / ("Scripts/python.exe" if IS_WINDOWS else "bin/python")


def setup_python(use_venv: bool) -> str:
    if not use_venv:
        python, stamp = sys.executable, ROOT / ".deps-installed"
    else:
        if not venv_python().exists():
            info("Creating virtual environment in ./venv ...")
            run([sys.executable, "-m", "venv", str(VENV)])
        python, stamp = str(venv_python()), VENV / ".deps-installed"

    wanted = file_hash(REQUIREMENTS)
    if stamp.exists() and stamp.read_text().strip() == wanted:
        info("Python packages up to date (requirements.txt unchanged) - skipping")
        return python

    info("Installing Python packages (first run downloads ~3 GB; later runs skip what is installed)...")
    run([python, "-m", "pip", "install", "--upgrade", "pip"])
    cmd = [python, "-m", "pip", "install", "-r", str(REQUIREMENTS)]
    if platform.system() == "Linux":
        cmd += ["--extra-index-url", TORCH_CPU_INDEX]
    run(cmd)
    stamp.write_text(wanted)
    return python


# ---------------------------------------------------------------- 3. frontend packages

def setup_frontend() -> None:
    lock = FRONTEND / "package-lock.json"
    stamp = FRONTEND / "node_modules" / ".emotitrack-installed"
    wanted = file_hash(FRONTEND / "package.json", lock)
    if stamp.exists() and stamp.read_text().strip() == wanted:
        info("Frontend packages up to date - skipping")
        return
    info("Installing frontend packages...")
    run(["npm", "ci" if lock.exists() else "install"], cwd=FRONTEND)
    stamp.write_text(wanted)


# ---------------------------------------------------------------- 4. data / models

def check_models() -> None:
    model = ROOT / "data" / "models" / "random_forest_screening.joblib"
    if not model.exists():
        info("NOTE: no trained screening model at data/models/random_forest_screening.joblib.")
        info("      The app will run and show features + emotion timeline, but no screening score.")
        info("      To train it you need DAIC-WOZ access: see SETUP.md (download_daic -> aggregate_daic -> train).")
    for d in ("data/uploads", "data/transcripts", "data/features"):
        (ROOT / d).mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------- 5. run

def wait_for(url: str, timeout: float) -> bool:
    end = time.time() + timeout
    while time.time() < end:
        try:
            urllib.request.urlopen(url, timeout=2)
            return True
        except Exception:
            time.sleep(1)
    return False


def start(python: str) -> None:
    info(f"Starting backend on http://localhost:{BACKEND_PORT} ...")
    backend = subprocess.Popen(
        [python, "-m", "uvicorn", "backend.main:app", "--port", str(BACKEND_PORT)], cwd=ROOT)

    info(f"Starting frontend on http://localhost:{FRONTEND_PORT} ...")
    env = dict(os.environ, BROWSER="none", PORT=str(FRONTEND_PORT))
    frontend = subprocess.Popen(["npm", "start"], cwd=FRONTEND, env=env, shell=IS_WINDOWS)

    procs = [backend, frontend]
    try:
        if wait_for(f"http://localhost:{BACKEND_PORT}/docs", 180) and \
           wait_for(f"http://localhost:{FRONTEND_PORT}", 180):
            info(f"Ready -> http://localhost:{FRONTEND_PORT}   (press Ctrl+C to stop)")
            webbrowser.open(f"http://localhost:{FRONTEND_PORT}")
        while all(p.poll() is None for p in procs):
            time.sleep(1)
        info("A server stopped; shutting down the other one.")
    except KeyboardInterrupt:
        info("Stopping...")
    finally:
        for p in procs:
            if p.poll() is None:
                if IS_WINDOWS:  # npm start spawns child processes; kill the whole tree
                    subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], capture_output=True)
                else:
                    p.terminate()


def main() -> None:
    ap = argparse.ArgumentParser(description="Install EmotiTrack dependencies and run the app.")
    ap.add_argument("--setup", action="store_true", help="install only, do not start the app")
    ap.add_argument("--no-install", action="store_true", help="skip install checks, just start")
    ap.add_argument("--no-venv", action="store_true", help="use the current Python instead of ./venv")
    args = ap.parse_args()
    os.chdir(ROOT)

    if args.no_install:
        python = sys.executable if args.no_venv or not venv_python().exists() else str(venv_python())
    else:
        check_system_tools()
        python = setup_python(use_venv=not args.no_venv)
        setup_frontend()
        check_models()
        info("Setup complete.")

    if not args.setup:
        start(python)


if __name__ == "__main__":
    main()
