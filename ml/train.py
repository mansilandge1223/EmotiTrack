"""Train screening classifier on DAIC-WOZ features.

Trains Random Forest and XGBoost classifiers on aggregated session-level
features to predict depression screening score (PHQ-8 binary classification).
Uses the official train/dev/test splits from DAIC-WOZ.
"""
import argparse
import json
import logging
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as ImbPipeline
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger(__name__)

FEATURE_COLS = [
    # Audio features
    "audio_pitch_mean", "audio_pitch_std", "audio_pitch_range",
    "audio_loudness_mean", "audio_loudness_std",
    "audio_pause_count", "audio_pause_ratio",
    "audio_pause_mean_duration", "audio_pause_max_duration",
    "audio_speech_rate", "audio_speech_duration",
    "audio_jitter", "audio_shimmer",
    "audio_spectral_flux_mean", "audio_alpha_ratio_mean", "audio_hammarberg_mean",
    "audio_mfcc_01_mean", "audio_mfcc_02_mean", "audio_mfcc_03_mean",
    "audio_mfcc_04_mean", "audio_mfcc_05_mean", "audio_mfcc_06_mean",
    "audio_mfcc_07_mean", "audio_mfcc_08_mean", "audio_mfcc_09_mean",
    "audio_mfcc_10_mean", "audio_mfcc_11_mean", "audio_mfcc_12_mean",
    "audio_mfcc_13_mean",
    "audio_mfcc_01_std", "audio_mfcc_02_std", "audio_mfcc_03_std",
    "audio_mfcc_04_std", "audio_mfcc_05_std", "audio_mfcc_06_std",
    "audio_mfcc_07_std", "audio_mfcc_08_std", "audio_mfcc_09_std",
    "audio_mfcc_10_std",
    # Face features
    "face_au04_mean", "face_au04_std",
    "face_au06_mean", "face_au06_std",
    "face_au12_mean", "face_au12_std",
    "face_au15_mean", "face_au15_std",
    "face_au_total_activity",
    "face_detection_rate", "face_quality_warning",
    "face_head_movement_velocity",
    "face_blink_rate_per_min",
    "face_gaze_direction_variance",
    # Text features
    "text_word_count",
    "text_first_person_pronoun_ratio",
    "text_mean_utterance_length",
    "text_lexical_diversity",
    "text_speaking_time_seconds",
]

LABEL_COL = "Depression_label"


def _load_data(features_path: Path) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Load and split data using official DAIC-WOZ splits."""
    df = pd.read_csv(features_path)

    available = [c for c in FEATURE_COLS if c in df.columns]
    missing = [c for c in FEATURE_COLS if c not in df.columns]
    if missing:
        logger.warning("Missing %d features: %s", len(missing), missing[:5])

    train = df[df["split"] == "train"].copy()
    dev = df[df["split"] == "dev"].copy()
    test = df[df["split"] == "test"].copy()

    logger.info("Train: %d (dep: %d), Dev: %d (dep: %d), Test: %d (dep: %d)",
                len(train), train[LABEL_COL].sum(),
                len(dev), dev[LABEL_COL].sum(),
                len(test), test[LABEL_COL].sum())

    return train, dev, test


def _build_pipeline(model_type: str = "rf") -> ImbPipeline:
    """Build pipeline with imputation, SMOTE, scaling, and classifier."""
    if model_type == "xgb":
        clf = GradientBoostingClassifier(
            n_estimators=300,
            max_depth=3,
            learning_rate=0.03,
            subsample=0.8,
            min_samples_leaf=5,
            random_state=42,
        )
    else:
        clf = RandomForestClassifier(
            n_estimators=500,
            max_depth=6,
            min_samples_leaf=3,
            class_weight="balanced_subsample",
            random_state=42,
        )

    return ImbPipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
        ("smote", SMOTE(random_state=42, k_neighbors=3)),
        ("clf", clf),
    ])


def _evaluate(y_true: np.ndarray, y_pred: np.ndarray, y_prob: np.ndarray | None,
              label: str) -> dict:
    """Evaluate and print metrics."""
    acc = accuracy_score(y_true, y_pred)
    f1 = f1_score(y_true, y_pred, zero_division=0)

    metrics = {"accuracy": float(acc), "f1": float(f1)}

    if y_prob is not None and len(np.unique(y_true)) > 1:
        auc = roc_auc_score(y_true, y_prob)
        metrics["auc"] = float(auc)
    else:
        auc = None

    print(f"\n--- {label} ---")
    print(f"  Accuracy: {acc:.3f}")
    print(f"  F1:       {f1:.3f}")
    if auc is not None:
        print(f"  AUC:      {auc:.3f}")
    print(f"\n{classification_report(y_true, y_pred, target_names=['Not Depressed', 'Depressed'], zero_division=0)}")
    print(f"Confusion Matrix:\n{confusion_matrix(y_true, y_pred)}")

    return metrics


def _bootstrap_ci(y_true: np.ndarray, y_pred: np.ndarray, metric_fn,
                   n_bootstrap: int = 1000, ci: float = 0.95) -> tuple[float, float]:
    """Compute confidence interval via bootstrap."""
    rng = np.random.RandomState(42)
    scores = []
    n = len(y_true)
    for _ in range(n_bootstrap):
        idx = rng.randint(0, n, n)
        try:
            scores.append(metric_fn(y_true[idx], y_pred[idx]))
        except (ValueError, ZeroDivisionError):
            continue
    if not scores:
        return 0.0, 0.0
    alpha = (1 - ci) / 2
    return float(np.percentile(scores, alpha * 100)), float(np.percentile(scores, (1 - alpha) * 100))


def train(features_path: Path, model_dir: Path) -> None:
    """Train and evaluate classifiers."""
    train_df, dev_df, test_df = _load_data(features_path)

    available = [c for c in FEATURE_COLS if c in train_df.columns]

    X_train = train_df[available].values
    y_train = train_df[LABEL_COL].values
    X_dev = dev_df[available].values
    y_dev = dev_df[LABEL_COL].values
    X_test = test_df[available].values
    y_test = test_df[LABEL_COL].values

    X_traindev = np.vstack([X_train, X_dev])
    y_traindev = np.concatenate([y_train, y_dev])

    results = {}

    for name, model_type in [("random_forest", "rf"), ("gradient_boosting", "xgb")]:
        print(f"\n{'=' * 50}")
        print(f"Training {name}...")
        print(f"{'=' * 50}")

        # Cross-validation on train set
        skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
        cv_scores = []
        for fold, (tr_idx, val_idx) in enumerate(skf.split(X_train, y_train)):
            pipe_fold = _build_pipeline(model_type)
            pipe_fold.fit(X_train[tr_idx], y_train[tr_idx])
            pred = pipe_fold.predict(X_train[val_idx])
            cv_scores.append(f1_score(y_train[val_idx], pred, zero_division=0))
        print(f"\n5-Fold CV F1: {np.mean(cv_scores):.3f} (+/- {np.std(cv_scores):.3f})")

        # Train on train, evaluate on dev
        pipe = _build_pipeline(model_type)
        pipe.fit(X_train, y_train)
        dev_pred = pipe.predict(X_dev)
        dev_prob = pipe.predict_proba(X_dev)[:, 1] if hasattr(pipe[-1], "predict_proba") else None
        dev_metrics = _evaluate(y_dev, dev_pred, dev_prob, f"{name} — Dev Set")

        # Train on train+dev, evaluate on test (final)
        pipe_final = _build_pipeline(model_type)
        pipe_final.fit(X_traindev, y_traindev)
        test_pred = pipe_final.predict(X_test)
        test_prob = pipe_final.predict_proba(X_test)[:, 1] if hasattr(pipe_final[-1], "predict_proba") else None
        test_metrics = _evaluate(y_test, test_pred, test_prob, f"{name} — Test Set")

        # Confidence intervals on test set
        acc_lo, acc_hi = _bootstrap_ci(y_test, test_pred, accuracy_score)
        f1_lo, f1_hi = _bootstrap_ci(y_test, test_pred, lambda t, p: f1_score(t, p, zero_division=0))
        print(f"\n95% CI — Accuracy: [{acc_lo:.3f}, {acc_hi:.3f}]")
        print(f"95% CI — F1:       [{f1_lo:.3f}, {f1_hi:.3f}]")

        # Feature importance
        clf = pipe_final[-1]
        if hasattr(clf, "feature_importances_"):
            importances = clf.feature_importances_
            top_k = min(15, len(importances))
            top_idx = np.argsort(importances)[::-1][:top_k]
            print(f"\nTop {top_k} features:")
            for i, idx in enumerate(top_idx):
                print(f"  {i + 1}. {available[idx]}: {importances[idx]:.4f}")

        # Save model
        model_dir.mkdir(parents=True, exist_ok=True)
        model_path = model_dir / f"{name}_screening.joblib"
        joblib.dump(pipe_final, model_path)
        print(f"\nModel saved: {model_path}")

        results[name] = {
            "cv_f1_mean": float(np.mean(cv_scores)),
            "cv_f1_std": float(np.std(cv_scores)),
            "dev": dev_metrics,
            "test": test_metrics,
            "test_ci_accuracy": [acc_lo, acc_hi],
            "test_ci_f1": [f1_lo, f1_hi],
        }

    # Save feature list used
    feature_list_path = model_dir / "feature_columns.json"
    with open(feature_list_path, "w") as f:
        json.dump(available, f, indent=2)

    results_path = model_dir / "training_results.json"
    with open(results_path, "w") as f:
        json.dump(results, f, indent=2)
    print(f"\nResults saved: {results_path}")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

    parser = argparse.ArgumentParser(description="Train screening classifier")
    parser.add_argument("--features", default="data/features/daic_features.csv")
    parser.add_argument("--model-dir", default="data/models")
    args = parser.parse_args()

    train(Path(args.features), Path(args.model_dir))
