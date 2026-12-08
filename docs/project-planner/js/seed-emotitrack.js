/* seed-emotitrack.js — the real EmotiTrack project documentation, compiled from PLAN.md,
 * README.md, docs/progress.md, CLAUDE.md, config.yaml and the source code (Dec 2026).
 * Loaded into the "My Project" workspace once (or on demand from Settings).
 * Wording rule from CLAUDE.md: screening indicator only — never a diagnosis. */
(function () {
  'use strict';
  const PP = window.PP;

  PP.emotitrackProject = function () {
    const N = PP.makeNode;
    const root = PP.blankProject();
    root.title = 'EmotiTrack — Multimodal Emotion & Mental State Screening';
    root.description = 'A person speaks to a webcam for a few minutes. The system shows which emotions appeared and when, and gives a screening indicator for depression and stress. It is a screening tool, never a diagnostic one, and always suggests consulting a qualified professional.';
    Object.assign(root.props, {
      domain: 'Affective computing — multimodal machine learning (computer vision + speech + NLP) for mental-health screening',
      team: '[Add team member names — ML pipeline, Backend, Frontend, Data & evaluation]',
      guide: '[Project Guide]',
      institute: '[Institute / Department]',
      year: '2026–27',
    });

    const sec = (k) => root.children.find((c) => c.props.key === k);
    const grp = (k, t) => {
      const g = sec(k).children.find((c) => c.title === t);
      if (!g) throw new Error('seed: missing group ' + k + '/' + t);
      return g;
    };
    const topic = (k, t, text, status) => {
      const n = sec(k).children.find((c) => c.title === t);
      if (!n) throw new Error('seed: missing topic ' + k + '/' + t);
      n.props.content = text;
      n.status = status || 'Completed';
      return n;
    };
    const diagramNode = (k, t) => {
      const n = sec(k).children.find((c) => c.title === t);
      if (!n) throw new Error('seed: missing diagram ' + k + '/' + t);
      return n;
    };
    const rec = (type, title, props, status, priority, extra) =>
      N(type, title, props || {}, [], Object.assign({ status: status || (PP.TYPES[type].tracked ? 'Not Started' : ''), priority: priority || (PP.TYPES[type].priority ? 'Medium' : '') }, extra || {}));
    const ids = (...nodes) => nodes.filter(Boolean).map((n) => n.id);

    /* ================= A. PROJECT OVERVIEW ================= */
    topic('A', 'Finalized Project Title', 'Emotion and Mental State Detection from Audio and Video using Multimodal Deep Learning (EmotiTrack)');
    topic('A', 'Project Domain', 'Affective computing and machine learning for mental-health screening. Combines computer vision (facial Action Units, head pose, blinks), speech processing (prosody, pauses, voice quality) and NLP (transcription, sentiment, linguistic markers) through late fusion.');
    topic('A', 'Problem Statement', 'Mental health screening in India relies almost entirely on self-report questionnaires, which require a clinician\'s time and are easy to answer dishonestly. Observable behavioural signals — how much the face moves, how often a person pauses, how varied their pitch is — carry information that questionnaires do not capture.\n\nResearch question: Can facial, vocal and linguistic features extracted from a short video predict clinically validated depression scores (PHQ-8), and do features established on English-speaking datasets transfer to Indian speakers?');
    topic('A', 'Background and Motivation', '• Mental disorders carry a large and growing burden across Indian states (Lancet Psychiatry GBD study, Sagar et al. 2020; National Mental Health Survey 2015-16, NIMHANS), while access to clinicians is limited.\n• Research shows behavioural markers — blunted facial affect, longer pauses, monotone pitch, increased first-person pronoun use — are associated with depressive symptoms.\n• Clinical datasets such as DAIC-WOZ (USC ICT) make it possible to test these markers against validated PHQ-8 scores.\n• Most published systems need GPUs and large deep models; a lightweight, CPU-only, interpretable screening aid is more practical for students and low-resource settings.');
    topic('A', 'Proposed Solution', 'A web application where a person records (or uploads) a short video answering fixed prompts. The backend splits the video into audio and video tracks and runs three pretrained feature extractors:\n• Face — MediaPipe FaceLandmarker: blendshapes mapped to Action Units, head pose, blinks, gaze → 14 features\n• Voice — openSMILE eGeMAPS + librosa (pauses, pitch, loudness, jitter, shimmer, spectral balance, MFCCs) → 48 features\n• Text — Whisper transcription + RoBERTa / MuRIL sentiment + linguistic markers → 9 features\nThe 71-feature vector feeds (1) a pretrained FER emotion classifier that builds a 7-emotion timeline, and (2) the only model we train — a Random Forest screening classifier trained on DAIC-WOZ — that returns a screening probability, a risk level (low / moderate / elevated indicator) and the top contributing features. A React dashboard shows a gauge, the emotion timeline, feature tables and a disclaimer recommending a qualified professional.');
    topic('A', 'Scope of the Project', 'IN SCOPE\n• Single-session analysis of one recording (webcam or uploaded file)\n• Emotion timeline (7 classes) and screening indicator (depression risk probability + level)\n• CPU-only pipeline on an 8 GB RAM laptop\n• Training exactly one small classifier (Random Forest / Gradient Boosting) on aggregated features\n• Evaluation on public clinical data (DAIC-WOZ) with confidence intervals\n\nOUT OF SCOPE (PLAN.md)\n• Multi-session tracking / trends\n• Real-time live streaming\n• Mobile app\n• PDF report export\n• Body pose / gesture analysis\n• Custom deep learning or fine-tuning; any GPU-dependent feature\n• Any diagnostic language or diagnostic claim');
    topic('A', 'Project Objectives', '1. Build modular, pretrained feature extractors for face, audio and text with a common extract(path) → dict interface.\n2. Aggregate frame/segment-level signals into a session-level feature vector (~60–90 features).\n3. Train and evaluate a CPU-friendly screening classifier on DAIC-WOZ at participant level, reporting accuracy, F1 and AUC with 95% bootstrap CIs.\n4. Produce an emotion timeline using a pretrained 7-class emotion model.\n5. Deliver a FastAPI + React demo: record/upload → live progress → screening gauge + emotion timeline.\n6. Measure processing time, memory and face-detection failure rate.\n7. Investigate transfer to Indian speakers (HindiSER) and multilingual text (MuRIL).');
    topic('A', 'Expected Outcomes', '• Working end-to-end demo (record → results) — built; full live end-to-end test still pending\n• Screening results on DAIC-WOZ test split (n=56) with confidence intervals — achieved (RF accuracy 0.589, F1 0.258, AUC 0.529)\n• Emotion model validation on MELD — script ready, data download incomplete\n• Indian-speaker check on HindiSER — pending dataset access\n• Performance report: 85.5 s per 30 s clip, peak 1.3 GB RAM — measured\n\nTargets set in PLAN.md: emotion accuracy 70%+ (MELD), screening accuracy 80%+ and AUC 0.75+ (DAIC-WOZ), < 30 s per 5-min session, < 8 GB RAM. Only the memory target is currently met; the gap is documented honestly in Results and Limitations.', 'In Progress');

    /* ================= B. SYSTEM ANALYSIS ================= */
    topic('B', 'Existing System', 'Screening for depression and stress is done with self-report questionnaires such as PHQ-9 / PHQ-8 and GAD-7, filled on paper or online, followed by a clinical interview with a psychiatrist or psychologist.');
    topic('B', 'Existing Approach', '• Clinical practice: questionnaire scoring + structured interview by a trained professional.\n• Research systems: deep models on raw audio (e.g. wav2vec 2.0 transfer learning) or per-segment classifiers trained on DAIC-WOZ, typically on GPUs; facial analysis with OpenFace for blunted affect.');
    topic('B', 'Technologies Used (Existing)', '• Paper / web forms for PHQ-9 / PHQ-8\n• Research: PyTorch deep networks (wav2vec 2.0), OpenFace 2.0, COVAREP / openSMILE, GPU training pipelines');
    topic('B', 'Limitations of Existing System', '• Needs clinician time; not scalable where specialists are scarce\n• Self-report bias — easy to under- or over-report\n• Ignores observable behaviour (facial expressivity, pauses, prosody)\n• Research models need GPUs and large data; hard to run on a student laptop\n• Many papers report per-segment accuracy, which inflates results versus participant-level evaluation\n• Mostly English, US-based data; transfer to Indian speakers is untested');
    topic('B', 'Proposed System', 'EmotiTrack: a CPU-only, multimodal web system that measures facial muscle activity (Action Units), voice (pauses, pitch, loudness, jitter/shimmer, MFCCs) and language (sentiment, pronouns, lexical diversity) from a short recording, then produces an emotion timeline and a screening indicator via late fusion and a Random Forest trained on DAIC-WOZ.');
    topic('B', 'Advantages of Proposed System', '• Objective, measurable behavioural features complement questionnaires\n• Runs on CPU with 8 GB RAM (peak measured 1.3 GB)\n• Interpretable: top contributing features shown with the score\n• Three independent modalities — partial results if one fails\n• Privacy by design: raw video deleted after extraction; features-only storage\n• Automatic language routing to MuRIL for Indian languages\n• Ethical framing: screening indicator + referral to a professional, never a diagnosis');
    sec('B').children.find((c) => c.type === 'comparison').props.rows = [
      'Input | Self-report questionnaire / interview | Short video: face + voice + speech',
      'Signals used | Answers only | Action Units, head pose, blinks, gaze, pauses, pitch, voice quality, sentiment, linguistic markers',
      'Clinician time | Required for every screening | Not required for the screening step (referral still recommended)',
      'Bias | Self-report bias | Behavioural measurements (affected by recording conditions)',
      'Hardware | — / GPU for research models | CPU-only laptop, 8 GB RAM',
      'Evaluation | Often per-segment in papers | Participant-level, held-out test split, 95% CIs',
      'Languages | Mostly English | English + Indian-language text routing (MuRIL)',
      'Output | Score from questionnaire | Emotion timeline + screening probability + risk level + top features',
    ].join('\n');
    sec('B').children.find((c) => c.type === 'comparison').status = 'Completed';

    /* ================= C. REQUIREMENTS ================= */
    const FR = {};
    const fr = (k, id, title, rationale, status, prio) => (FR[k] = rec('requirement', title, { reqId: id, category: 'Functional', rationale }, status || 'Completed', prio || 'High'));
    fr('upload', 'FR-01', 'Upload a recorded video (drag-and-drop or file picker)', 'Users with an existing recording must be able to analyse it.');
    fr('record', 'FR-02', 'Record from webcam with on-screen prompts', '60 s max with countdown, 5 screening questions cycling every 12 s, Next button and auto-stop.');
    fr('split', 'FR-03', 'Split video into audio (16 kHz mono WAV) and video tracks', 'ffmpeg subprocess; audio and face extraction run on separate tracks.');
    fr('audio', 'FR-04', 'Extract 39 audio features prefixed audio_', 'Pauses, speech duration, pitch (F0), loudness, jitter, shimmer, MFCC 1–13 mean/std.');
    fr('face', 'FR-05', 'Extract 14 face features prefixed face_, incl. face detection rate', 'AU04/06/12/15 mean/std, total AU activity, head movement, blink rate, gaze variance, detection rate, quality warning.');
    fr('text', 'FR-06', 'Transcribe speech and extract 9 text features prefixed text_', 'Whisper base transcription, language detection, sentiment, first-person pronoun ratio, utterance length, lexical diversity.');
    fr('emotion', 'FR-07', 'Produce a 7-emotion timeline across the recording', 'FER classifier sampled every 10 s: neutral, happy, sad, angry, fearful, disgusted, surprised.');
    fr('screen', 'FR-08', 'Compute a screening indicator: probability, risk level, top features', 'Random Forest output; ≥0.7 elevated, ≥0.4 moderate, else low indicator.');
    fr('status', 'FR-09', 'Show step-by-step processing status', '6 pipeline steps polled every 1.5 s from GET /status/{id}.', 'Completed', 'Medium');
    fr('dash', 'FR-10', 'Display results dashboard with disclaimer', 'Gauge, emotion timeline chart, summary cards, all-feature tables, warnings, referral disclaimer.');
    fr('batch', 'FR-11', 'Batch feature extraction for a directory (resumable)', 'scripts/extract_batch.py --input-dir --output-csv; skips processed session IDs.', 'Completed', 'Medium');
    fr('train', 'FR-12', 'Train and evaluate the screening classifier on DAIC-WOZ', 'Official splits, SMOTE, 5-fold CV, test metrics with bootstrap CIs, plots.');
    grp('C', 'Functional Requirements').children = Object.values(FR);

    const NFR = {};
    const nfr = (k, id, title, rationale, status, prio) => (NFR[k] = rec('requirement', title, { reqId: id, category: 'Non-Functional', rationale }, status, prio || 'High'));
    nfr('cpu', 'NFR-01', 'Run on CPU only, within 8 GB RAM', 'Hard rule. Measured peak 1,372 MB.', 'Completed');
    nfr('perf', 'NFR-02', 'Process a 5-minute session in under 30 seconds', 'Measured 85.5 s per 30 s clip → ~14 min per 5-min session. Target not met; face extraction is the bottleneck.', 'In Progress');
    nfr('privacy', 'NFR-03', 'Privacy: delete raw video after extraction; never commit participant data', 'data/raw, *.mp4, *.wav, *.jpg gitignored; keep_raw: false.', 'Completed');
    nfr('robust', 'NFR-04', 'Robustness: extractors return None on failure; partial results with warnings', 'Videos have frames with no face; failures are reported, not hidden.', 'Completed');
    nfr('ethics', 'NFR-05', 'Screening-only language and referral to a professional', 'No UI text, log or variable may state that a person has a condition.', 'Completed');
    nfr('config', 'NFR-06', 'Configurable: all paths and thresholds in config.yaml', 'No hard-coded paths; ml/config.py loader with caching.', 'Completed', 'Medium');
    nfr('eval', 'NFR-07', 'Report metrics on the test split only, at participant level, with 95% CIs', 'Small clinical test sets make single numbers misleading.', 'Completed');
    nfr('metric', 'NFR-08', 'Log face-detection failure rate per session as a reported metric', 'face_detection_rate + face_quality_warning (< 0.5).', 'Completed', 'Medium');
    grp('C', 'Non-Functional Requirements').children = Object.values(NFR);

    grp('C', 'Hardware Requirements').children = [
      rec('requirement', 'Laptop CPU, 8 GB RAM minimum (16 GB recommended)', { reqId: 'HW-01', category: 'Hardware', rationale: 'No GPU required.' }, 'Completed', 'High'),
      rec('requirement', 'Webcam and microphone', { reqId: 'HW-02', category: 'Hardware', rationale: 'Needed for in-browser recording.' }, 'Completed', 'High'),
      rec('requirement', '~2 GB free disk for dependencies and pretrained models', { reqId: 'HW-03', category: 'Hardware', rationale: 'Whisper base ~140 MB, RoBERTa ~500 MB, MuRIL ~900 MB, FaceLandmarker ~4 MB, TensorFlow (FER) ~500 MB.' }, 'Completed', 'Medium'),
    ];
    grp('C', 'Software Requirements').children = [
      rec('requirement', 'Python 3.10+ (3.11.9 used)', { reqId: 'SW-01', category: 'Software' }, 'Completed', 'High'),
      rec('requirement', 'Node.js 18+ and npm (React frontend)', { reqId: 'SW-02', category: 'Software' }, 'Completed', 'High'),
      rec('requirement', 'ffmpeg on PATH', { reqId: 'SW-03', category: 'Software' }, 'Completed', 'High'),
      rec('requirement', 'Pinned Python packages (requirements.txt)', { reqId: 'SW-04', category: 'Software', rationale: 'opencv-python 4.11, mediapipe 1.2.0, opensmile 2.6.0, librosa 0.11.0, openai-whisper 20250625, torch 2.2.2 (CPU), transformers 5.22.1, fer 25.10.3, tensorflow 2.18.0, scikit-learn 1.5.2, imbalanced-learn 0.14.2, fastapi 0.162.0, uvicorn 0.54.0. One command installs everything: python run.py' }, 'Completed', 'High'),
      rec('requirement', 'Modern browser with MediaRecorder + getUserMedia', { reqId: 'SW-05', category: 'Software' }, 'Completed', 'Medium'),
    ];
    grp('C', 'User Roles & Permissions').children = [
      rec('role', 'Participant (end user)', { responsibilities: 'Records or uploads a short video answering the prompts; reviews the screening indicator and emotion timeline.', permissions: 'Record webcam video\nUpload a video\nView processing status of own session\nView own results' }, 'Completed'),
      rec('role', 'Researcher / Developer (project team)', { responsibilities: 'Prepares DAIC-WOZ data, runs batch extraction, trains and evaluates the classifier, profiles the pipeline.', permissions: 'Run CLI scripts (download_daic, aggregate_daic, extract_batch, train, evaluate, evaluate_meld, profile_pipeline)\nAccess data/raw (local only, never committed)\nReplace model files in data/models' }, 'Completed'),
      rec('role', 'Mental-health professional (referral, external)', { responsibilities: 'Not a system user. The UI always recommends consulting a qualified professional for assessment.', permissions: '— (no system access)' }, 'Completed'),
    ];
    topic('C', 'Constraints and Assumptions', 'CONSTRAINTS\n• Screening tool only — never diagnostic (CLAUDE.md hard rule 1)\n• Never commit participant data (data/raw, *.mp4, *.wav, *.jpg gitignored)\n• No large-model training; pretrained extractors used as-is; exactly one small classifier trained\n• CPU-only, 8 GB RAM student laptop; no CUDA dependencies\n• Measure, don\'t interpret: AU intensities are muscle movement; emotion labels are approximate\n• Late fusion only (no cross-modal transformers)\n• Ask before adding any dependency > 500 MB\n• DAIC-WOZ is access-controlled and cannot be redistributed\n\nASSUMPTIONS\n• The participant gives informed consent and faces the camera in reasonable lighting\n• Recording ≈ 1–5 minutes of spontaneous speech\n• PHQ-8 binary labels in DAIC-WOZ are a valid screening target\n• Pre-extracted DAIC-WOZ features approximate the live extractor outputs (see Challenge CH-11/CH-12)');

    /* ================= F. MODULES (needed for links) ================= */
    const M = {};
    const mod = (k, title, props, status, prio) => (M[k] = rec('module', title, props, status, prio || 'High'));
    mod('config', 'Configuration Loader', { responsibilities: 'Load config.yaml once and serve values by section/key (ml/config.py).', inputs: 'config.yaml', outputs: 'Cached config values via get(section, key)', logic: 'YAML parsed on first call and cached; no hard-coded paths anywhere else.', apis: 'ml.config.get(section, key)' }, 'Completed', 'Medium');
    mod('audio', 'Audio Feature Extractor', { responsibilities: 'Load .wav or extract audio from video; compute pauses, pitch, loudness, voice quality, spectral balance and MFCCs (ml/extractors/audio.py).', inputs: 'Path to .wav or video; transcript word count for speech rate', outputs: '48 audio_* features or None', logic: 'Energy-based VAD → pause features (count, mean, max, pause ratio); openSMILE eGeMAPS frame-level → pitch (semitones), loudness, jitter, shimmer, spectral flux, alpha ratio, Hammarberg index, MFCC 1–4 — aggregated exactly like the DAIC-WOZ training data; librosa MFCC 5–13 mean/std. Silent/short/missing input → None + log.', apis: 'extract(path) -> dict[str, float] | None' }, 'Completed');
    mod('face', 'Face Feature Extractor', { responsibilities: 'Sample frames and measure facial Action Units, head pose, blinks, gaze and detection rate (ml/extractors/face.py).', inputs: 'Video path', outputs: '14 face_* features or None', logic: 'Every 3rd frame (face.frame_skip). MediaPipe FaceLandmarker (Tasks API), one pass → 52 blendshapes mapped to 17 FACS Action Units (×5 = OpenFace 0–5 scale) + 478 landmarks → solvePnP head pose, eye aspect ratio blinks, iris gaze variance. Detection rate < 0.5 → quality warning.', apis: 'extract(path) -> dict[str, float] | None' }, 'Completed');
    mod('text', 'Text Feature Extractor', { responsibilities: 'Transcribe speech, detect language, compute sentiment and linguistic markers (ml/extractors/text.py).', inputs: 'Audio or video path', outputs: '9 text_* features or None; cached transcript JSON', logic: 'Whisper base (fp16=False) → transcript + language, cached in data/transcripts. English → RoBERTa sentiment; Indian languages (hi, mr, bn, ta, te, gu, kn, ml, pa, ur) → MuRIL. Pronoun ratio, mean utterance length, lexical diversity, speaking time. Language encoded 0=en,1=hi,2=mr,3=other.', apis: 'extract(path) -> dict[str, float] | None' }, 'Completed');
    mod('pipeline', 'Pipeline Orchestrator', { responsibilities: 'Run all three extractors on one session and merge results with metadata (ml/pipeline.py).', inputs: 'Video path', outputs: 'Feature dict (71 features) + session_id, duration, timestamp, warnings', logic: 'Split audio with ffmpeg, call each extractor, merge dicts; partial failures return available features plus a warning.', apis: 'process_session(video_path) -> dict' }, 'Completed');
    mod('batch', 'Batch Extraction CLI', { responsibilities: 'Process a directory of videos into one CSV (scripts/extract_batch.py).', inputs: '--input-dir, --output-csv', outputs: 'Feature CSV; data/extraction_errors.log', logic: 'Resumable — skips session IDs already in the CSV; tqdm progress bar.', apis: 'python scripts/extract_batch.py --input-dir … --output-csv …' }, 'Completed', 'Medium');
    mod('emotion', 'Emotion Timeline', { responsibilities: 'Classify 7 emotions at fixed intervals across the video (backend/main.py _extract_emotion_timeline).', inputs: 'Video path, interval_sec = 10', outputs: 'List of {time, dominant_emotion, scores}', logic: 'Seek to t·fps, run FER (mtcnn=False) on the frame, take the dominant emotion; frames without a face fall back to neutral with zero scores.', apis: 'fer.FER.detect_emotions(frame)' }, 'Completed');
    mod('daic', 'DAIC-WOZ Data Preparation', { responsibilities: 'Download participant archives and aggregate frame-level features to session level (scripts/download_daic.py, ml/aggregate_daic.py).', inputs: 'DAIC-WOZ archives (access-controlled)', outputs: 'data/features/daic_features.csv — 275 participants × 77 columns (features + PHQ-8 items, labels, split)', logic: 'Extract only needed CSVs then delete archives; aggregate OpenSMILE/OpenFace frame features (mean/std) per participant.', apis: 'CLI scripts' }, 'Completed');
    mod('train', 'Screening Model Training', { responsibilities: 'Train Random Forest and Gradient Boosting screening classifiers (ml/train.py).', inputs: 'daic_features.csv, 58 feature columns', outputs: 'random_forest_screening.joblib, gradient_boosting_screening.joblib, training_results.json, feature_columns.json', logic: 'Pipeline: median imputation → standard scaling → SMOTE (k=3) → classifier. RF 500 trees, max_depth 6, balanced_subsample; GB 300 trees, lr 0.03. 5-fold stratified CV; official train/dev/test (163/56/56); final fit on train+dev; 1000-sample bootstrap CIs.', apis: 'python ml/train.py' }, 'Completed');
    mod('fusion', 'Screening Inference & Late Fusion', { responsibilities: 'Load the trained model and turn a feature dict into a screening indicator (ml/fusion.py).', inputs: 'Feature dict from the pipeline', outputs: 'screening_probability, risk_level (low/moderate/elevated), top 8 features', logic: 'Lazy-load model + feature_columns.json; build vector (missing → 0.0); predict_proba; thresholds 0.7 / 0.4. fuse_modality_scores(): weighted average 0.4 face / 0.35 audio / 0.25 text, redistributing weight of missing modalities.', apis: 'predict_screening(features), fuse_modality_scores(face, audio, text)' }, 'Completed');
    mod('eval', 'Evaluation & Profiling', { responsibilities: 'Plots, MELD validation and performance profiling (ml/evaluate.py, ml/evaluate_meld.py, scripts/profile_pipeline.py).', inputs: 'Trained models, test split, MELD clips, synthetic video', outputs: '6 PNG plots (ROC, confusion, feature importance × 2 models); MELD accuracy/macro-F1 (pending); timing + memory report', logic: 'ROC/AUC, confusion matrices, top-15 importances; profiler times each stage and tracks peak RSS with psutil.', apis: 'python ml/evaluate.py | ml/evaluate_meld.py --download --max-samples 500 | scripts/profile_pipeline.py 30' }, 'In Progress');
    mod('api', 'Backend API (FastAPI)', { responsibilities: 'Accept uploads, run the 6-step pipeline in a background thread, serve status and results (backend/main.py).', inputs: 'Multipart video upload', outputs: 'JSON: session_id, status, results (features grouped by modality, summary, screening, emotion_timeline, warnings)', logic: 'POST /upload saves file and starts a thread; steps: split audio → audio → face → text → emotion → screening → done. In-memory session store; raw video deleted after extraction. CORS for the React origin.', apis: 'GET /health\nPOST /upload\nGET /status/{session_id}\nGET /results/{session_id}' }, 'Completed');
    mod('ui_upload', 'Frontend — Upload & Recording', { responsibilities: 'Drag-and-drop upload and webcam recording with prompts (frontend/src/pages/UploadPage.js).', inputs: 'User file or webcam/mic stream', outputs: 'POST /upload → session_id', logic: 'MediaRecorder; 60 s limit with countdown and progress bar; 5 questions rotating every 12 s; Next button; auto-stop.', apis: 'axios POST http://localhost:8000/upload' }, 'Completed');
    mod('ui_results', 'Frontend — Results Dashboard', { responsibilities: 'Show pipeline progress and results (frontend/src/pages/ResultsPage.js).', inputs: 'session_id', outputs: 'Progress cards, screening gauge, emotion timeline, feature tables, warnings, disclaimer', logic: 'Polls /status every 1.5 s, then loads /results. SVG gauge with needle and colour-coded indicator; Recharts stacked area chart for emotions; expandable feature tables.', apis: 'GET /status/{id}, GET /results/{id}' }, 'Completed');
    mod('storage', 'Persistent Storage (SQLite)', { responsibilities: 'Persist sessions, features, screening results and emotion segments (config.yaml backend.database = sqlite:///data/emotitrack.db).', inputs: 'Session records from the backend', outputs: 'Durable rows; features-only storage', logic: 'Designed but not connected — sessions currently live in an in-memory dict and are lost on restart.', apis: 'SQLAlchemy 2.0 (planned)' }, 'Not Started', 'Low');
    M.pipeline.props.dependsOn = ids(M.audio, M.face, M.text, M.config);
    M.batch.props.dependsOn = ids(M.pipeline);
    M.audio.props.dependsOn = M.face.props.dependsOn = M.text.props.dependsOn = ids(M.config);
    M.train.props.dependsOn = ids(M.daic);
    M.fusion.props.dependsOn = ids(M.train);
    M.eval.props.dependsOn = ids(M.train, M.pipeline);
    M.api.props.dependsOn = ids(M.audio, M.face, M.text, M.emotion, M.fusion);
    M.ui_upload.props.dependsOn = ids(M.api);
    M.ui_results.props.dependsOn = ids(M.api);
    M.storage.props.dependsOn = ids(M.api);
    const linkReq = (m, ...reqs) => (M[m].props.requirements = ids(...reqs));
    linkReq('config', NFR.config); linkReq('audio', FR.audio, FR.split); linkReq('face', FR.face, NFR.metric); linkReq('text', FR.text);
    linkReq('pipeline', FR.split, NFR.robust); linkReq('batch', FR.batch); linkReq('emotion', FR.emotion); linkReq('daic', FR.train);
    linkReq('train', FR.train, NFR.eval); linkReq('fusion', FR.screen); linkReq('eval', NFR.eval, NFR.perf, NFR.cpu);
    linkReq('api', FR.split, FR.status, NFR.privacy); linkReq('ui_upload', FR.upload, FR.record); linkReq('ui_results', FR.dash, FR.status, NFR.ethics); linkReq('storage', NFR.privacy);
    grp('F', 'Modules').children = [M.config, M.audio, M.face, M.text, M.pipeline, M.batch, M.emotion, M.daic, M.train, M.fusion, M.eval, M.api, M.ui_upload, M.ui_results, M.storage];

    /* ================= D. USER STORY MODEL ================= */
    const E = {
      capture: rec('epic', 'Capture a session', { epicId: 'EP-01', goal: 'Let a participant record or upload a short video answering screening prompts.' }, 'Completed', 'High'),
      extract: rec('epic', 'Multimodal feature extraction', { epicId: 'EP-02', goal: 'Turn one video into a 71-feature vector across face, voice and text.' }, 'Completed', 'High'),
      analyse: rec('epic', 'Screening & emotion analysis', { epicId: 'EP-03', goal: 'Produce a screening indicator and an emotion timeline from the features.' }, 'Completed', 'High'),
      results: rec('epic', 'Results dashboard', { epicId: 'EP-04', goal: 'Present progress and results clearly, with an ethical disclaimer.' }, 'Completed', 'High'),
      research: rec('epic', 'Model training & evaluation', { epicId: 'EP-05', goal: 'Train, evaluate and validate the screening model with honest metrics.' }, 'In Progress', 'High'),
    };
    grp('D', 'Epics').children = Object.values(E);
    const F = {};
    const feat = (k, id, title, epic, status) => (F[k] = rec('feature', title, { featureId: id, epic: ids(epic) }, status || 'Completed', 'High'));
    feat('rec', 'FT-01', 'Webcam recording with prompts', E.capture);
    feat('up', 'FT-02', 'Video upload', E.capture);
    feat('aud', 'FT-03', 'Audio features', E.extract);
    feat('face', 'FT-04', 'Face features', E.extract);
    feat('txt', 'FT-05', 'Text features & language routing', E.extract);
    feat('scr', 'FT-06', 'Screening indicator', E.analyse);
    feat('emo', 'FT-07', 'Emotion timeline', E.analyse);
    feat('prog', 'FT-08', 'Processing progress', E.results);
    feat('viz', 'FT-09', 'Results visualisation', E.results);
    feat('trn', 'FT-10', 'DAIC-WOZ training pipeline', E.research);
    feat('val', 'FT-11', 'Validation & profiling', E.research, 'In Progress');
    grp('D', 'Features').children = Object.values(F);
    const P = {
      user: rec('persona', 'Participant', { roleName: 'End user', background: 'An adult volunteer or student who has given informed consent to record a short video.', goals: 'Finish the recording quickly; understand the result in plain language; know what to do next.', frustrations: 'Long waits without feedback; confusing numbers; fear of being "labelled".' }),
      researcher: rec('persona', 'Researcher / developer', { roleName: 'Project team member', background: 'Final-year engineering student working on the ML pipeline, backend or frontend.', goals: 'Reproducible training, honest metrics with CIs, a demo that runs on a laptop.', frustrations: 'Large downloads, slow CPU extraction, small clinical datasets, dependency breakage.' }),
      examiner: rec('persona', 'Evaluator (guide / examiner)', { roleName: 'Reviewer of the project', background: 'Assesses the system design, results and ethics during reviews and the ESE.', goals: 'See a working demo, clear architecture and defensible evaluation.', frustrations: 'Inflated accuracy claims (e.g. acted datasets), diagnostic wording.' }),
    };
    grp('D', 'User Personas').children = Object.values(P);

    const S = {};
    const story = (k, id, title, actor, iWant, soThat, extra, status, prio) =>
      (S[k] = rec('story', title, Object.assign({ storyId: id, actor, iWant, soThat }, extra), status || 'Completed', prio || 'High'));
    story('record', 'US-01', 'Record answers to on-screen prompts', 'participant', 'to record myself answering five short prompts with a visible timer', 'I know what to talk about and when the recording will end',
      { businessValue: 'Standardised prompts make sessions comparable.', points: 5, acceptance: 'Webcam + mic permission requested\nCountdown from 60 s with progress bar\nQuestion changes every 12 s; Next button skips ahead\nRecording stops automatically at 0 s\nRecorded clip can be uploaded', preconditions: 'Browser supports MediaRecorder; camera and microphone available', postconditions: 'A video blob is ready to upload', feature: ids(F.rec), requirements: ids(FR.record), modules: ids(M.ui_upload) });
    story('upload', 'US-02', 'Upload an existing video', 'participant', 'to drag and drop a video file', 'I can analyse a recording made earlier',
      { businessValue: 'Supports offline recordings and dataset files.', points: 2, acceptance: 'Drag-and-drop and file picker both work\nUpload returns a session_id\nUser is taken to the progress view', preconditions: 'Backend running on port 8000', postconditions: 'Background pipeline started', feature: ids(F.up), requirements: ids(FR.upload), modules: ids(M.ui_upload, M.api) });
    story('progress', 'US-03', 'See processing progress', 'participant', 'to see which analysis step is running', 'I know the system is working during a long wait',
      { businessValue: 'Processing takes minutes on CPU; feedback prevents drop-off.', points: 3, acceptance: '6 steps shown with labels\nStatus refreshes every 1.5 s\nErrors are shown, not hidden', feature: ids(F.prog), requirements: ids(FR.status), modules: ids(M.ui_results, M.api) }, 'Completed', 'Medium');
    story('screen', 'US-04', 'View my screening indicator', 'participant', 'to see a screening probability, an indicator level and the features that contributed most', 'I understand the result and know it is only a screening indicator',
      { businessValue: 'Core output of the project.', points: 5, acceptance: 'Gauge shows probability 0–100%\nLevel shown as Low / Moderate / Elevated Indicator\nTop contributing features listed\nNo diagnostic wording anywhere\nDisclaimer recommends a qualified mental health professional', preconditions: 'Trained model present in data/models', postconditions: 'Result available via GET /results/{id}', feature: ids(F.scr, F.viz), requirements: ids(FR.screen, FR.dash, NFR.ethics), modules: ids(M.fusion, M.ui_results) });
    story('emotion', 'US-05', 'View my emotion timeline', 'participant', 'to see which emotions appeared and when', 'I can relate parts of my answers to how I came across',
      { businessValue: 'Second core output; helps explain the session.', points: 5, acceptance: '7 emotion classes\nOne sample every 10 s\nStacked area chart with legend and percentage chips\nFrames without a face shown as neutral (approximate)', feature: ids(F.emo, F.viz), requirements: ids(FR.emotion, FR.dash), modules: ids(M.emotion, M.ui_results) });
    story('features', 'US-06', 'Inspect all extracted features and warnings', 'participant', 'to expand tables of every measured feature and see any quality warnings', 'I can trust what the result is based on',
      { businessValue: 'Transparency — measure, don\'t interpret.', points: 3, acceptance: 'Features grouped by face / voice / speech with descriptions\nWarnings box lists failed or partial extractors\nFace detection rate visible', feature: ids(F.viz), requirements: ids(FR.dash, NFR.metric, NFR.robust), modules: ids(M.ui_results) }, 'Completed', 'Medium');
    story('privacy', 'US-07', 'Have my raw video deleted', 'participant', 'my raw video to be deleted once features are extracted', 'my identifiable recording is not stored',
      { businessValue: 'Privacy by design; DPDP Act 2023 alignment.', points: 2, acceptance: 'keep_raw: false by default\nTemporary audio file removed after use\nNo participant media committed to git', requirements: ids(NFR.privacy), modules: ids(M.api) });
    story('batch', 'US-08', 'Extract features for a whole dataset', 'researcher', 'to run feature extraction over a folder of videos and resume after interruptions', 'I can build training data without re-processing finished sessions',
      { businessValue: 'Saves hours of CPU time.', points: 3, acceptance: '--input-dir and --output-csv arguments\nAlready-processed session IDs skipped\nErrors logged to data/extraction_errors.log', feature: ids(F.trn), requirements: ids(FR.batch), modules: ids(M.batch, M.pipeline) }, 'Completed', 'Medium');
    story('train', 'US-09', 'Train the screening classifier on DAIC-WOZ', 'researcher', 'to train RF and Gradient Boosting on the official DAIC-WOZ splits with SMOTE', 'the model is trained on real clinical labels (PHQ-8)',
      { businessValue: 'The only model we train; must be reproducible in < 1 min on CPU.', points: 8, acceptance: '275 participants, 163/56/56 official splits\nSMOTE inside the pipeline (train folds only)\n5-fold stratified CV\nModels + feature_columns.json saved', feature: ids(F.trn), requirements: ids(FR.train), modules: ids(M.daic, M.train) });
    story('eval', 'US-10', 'Evaluate with confidence intervals and plots', 'researcher', 'test-set accuracy, F1 and AUC with 95% bootstrap CIs plus ROC, confusion and importance plots', 'our results are honest and defensible',
      { businessValue: 'Small test sets make single numbers misleading.', points: 5, acceptance: 'Metrics on test split only, participant level\n1000-sample bootstrap CIs\n6 PNG plots in data/models/plots', feature: ids(F.trn, F.val), requirements: ids(FR.train, NFR.eval), modules: ids(M.train, M.eval) });
    story('profile', 'US-11', 'Profile time and memory', 'researcher', 'per-stage timing and peak memory for a test video', 'we know whether the system meets the laptop constraints',
      { businessValue: 'Required metric: processing time per 5-minute session.', points: 3, acceptance: 'Each stage timed\nPeak RSS reported\nEstimate for a 5-minute session', feature: ids(F.val), requirements: ids(NFR.perf, NFR.cpu), modules: ids(M.eval) }, 'Completed', 'Medium');
    story('indic', 'US-12', 'Get text analysis in my language', 'Hindi or Marathi speaking participant', 'my speech to be transcribed and analysed with an Indian-language model', 'the text features are meaningful for me',
      { businessValue: 'Indian-speaker transfer is an explicit research question.', points: 5, acceptance: 'Whisper detects language\nhi, mr and other Indic codes routed to MuRIL\nLanguage stored as text_language', feature: ids(F.txt), requirements: ids(FR.text), modules: ids(M.text) }, 'Completed', 'Medium');
    story('meld', 'US-13', 'Validate the emotion model on MELD', 'evaluator', 'emotion accuracy and macro-F1 on the MELD test split', 'the emotion timeline\'s reliability is known, not assumed',
      { businessValue: 'Required evaluation item (CLAUDE.md).', points: 5, acceptance: 'Accuracy + macro-F1 + confusion matrix on MELD test\nCaveat: face-only model vs multimodal labels', preconditions: 'MELD video clips downloaded (10.9 GB)', feature: ids(F.val), modules: ids(M.eval, M.emotion) }, 'In Progress', 'High');
    story('hindi', 'US-14', 'Check performance on Indian speakers', 'evaluator', 'results on HindiSER (26 speakers)', 'we know whether features transfer from US English data',
      { businessValue: 'Core research question.', points: 5, acceptance: 'Pipeline run on HindiSER utterances\nPerformance drop quantified with CIs', preconditions: 'HindiSER access granted', feature: ids(F.val), modules: ids(M.eval, M.text) }, 'Not Started', 'Medium');
    story('e2e', 'US-15', 'Run the full live demo end to end', 'evaluator', 'to record a video in the browser and see the screening indicator and emotion timeline', 'I can confirm the complete system works as one product',
      { businessValue: 'Demo for the ESE presentation.', points: 3, acceptance: 'Record → upload → 6 steps → results without manual steps\nScreening + emotion timeline displayed\nTimed for the report', feature: ids(F.viz), requirements: ids(FR.record, FR.dash), modules: ids(M.ui_upload, M.api, M.ui_results) }, 'In Progress', 'High');
    S.upload.props.dependsOn = ids(S.record);
    S.progress.props.dependsOn = ids(S.upload);
    S.screen.props.dependsOn = ids(S.progress, S.train);
    S.emotion.props.dependsOn = ids(S.progress);
    S.features.props.dependsOn = ids(S.progress);
    S.train.props.dependsOn = ids(S.batch);
    S.eval.props.dependsOn = ids(S.train);
    S.e2e.props.dependsOn = ids(S.screen, S.emotion);
    S.meld.props.dependsOn = ids(S.emotion);
    S.hindi.props.dependsOn = ids(S.indic);
    grp('D', 'User Stories').children = Object.values(S);
    grp('D', 'User Journey').children = [
      rec('journey', 'Open the app', { persona: ids(P.user), stage: '1. Arrive', action: 'Opens http://localhost:3000 and reads what the tool does', touchpoint: 'Upload page', feeling: 'Curious, maybe anxious → clear "screening, not diagnosis" message' }),
      rec('journey', 'Choose record or upload', { persona: ids(P.user), stage: '2. Capture', action: 'Clicks Record (or drops a file)', touchpoint: 'Upload page', feeling: 'Needs camera permission explained' }),
      rec('journey', 'Answer the prompts', { persona: ids(P.user), stage: '3. Capture', action: 'Answers 5 prompts within 60 s; uses Next to move on', touchpoint: 'Recording view', feeling: 'Timer and prompts reduce uncertainty' }),
      rec('journey', 'Wait for analysis', { persona: ids(P.user), stage: '4. Process', action: 'Watches 6 pipeline steps complete', touchpoint: 'Processing status', feeling: 'Long CPU wait — progress feedback is essential' }),
      rec('journey', 'Review results', { persona: ids(P.user), stage: '5. Understand', action: 'Reads gauge, indicator level, emotion timeline and feature tables', touchpoint: 'Results dashboard', feeling: 'Plain-language labels avoid alarm' }),
      rec('journey', 'Next step', { persona: ids(P.user), stage: '6. Act', action: 'Reads disclaimer; considers consulting a professional', touchpoint: 'Results disclaimer', feeling: 'Supportive referral, not a label' }),
    ];

    /* ================= E. ARCHITECTURE ================= */
    topic('E', 'High-Level Architecture', 'Three-tier web system with an ML pipeline:\n1. Presentation — React single-page app (upload, webcam recording, results dashboard)\n2. Application — FastAPI server that runs the analysis pipeline in a background thread per session\n3. ML layer — three independent pretrained extractors (face, audio, text) → 71-feature vector (58 used by the model) → pretrained FER emotion model + our Random Forest screening classifier (late fusion)\n4. Data — files on disk: config.yaml, data/models (joblib, plots), data/features (CSV), data/transcripts (JSON cache); sessions held in memory.');
    topic('E', 'Frontend Architecture', 'React (Create React App) with axios and Recharts.\n• App.js — page state: home (upload) ↔ results, holds session_id\n• pages/UploadPage.js — drag-and-drop upload, MediaRecorder webcam recording, timer, question prompts\n• pages/ResultsPage.js — polling, pipeline progress cards, ScreeningGauge (SVG), emotion timeline (AreaChart), feature summary + tables, warnings, disclaimer\n• App.css — purple theme, responsive layout');
    topic('E', 'Backend Architecture', 'FastAPI app (backend/main.py) served by uvicorn on port 8000.\n• POST /upload stores the file in data/uploads and starts _run_pipeline in a threading.Thread\n• _run_pipeline: ffmpeg split → audio → face → text → emotion timeline → screening → done, updating current_step / step_label\n• In-memory dict sessions[session_id] holds status, features, screening, emotion_timeline, warnings\n• Raw video and temporary audio deleted after extraction');
    topic('E', 'Database Architecture', 'Current: no database. Session state is an in-memory Python dict (lost on restart); artefacts are files (CSV, joblib, JSON, PNG).\nPlanned: SQLite via SQLAlchemy at sqlite:///data/emotitrack.db (config.yaml) storing features only — never raw video. PostgreSQL acceptable for deployment. See Database Design for the proposed schema.', 'In Progress');
    topic('E', 'API Architecture', 'REST/JSON over HTTP, CORS enabled for the React origin.\n• GET /health → {"status": "ok"}\n• POST /upload (multipart file) → {"session_id"}\n• GET /status/{session_id} → status, current_step, total_steps (6), step_label, steps_done, warnings\n• GET /results/{session_id} → features grouped by modality, summary, screening {screening_probability, risk_level, top_features}, emotion_timeline [{time, dominant_emotion, scores}], warnings, total_features\nAsynchronous pattern: upload returns immediately, client polls status every 1.5 s.');
    topic('E', 'Third-Party Integrations', 'All local, no cloud APIs:\n• ffmpeg (audio split)\n• MediaPipe FaceLandmarker (landmarks + blendshapes → Action Units)\n• openSMILE eGeMAPS v02, librosa\n• OpenAI Whisper base (local model)\n• Hugging Face transformers: cardiffnlp/twitter-roberta-base-sentiment-latest, google/muril-base-cased\n• FER (7-class facial emotion CNN)\n• scikit-learn, imbalanced-learn (SMOTE), joblib\nModels download once to local caches (~1.7 GB total).');
    topic('E', 'Authentication and Authorization', 'Not implemented — single-user local demo running on localhost. Sessions are addressed by random session_id. Any multi-user deployment would need authentication, per-user session ownership and consent records before use.', 'Not Started');
    topic('E', 'Security Architecture', '• Runs locally; no data leaves the machine (no cloud APIs)\n• Raw video deleted after feature extraction (keep_raw: false); temp WAV removed\n• Participant data never committed: data/raw, data/uploads, *.mp4, *.wav, *.avi, *.jpg gitignored\n• Privacy audit done: no PII in code, no hard-coded paths\n• Planned for real deployment: encryption at rest, consent + ethics approval, DPDP Act 2023 / Mental Healthcare Act 2017 compliance', 'In Progress');
    topic('E', 'Deployment Architecture', 'Local laptop deployment with two processes:\n• Terminal 1: PYTHONPATH=. uvicorn backend.main:app --reload  (port 8000)\n• Terminal 2: cd frontend && npm start  (port 3000)\nPrerequisites: Python 3.10+, Node 18+, ffmpeg; first run downloads Whisper, RoBERTa and FaceLandmarker models. CPU only.');
    const arch = diagramNode('E', 'Architecture Diagram');
    arch.status = 'Completed';
    arch.props.source = `flowchart TB
  subgraph Client["Presentation — React (port 3000)"]
    UP["UploadPage<br/>upload + webcam recording"]
    RP["ResultsPage<br/>progress, gauge, timeline, tables"]
  end
  subgraph Server["Application — FastAPI (port 8000)"]
    API["REST API<br/>/upload /status /results /health"]
    TH["Background pipeline thread"]
    SS[("In-memory session store")]
  end
  subgraph ML["ML layer — CPU only"]
    FF["ffmpeg split"]
    AU["Audio extractor<br/>openSMILE eGeMAPS + librosa — 48"]
    FA["Face extractor<br/>MediaPipe landmarks + blendshapes — 14"]
    TX["Text extractor<br/>Whisper + RoBERTa/MuRIL — 9"]
    EM["FER emotion timeline<br/>7 classes, every 10 s"]
    FU["Screening inference<br/>Random Forest + late fusion"]
  end
  subgraph Files["Data on disk"]
    MD[("data/models<br/>joblib, feature_columns")]
    TC[("data/transcripts<br/>Whisper cache")]
    CFG[("config.yaml")]
  end
  UP -->|"POST /upload"| API
  RP -->|"poll GET /status, GET /results"| API
  API --> TH
  TH --> SS
  API --> SS
  TH --> FF
  FF --> AU
  FF --> TX
  TH --> FA
  TH --> EM
  AU --> FU
  FA --> FU
  TX --> FU
  FU --> MD
  TX --> TC
  AU -.-> CFG
  FA -.-> CFG`;
    arch.props.explanation = 'React pages talk to FastAPI over HTTP. Upload starts a background thread that runs ffmpeg and the three extractors, then the FER emotion timeline and the screening model. Results are kept in an in-memory session store and polled by the results page. Models, transcripts and config live on disk.';

    /* ================= G. UML ================= */
    const UC = {};
    const uc = (k, id, title, actors, flow, status, prio) => (UC[k] = rec('usecase', title, { ucId: id, actors, flow }, status || 'Completed', prio || 'High'));
    uc('record', 'UC-01', 'Record Session', 'Participant', 'Grant camera/mic access\nStart recording\nAnswer prompts (Next to skip)\nRecording auto-stops at 60 s\nSubmit for analysis');
    uc('upload', 'UC-02', 'Upload Video', 'Participant', 'Drop or choose a video file\nSystem stores it and returns session_id');
    uc('analyse', 'UC-03', 'Run Analysis Pipeline', 'System (background)', 'Split audio\nExtract audio, face and text features\nBuild emotion timeline\nRun screening model\nStore results; delete raw video');
    uc('status', 'UC-04', 'Track Processing Status', 'Participant', 'Poll status every 1.5 s\nShow 6 steps and current label', 'Completed', 'Medium');
    uc('screen', 'UC-05', 'View Screening Indicator', 'Participant', 'Show probability gauge\nShow indicator level\nShow top features\nShow disclaimer and referral');
    uc('emotion', 'UC-06', 'View Emotion Timeline', 'Participant', 'Show stacked area chart\nShow emotion percentages');
    uc('features', 'UC-07', 'View Feature Details & Warnings', 'Participant', 'Expand feature tables by modality\nShow warnings', 'Completed', 'Medium');
    uc('batch', 'UC-08', 'Extract Features in Batch', 'Researcher', 'Run extract_batch.py on a folder\nResume from existing CSV', 'Completed', 'Medium');
    uc('train', 'UC-09', 'Train Screening Model', 'Researcher', 'Aggregate DAIC-WOZ features\nTrain RF + GB with SMOTE and CV\nSave models');
    uc('evaluate', 'UC-10', 'Evaluate Models', 'Researcher', 'Compute test metrics with CIs\nGenerate plots\nRun MELD validation\nProfile pipeline', 'In Progress');
    UC.record.props.includes = ids(UC.upload);
    UC.upload.props.includes = ids(UC.analyse);
    UC.screen.props.includes = ids(UC.status);
    UC.features.props.extends = ids(UC.screen);
    UC.evaluate.props.includes = ids(UC.train);
    grp('G', 'Use Cases').children = Object.values(UC);
    FR.record.props.useCases = ids(UC.record); FR.upload.props.useCases = ids(UC.upload);
    FR.split.props.useCases = FR.audio.props.useCases = FR.face.props.useCases = FR.text.props.useCases = ids(UC.analyse);
    FR.emotion.props.useCases = ids(UC.analyse, UC.emotion); FR.screen.props.useCases = ids(UC.analyse, UC.screen);
    FR.status.props.useCases = ids(UC.status); FR.dash.props.useCases = ids(UC.screen, UC.emotion, UC.features);
    FR.batch.props.useCases = ids(UC.batch); FR.train.props.useCases = ids(UC.train, UC.evaluate);
    const linkUC = (k, ...u) => (S[k].props.useCases = ids(...u));
    linkUC('record', UC.record); linkUC('upload', UC.upload); linkUC('progress', UC.status); linkUC('screen', UC.screen); linkUC('emotion', UC.emotion);
    linkUC('features', UC.features); linkUC('privacy', UC.analyse); linkUC('batch', UC.batch); linkUC('train', UC.train); linkUC('eval', UC.evaluate);
    linkUC('profile', UC.evaluate); linkUC('indic', UC.analyse); linkUC('meld', UC.evaluate); linkUC('hindi', UC.evaluate); linkUC('e2e', UC.record, UC.screen, UC.emotion);

    const ucd = diagramNode('G', 'Use Case Diagram');
    ucd.status = 'Completed';
    ucd.props.source = `flowchart LR
  P(["👤 Participant"])
  R(["👤 Researcher"])
  subgraph SYS["EmotiTrack — system boundary"]
    UC1(["Record Session"])
    UC2(["Upload Video"])
    UC3(["Run Analysis Pipeline"])
    UC4(["Track Processing Status"])
    UC5(["View Screening Indicator"])
    UC6(["View Emotion Timeline"])
    UC7(["View Feature Details"])
    UC8(["Extract Features in Batch"])
    UC9(["Train Screening Model"])
    UC10(["Evaluate Models"])
  end
  P --- UC1
  P --- UC2
  P --- UC4
  P --- UC5
  P --- UC6
  R --- UC8
  R --- UC9
  R --- UC10
  UC1 -.->|«include»| UC2
  UC2 -.->|«include»| UC3
  UC5 -.->|«include»| UC4
  UC7 -.->|«extend»| UC5
  UC10 -.->|«include»| UC9`;
    ucd.props.explanation = 'Actors: Participant (records/uploads and reads results) and Researcher (prepares data, trains and evaluates). Run Analysis Pipeline is a system use case included by Upload Video. Viewing feature details is an optional extension of viewing the screening indicator. Evaluation includes a trained model.';
    const act = diagramNode('G', 'Activity Diagram');
    act.status = 'Completed';
    act.props.source = `flowchart TD
  S((Start)) --> A1["Participant records or uploads video"]
  A1 --> A2["POST /upload — save file, create session"]
  A2 --> A3["ffmpeg: split audio track"]
  A3 --> D1{"Audio split OK?"}
  D1 -- No --> W1["Add warning"] --> A5
  D1 -- Yes --> A4["Extract audio features (39)"]
  A4 --> A5["Extract face features (14)"]
  A5 --> D2{"Face detected in ≥ 50% of frames?"}
  D2 -- No --> W2["Set face_quality_warning"] --> A6
  D2 -- Yes --> A6["Transcribe + text features (9)"]
  A6 --> D3{"Language English?"}
  D3 -- Yes --> A7a["RoBERTa sentiment"]
  D3 -- No --> A7b["MuRIL sentiment"]
  A7a --> A8["FER emotion timeline every 10 s"]
  A7b --> A8
  A8 --> A9["Delete raw video and temp audio"]
  A9 --> A10["Random Forest → probability"]
  A10 --> D4{"probability ≥ 0.7?"}
  D4 -- Yes --> L3["Elevated indicator"]
  D4 -- No --> D5{"probability ≥ 0.4?"}
  D5 -- Yes --> L2["Moderate indicator"]
  D5 -- No --> L1["Low indicator"]
  L1 --> R["Show results + disclaimer"]
  L2 --> R
  L3 --> R
  R --> E(((End)))`;
    act.props.explanation = 'The backend pipeline as implemented: each extractor failure adds a warning instead of stopping the run (partial results). Language routing selects the sentiment model. Risk thresholds come from ml/fusion.py. The disclaimer is always shown.';
    const seqd = diagramNode('G', 'Sequence Diagram');
    seqd.status = 'Completed';
    seqd.props.source = `sequenceDiagram
  actor U as Participant
  participant FE as React frontend
  participant API as FastAPI backend
  participant TH as Pipeline thread
  participant EX as Extractors (audio, face, text)
  participant EM as FER emotion model
  participant RF as Screening model
  U->>FE: Record or choose video
  FE->>API: POST /upload (video)
  API->>TH: start thread(session_id, path)
  API-->>FE: session_id
  loop every 1.5 s until done
    FE->>API: GET /status/{id}
    API-->>FE: current_step, step_label
  end
  TH->>EX: extract(audio), extract(video), extract(text)
  EX-->>TH: 71 features (or None + warning)
  TH->>EM: detect_emotions(frame) every 10 s
  EM-->>TH: emotion timeline
  TH->>RF: predict_screening(features)
  RF-->>TH: probability, risk_level, top_features
  FE->>API: GET /results/{id}
  API-->>FE: screening, emotion_timeline, features, warnings
  FE-->>U: Gauge, timeline, tables, disclaimer`;
    seqd.props.explanation = 'Upload is asynchronous: the API returns a session_id immediately and the frontend polls status. The pipeline thread calls the extractors, the FER model and the screening model, then the results endpoint returns everything in one JSON response.';
    const cls = diagramNode('G', 'Class Diagram');
    cls.status = 'Completed';
    cls.props.source = `classDiagram
  class FeatureExtractor {
    <<interface>>
    +extract(path) dict
  }
  class AudioExtractor {
    <<module audio.py>>
    -_load_audio(path)
    -_compute_vad_segments(y, sr)
    -_pause_features(segments)
    -_egemaps_features(path)
    -_mfcc_features(y, sr)
    +extract(path, transcript) dict
    +add_speech_rate(features)
  }
  class FaceExtractor {
    <<module face.py>>
    -_extract_mediapipe_features(frames, fps)
    -_estimate_head_pose(landmarks)
    -_eye_aspect_ratio(landmarks)
    +extract(path) dict
  }
  class TextExtractor {
    <<module text.py>>
    -_transcribe(audio_path)
    -_sentiment_features(text, language)
    -_linguistic_features(text)
    +extract(path) dict
  }
  class Pipeline {
    <<module pipeline.py>>
    +process_session(video_path) dict
  }
  class Fusion {
    <<module fusion.py>>
    -_model
    -_feature_cols
    +predict_screening(features) dict
    +fuse_modality_scores(face, audio, text) float
  }
  class Trainer {
    <<module train.py>>
    +FEATURE_COLS
    -_build_pipeline(model_type)
    -_bootstrap_ci(y, pred, metric)
    +train(features_path, model_dir)
  }
  class BackendAPI {
    <<FastAPI main.py>>
    +sessions dict
    +upload_video(file)
    +get_status(session_id)
    +get_results(session_id)
    -_run_pipeline(session_id, path)
    -_extract_emotion_timeline(path)
  }
  class Config {
    <<module config.py>>
    +get(section, key)
  }
  FeatureExtractor <|.. AudioExtractor
  FeatureExtractor <|.. FaceExtractor
  FeatureExtractor <|.. TextExtractor
  Pipeline *-- AudioExtractor
  Pipeline *-- FaceExtractor
  Pipeline *-- TextExtractor
  BackendAPI --> AudioExtractor
  BackendAPI --> FaceExtractor
  BackendAPI --> TextExtractor
  BackendAPI --> Fusion
  Fusion ..> Trainer : loads model saved by
  AudioExtractor ..> Config
  FaceExtractor ..> Config
  TextExtractor ..> Config`;
    cls.props.explanation = 'The code is module-based (functions, not classes); each module is drawn as a class with its public and private functions. All three extractors realise the same extract(path) → dict contract. The pipeline composes them; the backend calls them directly and uses Fusion, which loads the model artefacts written by the Trainer.';
    UC.record.props.diagrams = UC.upload.props.diagrams = ids(ucd, seqd);
    UC.analyse.props.diagrams = ids(ucd, act, seqd);
    UC.status.props.diagrams = ids(ucd, seqd);
    UC.screen.props.diagrams = UC.emotion.props.diagrams = ids(ucd, act, seqd);
    UC.features.props.diagrams = UC.batch.props.diagrams = UC.train.props.diagrams = UC.evaluate.props.diagrams = ids(ucd);

    /* ================= H. DATABASE ================= */
    const ENT = {
      sessions: rec('entity', 'Session', { tableName: 'sessions', attributes: 'id VARCHAR(36) PK\nfilename VARCHAR(255)\nstatus VARCHAR(20) NOT NULL\ncurrent_step INT NOT NULL\ntotal_steps INT NOT NULL\nstep_label VARCHAR(200)\ntotal_features INT\ncreated_at DATETIME NOT NULL', indexes: 'idx_sessions_status (status)', constraints: "CHECK (status IN ('processing','done','error'))" }, 'In Progress', '', { description: 'Exists today as an in-memory dict entry sessions[session_id]; table form is the planned SQLite schema.' }),
      features: rec('entity', 'Session Feature', { tableName: 'session_features', attributes: 'id INT PK\nsession_id VARCHAR(36) FK>sessions.id NOT NULL\nmodality VARCHAR(10) NOT NULL\nfeature_name VARCHAR(64) NOT NULL\nvalue REAL', indexes: 'idx_features_session (session_id)', constraints: "CHECK (modality IN ('audio','face','text'))\nUNIQUE (session_id, feature_name)" }, 'In Progress', '', { description: 'One row per extracted feature (71 per session). Features only — raw media is never stored.' }),
      screening: rec('entity', 'Screening Result', { tableName: 'screening_results', attributes: 'id INT PK\nsession_id VARCHAR(36) FK>sessions.id UNIQUE NOT NULL\nscreening_probability REAL NOT NULL\nrisk_level VARCHAR(10) NOT NULL\nmodel_name VARCHAR(64) NOT NULL\ntop_features_json TEXT', constraints: "CHECK (screening_probability BETWEEN 0 AND 1)\nCHECK (risk_level IN ('low','moderate','elevated'))" }, 'In Progress', '', { description: 'Output of predict_screening(). Column named risk_level / screening_probability — never a diagnosis.' }),
      emotions: rec('entity', 'Emotion Segment', { tableName: 'emotion_segments', attributes: 'id INT PK\nsession_id VARCHAR(36) FK>sessions.id NOT NULL\ntime_sec REAL NOT NULL\ndominant_emotion VARCHAR(12) NOT NULL\nscores_json TEXT', indexes: 'idx_emotion_session_time (session_id, time_sec)' }, 'In Progress', '', { description: 'One row per 10-second sample from FER.' }),
      warnings: rec('entity', 'Pipeline Warning', { tableName: 'pipeline_warnings', attributes: 'id INT PK\nsession_id VARCHAR(36) FK>sessions.id NOT NULL\nmessage TEXT NOT NULL' }, 'In Progress', '', { description: 'Partial-failure messages, e.g. audio split failed or face not detected.' }),
      daic: rec('entity', 'DAIC-WOZ Participant', { tableName: 'daic_participants', attributes: 'participant_id INT PK\nsplit VARCHAR(5) NOT NULL\ngender INT\nphq8_no_interest INT\nphq8_depressed INT\nphq8_sleep INT\nphq8_tired INT\nphq8_appetite INT\nphq8_failure INT\nphq8_concentration INT\nphq8_psychomotor INT\ndepression_severity INT\ndepression_label INT NOT NULL\nptsd_label INT\nptsd_severity INT', constraints: "CHECK (split IN ('train','dev','test'))" }, 'Completed', '', { description: 'Stored as data/features/daic_features.csv (275 rows × 77 columns). The 58 audio_/face_/text_ feature columns are omitted here for readability; the table shows the label and split columns. Training data only; never committed.' }),
    };
    grp('H', 'Entities').children = Object.values(ENT);
    grp('H', 'Relationships').children = [
      rec('relation', 'Session has Features', { from: ids(ENT.sessions), to: ids(ENT.features), cardinality: '1:N', label: 'has' }),
      rec('relation', 'Session produces Screening Result', { from: ids(ENT.sessions), to: ids(ENT.screening), cardinality: '1:1', label: 'produces' }),
      rec('relation', 'Session has Emotion Segments', { from: ids(ENT.sessions), to: ids(ENT.emotions), cardinality: '1:N', label: 'has' }),
      rec('relation', 'Session logs Warnings', { from: ids(ENT.sessions), to: ids(ENT.warnings), cardinality: '1:N', label: 'logs' }),
    ];
    diagramNode('H', 'ER Diagram').props.source = ''; // generated from entities when the seed is loaded
    diagramNode('H', 'ER Diagram').status = 'Completed';
    topic('H', 'Indexes and Constraints', '• Primary keys on every table; sessions.id is the UUID returned by POST /upload\n• Foreign keys from all session-scoped tables to sessions.id (cascade delete planned so deleting a session removes all derived data)\n• UNIQUE(session_id, feature_name) prevents duplicate features\n• CHECK constraints keep screening_probability in [0, 1] and risk_level in {low, moderate, elevated}\n• Indexes on session_id (and time for emotion segments) for result look-ups\n• No column stores raw video, audio or transcript text of participants (features-only policy)', 'In Progress');
    M.api.props.entities = ids(ENT.sessions, ENT.features, ENT.screening, ENT.emotions, ENT.warnings);
    M.storage.props.entities = ids(ENT.sessions, ENT.features, ENT.screening, ENT.emotions, ENT.warnings);
    M.fusion.props.entities = ids(ENT.screening);
    M.emotion.props.entities = ids(ENT.emotions);
    M.pipeline.props.entities = ids(ENT.features, ENT.warnings);
    M.daic.props.entities = ids(ENT.daic);
    M.train.props.entities = ids(ENT.daic);

    /* ================= I. DFD ================= */
    const dfd = (title, kind, level, explanation, from, to) => rec('dfd', title, { kind, level, explanation: explanation || '', from: from ? ids(from) : [], to: to ? ids(to) : [] });
    const X = {
      user: dfd('Participant', 'External Entity', '0 and 1', 'Person who records or uploads a video and reads the results.'),
      res: dfd('Researcher', 'External Entity', '0 and 1', 'Project team member who trains and evaluates the screening model.'),
      daic: dfd('DAIC-WOZ dataset (USC ICT)', 'External Entity', '0 and 1', 'Access-controlled clinical interview corpus with PHQ-8 labels.'),
      sys: dfd('EmotiTrack System', 'Process', '0', 'The whole system viewed as a single process (context diagram).'),
      p1: dfd('Capture & Upload', 'Process', '1', 'React records or selects the video and posts it to the backend.'),
      p2: dfd('Split Audio / Video', 'Process', '1', 'ffmpeg extracts a 16 kHz mono WAV track.'),
      p3: dfd('Extract Multimodal Features', 'Process', '1', 'Audio (48), face (14) and text (9) extractors build the 71-feature vector.'),
      p4: dfd('Build Emotion Timeline', 'Process', '1', 'FER classifies 7 emotions every 10 seconds.'),
      p5: dfd('Screening Inference', 'Process', '1', 'Random Forest predicts the screening probability and indicator level.'),
      p6: dfd('Present Results', 'Process', '1', 'Dashboard shows gauge, timeline, features, warnings and disclaimer.'),
      p7: dfd('Train & Evaluate Model', 'Process', '1', 'Aggregate DAIC-WOZ features, train RF/GB with SMOTE and CV, compute CIs.'),
      d1: dfd('Session Store', 'Data Store', '1', 'In-memory sessions dict (planned SQLite).'),
      d2: dfd('Transcript Cache', 'Data Store', '1', 'data/transcripts/*.json — avoids re-running Whisper.'),
      d3: dfd('Model Store', 'Data Store', '1', 'data/models — joblib models, feature_columns.json, plots.'),
      d4: dfd('Feature CSVs', 'Data Store', '1', 'data/features/daic_features.csv.'),
    };
    const flows = [
      dfd('video recording', 'Data Flow', '0', '', X.user, X.sys),
      dfd('screening indicator + emotion timeline', 'Data Flow', '0', '', X.sys, X.user),
      dfd('interviews + PHQ-8 labels', 'Data Flow', '0', '', X.daic, X.sys),
      dfd('training command', 'Data Flow', '0', '', X.res, X.sys),
      dfd('metrics, CIs, plots', 'Data Flow', '0', '', X.sys, X.res),
      dfd('video file', 'Data Flow', '1', '', X.user, X.p1),
      dfd('upload (multipart)', 'Data Flow', '1', '', X.p1, X.p2),
      dfd('session status', 'Data Flow', '1', '', X.p2, X.d1),
      dfd('audio track + video frames', 'Data Flow', '1', '', X.p2, X.p3),
      dfd('transcript', 'Data Flow', '1', '', X.p3, X.d2),
      dfd('video frames', 'Data Flow', '1', '', X.p2, X.p4),
      dfd('71 features', 'Data Flow', '1', '', X.p3, X.p5),
      dfd('trained model', 'Data Flow', '1', '', X.d3, X.p5),
      dfd('screening result', 'Data Flow', '1', '', X.p5, X.d1),
      dfd('emotion timeline', 'Data Flow', '1', '', X.p4, X.d1),
      dfd('session results', 'Data Flow', '1', '', X.d1, X.p6),
      dfd('dashboard', 'Data Flow', '1', '', X.p6, X.user),
      dfd('DAIC-WOZ features + labels', 'Data Flow', '1', '', X.daic, X.d4),
      dfd('training data', 'Data Flow', '1', '', X.d4, X.p7),
      dfd('train / evaluate command', 'Data Flow', '1', '', X.res, X.p7),
      dfd('models + plots', 'Data Flow', '1', '', X.p7, X.d3),
      dfd('metrics with 95% CIs', 'Data Flow', '1', '', X.p7, X.res),
    ];
    grp('I', 'DFD Components').children = Object.values(X).concat(flows);
    ['DFD Level 0 (Context Diagram)', 'DFD Level 1'].forEach((t) => {
      const d = diagramNode('I', t);
      d.props.source = ''; // generated on load
      d.status = 'Completed';
      d.props.explanation = t.includes('0')
        ? 'Context: three external entities (Participant, Researcher, DAIC-WOZ) exchange data with the system as one process.'
        : 'Level 1: the analysis path (P1–P6) and the training path (P7), with four data stores: Session Store, Transcript Cache, Model Store and Feature CSVs. Raw video does not flow into any store.';
    });

    /* ================= J. ALGORITHMS ================= */
    const ALG = [
      rec('algorithm', 'Energy-based VAD & pause detection', { purpose: 'Separate speech from silence and measure pauses.', input: 'Mono audio y, sample rate sr; energy_threshold = 0.01, min_pause_duration = 0.3 s (config.yaml)', output: 'audio_pause_count, audio_pause_mean_duration, audio_pause_to_speech_ratio, audio_speech_duration', complexity: 'O(n) in number of samples', pseudocode: 'energy ← RMS(y, frame_length, hop_length)\nis_speech ← energy > energy_threshold\nsegments ← merge consecutive frames with same label\npauses ← silence segments with duration ≥ min_pause_duration\npause_count ← |pauses|\npause_mean ← mean(duration(pauses))\nspeech_duration ← Σ duration(speech segments)\npause_to_speech_ratio ← Σ duration(pauses) / speech_duration\nIF speech_duration = 0 THEN RETURN None', rules: 'Silent or very short clips return None.', errors: 'Missing file / decode error → None + log.', modules: ids(M.audio) }, 'Completed'),
      rec('algorithm', 'Pitch, loudness & voice quality', { purpose: 'Prosodic features linked to flat affect.', input: 'Audio y, sr', output: 'Pitch (semitones + Hz), loudness, jitter, shimmer, spectral flux, alpha ratio, Hammarberg index, 13 MFCC mean/std', complexity: 'O(n); one openSMILE pass', pseudocode: 'lld ← opensmile(eGeMAPSv02, LowLevelDescriptors)(audio)\nst ← lld[F0semitoneFrom27.5Hz][> 0]\npitch_mean, pitch_std, pitch_range ← mean, std, max−min of st\nloudness_mean, loudness_std ← mean, std(lld[Loudness])\njitter, shimmer ← mean of voiced lld[jitterLocal], lld[shimmerLocaldB]\nflux, alpha, hammarberg ← mean of lld[spectralFlux], lld[alphaRatio], lld[hammarbergIndex]\nMFCC 1–4 ← lld[mfcc1..4]; MFCC 5–13 ← librosa.mfcc\n(same aggregation as ml/aggregate_daic.py for training)', errors: 'Unvoiced audio → pitch features 0 / NaN handled by imputer at training time.', modules: ids(M.audio) }, 'Completed'),
      rec('algorithm', 'Blink rate, head pose & gaze', { purpose: 'Face behaviour features from landmarks.', input: 'Every 3rd video frame; MediaPipe 478 landmarks', output: 'face_blink_rate_per_min, face_head_movement_velocity, face_gaze_direction_variance, face_detection_rate', complexity: 'O(frames)', pseudocode: 'FOR frame IN frames[::frame_skip]:\n  lm ← FaceLandmarker(frame)\n  IF lm is None: missed += 1; CONTINUE\n  EAR ← mean(eye_aspect_ratio(left), eye_aspect_ratio(right))\n  pose ← solvePnP(3D model points, 2D landmarks) → pitch, yaw, roll\n  iris ← mean(iris centres)\nblinks ← count EAR dips below threshold\nblink_rate ← blinks / duration_min\nvelocity ← mean |Δpose| between frames\ngaze_var ← variance(iris positions)\ndetection_rate ← detected / sampled\nquality_warning ← detection_rate < 0.5', errors: 'No face in any frame → None; low detection → warning (reported metric).', modules: ids(M.face) }, 'Completed'),
      rec('algorithm', 'Language routing & linguistic markers', { purpose: 'Text features in English and Indian languages.', input: 'Whisper transcript + language code', output: '9 text_* features', complexity: 'O(words); Whisper dominates runtime', pseudocode: 'IF cache[file] exists: t ← cache ELSE t ← whisper.transcribe(audio, fp16 = False); cache ← t\nIF t.language IN {hi, mr, bn, ta, te, gu, kn, ml, pa, ur}: model ← MuRIL\nELSE: model ← RoBERTa-sentiment\npos, neg, neu ← model(t.text)\nwords ← tokenize(t.text)\npronoun_ratio ← |words ∩ {i, me, my, mine, myself}| / |words|\nlexical_diversity ← |unique(words)| / |words|\nmean_utterance_len ← mean words per segment\nspeaking_time ← Σ segment durations', errors: 'Empty transcript / no speech → None + log.', modules: ids(M.text) }, 'Completed'),
      rec('algorithm', 'Screening classifier training', { purpose: 'Train the only model we train.', input: 'daic_features.csv (275 × 58 features), PHQ-8 binary label', output: 'random_forest_screening.joblib (+ GB model), metrics JSON, plots', complexity: '< 20 s on CPU', pseudocode: 'train, dev, test ← official DAIC-WOZ splits (163 / 56 / 56)\npipe ← [MedianImputer → StandardScaler → SMOTE(k = 3) → RandomForest(500 trees, depth 6, balanced_subsample)]\ncv_f1 ← StratifiedKFold(5).cross_val(pipe, train)\nfit pipe on train; report dev metrics\nfit pipe on train ∪ dev\nprob ← pipe.predict_proba(test)\naccuracy, F1, AUC ← metrics(test)\nCI ← bootstrap(1000 resamples, 95%)\nsave pipe, feature_columns.json, training_results.json', rules: 'Metrics on test split only, participant level. SMOTE applied inside the pipeline so it only touches training folds.', errors: 'Missing columns imputed with the median.', modules: ids(M.train) }, 'Completed'),
      rec('algorithm', 'Screening inference & late fusion', { purpose: 'Turn features into a screening indicator.', input: 'Feature dict from the live pipeline', output: 'screening_probability, risk_level, top 8 features', complexity: 'O(trees × depth) < 0.1 s', pseudocode: 'model, cols ← lazy_load(random_forest_screening.joblib, feature_columns.json)\nx ← [features.get(c, 0.0) FOR c IN cols]\np ← model.predict_proba(x)[1]\nIF p ≥ 0.7: level ← "elevated"\nELSE IF p ≥ 0.4: level ← "moderate"\nELSE: level ← "low"\ntop ← 8 largest feature_importances_ with current values\n\nfuse(face, audio, text, w = (0.40, 0.35, 0.25)):\n  keep modalities that are not None\n  RETURN Σ score·w / Σ w over kept modalities', rules: 'Levels are named "indicator" in the UI; output always paired with a referral disclaimer.', errors: 'Model file missing → None (results still shown without score).', modules: ids(M.fusion) }, 'Completed'),
      rec('algorithm', 'Emotion timeline sampling', { purpose: '7-emotion timeline across the video.', input: 'Video, interval = 10 s', output: '[{time, dominant_emotion, scores}]', complexity: 'O(duration / interval)', pseudocode: 't ← 0\nWHILE t < duration:\n  frame ← read(video, frame_index = t · fps)\n  faces ← FER.detect_emotions(frame)\n  IF faces: scores ← faces[0].emotions; dominant ← argmax(scores)\n  ELSE: dominant ← "neutral"; scores ← 0 for all 7\n  append (t, dominant, scores)\n  t ← t + interval', rules: 'Emotion labels are approximate (measure, don\'t interpret).', modules: ids(M.emotion) }, 'Completed'),
    ];
    grp('J', 'Algorithms').children = ALG;
    topic('J', 'Processing Logic', 'Session flow: upload → split audio (ffmpeg, 16 kHz mono) → audio features → face features (every 3rd frame) → transcription + text features → emotion timeline (every 10 s) → delete raw media → screening inference → results. Each step updates current_step/step_label so the UI can show progress. Training flow (offline): download DAIC-WOZ → aggregate to session level → train RF/GB → evaluate → save models and plots.');
    topic('J', 'Business Rules', '• Output is a screening indicator, never a diagnosis; every result shows a referral disclaimer\n• Indicator levels: probability ≥ 0.70 elevated, ≥ 0.40 moderate, otherwise low\n• Face detection rate < 0.5 → quality warning shown to the user\n• Recording limit 60 s with 5 prompts (demo); design target 5 minutes\n• Raw video is deleted after extraction (keep_raw: false)\n• RAVDESS numbers are never headline results (acted data inflates accuracy)\n• Fusion weights: face 0.40, audio 0.35, text 0.25; missing modalities re-weighted');
    topic('J', 'Input and Output', 'INPUT: one video (webm/mp4/avi) with a single speaker facing the camera, ~1–5 minutes.\nOUTPUT: JSON with 71 features grouped by modality, a summary, screening {screening_probability, risk_level, top_features}, emotion_timeline [{time, dominant_emotion, scores}], warnings and total_features.');
    topic('J', 'Error Handling', '• Every extractor catches failures and returns None instead of crashing\n• The pipeline keeps going with the modalities that worked and appends a warning\n• Face-detection failures are logged and reported as face_detection_rate (a metric, not a hidden error)\n• Batch CLI logs errors to data/extraction_errors.log and can resume\n• API returns 400 for missing file, 404 for unknown session; pipeline exceptions set status to error with the message');
    const flow = diagramNode('J', 'Process Flowchart');
    flow.status = 'Completed';
    flow.props.source = `flowchart TD
  S([Start: video uploaded]) --> I[/"video path"/]
  I --> A["Split audio with ffmpeg"]
  A --> B["Extract audio features"]
  B --> C["Extract face features"]
  C --> T["Transcribe + text features"]
  T --> M{"Any features extracted?"}
  M -- No --> ERR["Status = error, show message"]
  M -- Yes --> V["Merge into 71-feature vector"]
  V --> EMO["FER emotion timeline"]
  EMO --> P["Random Forest predict_proba"]
  P --> L{"p ≥ 0.7 / ≥ 0.4?"}
  L --> O[/"probability, indicator level, top features, timeline"/]
  O --> E([End: results ready])
  ERR --> E`;
    flow.props.explanation = 'High-level processing flowchart for one session. Missing modalities do not stop the run; only a run where nothing could be extracted ends in an error state.';

    /* ================= K. UI DESIGN ================= */
    topic('K', 'UI/UX Principles', '• Plain-language, non-alarming wording: "Low / Moderate / Elevated Indicator"\n• Always-visible disclaimer recommending a qualified professional\n• Continuous feedback during long CPU processing (6 step cards)\n• Guided recording: visible timer, progress bar, one prompt at a time, Next button\n• Transparency: every feature shown with a description; warnings never hidden\n• Colour paired with text (green/amber/red gauge plus label)\n• Responsive layout; consistent purple theme');
    topic('K', 'Navigation Structure', 'Single-page app with two states managed in App.js:\nHome (Upload) → [Upload file | Record → Stop/auto-stop → Submit] → Results (processing view → results dashboard) → "Analyse another video" back to Home.');
    const SCR = {
      home: rec('screen', 'Upload Page (Home)', { purpose: 'Start a session by uploading a video or choosing to record.', userRole: 'Participant', components: 'Header with project title\nDrag-and-drop zone\nFile picker button\nRecord with webcam button\nDisclaimer footer', actions: 'Drop / choose file\nStart recording\nSubmit upload', wireframe: '+-------------------------------------------+\n|  EmotiTrack                               |\n|-------------------------------------------|\n|   +-----------------------------------+   |\n|   |   Drag & drop a video here        |   |\n|   |        or  [ Choose file ]        |   |\n|   +-----------------------------------+   |\n|              [ ● Record ]                 |\n|-------------------------------------------|\n| Screening tool, not a diagnosis. Consult  |\n| a qualified mental health professional.   |\n+-------------------------------------------+', modules: ids(M.ui_upload), stories: ids(S.upload, S.record) }, 'Completed', 'High'),
      rec: rec('screen', 'Webcam Recording', { purpose: 'Record answers to five screening prompts.', userRole: 'Participant', components: 'Live camera preview\nCountdown timer (60 s)\nProgress bar\nQuestion card "Question n of 5"\nNext button\nStop button', actions: 'Start\nNext question\nStop\nSubmit recording', wireframe: '+-------------------------------------------+\n|  [ live camera preview ]        00:42     |\n|  ███████████░░░░░░░░░░░                   |\n|  Question 2 of 5              [ Next → ]  |\n|  "Tell me about your sleep — have you     |\n|   been sleeping well lately?"             |\n|              [ ■ Stop ]                   |\n|  Max 60 seconds. Answer the questions.    |\n+-------------------------------------------+', modules: ids(M.ui_upload), stories: ids(S.record) }, 'Completed', 'High'),
      proc: rec('screen', 'Processing Status', { purpose: 'Show live pipeline progress while the backend works.', userRole: 'Participant', components: '6 step cards (audio split, audio, face, text, emotion, screening)\nCurrent step label\nFeature counts per step\nWarnings', actions: 'Wait (auto-refresh every 1.5 s)', wireframe: '+-------------------------------------------+\n|  Processing Pipeline                      |\n|  [✓ Audio 39] [✓ Face 14] [… Text ]       |\n|  [  Emotion ] [  Screening ] [  Done ]    |\n|  Transcribing speech and analysing        |\n|  sentiment...                             |\n+-------------------------------------------+', modules: ids(M.ui_results), stories: ids(S.progress) }, 'Completed', 'Medium'),
      res: rec('screen', 'Results Dashboard', { purpose: 'Present screening indicator, emotion timeline and features.', userRole: 'Participant', components: 'Screening gauge (SVG arc + needle, %)\nIndicator label (Low/Moderate/Elevated)\nTop contributing feature bars\nEmotion timeline stacked area chart + emotion chips\nFeature summary cards (Face, Voice, Speech)\nExpandable "All features" tables\nWarnings box\nDisclaimer', actions: 'Expand feature tables\nHover chart for values\nAnalyse another video', wireframe: '+-------------------------------------------+\n| Screening Indicator      Emotion Timeline |\n|   .-""-.   38%           ▁▂▃▅▃▂ (stacked) |\n|  /  ↗   \\  Low           neutral 60% sad… |\n| top features ▇▇▅▃                         |\n|-------------------------------------------|\n| [Face]  [Voice]  [Speech]  summary cards  |\n| ▸ All 71 Features                         |\n| ⚠ Warnings                                |\n| Screening indicator only — please consult |\n| a qualified mental health professional.   |\n+-------------------------------------------+', modules: ids(M.ui_results), stories: ids(S.screen, S.emotion, S.features) }, 'Completed', 'High'),
    };
    SCR.home.props.navigatesTo = ids(SCR.rec, SCR.proc);
    SCR.rec.props.navigatesTo = ids(SCR.proc);
    SCR.proc.props.navigatesTo = ids(SCR.res);
    SCR.res.props.navigatesTo = ids(SCR.home);
    grp('K', 'Screen Inventory').children = Object.values(SCR);
    const nav = diagramNode('K', 'User Navigation Flow');
    nav.status = 'Completed';
    nav.props.kind = 'Flowchart';
    nav.props.source = `flowchart LR
  H["Upload Page (Home)"] -->|"drop / choose file"| P["Processing Status"]
  H -->|"Record"| R["Webcam Recording"]
  R -->|"Stop or 60 s auto-stop → Submit"| P
  P -->|"status = done"| D["Results Dashboard"]
  P -->|"status = error"| X["Error message"]
  D -->|"Analyse another video"| H
  X --> H`;
    nav.props.explanation = 'Two entry paths (upload or record) converge on the processing view, which switches to the results dashboard when the backend reports done.';
    topic('K', 'Responsive Design', 'CSS layout in App.css adapts cards and charts to narrow screens; Recharts ResponsiveContainer scales the emotion chart; the SVG gauge uses a viewBox so it scales without distortion. Primary target is a laptop browser (webcam required).');

    /* ================= L. MODULE DEVELOPMENT ================= */
    topic('L', 'Module Implementation', 'Built in 10 phases (PLAN.md): 1 Environment (30 Oct) · 2 Audio extractor (30 Oct) · 3 Face extractor (31 Oct) · 4 Text extractor (31 Oct) · 5 Pipeline runner (1 Nov) · 7 Backend API (2 Nov) · 8 Frontend (3 Nov) · 6 Training & evaluation (22 Nov) · 9 Integration (22 Nov) · 10 Evaluation & report (in progress). Each extractor exposes extract(path) → flat dict with modality-prefixed keys.', 'Completed');
    topic('L', 'Core Features', '• 71 features: audio 48, face 14, text 9 (58 used by the model)\n• Emotion timeline: 7 classes every 10 s (FER)\n• Screening indicator: RF probability + indicator level + top 8 features\n• Webcam recording with 5 prompts; drag-and-drop upload\n• Live 6-step progress; full feature tables; warnings; disclaimer\n• Batch extraction CLI (resumable); training + evaluation scripts; profiler');
    topic('L', 'API Integration', 'Frontend uses axios against http://localhost:8000: POST /upload, then polls GET /status/{id} every 1.5 s, then GET /results/{id}. Backend integrates the screening model via predict_screening() after feature extraction and adds the FER emotion timeline (pipeline grew from 4 to 6 steps in Phase 9).');
    topic('L', 'Frontend Development', 'React app with UploadPage.js (MediaRecorder recording, timer, rotating questions, Next button) and ResultsPage.js (progress cards, ScreeningGauge SVG with colour-coded indicator, Recharts stacked area emotion chart with chips, summary cards, expandable feature tables, warnings, disclaimer). Styling in App.css.');
    topic('L', 'Backend Development', 'FastAPI app with background threading, in-memory session store, step-by-step status, CORS, health check. Calls the three extractors, the FER emotion timeline and predict_screening(); deletes raw media after extraction.');
    topic('L', 'Database Integration', 'Not yet connected. Sessions live in memory; SQLite schema designed (see Database Design) and SQLAlchemy is already in requirements.txt. Training data is CSV-based (data/features/daic_features.csv).', 'Not Started');
    topic('L', 'Screenshots', 'Attach screenshots of: Upload page, Webcam recording, Processing status, Results dashboard (gauge + emotion timeline), and the evaluation plots in data/models/plots (ROC, confusion matrix, feature importance). Use the Attachments section (images ≤ 600 KB) or add links.', 'Not Started');
    topic('L', 'Working Demonstration', 'Demo script: 1) start backend (uvicorn) and frontend (npm start); 2) open localhost:3000; 3) record a 60 s answer to the 5 prompts; 4) show the 6 pipeline steps; 5) walk through the screening gauge, indicator level, top features, emotion timeline and feature tables; 6) point out the disclaimer. Note: a full live end-to-end test (PLAN 9.9) is still pending — rehearse before the ESE. Processing is slow on CPU (~3 min for a 60 s clip), so keep a pre-processed result ready.', 'In Progress');

    /* ================= M. TECHNICAL IMPLEMENTATION ================= */
    topic('M', 'Technology Stack', 'Python 3.11 (ML + backend) · FastAPI + uvicorn · React + axios + Recharts · OpenCV, MediaPipe · openSMILE, librosa, ffmpeg · Whisper base · Hugging Face transformers (RoBERTa, MuRIL) · FER · scikit-learn, imbalanced-learn, joblib · pandas, numpy, matplotlib · PyYAML · pytest');
    topic('M', 'Programming Languages', 'Python (ML pipeline, training, backend, scripts, tests) · JavaScript / JSX (React frontend) · YAML (configuration) · CSS');
    topic('M', 'Frameworks', 'FastAPI (REST backend) · React (Create React App) · scikit-learn / imbalanced-learn pipelines · PyTorch CPU runtime (used by Whisper, transformers) · TensorFlow CPU (used by FER)');
    topic('M', 'Libraries', 'opencv-python 4.11 · mediapipe 1.2.0 · opensmile 2.6.0 · librosa 0.11.0 · openai-whisper 20250625 · transformers 5.22.1 · torch 2.2.2 · fer 25.10.3 · tensorflow 2.18.0 · scikit-learn 1.5.2 · imbalanced-learn 0.14.2 · joblib · pandas 2.2 · numpy 1.26 · matplotlib · tqdm · psutil · sqlalchemy (planned use) · axios · recharts');
    topic('M', 'APIs', 'Own REST API: GET /health, POST /upload, GET /status/{session_id}, GET /results/{session_id}. Library APIs: MediaPipe Tasks FaceLandmarker (landmarks + blendshapes), opensmile.Smile(eGeMAPSv02, LowLevelDescriptors), librosa mfcc, whisper.load_model().transcribe, transformers pipeline("sentiment-analysis"), FER.detect_emotions. Browser APIs: getUserMedia, MediaRecorder.');
    topic('M', 'Algorithms', 'Energy-based VAD, eGeMAPS pitch / voice quality / spectral balance, MFCC; Facial Action Units (FACS) from MediaPipe blendshapes; solvePnP head pose; eye aspect ratio blink detection; iris-based gaze variance; Whisper ASR; transformer sentiment; SMOTE oversampling; Random Forest and Gradient Boosting; stratified k-fold CV; bootstrap confidence intervals; weighted late fusion. Details in Algorithm & Process Design.');
    topic('M', 'Database Implementation', 'Current: in-memory dict + file artefacts (CSV, JSON, joblib, PNG). Planned: SQLite (sqlite:///data/emotitrack.db) via SQLAlchemy 2.0, features-only.', 'In Progress');
    topic('M', 'Authentication', 'None — local single-user demo. Required before any real-world use with participants.', 'Not Started');
    topic('M', 'Security', 'Local processing only; raw media deleted after extraction; data folders and media types gitignored; no PII in code (privacy audit, Phase 9); no hard-coded paths. Planned: encryption at rest, consent workflow, ethics committee approval, DPDP Act 2023 compliance.', 'In Progress');
    topic('M', 'Deployment', 'Local laptop: uvicorn backend on :8000 and React dev server on :3000. SETUP.md documents installation (Python, Node, ffmpeg via winget), first-time model downloads and troubleshooting.');

    /* ================= N. TESTING ================= */
    topic('N', 'Test Strategy', '• Unit tests (pytest) check feature extraction shapes, edge cases and failure handling — not model accuracy (CLAUDE.md)\n• Synthetic fixtures generated by tests/generate_fixtures.py (sine + silence WAV, silent WAV, synthetic AVI)\n• Integration tests for the pipeline including partial failure\n• Model evaluation on the DAIC-WOZ held-out test split at participant level with 1000-sample bootstrap 95% CIs\n• Performance and memory profiling with scripts/profile_pipeline.py\n• Privacy audit of the repository\n• Manual end-to-end demo test (pending)');
    const TS = {
      unit: rec('scenario', 'Feature extractors produce correct shapes and handle bad input', { scenarioId: 'TS-01', modules: ids(M.audio, M.face, M.text) }, 'Completed', 'High'),
      integ: rec('scenario', 'Pipeline merges modalities and survives partial failure', { scenarioId: 'TS-02', modules: ids(M.pipeline) }, 'Completed', 'High'),
      model: rec('scenario', 'Screening model meets evaluation requirements', { scenarioId: 'TS-03', modules: ids(M.train, M.fusion), stories: ids(S.train, S.eval) }, 'Completed', 'High'),
      perf: rec('scenario', 'Performance and memory within laptop constraints', { scenarioId: 'TS-04', modules: ids(M.eval), stories: ids(S.profile) }, 'Completed', 'Medium'),
      priv: rec('scenario', 'Privacy and ethical wording', { scenarioId: 'TS-05', modules: ids(M.api, M.ui_results), stories: ids(S.privacy, S.screen) }, 'Completed', 'High'),
      e2e: rec('scenario', 'End-to-end user flow', { scenarioId: 'TS-06', modules: ids(M.ui_upload, M.api, M.ui_results), stories: ids(S.e2e) }, 'In Progress', 'High'),
      valid: rec('scenario', 'External validation (MELD, HindiSER)', { scenarioId: 'TS-07', modules: ids(M.eval), stories: ids(S.meld, S.hindi) }, 'In Progress', 'Medium'),
      consist: rec('scenario', 'Training and inference feature consistency', { scenarioId: 'TS-08', modules: ids(M.fusion, M.train, M.audio) }, 'In Progress', 'High'),
    };
    grp('N', 'Test Scenarios').children = Object.values(TS);
    const TC = [];
    const tc = (id, title, type, scen, expected, actual, result, extra) => {
      const n = rec('testcase', title, Object.assign({ tcId: id, testType: type, scenario: ids(scen), expected, actual, result }, extra || {}), result === 'Not Run' ? 'Not Started' : result === 'Blocked' ? 'In Progress' : 'Completed', 'Medium');
      TC.push(n);
      return n;
    };
    const unit = (id, fn, file, expected, mods, stories) => tc(id, fn, 'Unit', TS.unit, expected, 'As expected — pytest pass', 'Pass', { steps: 'pytest ' + file + '::' + fn, modules: ids(...mods), stories: ids(...(stories || [])) });
    unit('TC-01', 'test_extract_sine_wave', 'tests/test_audio.py', 'Returns dict of audio_* features for sine + silence fixture', [M.audio]);
    unit('TC-02', 'test_extract_silent_audio', 'tests/test_audio.py', 'Silent audio → None', [M.audio]);
    unit('TC-03', 'test_extract_missing_file', 'tests/test_audio.py', 'Missing file → None + log, no crash', [M.audio]);
    unit('TC-04', 'test_extract_with_transcript', 'tests/test_audio.py', 'Speech rate computed when transcript is supplied', [M.audio]);
    unit('TC-05', 'test_extract_synthetic_video', 'tests/test_face.py', 'Face extractor runs on synthetic video without crashing', [M.face]);
    unit('TC-06', 'test_extract_missing_file (face)', 'tests/test_face.py', 'Missing video → None', [M.face]);
    unit('TC-07', 'test_feature_count', 'tests/test_face.py', 'Expected number of face_* features', [M.face]);
    unit('TC-08', 'test_extract_audio (text)', 'tests/test_text.py', 'Transcription + text features from audio', [M.text], [S.indic]);
    unit('TC-09', 'test_extract_missing_file (text)', 'tests/test_text.py', 'Missing file → None', [M.text]);
    unit('TC-10', 'test_linguistic_features', 'tests/test_text.py', 'Pronoun ratio, lexical diversity, utterance length correct for known text', [M.text]);
    unit('TC-11', 'test_linguistic_features_empty', 'tests/test_text.py', 'Empty text → zeroed features, no crash', [M.text]);
    unit('TC-12', 'test_transcript_caching', 'tests/test_text.py', 'Second call reads cached transcript JSON', [M.text]);
    const integ = (id, fn, expected) => tc(id, fn, 'Integration', TS.integ, expected, 'As expected — pytest pass', 'Pass', { steps: 'pytest tests/test_pipeline.py::' + fn, modules: ids(M.pipeline), stories: ids(S.batch) });
    integ('TC-13', 'test_process_session_real', 'Real video → 71 features (48 audio, 14 face, 9 text), 0 warnings');
    integ('TC-14', 'test_process_session_synthetic', 'Synthetic video processed end to end');
    integ('TC-15', 'test_process_missing_file', 'Missing video handled without crash');
    integ('TC-16', 'test_partial_failure', 'One extractor fails → remaining features returned + warning');
    tc('TC-17', 'Health endpoint responds', 'System', TS.integ, 'GET /health → {"status": "ok"}', '{"status": "ok"}', 'Pass', { modules: ids(M.api) });
    tc('TC-18', 'Screening accuracy ≥ 80% on DAIC-WOZ test', 'Acceptance', TS.model, 'Accuracy ≥ 0.80 (PLAN target)', 'RF 0.589 [0.464, 0.714]; GB 0.554 [0.429, 0.679]', 'Fail', { steps: 'python ml/train.py → training_results.json', testData: 'DAIC-WOZ test split, n = 56 participants', modules: ids(M.train), stories: ids(S.train, S.eval) });
    tc('TC-19', 'Screening AUC ≥ 0.75 on DAIC-WOZ test', 'Acceptance', TS.model, 'AUC ≥ 0.75', 'RF 0.529, GB 0.566', 'Fail', { testData: 'DAIC-WOZ test split, n = 56', modules: ids(M.train), stories: ids(S.eval) });
    tc('TC-20', 'Metrics reported with 95% CIs at participant level', 'Acceptance', TS.model, 'Bootstrap CIs for accuracy and F1 on test split', 'RF F1 0.258 [0.065, 0.462]; CIs in training_results.json and README', 'Pass', { modules: ids(M.train, M.eval), stories: ids(S.eval) });
    tc('TC-21', 'Evaluation plots generated', 'System', TS.model, '6 PNGs: ROC, confusion, feature importance × 2 models', '6 files in data/models/plots', 'Pass', { steps: 'python ml/evaluate.py', modules: ids(M.eval), stories: ids(S.eval) });
    tc('TC-22', 'Processing time per 5-minute session < 30 s', 'Performance', TS.perf, '< 30 s per 5-min session', '85.5 s per 30 s clip → ~14 min per 5-min session (face 53.5 s, audio 21.6 s, text 10.3 s)', 'Fail', { steps: 'python scripts/profile_pipeline.py 30', modules: ids(M.eval, M.face), stories: ids(S.profile) });
    tc('TC-23', 'Peak memory < 8 GB', 'Performance', TS.perf, 'Peak RSS < 8 GB', '1,372 MB peak', 'Pass', { steps: 'python scripts/profile_pipeline.py 30', modules: ids(M.eval), stories: ids(S.profile) });
    tc('TC-24', 'Privacy audit', 'Security', TS.priv, 'No PII in code; data/raw gitignored; no hard-coded paths; raw video deleted after extraction', 'All checks passed (Phase 9.12)', 'Pass', { modules: ids(M.api), stories: ids(S.privacy) });
    tc('TC-25', 'Results page shows referral disclaimer and no diagnostic wording', 'UI', TS.priv, 'Disclaimer visible; indicator labels only', 'ResultsPage shows disclaimer under gauge and at page end; labels "Low/Moderate/Elevated Indicator"', 'Pass', { modules: ids(M.ui_results), stories: ids(S.screen) });
    tc('TC-26', 'Record → upload → results end to end', 'Acceptance', TS.e2e, 'Live webcam recording processed; screening + emotion timeline displayed', '', 'Not Run', { steps: 'Start backend and frontend\nRecord 60 s answering 5 prompts\nWatch 6 steps complete\nVerify gauge, timeline, tables, disclaimer', modules: ids(M.ui_upload, M.api, M.ui_results), stories: ids(S.e2e, S.record, S.screen, S.emotion) });
    tc('TC-27', 'Emotion accuracy ≥ 70% on MELD test', 'Acceptance', TS.valid, 'Accuracy and macro-F1 on MELD test (500 clips)', 'Blocked — 10.9 GB clip download incomplete; script ready', 'Blocked', { steps: 'python ml/evaluate_meld.py --download --max-samples 500', modules: ids(M.eval, M.emotion), stories: ids(S.meld) });
    tc('TC-28', 'Pipeline works on Indian speakers (HindiSER)', 'Acceptance', TS.valid, 'Reported numbers on HindiSER', 'Blocked — dataset access pending', 'Blocked', { modules: ids(M.eval, M.text), stories: ids(S.hindi) });
    const tcNames = tc('TC-29', 'Live feature names match the model\'s feature_columns.json', 'Integration', TS.consist, 'Every one of the 58 model columns is produced by the live extractors', 'All 58 model columns produced live (after BUG-01 fix, Dec 2026; before: 9 missing and filled with 0.0)', 'Pass', { steps: 'Compare data/models/feature_columns.json with keys returned by ml/extractors/*.py', modules: ids(M.fusion, M.audio), stories: ids(S.screen) });
    grp('N', 'Test Cases').children = TC;
    grp('N', 'Defects').children = [
      rec('defect', 'Model features missing from live extractor output', { defectId: 'BUG-01', severity: 'Major', steps: '1. Load data/models/feature_columns.json (58 names)\n2. Run ml.pipeline.process_session on a video\n3. Compare keys → 9 model columns absent (live extractor uses audio_f0_*, audio_pause_to_speech_ratio, audio_speech_rate_wpm)', fix: 'Options: rename live keys to match training (or map names in fusion.py); compute the 4 eGeMAPS spectral/pause-max features live; log a warning when a model column is missing instead of silently using 0.0. Re-check screening outputs after the fix.\nFIXED (Dec 2026): live audio now computes all 58 model features with the same eGeMAPS definitions as aggregate_daic.py.', testcases: ids(tcNames), modules: ids(M.fusion, M.audio) }, 'Completed', 'High'),
      rec('defect', 'Processing time far above the 30 s target', { defectId: 'BUG-02', severity: 'Major', steps: 'Run scripts/profile_pipeline.py 30 → 85.5 s for a 30 s clip', fix: 'Increase face.frame_skip; use MediaPipe blendshapes instead of Py-Feat AUs (PLAN risk R2); run extractors in parallel processes; cache models.', testcases: ids(TC.find((t) => t.props.tcId === 'TC-22')), modules: ids(M.face) }, 'In Progress', 'Medium'),
      rec('defect', 'Documentation inconsistencies', { defectId: 'BUG-03', severity: 'Minor', steps: 'PLAN.md summary says DAIC-WOZ has 189 interviews / 142 participants, but 275 participants were used. README "Features" lists session history, PDF export and real-time recognition, which PLAN.md marks out of scope. README model input says 58 features; CLAUDE.md says ~90.', fix: 'Align README/PLAN summary with what was built before the ESE.' }, 'Not Started', 'Low'),
    ];
    topic('N', 'Debugging', '• Py-Feat 2.x import failed on Windows (torchcodec DLL, WinError 127) → replaced by MediaPipe blendshapes mapped to Action Units\n• MediaPipe mp.solutions deprecated in 0.10 → migrated to the Tasks API FaceLandmarker (model auto-downloads, gitignored)\n• Whisper on CPU warned about fp16 → fp16=False\n• Backend logs step-by-step progress and collects warnings per session for diagnosis\n• Batch errors written to data/extraction_errors.log\n• Feature-name audit found BUG-01 (model vs live names) → fixed; all 58 model features produced live');
    topic('N', 'Validation Results', 'DAIC-WOZ test set (n = 56 participants, official split):\n• Random Forest — accuracy 0.589 (95% CI 0.464–0.714), F1 0.258 (0.065–0.462), AUC 0.529; 5-fold CV F1 0.140 ± 0.211\n• Gradient Boosting — accuracy 0.554 (0.429–0.679), F1 0.074 (0.000–0.222), AUC 0.566\nTop features: pause count, mean utterance length, MFCCs 1–4, AU15 variability, blink rate.\nBelow targets (80% / AUC 0.75) and below literature (wav2vec 2.0 ~79% F1; per-segment 89.4%) — literature uses deep models and per-segment evaluation; ours is participant-level with hand-crafted features on 275 samples.\nEmotion: FER published ~65% on FER-2013; MELD validation pending. Performance: 85.5 s / 30 s clip, peak 1.3 GB. Unit + integration tests: 16/16 pass.', 'In Progress');

    /* ================= O. CHALLENGES ================= */
    const ch = (id, title, p, status, prio) => rec('challenge', title, Object.assign({ challengeId: id }, p), status, prio || 'High');
    grp('O', 'Challenges').children = [
      ch('CH-01', 'Clinical dataset access (DAIC-WOZ)', { problem: 'The screening model needs clinically labelled data that is access-controlled.', rootCause: 'DAIC-WOZ requires an application and agreement with USC ICT.', impact: 'Training could not start until access was granted (PLAN risk R1).', proposed: 'Apply in week 1; build extractors and the app in parallel; use synthetic labels to test the training code.', implemented: 'Applied early; scripts/download_daic.py downloads only needed CSVs and deletes archives.', outcome: '275 participants obtained and aggregated (163/56/56 splits).', modules: ids(M.daic) }, 'Completed'),
      ch('CH-02', 'Face extraction too slow on CPU', { problem: 'Py-Feat Action Unit detection dominated runtime.', rootCause: 'Deep AU models run per frame on CPU.', impact: '53.5 s for a 30 s clip; ~14 min for a 5-min session vs a 30 s target.', proposed: 'Sample frames; fall back to MediaPipe blendshapes; parallelise modalities.', implemented: 'Every 3rd frame; Py-Feat replaced by MediaPipe blendshapes (single pass).', outcome: 'Face step now about 1 s per 30 s clip; full-session timing to be re-measured.', modules: ids(M.face) }, 'In Progress'),
      ch('CH-03', 'Py-Feat failed to load on Windows (WinError 127)', { problem: 'Py-Feat 2.x imports torchcodec, which needs torch ≥ 2.5 and shared FFmpeg DLLs; the import failed and the whole face extractor returned no features.', rootCause: 'Library dependency chain incompatible with the installed torch 2.2.2 / FFmpeg 9 essentials build.', impact: 'No face features in live sessions.', proposed: 'Repair the dependency chain, or use MediaPipe blendshapes (PLAN risk R2 fallback).', implemented: 'MediaPipe FaceLandmarker blendshapes mapped to FACS AUs on the OpenFace 0–5 scale; Py-Feat removed.', outcome: 'Face extractor works on Windows and is faster; AUs are approximations of OpenFace intensities.', modules: ids(M.face) }, 'Completed', 'Medium'),
      ch('CH-04', 'MediaPipe API deprecation', { problem: 'mp.solutions.face_mesh is deprecated in MediaPipe 0.10.', rootCause: 'Google moved to the Tasks API.', impact: 'Landmark code broke on the pinned version.', proposed: 'Migrate to FaceLandmarker (Tasks API).', implemented: 'FaceLandmarker with auto-downloaded face_landmarker.task (gitignored).', outcome: 'Head pose, blinks and gaze working.', modules: ids(M.face) }, 'Completed', 'Medium'),
      ch('CH-05', 'Class imbalance in DAIC-WOZ', { problem: 'Only ~24% of participants are labelled depressed (PHQ-8 ≥ 10).', rootCause: 'Natural prevalence in the corpus.', impact: 'Classifier tends to predict the majority class (low F1).', proposed: 'Oversampling and class weights.', implemented: 'SMOTE (k = 3) inside an imblearn pipeline + balanced_subsample class weights.', outcome: 'Training is leakage-safe, but F1 remains low (0.258).', modules: ids(M.train) }, 'Completed'),
      ch('CH-06', 'Modest screening performance', { problem: 'Test AUC 0.529 and accuracy 0.589, below targets.', rootCause: 'Small dataset (275), hand-crafted session-level features, CPU-only constraint, participant-level evaluation (no per-segment inflation).', impact: 'The screening indicator is weak evidence; must be framed carefully.', proposed: 'Report honestly with CIs; compare with literature; feature selection; fix BUG-01; try per-modality models + late fusion.', implemented: 'Honest reporting with 95% CIs, literature comparison and limitations in README.', outcome: 'Transparent results suitable for an academic project; improvement work open.', modules: ids(M.train, M.fusion) }, 'In Progress'),
      ch('CH-07', 'MELD validation data too large', { problem: 'MELD video clips are ~10.9 GB.', rootCause: 'Large download on student internet; transfers did not complete reliably.', impact: 'Emotion model accuracy on MELD not yet measured.', proposed: 'Evaluate on a 500-clip subset.', implemented: 'ml/evaluate_meld.py ready (--download --max-samples 500); test labels (2,610 utterances) obtained.', outcome: 'Pending; FER published ~65% on FER-2013 reported with caveats.', modules: ids(M.eval) }, 'In Progress', 'Medium'),
      ch('CH-08', 'Indian-speaker validation data unavailable', { problem: 'HindiSER is available on request only.', rootCause: 'Dataset access not yet granted.', impact: 'Transfer to Indian speakers is unquantified.', proposed: 'Request access; meanwhile rely on language-independent audio/face features and MuRIL routing for text.', implemented: 'Language routing implemented; validation not started.', outcome: 'Documented as a limitation.', modules: ids(M.text, M.eval) }, 'Not Started', 'Medium'),
      ch('CH-09', 'Memory limits of an 8 GB laptop', { problem: 'Several large models (Whisper, RoBERTa/MuRIL, FER/TensorFlow) could exhaust RAM.', rootCause: 'Loading all models at once.', impact: 'Out-of-memory crashes (PLAN risk R5).', proposed: 'Lazy loading, sequential extractors, cache in memory only when needed.', implemented: 'Lazy-loaded and cached models; extractors run sequentially.', outcome: 'Peak 1,372 MB measured.', modules: ids(M.pipeline, M.text) }, 'Completed', 'Medium'),
      ch('CH-10', 'Repeated Whisper transcription cost', { problem: 'Transcribing the same file repeatedly wastes ~30 s each time.', rootCause: 'Whisper is the slowest text step on CPU.', impact: 'Slow development and batch runs.', proposed: 'Cache transcripts on disk.', implemented: 'data/transcripts/{filename}.json cache (gitignored).', outcome: 'Re-runs skip transcription.', modules: ids(M.text) }, 'Completed', 'Low'),
      ch('CH-11', 'Training/inference feature-name mismatch', { problem: '9 of the 58 model features were never produced by the live extractors and are silently set to 0.0.', rootCause: 'Training features were aggregated from DAIC-WOZ pre-extracted files with different names (e.g. audio_pitch_mean vs live audio_f0_mean) and extra eGeMAPS descriptors.', impact: 'Live screening scores may differ from the evaluated model behaviour.', proposed: 'Single feature-name registry shared by train.py and extractors; warn on missing columns; regression test (TC-29).', implemented: 'Live audio extractor rewritten on eGeMAPS frame-level features with the training definitions; speech rate added after text extraction.', outcome: 'Fixed: all 58 model features produced live (TC-29 passes).', modules: ids(M.fusion, M.audio, M.train) }, 'Completed'),
      ch('CH-12', 'Domain shift between DAIC-WOZ features and live features', { problem: 'The model is trained on features derived from DAIC-WOZ\'s own OpenFace/openSMILE outputs, but live sessions use MediaPipe blendshapes (face) and partly librosa (MFCC 5–13).', rootCause: 'Different extraction tools and recording conditions (interview setup vs webcam).', impact: 'Feature scales may differ, reducing reliability of the live indicator.', proposed: 'Run our own extractors on DAIC-WOZ audio/video where licences allow, or standardise per-feature; validate on held-out live recordings.', implemented: '—', outcome: 'Documented as a limitation.', modules: ids(M.train, M.daic) }, 'Not Started', 'Medium'),
      ch('CH-13', 'Ethical communication of results', { problem: 'Mental-health outputs can alarm or mislead users.', rootCause: 'Risk of diagnostic interpretation.', impact: 'Harm to participants; ethical and legal issues (DPDP Act 2023, Mental Healthcare Act 2017).', proposed: 'Screening-only wording, referral disclaimer, no stored raw video, consent.', implemented: 'Indicator labels, disclaimers on results, raw video deletion, variable names like risk_level / screening_probability.', outcome: 'Hard rule enforced across code and UI.', modules: ids(M.ui_results, M.fusion) }, 'Completed'),
    ];

    // open the most useful branches
    root.children.forEach((s) => (s.collapsed = true));
    return root;
  };

  /* Fill generated diagrams (ER, DFD) once the tree is in the store. */
  PP.finishSeed = function () {
    const S = PP.store, D = PP.diagrams;
    S.all('diagram').forEach((d) => {
      if (d.props.source) return;
      if (d.props.generated === 'er') d.props.source = D.generateER();
      else if (d.props.generated === 'dfd0') d.props.source = D.generateDFD(0);
      else if (d.props.generated === 'dfd1') d.props.source = D.generateDFD(1);
    });
  };
})();
