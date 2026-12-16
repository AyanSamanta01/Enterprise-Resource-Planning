from datetime import datetime, timezone
import json
import os
from pathlib import Path
from typing import Dict, Tuple
import joblib
import numpy as np
from sklearn.base import clone
from sklearn.ensemble import (
    GradientBoostingRegressor,
    HistGradientBoostingRegressor,
    RandomForestRegressor,
    VotingRegressor,
)
from sklearn.linear_model import Ridge
from sklearn.model_selection import TimeSeriesSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .features import FEATURE_COLUMNS, build_feature_frame, prepare_daily_series
from .schemas import ModelMetrics, TrainProductInput, TrainProductResult

ARTIFACTS_DIR = Path(os.getenv("ML_ARTIFACTS_DIR", "./artifacts"))
MIN_SAMPLES_FOR_ML = 35
MODEL_VERSION = "2.0.0"


def _compute_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_prev: np.ndarray,
    sample_count: int,
    baseline_mape: float,
) -> ModelMetrics:
    errors = y_true - y_pred
    mae = float(np.mean(np.abs(errors)))
    rmse = float(np.sqrt(np.mean(errors ** 2)))
    safe_true = np.where(np.abs(y_true) > 1e-6, y_true, 1.0)
    mape = float(np.mean(np.abs(errors / safe_true)) * 100.0)

    actual_dir = np.sign(y_true - y_prev)
    pred_dir = np.sign(y_pred - y_prev)
    dir_acc = float(np.mean(actual_dir == pred_dir) * 100.0)

    return ModelMetrics(
        mae=round(mae, 2),
        rmse=round(rmse, 2),
        mape=round(mape, 2),
        directional_accuracy=round(dir_acc, 2),
        baseline_mape=round(baseline_mape, 2),
        sample_count=sample_count,
    )


def _candidate_models() -> Dict[str, object]:
    candidates: Dict[str, object] = {
        "HistGradientBoostingRegressor": HistGradientBoostingRegressor(
            max_iter=180,
            learning_rate=0.05,
            max_depth=5,
            min_samples_leaf=5,
            random_state=42,
        ),
        "GradientBoostingRegressor": GradientBoostingRegressor(
            n_estimators=160,
            learning_rate=0.05,
            max_depth=3,
            random_state=42,
        ),
        "RandomForestRegressor": RandomForestRegressor(
            n_estimators=150,
            max_depth=8,
            min_samples_leaf=3,
            random_state=42,
            n_jobs=-1,
        ),
        "RidgeDriftRegressor": make_pipeline(StandardScaler(), Ridge(alpha=5.0)),
    }

    try:
        from lightgbm import LGBMRegressor  # type: ignore

        candidates["LightGBMRegressor"] = LGBMRegressor(
            n_estimators=180,
            learning_rate=0.05,
            num_leaves=15,
            random_state=42,
            verbose=-1,
        )
    except ImportError:
        pass

    return candidates


def _artifact_paths(product_id: str) -> Tuple[Path, Path]:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    safe_id = "".join(c for c in product_id if c.isalnum() or c in "-_")
    return (
        ARTIFACTS_DIR / f"{safe_id}.joblib",
        ARTIFACTS_DIR / f"{safe_id}.meta.json",
    )


def train_product_model(item: TrainProductInput) -> TrainProductResult:
    daily_df = prepare_daily_series(item.series)
    sample_count = len(daily_df)

    if sample_count < MIN_SAMPLES_FOR_ML:
        prices = daily_df["price"].to_numpy(dtype=float)
        if len(prices) >= 2:
            diffs = np.abs(np.diff(prices))
            mae = float(np.mean(diffs))
            rmse = float(np.sqrt(np.mean(diffs ** 2)))
            mape = float(np.mean(diffs / np.maximum(prices[:-1], 1.0)) * 100.0)
        else:
            mae, rmse, mape = 0.0, 0.0, 2.5

        return TrainProductResult(
            product_id=item.product_id,
            status="FALLBACK",
            model_name="RollingTrendFallback",
            model_version="fallback-v1",
            metrics=ModelMetrics(
                mae=round(mae, 2),
                rmse=round(rmse, 2),
                mape=round(mape, 2),
                directional_accuracy=50.0,
                baseline_mape=round(mape, 2),
                sample_count=sample_count,
            ),
            message=f"Only {sample_count} daily samples (< {MIN_SAMPLES_FOR_ML}); statistical fallback active.",
        )

    feat_df = build_feature_frame(daily_df, item.inventory_context)
    X = feat_df[FEATURE_COLUMNS].to_numpy(dtype=float)
    y_delta = feat_df["target_delta"].to_numpy(dtype=float)
    y_price = feat_df["price"].to_numpy(dtype=float)
    y_prev = feat_df["lag_1"].to_numpy(dtype=float)

    n_splits = min(4, max(2, len(feat_df) // 20))
    tscv = TimeSeriesSplit(n_splits=n_splits)

    # Naive baseline (predicting lag_1) across the same validation folds
    baseline_true, baseline_pred = [], []
    for _, val_idx in tscv.split(X):
        baseline_true.append(y_price[val_idx])
        baseline_pred.append(y_prev[val_idx])

    b_true = np.concatenate(baseline_true)
    b_pred = np.concatenate(baseline_pred)
    baseline_mape = float(np.mean(np.abs((b_true - b_pred) / np.maximum(b_true, 1.0))) * 100.0)

    best_name = ""
    best_estimator = None
    best_metrics = None
    best_residuals = None
    best_rmse = float("inf")
    evaluated = []

    for name, template in _candidate_models().items():
        oof_true, oof_pred, oof_prev = [], [], []

        for train_idx, val_idx in tscv.split(X):
            est = clone(template)
            est.fit(X[train_idx], y_delta[train_idx])
            pred_delta = est.predict(X[val_idx])
            pred_price = np.maximum(1.0, y_prev[val_idx] + pred_delta)

            oof_true.append(y_price[val_idx])
            oof_pred.append(pred_price)
            oof_prev.append(y_prev[val_idx])

        y_t = np.concatenate(oof_true)
        y_p = np.concatenate(oof_pred)
        y_pr = np.concatenate(oof_prev)
        metrics = _compute_metrics(y_t, y_p, y_pr, sample_count, baseline_mape)
        evaluated.append((metrics.rmse, name, template, metrics, y_t - y_p, y_t, y_p, y_pr))

        if metrics.rmse < best_rmse:
            best_rmse = metrics.rmse
            best_name = name
            best_estimator = template
            best_metrics = metrics
            best_residuals = y_t - y_p

    # Evaluate a 60/40 VotingRegressor blend of the top 2 estimators on out-of-fold predictions
    evaluated.sort(key=lambda item: item[0])
    if len(evaluated) >= 2:
        _, name_1, tmpl_1, _, _, y_t1, y_p1, y_pr1 = evaluated[0]
        _, name_2, tmpl_2, _, _, _, y_p2, _ = evaluated[1]
        blend_pred = np.maximum(1.0, 0.6 * y_p1 + 0.4 * y_p2)
        blend_metrics = _compute_metrics(y_t1, blend_pred, y_pr1, sample_count, baseline_mape)
        if blend_metrics.rmse < best_rmse:
            best_rmse = blend_metrics.rmse
            best_name = f"Ensemble({name_1}+{name_2})"
            best_estimator = VotingRegressor(
                estimators=[("top1", clone(tmpl_1)), ("top2", clone(tmpl_2))],
                weights=[0.6, 0.4],
            )
            best_metrics = blend_metrics
            best_residuals = y_t1 - blend_pred

    assert best_estimator is not None and best_metrics is not None and best_residuals is not None

    # Refit winning estimator and asymmetric P10/P90 quantile regressors on all supervised rows
    final_model = clone(best_estimator)
    final_model.fit(X, y_delta)

    q10_model = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=0.10,
        max_iter=150,
        learning_rate=0.05,
        max_depth=4,
        min_samples_leaf=5,
        random_state=42,
    )
    q90_model = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=0.90,
        max_iter=150,
        learning_rate=0.05,
        max_depth=4,
        min_samples_leaf=5,
        random_state=42,
    )
    q10_model.fit(X, y_delta)
    q90_model.fit(X, y_delta)

    # Empirical residual quantiles for horizon-scaled prediction intervals
    q10 = float(np.quantile(best_residuals, 0.10))
    q90 = float(np.quantile(best_residuals, 0.90))
    # Ensure meaningful interval symmetry/width even on very smooth series
    min_half_band = float(np.mean(y_price) * 0.008)
    q10 = min(q10, -min_half_band)
    q90 = max(q90, min_half_band)

    model_path, meta_path = _artifact_paths(item.product_id)
    joblib.dump(
        {
            "point_model": final_model,
            "q10_model": q10_model,
            "q90_model": q90_model,
        },
        model_path,
    )

    metadata = {
        "product_id": item.product_id,
        "product_name": item.product_name,
        "model_name": best_name,
        "model_version": MODEL_VERSION,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "feature_columns": FEATURE_COLUMNS,
        "has_quantile_models": True,
        "residual_q10": round(q10, 4),
        "residual_q90": round(q90, 4),
        "metrics": best_metrics.model_dump(),
    }
    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    improvement = round(
        ((best_metrics.baseline_mape - best_metrics.mape) / max(best_metrics.baseline_mape or 1.0, 1e-6)) * 100.0,
        1,
    )
    return TrainProductResult(
        product_id=item.product_id,
        status="TRAINED",
        model_name=best_name,
        model_version=MODEL_VERSION,
        metrics=best_metrics,
        message=(
            f"Selected {best_name} via {n_splits}-fold TimeSeriesSplit "
            f"(MAPE {best_metrics.mape}% vs Naive {best_metrics.baseline_mape}%, {improvement:+.1f}% vs baseline)."
        ),
    )
