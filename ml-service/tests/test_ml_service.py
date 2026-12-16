import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import numpy as np
from fastapi import HTTPException

from app import main, trainer
from app.features import FEATURE_COLUMNS, build_feature_frame, prepare_daily_series
from app.predictor import generate_forecast
from app.schemas import (
    InventoryContextInput,
    PredictRequest,
    PricePointInput,
    TrainProductInput,
    TrainRequest,
)


def _synthetic_series(days: int = 90, base: float = 1000.0, slope: float = 2.0):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    points = []
    for i in range(days):
        dt = start + timedelta(days=i)
        seasonal = 8.0 * np.sin(2.0 * np.pi * i / 7.0)
        price = round(base + slope * i + seasonal, 2)
        points.append(PricePointInput(recorded_at=dt.isoformat(), price=price))
        if i % 3 == 0:
            points.append(PricePointInput(recorded_at=(dt + timedelta(hours=6)).isoformat(), price=round(price * 1.01, 2)))
    return points


class MlServiceUpgradeTests(unittest.TestCase):
    def test_causal_daily_resampling_and_31_feature_columns(self):
        series = _synthetic_series(75)
        daily_df = prepare_daily_series(series)
        self.assertEqual(len(daily_df), 75)
        self.assertIn("quote_count", daily_df.columns)
        self.assertIn("spread_pct", daily_df.columns)

        feat_df = build_feature_frame(
            daily_df,
            InventoryContextInput(available_qty=120, reorder_level=50, supplier_count=3),
        )
        self.assertGreater(len(feat_df), 30)
        for col in FEATURE_COLUMNS:
            self.assertIn(col, feat_df.columns)
            self.assertFalse(feat_df[col].isna().any(), f"NaN found in feature {col}")
        self.assertEqual(len(FEATURE_COLUMNS), 31)

    def test_fallback_when_series_below_min_samples(self):
        short_series = _synthetic_series(15)
        res = train_product_model_isolated(short_series, "prod-short")
        self.assertEqual(res.status, "FALLBACK")
        self.assertEqual(res.model_name, "RollingTrendFallback")

        pred = generate_forecast_isolated(short_series, "prod-short", horizon_days=7)
        self.assertEqual(len(pred.forecasts), 7)
        self.assertEqual(pred.model_name, "RollingTrendFallback")

    def test_v2_ensemble_quantile_training_and_monotonic_prediction_bounds(self):
        long_series = _synthetic_series(95, base=500.0, slope=3.5)
        with tempfile.TemporaryDirectory() as tmpdir:
            with patch.object(trainer, "ARTIFACTS_DIR", Path(tmpdir)):
                train_res = trainer.train_product_model(
                    TrainProductInput(
                        product_id="prod-v2",
                        product_name="Refined Copper",
                        series=long_series,
                        inventory_context=InventoryContextInput(available_qty=180, reorder_level=100, supplier_count=2),
                    )
                )
                self.assertEqual(train_res.status, "TRAINED")
                self.assertEqual(train_res.model_version, "2.0.0")
                self.assertTrue((Path(tmpdir) / "prod-v2.joblib").exists())
                self.assertTrue((Path(tmpdir) / "prod-v2.meta.json").exists())

                pred_res = generate_forecast(
                    PredictRequest(
                        product_id="prod-v2",
                        horizon_days=14,
                        series=long_series,
                        inventory_context=InventoryContextInput(available_qty=180, reorder_level=100, supplier_count=2),
                    )
                )
                self.assertEqual(pred_res.model_version, "2.0.0")
                self.assertEqual(len(pred_res.forecasts), 14)
                self.assertIn(pred_res.recommendation, ("BUY_NOW", "WAIT", "HOLD"))
                for pt in pred_res.forecasts:
                    self.assertLessEqual(pt.lower_bound, pt.predicted_price)
                    self.assertLessEqual(pt.predicted_price, pt.upper_bound)

    def test_internal_api_key_guard_and_endpoint_validation(self):
        with patch.object(main, "ML_SERVICE_API_KEY", "secret-ml-key"):
            with self.assertRaises(HTTPException) as ctx:
                main.verify_internal_api_key("wrong-key")
            self.assertEqual(ctx.exception.status_code, 401)
            main.verify_internal_api_key("secret-ml-key")

        with self.assertRaises(HTTPException) as ctx:
            main.train(TrainRequest(products=[]))
        self.assertEqual(ctx.exception.status_code, 400)


def train_product_model_isolated(series, pid):
    with tempfile.TemporaryDirectory() as tmpdir:
        with patch.object(trainer, "ARTIFACTS_DIR", Path(tmpdir)):
            return trainer.train_product_model(TrainProductInput(product_id=pid, series=series))


def generate_forecast_isolated(series, pid, horizon_days):
    with tempfile.TemporaryDirectory() as tmpdir:
        with patch.object(trainer, "ARTIFACTS_DIR", Path(tmpdir)):
            return generate_forecast(PredictRequest(product_id=pid, horizon_days=horizon_days, series=series))


if __name__ == "__main__":
    unittest.main()
