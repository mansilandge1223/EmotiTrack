"""Late fusion and screening inference.

Loads the trained classifier and produces a screening score from
extracted features. Also provides weighted fusion of modality-level
confidence signals.
"""

import json
import logging
from pathlib import Path

import joblib
import numpy as np

from ml.config import get as cfg

logger = logging.getLogger(__name__)

_model = None
_feature_cols = None


def _load_model() -> tuple:
    """Lazy-load the trained screening model and feature list."""
    global _model, _feature_cols
    if _model is not None:
        return _model, _feature_cols

    model_dir = Path(cfg("paths", "data_models"))
    model_path = model_dir / "random_forest_screening.joblib"
    cols_path = model_dir / "feature_columns.json"

    if not model_path.exists():
        logger.error("Screening model not found: %s", model_path)
        return None, None

    _model = joblib.load(model_path)
    logger.info("Loaded screening model from %s", model_path)

    if cols_path.exists():
        with open(cols_path) as f:
            _feature_cols = json.load(f)
    else:
        from ml.train import FEATURE_COLS
        _feature_cols = FEATURE_COLS

    return _model, _feature_cols


def predict_screening(features: dict[str, float]) -> dict | None:
    """Run the screening model on a feature dict.

    Args:
        features: Flat dict of extracted features (from pipeline).

    Returns:
        Dict with screening_probability, risk_level, feature_contributions,
        or None if model not available.
    """
    model, cols = _load_model()
    if model is None:
        return None

    vec = np.array([[features.get(c, 0.0) for c in cols]])
    prob = float(model.predict_proba(vec)[0][1])

    if prob >= 0.7:
        risk_level = "elevated"
    elif prob >= 0.4:
        risk_level = "moderate"
    else:
        risk_level = "low"

    clf = model[-1]
    top_features = []
    if hasattr(clf, "feature_importances_"):
        importances = clf.feature_importances_
        top_idx = np.argsort(importances)[::-1][:8]
        for idx in top_idx:
            if idx < len(cols):
                top_features.append({
                    "name": cols[idx],
                    "importance": round(float(importances[idx]), 4),
                    "value": round(float(features.get(cols[idx], 0.0)), 4),
                })

    return {
        "screening_probability": round(prob, 4),
        "risk_level": risk_level,
        "top_features": top_features,
    }


def fuse_modality_scores(
    face_score: float | None,
    audio_score: float | None,
    text_score: float | None,
    weights: tuple[float, float, float] = (0.4, 0.35, 0.25),
) -> float:
    """Weighted late fusion of per-modality confidence signals.

    Handles missing modalities by redistributing their weight.
    """
    scores = []
    active_weights = []

    for score, w in zip([face_score, audio_score, text_score], weights):
        if score is not None:
            scores.append(score)
            active_weights.append(w)

    if not scores:
        return 0.0

    total_w = sum(active_weights)
    return sum(s * w / total_w for s, w in zip(scores, active_weights))
