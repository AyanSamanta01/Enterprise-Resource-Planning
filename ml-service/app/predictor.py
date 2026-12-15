import json
from typing import Tuple
import joblib
import numpy as np
import pandas as pd

from .features import FEATURE_COLUMNS, build_feature_row_from_history, prepare_daily_series
from .schemas import (
    ForecastPoint,
    ModelMetrics,
    PredictRequest,
    PredictResponse,
    TrainProductInput,
)
from .trainer import MIN_SAMPLES_FOR_ML, _artifact_paths, train_product_model


def _compute_recommendation(
    current_price: float,
    predicted_mean: float,
    mape: float,
) -> Tuple[str, str]:
    pct_diff = ((predicted_mean - current_price) / max(current_price, 1e-6)) * 100.0
    threshold = max(3.0, mape * 0.5)

    if pct_diff >= threshold:
        return (
            "BUY_NOW",
            f"Forecast average is +{pct_diff:.2f}% above current price (exceeds +{threshold:.1f}% threshold). Procuring early helps avoid price rise.",
        )
    if pct_diff <= -threshold:
        return (
            "WAIT",
            f"Forecast average is {pct_diff:.2f}% below current price (exceeds -{threshold:.1f}% threshold). Deferring bulk purchase may reduce cost.",
        )
    return (
        "HOLD",
        f"Expected price movement ({pct_diff:+.2f}%) stays within ±{threshold:.1f}% noise/MAPE tolerance.",
    )


def _fallback_predict(req: PredictRequest, daily_df: pd.DataFrame) -> PredictResponse:
    prices = daily_df["price"].to_numpy(dtype=float)
    current_price = float(prices[-1])
    window = prices[-14:]
    slope = float((window[-1] - window[0]) / max(len(window) - 1, 1)) if len(window) > 1 else 0.0
    diffs = np.diff(window) if len(window) > 1 else np.array([current_price * 0.015])
    sigma = float(max(current_price * 0.012, np.std(diffs)))
    mape = float((sigma / max(current_price, 1.0)) * 100.0)

    last_date = pd.to_datetime(daily_df["date"].iloc[-1])
    forecasts = []
    for h in range(1, req.horizon_days + 1):
        target_date = last_date + pd.Timedelta(days=h)
        damping = 0.92 ** (h - 1)
        pred = max(1.0, current_price + slope * h * damping)
        band = 1.28 * sigma * np.sqrt(h)
        forecasts.append(
            ForecastPoint(
                target_date=target_date.strftime("%Y-%m-%d"),
                predicted_price=round(pred, 2),
                lower_bound=round(max(1.0, pred - band), 2),
                upper_bound=round(pred + band, 2),
            )
        )

    pred_mean = float(np.mean([f.predicted_price for f in forecasts]))
    pred_end = forecasts[-1].predicted_price
    rec, reason = _compute_recommendation(current_price, pred_mean, mape)

    return PredictResponse(
        product_id=req.product_id,
        horizon_days=req.horizon_days,
        model_name="RollingTrendFallback",
        model_version="fallback-v1",
        metrics=ModelMetrics(
            mae=round(sigma * 0.8, 2),
            rmse=round(sigma, 2),
            mape=round(mape, 2),
            directional_accuracy=50.0,
            baseline_mape=round(mape, 2),
            sample_count=len(daily_df),
        ),
        current_price=round(current_price, 2),
        predicted_end_price=round(pred_end, 2),
        predicted_mean_price=round(pred_mean, 2),
        recommendation=rec,  # type: ignore[arg-type]
        recommendation_reason=reason,
        forecasts=forecasts,
    )


def generate_forecast(req: PredictRequest) -> PredictResponse:
    daily_df = prepare_daily_series(req.series)
    if len(daily_df) < 2:
        raise ValueError("At least 2 historical price points are required to forecast.")

    if len(daily_df) < MIN_SAMPLES_FOR_ML:
        return _fallback_predict(req, daily_df)

    model_path, meta_path = _artifact_paths(req.product_id)
    if not model_path.exists() or not meta_path.exists():
        train_product_model(
            TrainProductInput(
                product_id=req.product_id,
                series=req.series,
                inventory_context=req.inventory_context,
            )
        )

    if not model_path.exists() or not meta_path.exists():
        return _fallback_predict(req, daily_df)

    model = joblib.load(model_path)
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    q10 = float(meta["residual_q10"])
    q90 = float(meta["residual_q90"])
    metrics = ModelMetrics(**meta["metrics"])

    history_prices = daily_df["price"].tolist()
    current_price = float(history_prices[-1])
    last_date = pd.to_datetime(daily_df["date"].iloc[-1])

    # Dampen multi-step predicted deltas slightly for longer horizons to avoid runaway drift
    forecasts = []
    for h in range(1, req.horizon_days + 1):
        target_date = last_date + pd.Timedelta(days=h)
        feat_dict = build_feature_row_from_history(
            target_date=target_date,
            history_prices=history_prices,
            inventory_context=req.inventory_context,
        )
        X_step = np.array([[feat_dict[col] for col in FEATURE_COLUMNS]], dtype=float)
        pred_delta = float(model.predict(X_step)[0])

        # Gentle horizon damping so recursive uncertainty remains bounded
        damping = 0.97 ** (h - 1)
        next_price = max(1.0, history_prices[-1] + pred_delta * damping)
        history_prices.append(next_price)

        scale = float(np.sqrt(h))
        lower = max(1.0, next_price + q10 * scale)
        upper = max(next_price, next_price + q90 * scale)

        forecasts.append(
            ForecastPoint(
                target_date=target_date.strftime("%Y-%m-%d"),
                predicted_price=round(next_price, 2),
                lower_bound=round(lower, 2),
                upper_bound=round(upper, 2),
            )
        )

    pred_mean = float(np.mean([f.predicted_price for f in forecasts]))
    pred_end = forecasts[-1].predicted_price
    rec, reason = _compute_recommendation(current_price, pred_mean, metrics.mape)

    return PredictResponse(
        product_id=req.product_id,
        horizon_days=req.horizon_days,
        model_name=meta["model_name"],
        model_version=meta["model_version"],
        metrics=metrics,
        current_price=round(current_price, 2),
        predicted_end_price=round(pred_end, 2),
        predicted_mean_price=round(pred_mean, 2),
        recommendation=rec,  # type: ignore[arg-type]
        recommendation_reason=reason,
        forecasts=forecasts,
    )
