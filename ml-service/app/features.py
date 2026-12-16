from typing import List, Optional
import numpy as np
import pandas as pd
from .schemas import InventoryContextInput, PricePointInput

FEATURE_COLUMNS = [
    "lag_1",
    "lag_3",
    "lag_7",
    "lag_14",
    "lag_30",
    "roll_mean_7",
    "roll_std_7",
    "roll_mean_14",
    "roll_mean_30",
    "roll_min_14",
    "roll_max_14",
    "ema_7",
    "ema_14",
    "volatility_14",
    "momentum_slope_7",
    "pct_change_1d",
    "pct_change_7d",
    "price_to_roll_mean_14",
    "quote_count",
    "spread_pct",
    "day_of_week",
    "day_of_month",
    "month",
    "is_weekend",
    "is_month_start",
    "is_month_end",
    "sin_day_of_year",
    "cos_day_of_year",
    "available_qty",
    "stock_to_reorder_ratio",
    "supplier_count",
]


def _ewma_last(values: np.ndarray, span: int) -> float:
    if len(values) == 0:
        return 0.0
    alpha = 2.0 / (span + 1.0)
    ema = float(values[0])
    for v in values[1:]:
        ema = alpha * float(v) + (1.0 - alpha) * ema
    return ema


def _linear_slope(values: np.ndarray) -> float:
    n = len(values)
    if n < 2:
        return 0.0
    x = np.arange(n, dtype=float)
    x_mean = float(np.mean(x))
    y_mean = float(np.mean(values))
    denom = float(np.sum((x - x_mean) ** 2))
    if denom <= 1e-12:
        return 0.0
    slope = float(np.sum((x - x_mean) * (values - y_mean)) / denom)
    return slope / max(abs(y_mean), 1.0)


def prepare_daily_series(series: List[PricePointInput]) -> pd.DataFrame:
    """
    Sorts raw price points chronologically, aggregates same-day quotes using daily
    median price, and reindexes calendar dates using causal forward-fill (no future leakage).
    """
    if not series:
        return pd.DataFrame(columns=["date", "price", "quote_count", "spread_pct"])

    raw = pd.DataFrame(
        [
            {
                "recorded_at": pd.to_datetime(pt.recorded_at, utc=True),
                "price": float(pt.price),
            }
            for pt in series
        ]
    )
    raw["date"] = raw["recorded_at"].dt.tz_convert(None).dt.normalize()
    raw = raw.sort_values("recorded_at")

    daily = (
        raw.groupby("date", as_index=False)
        .agg(
            price=("price", "median"),
            min_price=("price", "min"),
            max_price=("price", "max"),
            quote_count=("price", "count"),
        )
        .sort_values("date")
    )
    daily["spread_pct"] = np.where(
        daily["price"] > 0,
        (daily["max_price"] - daily["min_price"]) / daily["price"],
        0.0,
    )

    full_idx = pd.date_range(daily["date"].min(), daily["date"].max(), freq="D")
    daily = daily.set_index("date").reindex(full_idx)
    daily.index.name = "date"

    # Strictly causal forward fill so future values never leak into past dates
    daily["price"] = daily["price"].ffill(limit=7).ffill()
    daily["quote_count"] = daily["quote_count"].fillna(0)
    daily["spread_pct"] = daily["spread_pct"].fillna(0.0)

    return daily.reset_index()[["date", "price", "quote_count", "spread_pct"]]


def build_feature_row_from_history(
    target_date: pd.Timestamp,
    history_prices: List[float],
    inventory_context: Optional[InventoryContextInput] = None,
    quote_count: float = 1.0,
    spread_pct: float = 0.0,
) -> dict:
    """
    Constructs a single causal feature dictionary for `target_date` using only
    preceding prices (`history_prices[-1]` is lag_1).
    """
    arr = np.asarray(history_prices, dtype=float)
    n = len(arr)

    def get_lag(k: int) -> float:
        idx = n - k
        return float(arr[idx]) if idx >= 0 else float(arr[0])

    lag_1 = get_lag(1)
    lag_2 = get_lag(2)
    lag_3 = get_lag(3)
    lag_7 = get_lag(7)
    lag_8 = get_lag(8)
    lag_14 = get_lag(14)
    lag_30 = get_lag(30)

    w7 = arr[-7:] if n >= 7 else arr
    w14 = arr[-14:] if n >= 14 else arr
    w30 = arr[-30:] if n >= 30 else arr

    roll_mean_7 = float(np.mean(w7))
    roll_std_7 = float(np.std(w7, ddof=0)) if len(w7) > 1 else 0.0
    roll_mean_14 = float(np.mean(w14))
    roll_mean_30 = float(np.mean(w30))
    roll_min_14 = float(np.min(w14))
    roll_max_14 = float(np.max(w14))

    ema_7 = _ewma_last(arr[-21:], 7)
    ema_14 = _ewma_last(arr[-42:], 14)
    roll_std_14 = float(np.std(w14, ddof=0)) if len(w14) > 1 else 0.0
    volatility_14 = (roll_std_14 / roll_mean_14) if roll_mean_14 > 0 else 0.0
    momentum_slope_7 = _linear_slope(w7)

    pct_change_1d = ((lag_1 - lag_2) / lag_2) if lag_2 > 0 else 0.0
    pct_change_7d = ((lag_1 - lag_8) / lag_8) if lag_8 > 0 else 0.0
    price_to_roll_mean_14 = (lag_1 / roll_mean_14) if roll_mean_14 > 0 else 1.0

    day_of_week = int(target_date.dayofweek)
    day_of_month = int(target_date.day)
    month = int(target_date.month)
    is_weekend = 1 if day_of_week >= 5 else 0
    is_month_start = 1 if bool(target_date.is_month_start) else 0
    is_month_end = 1 if bool(target_date.is_month_end) else 0
    day_of_year = int(target_date.dayofyear)
    angle = 2.0 * np.pi * (day_of_year / 365.25)

    ctx = inventory_context or InventoryContextInput()
    reorder = max(ctx.reorder_level, 1.0)
    stock_ratio = ctx.available_qty / reorder

    return {
        "lag_1": lag_1,
        "lag_3": lag_3,
        "lag_7": lag_7,
        "lag_14": lag_14,
        "lag_30": lag_30,
        "roll_mean_7": roll_mean_7,
        "roll_std_7": roll_std_7,
        "roll_mean_14": roll_mean_14,
        "roll_mean_30": roll_mean_30,
        "roll_min_14": roll_min_14,
        "roll_max_14": roll_max_14,
        "ema_7": float(ema_7),
        "ema_14": float(ema_14),
        "volatility_14": float(volatility_14),
        "momentum_slope_7": float(momentum_slope_7),
        "pct_change_1d": float(pct_change_1d),
        "pct_change_7d": float(pct_change_7d),
        "price_to_roll_mean_14": float(price_to_roll_mean_14),
        "quote_count": float(quote_count),
        "spread_pct": float(spread_pct),
        "day_of_week": day_of_week,
        "day_of_month": day_of_month,
        "month": month,
        "is_weekend": is_weekend,
        "is_month_start": is_month_start,
        "is_month_end": is_month_end,
        "sin_day_of_year": float(np.sin(angle)),
        "cos_day_of_year": float(np.cos(angle)),
        "available_qty": float(ctx.available_qty),
        "stock_to_reorder_ratio": float(stock_ratio),
        "supplier_count": int(ctx.supplier_count),
    }


def build_feature_frame(
    daily_df: pd.DataFrame,
    inventory_context: Optional[InventoryContextInput] = None,
) -> pd.DataFrame:
    """
    Builds supervised lag/rolling/calendar/dispersion features strictly from past values (`shift(1)`).
    Target column `target_delta` is `price - lag_1` so tree models learn drift + seasonality
    without flattening multi-step trends.
    """
    df = daily_df.copy().sort_values("date").reset_index(drop=True)
    shifted = df["price"].shift(1)

    df["lag_1"] = shifted
    df["lag_3"] = df["price"].shift(3)
    df["lag_7"] = df["price"].shift(7)
    df["lag_14"] = df["price"].shift(14)
    df["lag_30"] = df["price"].shift(30)

    df["roll_mean_7"] = shifted.rolling(7, min_periods=1).mean()
    df["roll_std_7"] = shifted.rolling(7, min_periods=2).std(ddof=0).fillna(0.0)
    df["roll_mean_14"] = shifted.rolling(14, min_periods=1).mean()
    df["roll_mean_30"] = shifted.rolling(30, min_periods=1).mean()
    df["roll_min_14"] = shifted.rolling(14, min_periods=1).min()
    df["roll_max_14"] = shifted.rolling(14, min_periods=1).max()

    df["ema_7"] = shifted.ewm(span=7, adjust=False).mean()
    df["ema_14"] = shifted.ewm(span=14, adjust=False).mean()
    roll_std_14 = shifted.rolling(14, min_periods=2).std(ddof=0).fillna(0.0)
    df["volatility_14"] = np.where(
        df["roll_mean_14"] > 0, roll_std_14 / df["roll_mean_14"], 0.0
    )
    df["momentum_slope_7"] = (
        shifted.rolling(7, min_periods=2)
        .apply(lambda s: _linear_slope(s.to_numpy(dtype=float)), raw=False)
        .fillna(0.0)
    )

    df["pct_change_1d"] = shifted.pct_change(1).replace([np.inf, -np.inf], 0.0).fillna(0.0)
    df["pct_change_7d"] = shifted.pct_change(7).replace([np.inf, -np.inf], 0.0).fillna(0.0)
    df["price_to_roll_mean_14"] = np.where(
        df["roll_mean_14"] > 0, df["lag_1"] / df["roll_mean_14"], 1.0
    )

    df["quote_count"] = df["quote_count"].shift(1).fillna(1.0)
    df["spread_pct"] = df["spread_pct"].shift(1).fillna(0.0)

    dt = pd.to_datetime(df["date"])
    df["day_of_week"] = dt.dt.dayofweek
    df["day_of_month"] = dt.dt.day
    df["month"] = dt.dt.month
    df["is_weekend"] = (dt.dt.dayofweek >= 5).astype(int)
    df["is_month_start"] = dt.dt.is_month_start.astype(int)
    df["is_month_end"] = dt.dt.is_month_end.astype(int)
    angle = 2.0 * np.pi * (dt.dt.dayofyear / 365.25)
    df["sin_day_of_year"] = np.sin(angle)
    df["cos_day_of_year"] = np.cos(angle)

    ctx = inventory_context or InventoryContextInput()
    reorder = max(ctx.reorder_level, 1.0)
    df["available_qty"] = float(ctx.available_qty)
    df["stock_to_reorder_ratio"] = float(ctx.available_qty / reorder)
    df["supplier_count"] = int(ctx.supplier_count)

    df["target_delta"] = df["price"] - df["lag_1"]

    # Drop warm-up rows where lag_30 is unavailable when series is long enough
    min_warmup = 30 if len(df) >= 60 else min(14, max(2, len(df) // 4))
    df = df.iloc[min_warmup:].copy()
    for col in ["lag_1", "lag_3", "lag_7", "lag_14", "lag_30"]:
        df[col] = df[col].fillna(df["lag_1"])

    return df.dropna(subset=FEATURE_COLUMNS + ["target_delta"]).reset_index(drop=True)
