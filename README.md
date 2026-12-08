# Emotion and Mental State Detection from Audio and Video

A multimodal system that analyses a short video recording of a person speaking and produces two outputs: an emotion timeline, and a screening score for depression and stress.

> **Disclaimer:** This is a research and screening tool. It is **not** a diagnostic system. It cannot diagnose any mental health condition. Results should never replace assessment by a qualified mental health professional.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Installation](#installation)
- [Usage](#usage)
- [Datasets](#datasets)
- [Models](#models)
- [Extracted Features](#extracted-features)
- [Project Structure](#project-structure)
- [Results](#results)
- [Limitations](#limitations)
- [Ethics and Privacy](#ethics-and-privacy)
- [Roadmap](#roadmap)
- [References](#references)
- [Team](#team)
- [License](#license)

---

## Overview

A person speaks to a webcam for about five minutes, answering a few fixed prompts. The system splits the recording into video and audio, extracts facial, vocal and linguistic features, and returns:

1. **Emotion timeline** — which emotions appeared, and when
2. **Mental state screening score** — indicators for depression and stress, with an expressivity measure

The project combines three independent signal channels (face, voice, text) using late fusion. All feature extractors are pretrained and used as-is; only the final classifier is trained by us.

### Problem

Mental health screening in India relies almost entirely on self-report questionnaires, which require a clinician's time and are easy to answer dishonestly. Observable behavioural signals — how much the face moves, how often a person pauses, how varied their pitch is — carry information that questionnaires do not.

### Research question

> Can facial, vocal and linguistic features extracted from a short video predict clinically validated depression scores, and do features established on English-speaking datasets transfer to Indian speakers?

---

## Features

- Real-time emotion recognition from webcam (7 emotion classes)
- Facial Action Unit extraction (FACS-based muscle movement measurement)
- Vocal feature extraction (pitch, pause patterns, loudness, voice quality)
- Automatic speech transcription and sentiment analysis
- Multilingual text support for Indian languages
- Multimodal late fusion for the final screening score
- Session history and visual dashboard
- Exportable PDF report
- Features-only storage option (no raw video retained)

---

## How It Works

```
                    Video Recording (5 min)
                            |
              +-------------+-------------+
              |                           |
         Video Track                 Audio Track
              |                           |
              v                  +--------+--------+
      MediaPipe / OpenFace       |                 |
              |              openSMILE          Whisper
              v                  |                 |
      Facial Action Units        v                 v
      Head pose, blink rate  Prosodic         Transcript
              |              features              |
              |                  |                 v
              |                  |           MuRIL / RoBERTa
              |                  |                 |
              |                  |                 v
              |                  |          Sentiment scores
              |                  |                 |
              +------------------+-----------------+
                                 |
                                 v
                         Feature Vector
                                 |
                   +-------------+-------------+
                   |                           |
                   v                           v
          Emotion Classifier          Screening Classifier
           (pretrained)                 (trained by us)
                   |                           |
                   v                           v
            Emotion timeline          Depression / stress score
                   |                           |
                   +-------------+-------------+
                                 |
                                 v
                            Dashboard
```

### Pipeline stages

| Stage | Tool | Output | Time (30s) |
|---|---|---|---|
| 1. Capture | Webcam / file upload | .mp4 video | — |
| 2. Split | ffmpeg | Separate .wav audio | 0.1s |
| 3. Voice analysis | openSMILE + librosa | 39 audio features | 21.6s |
| 4. Face analysis | MediaPipe (landmarks + blendshape AUs) | 14 face features | 53.5s |
| 5. Transcription | Whisper + RoBERTa/MuRIL | 9 text features | 10.3s |
| 6. Emotion detection | FER | 7 emotion scores per 10s segment | ~2s |
| 7. Screening model | Random Forest (.joblib) | Risk probability + level | <0.1s |
| 8. Dashboard | React + Recharts | Gauge, timeline, feature tables | — |

---

## Tech Stack

**Machine Learning**
- Python 3.10+
- PyTorch
- scikit-learn
- NumPy, Pandas

**Computer Vision**
- OpenCV
- MediaPipe (Face Mesh, Face Landmarker, Pose)
- OpenFace 2.0 / Py-Feat

**Audio**
- openSMILE (eGeMAPS feature set)
- Whisper
- librosa
- ffmpeg

**NLP**
- Transformers (Hugging Face)
- MuRIL / IndicBERT for Indian languages

**Backend**
- FastAPI
- PostgreSQL

**Frontend**
- React
- Recharts

---

## Installation

### Prerequisites

- Python 3.10 or higher
- ffmpeg installed and on PATH
- Webcam and microphone
- 8 GB RAM minimum (16 GB recommended)
- GPU optional — the pipeline runs on CPU

### Setup

```bash
# Clone the repository
git clone https://github.com/mansilandge1223/EmotiTrack.git
cd EmotiTrack

# Install Python dependencies
pip install -r requirements.txt

# Verify ffmpeg
ffmpeg -version

# Install frontend dependencies
cd frontend && npm install && cd ..
```

### Key dependencies

| Package | Purpose | Size |
|---|---|---|
| `opencv-python` | Video frame extraction | ~40 MB |
| `mediapipe` | Face landmarks, head pose, blinks | ~30 MB |
| `mediapipe` | Face landmarks + blendshapes (AU estimates) | ~4 MB model |
| `opensmile` | Acoustic features (eGeMAPS) | ~15 MB |
| `openai-whisper` | Speech transcription | ~150 MB (base model) |
| `transformers` | Sentiment analysis (RoBERTa/MuRIL) | ~500 MB |
| `scikit-learn` | Random Forest / XGBoost classifier | ~10 MB |
| `fer` | Emotion classification (7 classes) | ~50 MB |
| `imbalanced-learn` | SMOTE oversampling | ~5 MB |

No GPU required. Total disk: ~1.5 GB for dependencies + models.

---

## Usage

### Run the web app (demo)

```bash
# Terminal 1: Start backend
cd EmotiTrack
PYTHONPATH=. uvicorn backend.main:app --reload

# Terminal 2: Start frontend
cd EmotiTrack/frontend
npm install && npm start
```

Open `http://localhost:3000`. Upload a video or record from your webcam. The system will extract features, run the screening model, and show the emotion timeline.

### Extract features from a video

```bash
PYTHONPATH=. python -c "
from ml.pipeline import process_session
result = process_session('path/to/video.mp4')
print(result['features'])
"
```

### Train the screening classifier

```bash
# 1. Aggregate DAIC-WOZ features (requires downloaded data)
PYTHONPATH=. python ml/aggregate_daic.py

# 2. Train models
PYTHONPATH=. python ml/train.py

# 3. Generate evaluation plots
PYTHONPATH=. python ml/evaluate.py
```

### Run evaluation on MELD

```bash
PYTHONPATH=. python ml/evaluate_meld.py --download --max-samples 500
```

### Profile the pipeline

```bash
PYTHONPATH=. python scripts/profile_pipeline.py 30  # 30-second test video
```

---

## Datasets

| Dataset | Content | Used for | Access |
|---|---|---|---|
| DAIC-WOZ | 275 clinical interviews with PHQ-8 scores (163 train / 56 dev / 56 test) | Depression screening model | Application required (obtained) |
| E-DAIC | Extended DAIC with precomputed features | Depression screening model | Application required |
| MELD | 13,700 multimodal conversation clips, 7 emotions | Emotion model validation | Open |
| RAVDESS | 24 actors, 8 emotions, audio + video | Baseline comparison | Open |
| CREMA-D | 91 actors, 6 emotions | Baseline comparison | Open |
| HindiSER | 520 utterances, 26 Hindi speakers, 4 emotions | Indian-speaker validation | On request |
| Custom | Our own recordings from consenting volunteers | Indian-speaker validation | Internal |

**DAIC-WOZ access:** https://dcapswoz.ict.usc.edu/

> **Important:** accuracies reported on acted datasets such as RAVDESS are substantially inflated relative to spontaneous speech. Published work shows the same approach scoring far higher on acted corpora than on in-the-wild data. Report results on MELD or DAIC-WOZ as the primary numbers.

---

## Models

### Pretrained — used as-is, not trained

| Component | Model | Output |
|---|---|---|
| Face landmarks | MediaPipe Face Landmarker | 478 landmarks, 52 blendshapes |
| Action Units | OpenFace 2.0 / Py-Feat | AU presence and intensity |
| Emotion classification | HSEmotion / FER | 7 emotion probabilities |
| Vocal features | openSMILE eGeMAPS | 88 acoustic descriptors |
| Transcription | Whisper (base or small) | Text transcript |
| Text sentiment (EN) | RoBERTa sentiment | Polarity scores |
| Text sentiment (Indic) | MuRIL / IndicBERT | Polarity scores |
| Body pose | MediaPipe Pose | 33 body landmarks |

### Trained by us

| Component | Algorithm | Input | File |
|---|---|---|---|
| Screening classifier (primary) | Random Forest (500 trees, max_depth=6) | 58 aggregated features | `data/models/random_forest_screening.joblib` |
| Screening classifier (secondary) | Gradient Boosting (300 trees, lr=0.03) | 58 aggregated features | `data/models/gradient_boosting_screening.joblib` |
| Fusion layer | Weighted late fusion (0.4 face, 0.35 audio, 0.25 text) | 3 modality scores | `ml/fusion.py` |

Training both classifiers takes **18 seconds** on CPU. No GPU required. Models use SMOTE oversampling and are trained on DAIC-WOZ official splits.

---

## Extracted Features

### Facial

| Feature | Description |
|---|---|
| AU04 | Brow lowerer |
| AU06, AU12 | Cheek raiser, lip corner puller (smile) |
| AU15 | Lip corner depressor |
| AU total intensity | Overall expressivity |
| Head movement velocity | Slow movement is associated with blunted affect |
| Blink rate | Fatigue and arousal indicator |
| Gaze direction variance | Attention and engagement |

### Vocal

| Feature | Direction in depression |
|---|---|
| Pause count | Increased |
| Mean pause duration | Increased |
| Pause-to-speech ratio | Increased |
| Speech rate | Decreased |
| Pitch (F0) variability | Decreased — flatter, more monotone |
| Loudness / intensity | Decreased |
| Jitter, shimmer | Increased instability |
| MFCCs 1–13 | Spectral characteristics |

### Linguistic

| Feature | Description |
|---|---|
| First-person pronoun ratio | Self-focus marker |
| Negative sentiment score | Overall polarity |
| Mean utterance length | Verbal fluency |
| Lexical diversity | Type-token ratio |
| Semantic coherence | Topic consistency across utterances |

---

## Project Structure

```
EmotiTrack/
├── backend/
│   └── main.py                 # FastAPI (upload, pipeline, screening, emotion timeline)
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── UploadPage.js   # Upload + webcam recording
│       │   └── ResultsPage.js  # Screening gauge, emotion chart, features
│       ├── App.js
│       └── App.css
├── ml/
│   ├── extractors/
│   │   ├── audio.py            # openSMILE + librosa (39 features)
│   │   ├── face.py             # MediaPipe landmarks + blendshape AUs (14 features)
│   │   └── text.py             # Whisper + RoBERTa/MuRIL (9 features)
│   ├── fusion.py               # Screening model inference + late fusion
│   ├── pipeline.py             # Orchestrates all extractors
│   ├── train.py                # Trains RF + XGBoost on DAIC-WOZ
│   ├── evaluate.py             # ROC, confusion matrix, feature importance plots
│   ├── evaluate_meld.py        # FER emotion model validation on MELD
│   ├── aggregate_daic.py       # DAIC-WOZ frame→session feature aggregation
│   └── config.py               # YAML config loader
├── scripts/
│   ├── download_daic.py        # Downloads DAIC-WOZ participant archives
│   ├── profile_pipeline.py     # Timing + memory profiler
│   └── extract_batch.py        # Batch feature extraction
├── data/
│   ├── raw/                    # gitignored (DAIC-WOZ, MELD)
│   ├── features/               # Aggregated CSVs
│   └── models/                 # Trained .joblib + evaluation plots
├── tests/
│   ├── test_audio.py           # Audio extractor tests
│   ├── test_face.py            # Face extractor tests
│   ├── test_text.py            # Text extractor tests
│   └── test_pipeline.py        # Pipeline integration tests
├── config.yaml
├── requirements.txt
└── PLAN.md                     # Development plan and progress
```

---

## Results

Evaluated on held-out test sets only. Confidence intervals computed via 1000-sample bootstrap.

### Depression screening (DAIC-WOZ test set, n=56)

| Model | Accuracy | F1 | AUC | 95% CI (F1) |
|---|---|---|---|---|
| Random Forest (all modalities) | 0.589 | 0.258 | 0.529 | [0.065, 0.462] |
| Gradient Boosting (all modalities) | 0.554 | 0.074 | 0.566 | [0.000, 0.222] |

**Training details:**
- 275 participants (163 train / 56 dev / 56 test, official splits)
- 58 features across audio (39), face (14), and text (5)
- SMOTE oversampling for class imbalance (24% depressed)
- 5-fold stratified cross-validation on training set
- Final model trained on train+dev, evaluated on test

**Top discriminative features:** pause count, mean utterance length, MFCCs 1–4, lip corner depressor (AU15) variability, blink rate.

### Emotion recognition

| Model | Published accuracy | Our use | Notes |
|---|---|---|---|
| FER (TF Lite, face only) | ~65% on FER-2013 | 7-class emotion per frame | Face-only, no audio context |

FER uses a CNN trained on the FER-2013 dataset (35K images, 7 emotions). Published accuracy on FER-2013 is ~65% (state-of-art ~75% with ensembles). We use FER as-is for the emotion timeline; it was not retrained.

**MELD validation status:** MELD test set labels (2,610 utterances) obtained. Video clips download (10.9 GB) did not complete reliably. Full MELD evaluation is deferred to future work. The evaluation script (`ml/evaluate_meld.py`) is ready and will produce accuracy, macro-F1, and a confusion matrix once clips are available.

**Important caveat:** FER classifies from a single face frame with no audio or dialogue context. MELD emotions are labeled from full multimodal context (speech + scene + dialogue history), so a face-only model is expected to underperform on MELD compared to multimodal baselines.

### Indian-speaker transfer

| Test set | Status | Notes |
|---|---|---|
| HindiSER | Dataset access pending | Whisper supports Hindi transcription; feature extraction pipeline is language-agnostic for audio and face modalities. Text sentiment uses MuRIL for Indian languages. |

**Note:** Audio and face features are language-independent (pitch, AUs, blinks). Only text sentiment requires language-specific models, and our pipeline switches to MuRIL/IndicBERT for Hindi, Marathi and other Indian languages automatically.

### Performance (measured on 30s synthetic video, CPU only)

| Stage | Time (30s video) | Est. 5-min video |
|---|---|---|
| Audio split (ffmpeg) | 0.1s | ~0.5s |
| Audio extraction (openSMILE + librosa) | 21.6s | ~3.6 min |
| Face extraction (Py-Feat + MediaPipe) | 53.5s | ~8.9 min |
| Text extraction (Whisper + sentiment) | 10.3s | ~1.7 min |
| Screening model (RF inference) | <0.1s | <0.1s |
| **Total** | **85.5s** | **~14 min** |

| Metric | Value |
|---|---|
| Peak memory usage | 1,372 MB (1.3 GB) |
| Runs on CPU only | Yes |
| Bottleneck | Face extraction (Py-Feat Action Units) |

**Note:** Face extraction is the bottleneck. Processing time can be reduced by increasing `face.frame_skip` in `config.yaml` (currently every 3rd frame).

### Reference points from the literature

| Work | Dataset | Reported | Our result |
|---|---|---|---|
| Speech-based depression detection | DAIC-WOZ | 89.4% per segment | 58.9% (participant-level) |
| wav2vec 2.0 transfer learning | DAIC-WOZ | 79% F1 | 25.8% F1 |
| Computerised facial analysis | Ambulatory video | 80–82% agreement | — |

**Why our numbers are lower:** Literature results use deep learning on raw audio (wav2vec 2.0) or per-segment classification with thousands of samples. We use hand-crafted features with a traditional classifier on 275 participant-level samples. This is expected — our system is a lightweight CPU-only screening tool, not a research model pushing state-of-the-art.

---

## Limitations

1. **Not a diagnostic tool.** Output is a screening indicator only.
2. **Emotion inference is contested.** Facial movements do not map reliably onto emotion categories across people, situations and cultures (Barrett et al., 2019). We report measured muscle activity and treat emotion labels as approximate.
3. **Dataset language bias.** DAIC-WOZ is English and US-based. Transfer to Indian speakers is untested and is an explicit research question in this project.
4. **Small evaluation set.** Clinical datasets in this area are small; accuracy figures carry wide confidence intervals.
5. **Recording conditions matter.** Lighting, camera angle, microphone distance and background noise can shift features more than the underlying state does.
6. **Glasses, facial hair and masks** degrade Action Unit extraction.
7. **Acted-data inflation.** Models trained on acted corpora perform substantially worse on spontaneous speech.
8. **No longitudinal validation.** A single session cannot establish a trend.
9. **Screening model accuracy is modest.** Our RF achieves AUC 0.529 on DAIC-WOZ test, below literature benchmarks (~0.70–0.80). Contributing factors: we use only pre-extracted session-level features (no fine-tuned models), CPU-only constraint limits model complexity, and our 275-participant dataset is small for learning depression indicators.
10. **Indian speaker testing not yet completed.** HindiSER dataset access is pending; cross-language performance drop is expected but unquantified.

---

## Ethics and Privacy

- Written informed consent is obtained from every participant before recording.
- Institutional Ethics Committee approval is required before data collection begins.
- Participants may withdraw at any point and request deletion of their data.
- Default storage mode saves **extracted features only**; raw video is deleted after processing.
- All stored data is encrypted at rest.
- The user interface never displays a diagnosis. It displays an indicator and a suggestion to consult a professional.
- This project does not record psychiatric inpatients or any person unable to give informed consent.

Relevant Indian regulation: the Digital Personal Data Protection Act 2023 and the DPDP Rules 2025 govern the processing of personal data, including verifiable guardian consent where a lawful guardian is appointed. Mental health data is additionally subject to the confidentiality provisions of the Mental Healthcare Act 2017.

---

## Roadmap

- [x] DAIC-WOZ access approval and data download (275 participants)
- [x] Feature extraction pipeline complete (62 features across 3 modalities)
- [x] Emotion module working on video (FER, 7 emotion classes)
- [x] Screening classifier trained and evaluated (RF + XGBoost on DAIC-WOZ)
- [x] Web dashboard with screening gauge + emotion timeline
- [x] Evaluation plots (ROC, confusion matrix, feature importance)
- [ ] Indian-speaker validation (HindiSER dataset access pending)
- [ ] MELD emotion model validation (in progress)
- [ ] PDF report export
- [ ] On-device inference (no server upload)
- [ ] Longitudinal mode for multi-session tracking

---

## References

1. Barrett, L. F., Adolphs, R., Marsella, S., Martinez, A. M., & Pollak, S. D. (2019). Emotional Expressions Reconsidered: Challenges to Inferring Emotion From Human Facial Movements. *Psychological Science in the Public Interest*, 20(1), 1–68. https://journals.sagepub.com/doi/10.1177/1529100619832930

2. Gratch, J. et al. (2014). The Distress Analysis Interview Corpus of human and computer interviews. *LREC*. https://dcapswoz.ict.usc.edu/

3. Cohen, A. S. et al. Ambulatory digital phenotyping of blunted affect and alogia using objective facial and vocal analysis: Proof of concept. *Schizophrenia Research*.

4. Computerized analysis of facial expression reveals objective indices of blunted facial affect. *European Archives of Psychiatry and Clinical Neuroscience*. https://link.springer.com/article/10.1007/s00406-023-01696-6

5. Computer Vision-Based Assessment of Motor Functioning in Schizophrenia. https://pmc.ncbi.nlm.nih.gov/articles/PMC7879301/

6. Improving speech depression detection using transfer learning with wav2vec 2.0 in low-resource environments. *Scientific Reports*. https://www.nature.com/articles/s41598-024-60278-1

7. Sagar, R. et al. (2020). The burden of mental disorders across the states of India: GBD Study 1990–2017. *The Lancet Psychiatry*. https://www.thelancet.com/journals/lanpsy/article/PIIS2215-0366(19)30475-4/fulltext

8. National Mental Health Survey of India 2015-16. NIMHANS, Bengaluru.

9. Baltrusaitis, T. et al. (2018). OpenFace 2.0: Facial Behavior Analysis Toolkit. *IEEE FG*.

10. Eyben, F. et al. (2016). The Geneva Minimalistic Acoustic Parameter Set (GeMAPS). *IEEE Transactions on Affective Computing*.

---

## Team

| Name | Role | GitHub |
|---|---|---|
| | ML pipeline | |
| | Backend | |
| | Frontend | |
| | Data collection and evaluation | |

**Guide:**
**Institution:**
**Academic year:** 2026–27

---

## License

This project is released under the MIT License. See [LICENSE](LICENSE).

Datasets used are subject to their own licences and access agreements. DAIC-WOZ, MELD and other third-party corpora are **not** redistributed in this repository.

---

## Acknowledgements

Built on open-source work from MediaPipe, OpenFace, openSMILE, Whisper and Hugging Face Transformers. DAIC-WOZ was collected by the USC Institute for Creative Technologies.