# EmotiTrack — Development Plan

> **Single source of truth for this project.**
> If a task is not in this file, we do not build it.
> Mark each task `[x]` only after it is tested and committed.

---

## Project Summary

| Item | Detail |
|---|---|
| **Project title** | Emotion and Mental State Detection from Audio and Video using Multimodal Deep Learning |
| **One-liner** | A person speaks to the camera for 5 minutes. The system shows which emotions appeared and gives a screening score for depression and stress. |
| **Input** | Single 5-minute webcam recording (video + audio) |
| **Output 1** | Emotion timeline — which of 7 emotions appeared, and when |
| **Output 2** | Mental state screening score — depression indicator, stress indicator, expressivity |
| **Training data** | DAIC-WOZ (189 clinical interviews with PHQ-8 scores) — we do NOT record our own |
| **Models we train** | 1 (Random Forest / XGBoost classifier on ~90 features) |
| **Models we download** | 7 pretrained models, total ~1.7 GB |
| **GPU required** | No — CPU only, 8 GB RAM laptop |
| **This is a** | Screening tool — never a diagnostic tool |

### Example Output

**Emotion Timeline:**
```
0:00–0:45   Neutral
0:45–1:20   Sad
1:20–2:10   Neutral
2:10–2:40   Happy
Overall: 60% neutral, 25% sad, 15% happy
```

**Screening Score:**
```
Depression indicator:  0.72  (high)
Stress indicator:      0.55  (moderate)
Expressivity:          Low
→ "This is a screening indicator, not a diagnosis.
    Please consult a qualified mental health professional."
```

---

## Out of Scope — DO NOT Build

If you find yourself working on any of these, stop immediately.

| Item | Why not |
|---|---|
| Multi-session tracking / trends | Not in project scope |
| Real-time live streaming | Too complex, not needed for demo |
| Mobile app | Web app is sufficient |
| PDF report export | Nice-to-have, not core |
| Body pose / gesture analysis | MediaPipe Pose adds complexity without proven value |
| Custom deep learning / fine-tuning | We use pretrained extractors only |
| Any GPU-dependent feature | Must run on student laptop |
| Diagnostic language | Legal and ethical requirement |

---

## System Architecture

```
Person answers prompts for 5 minutes
                 ↓
           video.mp4 saved
                 ↓
    ┌────────────┴────────────┐
    │                         │
  VIDEO TRACK              AUDIO TRACK
    │                         │
    ▼                    ┌────┴────┐
  Py-Feat              openSMILE  Whisper (base)
  MediaPipe            (eGeMAPS)      │
    │                     │           ▼
    ▼                     ▼       Transcript
  Face features      Audio features   │
  (~20 numbers)      (~30 numbers)    ▼
    │                     │      RoBERTa / MuRIL
    │                     │           │
    │                     │           ▼
    │                     │      Text features
    │                     │      (~10 numbers)
    └─────────┬───────────┴───────────┘
              ▼
    Feature Vector (~90 numbers)
              │
    ┌─────────┴─────────┐
    ▼                   ▼
  Emotion Model     Screening Classifier
  (pretrained)      (our Random Forest)
    │                   │
    ▼                   ▼
  Emotion           Screening
  Timeline          Score
    │                   │
    └─────────┬─────────┘
              ▼
         Dashboard
```

---

## All Models

### Pretrained — download and use as-is (DO NOT train)

| # | Purpose | Model | Library | Download Size | What it outputs |
|---|---|---|---|---|---|
| 1 | Face landmarks, head pose | MediaPipe Face Mesh | `mediapipe` | ~5 MB | 478 landmarks, pitch/yaw/roll |
| 2 | Facial muscle movement | Py-Feat AU detector | `py-feat` | ~150 MB | Action Unit intensities (AU01–AU45) |
| 3 | Emotion classification | HSEmotion / FER+ | pretrained | ~50 MB | 7 emotion probabilities per frame |
| 4 | Acoustic features | openSMILE eGeMAPS v02 | `opensmile` | ~2 MB | 88 acoustic descriptors (pitch, jitter, shimmer, loudness) |
| 5 | Speech → text | Whisper base | `openai-whisper` | ~140 MB | Transcript + detected language |
| 6 | English sentiment | RoBERTa-base-sentiment | `transformers` | ~500 MB | positive / negative / neutral scores |
| 7 | Hindi/Marathi sentiment | MuRIL | `transformers` | ~900 MB | Sentiment scores for Indic languages |

### Trained by us — the ONLY model we train

| # | Purpose | Algorithm | Library | Training time | Input |
|---|---|---|---|---|---|
| 8 | Depression/stress screening | Random Forest + XGBoost | `scikit-learn`, `xgboost` | < 1 minute on CPU | ~90 aggregated features from above |

---

## All Datasets

| Dataset | Size | What we use it for | Access | Status |
|---|---|---|---|---|
| **DAIC-WOZ** | 189 interviews, 142 participants | Train screening classifier (PHQ-8 depression scores) | Apply: https://dcapswoz.ict.usc.edu/ | Applied |
| **MELD** | 13,700 clips | Validate emotion timeline (7 emotion labels) | Free | Available |
| **RAVDESS** | 24 actors, 8 emotions | Baseline only — acted data inflates accuracy | Free | Available |
| **HindiSER** | 520 utterances, 26 speakers | Validate pipeline on Indian speakers | On request | Pending |

**Important:** We do NOT record our own training data. DAIC-WOZ provides real clinical interviews. RAVDESS results must never be headlined — acted data gives inflated accuracy.

---

## All Features We Extract (~90 total)

### Audio Features (~30) — `ml/extractors/audio.py`

| Feature | Key | What it measures | Direction in depression |
|---|---|---|---|
| Pause count | `audio_pause_count` | How many silent gaps | ↑ Increased |
| Mean pause duration | `audio_pause_mean_duration` | Average silence length | ↑ Increased |
| Pause-to-speech ratio | `audio_pause_to_speech_ratio` | Silence vs speech time | ↑ Increased |
| Speech duration | `audio_speech_duration` | Total speaking time | ↓ Decreased |
| Total duration | `audio_total_duration` | Recording length | — |
| Speech rate | `audio_speech_rate_wpm` | Words per minute | ↓ Decreased |
| Pitch mean | `audio_f0_mean` | Average voice pitch | ↓ Decreased |
| Pitch std | `audio_f0_std` | Pitch variability | ↓ Flatter / monotone |
| Pitch range | `audio_f0_range` | Highest minus lowest pitch | ↓ Narrower |
| Loudness mean | `audio_loudness_mean` | Average volume | ↓ Decreased |
| Loudness std | `audio_loudness_std` | Volume variability | ↓ Decreased |
| Jitter | `audio_jitter` | Voice pitch instability | ↑ Increased |
| Shimmer | `audio_shimmer` | Voice amplitude instability | ↑ Increased |
| MFCC 1–13 mean | `audio_mfcc_01_mean` … `audio_mfcc_13_mean` | Spectral shape averages | Varies |
| MFCC 1–13 std | `audio_mfcc_01_std` … `audio_mfcc_13_std` | Spectral shape variability | Varies |

### Face Features (~20) — `ml/extractors/face.py`

| Feature | Key | What it measures | Direction in depression |
|---|---|---|---|
| AU04 mean/std | `face_au04_mean`, `face_au04_std` | Brow lowerer | ↑ More furrowing |
| AU06 mean/std | `face_au06_mean`, `face_au06_std` | Cheek raiser (part of smile) | ↓ Less smiling |
| AU12 mean/std | `face_au12_mean`, `face_au12_std` | Lip corner puller (smile) | ↓ Less smiling |
| AU15 mean/std | `face_au15_mean`, `face_au15_std` | Lip corner depressor | ↑ More frowning |
| Total AU activity | `face_au_total_activity` | Overall expressivity | ↓ Blunted affect |
| Head movement velocity | `face_head_movement_velocity` | How much the head moves | ↓ Less movement |
| Blink rate | `face_blink_rate_per_min` | Blinks per minute | Varies |
| Gaze direction variance | `face_gaze_direction_variance` | Eye movement variability | ↓ Less engagement |
| Face detection rate | `face_detection_rate` | % of frames with detected face | Quality metric |
| Quality warning | `face_quality_warning` | True if detection rate < 50% | Quality metric |

### Text Features (~10) — `ml/extractors/text.py`

| Feature | Key | What it measures | Direction in depression |
|---|---|---|---|
| Word count | `text_word_count` | Total words spoken | ↓ Decreased |
| First-person pronoun ratio | `text_first_person_pronoun_ratio` | I/me/my/mine/myself usage | ↑ Increased self-focus |
| Positive sentiment | `text_sentiment_positive` | Positive tone score | ↓ Decreased |
| Negative sentiment | `text_sentiment_negative` | Negative tone score | ↑ Increased |
| Neutral sentiment | `text_sentiment_neutral` | Neutral tone score | Varies |
| Mean utterance length | `text_mean_utterance_length` | Avg words per sentence | ↓ Shorter sentences |
| Lexical diversity | `text_lexical_diversity` | Unique words / total words | ↓ Decreased |
| Speaking time | `text_speaking_time_seconds` | Total speech time | ↓ Decreased |
| Language | `text_language` | Detected language code | Routing metric |

---

## Build Phases — Progress Tracker

### Legend
- `[x]` = Done, tested, committed
- `[ ]` = Not started
- `[~]` = In progress

---

### Phase 1: Environment Setup ✅ COMPLETE
> **Goal:** Every team member can run the project on their laptop.
> **Completed:** 2026-10-30

- [x] 1.1 — Python 3.10+ installed and verified (we have 3.11.9)
- [x] 1.2 — `requirements.txt` with pinned versions, installable with pip
- [x] 1.3 — ffmpeg installed and on PATH (v9.0.2)
- [x] 1.4 — `config.yaml` loads via `ml/config.py` helper
- [x] 1.5 — Test fixtures created: `test_audio.wav` (sine + silence), `test_silent.wav`, `test_video.avi`

**Files created/modified:**
- `ml/config.py` — Config loader with caching
- `tests/generate_fixtures.py` — Generates synthetic test files
- `tests/fixtures/` — Test audio and video files
- `.gitignore` — Updated with `.avi`
- `requirements.txt` — Added `sqlalchemy`, `httpx`, `joblib`, `soundfile`

---

### Phase 2: Audio Extractor ✅ COMPLETE
> **Goal:** `ml/extractors/audio.py` → takes `.wav` or `.mp4`, returns ~30 features prefixed `audio_`
> **Completed:** 2026-10-30

- [x] 2.1 — Load audio from .wav or .mp4 (extracts audio from video via ffmpeg if needed)
- [x] 2.2 — Energy-based VAD: short-time RMS energy → speech vs silence segments
- [x] 2.3 — Pause features: count, mean duration, pause-to-speech ratio
- [x] 2.4 — Speech rate in words/min (optional transcript argument)
- [x] 2.5 — Pitch (F0): mean, std, range using `librosa.pyin()`
- [x] 2.6 — Loudness: RMS energy mean and std
- [x] 2.7 — Jitter and shimmer via openSMILE eGeMAPS
- [x] 2.8 — MFCC 1–13: mean and std of each coefficient (26 features)
- [x] 2.9 — All keys prefixed `audio_`, returns flat dict
- [x] 2.10 — Edge cases: silent audio → None, short clips → None, missing file → None + log
- [x] 2.11 — 4 tests pass: sine wave, silent audio, missing file, with transcript

**Files created:**
- `ml/extractors/audio.py` — Full implementation (~200 lines)
- `tests/test_audio.py` — 4 test cases

**How it works internally:**
1. `_load_audio()` — loads .wav directly or extracts audio from video via ffmpeg
2. `_compute_vad_segments()` — energy-based voice activity detection
3. `_pause_features()` — counts and measures pauses
4. `_pitch_features()` — F0 via librosa pyin
5. `_loudness_features()` — RMS energy
6. `_opensmile_features()` — jitter/shimmer via eGeMAPS
7. `_mfcc_features()` — 13 MFCCs, mean and std each
8. `extract()` — orchestrates all of the above, returns flat dict or None

---

### Phase 3: Face Extractor ✅ COMPLETE
> **Goal:** `ml/extractors/face.py` → takes video file, returns ~14 features prefixed `face_`
> **Completed:** 2026-10-31

- [x] 3.1 — Load video with OpenCV, sample every 3rd frame (`config.yaml: face.frame_skip`)
- [x] 3.2 — ~~Py-Feat v2 Detectorv2~~ → replaced (Dec 2026) by MediaPipe blendshapes mapped to FACS AUs ×5 (OpenFace 0–5 scale). Py-Feat 2.x needs torch ≥2.5 + torchcodec + shared FFmpeg and failed on Windows with WinError 127 (risk R2 fallback)
- [x] 3.3 — AU summary stats: mean and std for AU04, AU06, AU12, AU15
- [x] 3.4 — Total AU activity: mean of sum of all AU intensities across frames
- [x] 3.5 — MediaPipe FaceLandmarker (Tasks API v1.2): run on sampled frames
- [x] 3.6 — Head pose estimation: pitch/yaw/roll from landmarks via `cv2.solvePnP`
- [x] 3.7 — Head movement velocity: mean per-frame change in pose angles
- [x] 3.8 — Blink detection: eye aspect ratio from landmarks → blinks per minute
- [x] 3.9 — Gaze direction: iris landmarks variance
- [x] 3.10 — Face detection rate + quality warning if < 0.5
- [x] 3.11 — Edge cases: missing file, unreadable video → return None + log
- [x] 3.12 — 3 tests pass: synthetic video, missing file, feature count

**Files created:**
- `ml/extractors/face.py` — Full implementation (~250 lines)
- `tests/test_face.py` — 3 test cases

**Technical notes:**
- Py-Feat v2 uses `Detectorv2.detect()` with image-based detection (bypasses torchcodec)
- MediaPipe v1.2 uses Tasks API (`FaceLandmarker`), not deprecated `mp.solutions`
- FaceLandmarker model auto-downloads on first run (~3.7 MB)
- Model file gitignored at `data/models/*.task`

---

### Phase 4: Text Extractor ✅ COMPLETE
> **Goal:** `ml/extractors/text.py` → takes audio file, returns ~9 features prefixed `text_`
> **Completed:** 2026-10-31

- [x] 4.1 — Whisper transcription: load base model, transcribe audio file (fp16=False for CPU)
- [x] 4.2 — Cache transcript to `data/transcripts/{filename}.json`
- [x] 4.3 — Language detection from Whisper → route to RoBERTa (English) or MuRIL (Indic)
- [x] 4.4 — Sentiment analysis: positive/negative/neutral scores
- [x] 4.5 — First-person pronoun ratio
- [x] 4.6 — Mean utterance length, lexical diversity, word count
- [x] 4.7 — Speaking time from Whisper segments
- [x] 4.8 — Language encoded as float (0=en, 1=hi, 2=mr, 3=other)
- [x] 4.9 — Edge cases: no speech, empty transcript → return None + log
- [x] 4.10 — 5 tests pass: linguistic features, empty text, missing file, caching, extraction

**Files created:**
- `ml/extractors/text.py` — Full implementation (~250 lines)
- `tests/test_text.py` — 5 test cases

**Technical notes:**
- Whisper base model (~140 MB) auto-downloads on first run, cached in `~/.cache/whisper`
- Sentiment model lazy-loaded and cached in memory — not reloaded per call
- Transcript caching prevents re-running Whisper (saves ~30s per file)
- Handles video files by extracting audio via ffmpeg first

---

### Phase 5: Pipeline Runner ✅ COMPLETE
> **Goal:** `ml/pipeline.py` — video in → feature vector out. Batch mode for directories.
> **Completed:** 2026-11-01

- [x] 5.1 — Split video into audio track via ffmpeg subprocess
- [x] 5.2 — `process_session(video_path)` → runs all 3 extractors, merges dicts
- [x] 5.3 — Metadata: session_id, duration, timestamp, warnings list
- [x] 5.4 — Partial failures: returns available features + warning
- [x] 5.5 — `scripts/extract_batch.py` CLI: `--input-dir`, `--output-csv`
- [x] 5.6 — Resumable: skips session_ids already in output CSV
- [x] 5.7 — Progress bar (tqdm), errors logged to `data/extraction_errors.log`
- [x] 5.8 — Tested on real video: 62 features, all 3 extractors working

**Files created/modified:**
- `ml/pipeline.py` — Full implementation (~120 lines)
- `scripts/extract_batch.py` — Batch CLI with resume support (~140 lines)
- `tests/test_pipeline.py` — 4 test cases

**Real test result (mytest.mp4, 14.3s):**
- Audio: 39 features, Face: 14 features, Text: 9 features
- Total: 62 features, 0 warnings

---

### Phase 6: Training & Evaluation ✅ COMPLETE
> **Goal:** Train Random Forest + XGBoost on DAIC-WOZ features, evaluate properly.
> **Completed:** 2026-11-22

- [x] 6.1 — Downloaded DAIC-WOZ dataset (275 participants, labels + pre-extracted features)
- [x] 6.2 — `scripts/download_daic.py` — downloads tar.gz, extracts only needed CSVs, deletes archives
- [x] 6.3 — `ml/aggregate_daic.py` — aggregates frame-level OpenSMILE/OpenFace features to session-level
- [x] 6.4 — Official train/dev/test splits used (163/56/56 participants)
- [x] 6.5 — SMOTE oversampling for class imbalance (24% depressed)
- [x] 6.6 — Train `RandomForestClassifier` (500 trees, balanced_subsample, SMOTE)
- [x] 6.7 — Train `GradientBoostingClassifier` (300 trees, learning_rate=0.03, SMOTE)
- [x] 6.8 — 5-fold stratified cross-validation on training set
- [x] 6.9 — Metrics: accuracy, F1, AUC with 95% bootstrap CIs on test set
- [x] 6.10 — Confusion matrix printed
- [x] 6.11 — Feature importances reported (top 15)
- [x] 6.12 — Models saved: `random_forest_screening.joblib`, `gradient_boosting_screening.joblib`
- [ ] 6.13 — `ml/evaluate.py`: ROC curve, confusion matrix plot, feature importance chart
- [ ] 6.14 — `ml/fusion.py`: weighted average of modality scores

**Training results (test set, 56 participants):**

| Model | Accuracy | F1 | AUC | 95% CI (F1) |
|---|---|---|---|---|
| Random Forest | 0.589 | 0.258 | 0.529 | [0.065, 0.462] |
| Gradient Boosting | 0.554 | 0.074 | 0.566 | [0.000, 0.222] |

**Top predictive features:** audio_pause_count, text_mean_utterance_length, MFCCs, face_au15_std, text_first_person_pronoun_ratio

**Files created:**
- `scripts/download_daic.py` — Dataset download + extraction script
- `ml/aggregate_daic.py` — Frame-level → session-level feature aggregation
- `ml/train.py` — Training pipeline with SMOTE, CV, and evaluation
- `data/features/daic_features.csv` — 275 participants × 77 columns
- `data/models/random_forest_screening.joblib` — Best screening model
- `data/models/gradient_boosting_screening.joblib`
- `data/models/training_results.json`
- `data/models/feature_columns.json`

---

### Phase 7: Backend API ✅ COMPLETE
> **Goal:** FastAPI server that accepts video uploads, runs pipeline, returns results.
> **Completed:** 2026-11-02

- [x] 7.1 — `POST /upload` — accepts video file, starts background pipeline, returns session_id
- [x] 7.2 — `GET /status/{id}` — returns real-time step-by-step processing progress
- [x] 7.3 — `GET /results/{id}` — returns all 62 features grouped by category with summary
- [x] 7.4 — CORS setup for frontend origin
- [x] 7.5 — Background threading for pipeline processing
- [x] 7.6 — Step-by-step status updates (extracting audio → face → text → merging)
- [ ] 7.7 — Integrate trained model: return screening score with results
- [ ] 7.8 — Add emotion timeline to results

**Files created:**
- `backend/main.py` — FastAPI with 3 endpoints, background threading, in-memory session store

**Technical notes:**
- In-memory session store for demo (SQLite schema designed but not connected)
- Raw video deleted after feature extraction

---

### Phase 8: Frontend Dashboard ✅ COMPLETE
> **Goal:** React app for upload, recording, and results display.
> **Completed:** 2026-11-03

- [x] 8.1 — Project setup: React + axios
- [x] 8.2 — Upload page: drag-and-drop file upload
- [x] 8.3 — Webcam recording: 60s countdown timer, auto-stop, 5 screening questions, Next button
- [x] 8.4 — Upload flow: POST to `/upload`, poll `/status/{id}` every 1.5s
- [x] 8.5 — Results page: animated pipeline progress (4 step cards)
- [x] 8.6 — Summary cards: Face, Voice, Speech with key stats
- [x] 8.7 — Expandable feature tables with descriptions
- [x] 8.8 — Disclaimer text on results page
- [x] 8.9 — Warnings box for pipeline issues
- [ ] 8.10 — Screening score gauge (needs model integration)
- [ ] 8.11 — Emotion timeline chart (needs emotion model)

**Files created:**
- `frontend/src/App.js` — Main component with routing
- `frontend/src/App.css` — Complete styling (purple theme, responsive)
- `frontend/src/pages/UploadPage.js` — Upload + webcam recording
- `frontend/src/pages/ResultsPage.js` — Pipeline progress + feature display

---

### Phase 9: Integration & Testing ✅ COMPLETE
> **Goal:** Everything works end-to-end — model returns screening score, emotions shown on timeline.
> **Completed:** 2026-11-22

- [x] 9.1 — `ml/fusion.py` — loads trained RF model, returns screening_probability + risk_level + top contributing features
- [x] 9.2 — `ml/evaluate.py` — generates ROC curve, confusion matrix, feature importance plots (6 PNG files)
- [x] 9.3 — Backend integrates screening model: `predict_screening()` runs after feature extraction, returns score with results
- [x] 9.4 — Emotion timeline: FER library classifies 7 emotions at 10-second intervals across video
- [x] 9.5 — Backend pipeline now 6 steps: audio → face → text → emotion → screening → done
- [x] 9.6 — Frontend: screening gauge (SVG arc with needle, color-coded risk level, top feature bars)
- [x] 9.7 — Frontend: emotion timeline (stacked area chart via Recharts, emotion chips with percentages)
- [x] 9.8 — Progress display updated to show 6 pipeline steps
- [ ] 9.9 — End-to-end test: record video → upload → pipeline runs → dashboard shows screening + emotions
- [x] 9.10 — Profile pipeline: 85.5s for 30s video, ~14 min estimated for 5-min video
- [x] 9.11 — Memory check: peak 1,372 MB (1.3 GB) — well under 8 GB limit
- [x] 9.12 — Privacy audit: no PII in code, data/raw/ gitignored, no hardcoded paths

**Files created/modified:**
- `ml/fusion.py` — Screening model inference + weighted late fusion
- `ml/evaluate.py` — Evaluation plots (ROC, confusion matrix, feature importance)
- `backend/main.py` — Added emotion timeline, screening model integration, 6-step pipeline
- `frontend/src/pages/ResultsPage.js` — Screening gauge, emotion timeline chart
- `frontend/src/App.css` — Styles for gauge, emotion chips, stacked area chart
- `data/models/plots/` — 6 evaluation plots (ROC, confusion, features × 2 models)

---

### Phase 10: Evaluation & Report 🔲 IN PROGRESS
> **Goal:** Real numbers for the final report.

- [x] 10.1 — Obtain DAIC-WOZ dataset access (275 participants downloaded)
- [x] 10.2 — Run pipeline on all 275 DAIC-WOZ participants → extracted features (daic_features.csv)
- [x] 10.3 — Train and evaluate screening classifier → accuracy, F1, AUC with 95% CIs
- [x] 10.4 — MELD emotion validation: test labels (2,610 utterances) obtained. Video clips (10.9 GB) download incomplete. Script ready (`ml/evaluate_meld.py`). FER published accuracy (~65% on FER-2013) reported with caveats in README.
- [ ] 10.5 — Indian speaker testing (HindiSER access pending — noted as limitation in README)
- [x] 10.6 — Fill in README results tables: depression screening, performance, roadmap, project structure
- [x] 10.7 — Generate plots: ROC curve, confusion matrix, feature importance bar chart (6 PNGs)
- [x] 10.8 — Pipeline profiling: 85.5s / 30s video, peak 1.3 GB RAM, face extraction is bottleneck
- [x] 10.9 — `ml/evaluate_meld.py` — evaluation script for FER on MELD with confusion matrix plot
- [x] 10.10 — `scripts/profile_pipeline.py` — automated timing + memory profiler

**Target numbers:**

| Metric | Target | Dataset |
|---|---|---|
| Emotion accuracy | 70%+ | MELD |
| Depression screening accuracy | 80%+ | DAIC-WOZ |
| Depression screening AUC | 0.75+ | DAIC-WOZ |
| Processing time per 5-min session | < 30 seconds | Local |
| Peak memory | < 8 GB | Local |
| Works on Indian speakers | Yes, with reported numbers | Custom / HindiSER |

---

## Overall Progress

| Phase | Status | Date Completed |
|---|---|---|
| Phase 1: Environment Setup | ✅ Complete | 2026-10-30 |
| Phase 2: Audio Extractor | ✅ Complete | 2026-10-30 |
| Phase 3: Face Extractor | ✅ Complete | 2026-10-31 |
| Phase 4: Text Extractor | ✅ Complete | 2026-10-31 |
| Phase 5: Pipeline Runner | ✅ Complete | 2026-11-01 |
| Phase 6: Training & Evaluation | ✅ Complete | 2026-11-22 |
| Phase 7: Backend API | ✅ Complete | 2026-11-02 |
| Phase 8: Frontend Dashboard | ✅ Complete | 2026-11-03 |
| Phase 9: Integration & Polish | ✅ Complete | 2026-11-22 |
| Phase 10: Evaluation & Report | 🔲 In Progress | — |

---

## Timeline

```
Week 1       Phase 1 (Setup) + apply for DAIC-WOZ          ✅ Done
Week 2–3     Phase 2 (Audio) + Phase 3 (Face) + Phase 4 (Text)  ← parallel
Week 4       Phase 5 (Pipeline runner)
Week 5       Phase 6 (Training logic)
Week 6–7     Phase 7 (Backend) + Phase 8 (Frontend)  ← parallel
Week 8       Phase 9 (Integration testing)
Week 9–10    Phase 10 (Evaluation on real data + report)
```

## Phase Dependencies

```
Phase 2 (Audio) ──┐
Phase 3 (Face)  ──┼── Phase 5 (Pipeline) ── Phase 6 (Training)
Phase 4 (Text)  ──┘         │
                             └── Phase 7 (Backend) ── Phase 8 (Frontend)
                                                            │
                                              Phase 9 (Integration) ── Phase 10 (Report)
```

- Phases 2, 3, 4 can run **in parallel** (assign to different team members)
- Phases 7 and 8 can run **in parallel** once Phase 5 works

---

## Risks & Mitigations

| # | Risk | Impact | Mitigation | Owner |
|---|---|---|---|---|
| R1 | DAIC-WOZ access delayed | Cannot train screening classifier | Build emotion part first; use synthetic labels to test pipeline | Team |
| R2 | Py-Feat too slow on CPU | Face extraction > 2 min for 5-min video | Process every 3rd frame; fall back to MediaPipe blendshapes | Phase 3 |
| R3 | Whisper inaccurate on Indian English | Wrong transcripts → bad text features | Try whisper small model; allow manual transcript override | Phase 4 |
| R4 | MuRIL has no sentiment classification head | Hindi sentiment scoring fails | Fine-tune a tiny classification head on available Hindi sentiment data | Phase 4 |
| R5 | RAM overflow on 8 GB laptop | OOM crashes | Load one model at a time; unload after use; run extractors sequentially | Phase 5 |
| R6 | Team members blocked on dependencies | Cascading delays | Phases 2/3/4 are independent — assign to different people | Team |

---

## Rules During Development

1. **Check this file before starting any task.** If the task isn't listed here, don't do it.
2. **No scope creep.** Cool feature ideas go in a "maybe later" list, not into code.
3. **Test each phase before moving on.** A broken extractor breaks everything downstream.
4. **Commit after every working phase.** Tag it so you can roll back.
5. **Never say "diagnosis."** Always say "screening indicator."
6. **Never commit data files.** Run `git status` before every push. Check `.gitignore`.
7. **CPU only.** If your code needs a GPU to run, you are doing it wrong.
8. **Mark tasks complete in this file** when they are tested and pushed.
