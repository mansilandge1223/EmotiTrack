"""Evaluation metrics and plots for trained screening models.

Generates ROC curve, confusion matrix, and feature importance chart.
Outputs saved to data/models/plots/.
"""

import json
import logging
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    RocCurveDisplay,
    accuracy_score,
    classification_report,
    f1_score,
    roc_auc_score,
)

logger = logging.getLogger(__name__)


def evaluate(features_csv: str, model_dir: str, output_dir: str | None = None) -> dict:
    """Load saved models and produce evaluation plots + metrics.

    Args:
        features_csv: Path to aggregated features CSV with labels and split column.
        model_dir: Directory containing saved .joblib models and feature_columns.json.
        output_dir: Directory for plots. Defaults to model_dir/plots.

    Returns:
        Dict of evaluation metrics per model.
    """
    model_dir = Path(model_dir)
    output_dir = Path(output_dir) if output_dir else model_dir / "plots"
    output_dir.mkdir(parents=True, exist_ok=True)

    # Load feature columns
    cols_path = model_dir / "feature_columns.json"
    with open(cols_path) as f:
        feature_cols = json.load(f)

    # Load data
    df = pd.read_csv(features_csv)
    test_df = df[df["split"] == "test"]
    X_test = test_df[feature_cols].values
    y_test = test_df["Depression_label"].values

    results = {}

    for name in ["random_forest", "gradient_boosting"]:
        model_path = model_dir / f"{name}_screening.joblib"
        if not model_path.exists():
            logger.warning("Model not found: %s", model_path)
            continue

        model = joblib.load(model_path)
        y_pred = model.predict(X_test)
        y_prob = model.predict_proba(X_test)[:, 1]

        acc = accuracy_score(y_test, y_pred)
        f1 = f1_score(y_test, y_pred, zero_division=0)
        auc = roc_auc_score(y_test, y_prob) if len(np.unique(y_test)) > 1 else 0.0

        results[name] = {"accuracy": acc, "f1": f1, "auc": auc}

        # ROC curve
        fig, ax = plt.subplots(figsize=(6, 5))
        RocCurveDisplay.from_predictions(y_test, y_prob, ax=ax, name=name.replace("_", " ").title())
        ax.set_title(f"ROC Curve — {name.replace('_', ' ').title()}")
        ax.plot([0, 1], [0, 1], "k--", alpha=0.3)
        fig.tight_layout()
        fig.savefig(output_dir / f"{name}_roc.png", dpi=150)
        plt.close(fig)

        # Confusion matrix
        fig, ax = plt.subplots(figsize=(5, 4))
        ConfusionMatrixDisplay.from_predictions(
            y_test, y_pred,
            display_labels=["Not Depressed", "Depressed"],
            cmap="Blues", ax=ax,
        )
        ax.set_title(f"Confusion Matrix — {name.replace('_', ' ').title()}")
        fig.tight_layout()
        fig.savefig(output_dir / f"{name}_confusion.png", dpi=150)
        plt.close(fig)

        # Feature importance
        clf = model[-1]
        if hasattr(clf, "feature_importances_"):
            importances = clf.feature_importances_
            top_k = min(15, len(importances))
            top_idx = np.argsort(importances)[::-1][:top_k]

            fig, ax = plt.subplots(figsize=(8, 5))
            names = [feature_cols[i] for i in top_idx]
            values = [importances[i] for i in top_idx]
            y_pos = np.arange(len(names))
            ax.barh(y_pos, values, color="#6840c8", alpha=0.85)
            ax.set_yticks(y_pos)
            ax.set_yticklabels(names, fontsize=9)
            ax.invert_yaxis()
            ax.set_xlabel("Importance")
            ax.set_title(f"Top Features — {name.replace('_', ' ').title()}")
            fig.tight_layout()
            fig.savefig(output_dir / f"{name}_features.png", dpi=150)
            plt.close(fig)

        print(f"{name}: Acc={acc:.3f} F1={f1:.3f} AUC={auc:.3f}")

    print(f"\nPlots saved to {output_dir}")
    return results


if __name__ == "__main__":
    import argparse

    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

    parser = argparse.ArgumentParser(description="Evaluate screening models")
    parser.add_argument("--features", default="data/features/daic_features.csv")
    parser.add_argument("--model-dir", default="data/models")
    parser.add_argument("--output-dir", default=None)
    args = parser.parse_args()

    evaluate(args.features, args.model_dir, args.output_dir)
