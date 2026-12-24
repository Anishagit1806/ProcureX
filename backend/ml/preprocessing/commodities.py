"""World Bank Pink Sheet Monthly Prices preprocessing for LSTM & XGBoost.

Guarantees:
- Strictly chronological ordering and splitting (70% train / 15% val / 15% test).
- No future data leakage: rolling stats & lags use ONLY past observations (shift >= 1).
- Scalers are fit ONLY on the training split and saved via joblib.
- Steel uses Iron ore, cfr spot (explicitly documented upstream proxy).
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.preprocessing import MinMaxScaler

from ml.config import (
    COMMODITY_COLUMN_MAP,
    COMMODITY_XLSX,
    LSTM_LOOKBACK,
    PROCESSED_DIR,
    TS_TEST_RATIO,
    TS_TRAIN_RATIO,
)


def _period_to_timestamp(period: str) -> pd.Timestamp:
    """Convert World Bank 'YYYYMmm' string to first-of-month Timestamp."""
    year_str, month_str = str(period).strip().split("M")
    return pd.Timestamp(year=int(year_str), month=int(month_str), day=1)


def load_world_bank_monthly(xlsx_path: Path = COMMODITY_XLSX) -> pd.DataFrame:
    """Load and parse the 'Monthly Prices' sheet cleanly."""
    if not xlsx_path.exists():
        raise FileNotFoundError(f"World Bank monthly Excel file not found: {xlsx_path}")

    raw = pd.read_excel(xlsx_path, sheet_name="Monthly Prices", header=None)
    headers = raw.iloc[4].tolist()
    units = raw.iloc[5].tolist()
    data = raw.iloc[6:].copy()
    data.columns = [str(h).strip() if pd.notna(h) else f"col_{i}" for i, h in enumerate(headers)]

    period_col = data.columns[0]
    data = data[data[period_col].astype(str).str.match(r"^\d{4}M\d{2}$", na=False)].copy()
    data["period"] = data[period_col].astype(str).str.strip()
    data["date"] = data["period"].apply(_period_to_timestamp)
    data = data.sort_values("date").drop_duplicates(subset=["period"]).reset_index(drop=True)

    # Save unit mapping for audit transparency
    data.attrs["units"] = {
        str(h).strip(): str(u).strip()
        for h, u in zip(headers, units)
        if pd.notna(h) and pd.notna(u)
    }
    return data


def engineer_xgb_features(df: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    """Create strictly leak-free time-series features for next-month price prediction.

    Every feature at row t uses ONLY information available at or before t-1.
    """
    out = df[["period", "date", "price"]].copy()

    # Lags (t-1 .. t-12)
    for lag in [1, 2, 3, 6, 12]:
        out[f"lag_{lag}"] = out["price"].shift(lag)

    # Rolling statistics strictly on shifted series (up to t-1)
    past_price = out["price"].shift(1)
    for win in [3, 6, 12]:
        out[f"roll_mean_{win}"] = past_price.rolling(window=win).mean()
        out[f"roll_std_{win}"] = past_price.rolling(window=win).std()

    # Momentum / percentage changes strictly on past prices
    out["pct_change_1m"] = past_price.pct_change(1)
    out["pct_change_3m"] = past_price.pct_change(3)
    out["pct_change_12m"] = past_price.pct_change(12)

    # Distance from rolling average (mean-reversion signal)
    out["ratio_to_ma6"] = out["lag_1"] / out["roll_mean_6"].replace(0, np.nan)
    out["ratio_to_ma12"] = out["lag_1"] / out["roll_mean_12"].replace(0, np.nan)

    # Calendar seasonality (known ahead of time — non-leaky)
    month_num = out["date"].dt.month
    out["month"] = month_num
    out["month_sin"] = np.sin(2 * np.pi * month_num / 12.0)
    out["month_cos"] = np.cos(2 * np.pi * month_num / 12.0)

    # One-step-ahead target at t is price[t]
    out["target"] = out["price"]

    feature_cols = [c for c in out.columns if c not in {"period", "date", "price", "target"}]
    out = out.dropna(subset=feature_cols + ["target"]).reset_index(drop=True)
    return out, feature_cols


def build_lstm_sequences(
    scaled_values: np.ndarray,
    lookback: int,
    start_idx: int,
    end_idx: int,
) -> tuple[np.ndarray, np.ndarray]:
    """Build (X, y) windows where target index t falls inside [start_idx, end_idx).

    Input window uses [t - lookback, ..., t - 1] to predict t (no future leakage).
    """
    X, y = [], []
    for t in range(max(lookback, start_idx), end_idx):
        X.append(scaled_values[t - lookback : t, 0])
        y.append(scaled_values[t, 0])
    X_arr = np.array(X, dtype=np.float32).reshape(-1, lookback, 1)
    y_arr = np.array(y, dtype=np.float32)
    return X_arr, y_arr


def _check_contiguous_months(dates: pd.Series) -> int:
    """Count any missing calendar-month gaps in a sorted date series."""
    if len(dates) < 2:
        return 0
    diffs = (dates.dt.year * 12 + dates.dt.month).diff().dropna()
    return int((diffs > 1).sum())


def prepare_commodities(output_dir: Path | None = None) -> dict[str, Any]:
    """Run full preprocessing & validation for all configured commodities."""
    out_root = (output_dir or PROCESSED_DIR) / "commodities"
    out_root.mkdir(parents=True, exist_ok=True)

    df_raw = load_world_bank_monthly()
    rss3_valid_count = int(pd.to_numeric(df_raw["Rubber, RSS3"], errors="coerce").notna().sum())

    summary: dict[str, Any] = {
        "source_file": str(COMMODITY_XLSX.name),
        "prepared_at": datetime.now(timezone.utc).isoformat(),
        "lookback_months": LSTM_LOOKBACK,
        "split_strategy": "chronological_70_15_15 (no shuffling; scaler fit on train only)",
        "rubber_rss3_available_months": rss3_valid_count,
        "commodities": {},
    }

    for key, spec in COMMODITY_COLUMN_MAP.items():
        col = spec["sheet_col"]
        if col not in df_raw.columns:
            raise ValueError(f"Expected column '{col}' missing in World Bank Monthly Prices sheet.")

        series_df = df_raw[["period", "date", col]].copy()
        series_df["price"] = pd.to_numeric(series_df[col], errors="coerce")
        series_df = series_df.dropna(subset=["price"]).sort_values("date").reset_index(drop=True)

        n_total = len(series_df)
        month_gaps = _check_contiguous_months(series_df["date"])
        duplicate_periods = int(series_df["period"].duplicated().sum())

        # Chronological split indices on the raw contiguous series
        train_end = int(n_total * TS_TRAIN_RATIO)
        val_end = int(n_total * (TS_TRAIN_RATIO + (1.0 - TS_TRAIN_RATIO - TS_TEST_RATIO)))

        # Fit MinMaxScaler STRICTLY on train split
        scaler = MinMaxScaler(feature_range=(0.0, 1.0))
        train_prices = series_df["price"].iloc[:train_end].to_numpy(dtype=np.float64).reshape(-1, 1)
        scaler.fit(train_prices)
        all_scaled = scaler.transform(
            series_df["price"].to_numpy(dtype=np.float64).reshape(-1, 1)
        )

        # Build LSTM sequences for train, val, and test target windows
        X_train, y_train = build_lstm_sequences(all_scaled, LSTM_LOOKBACK, LSTM_LOOKBACK, train_end)
        X_val, y_val = build_lstm_sequences(all_scaled, LSTM_LOOKBACK, train_end, val_end)
        X_test, y_test = build_lstm_sequences(all_scaled, LSTM_LOOKBACK, val_end, n_total)

        val_dates = series_df["period"].iloc[train_end:val_end].tolist()
        test_dates = series_df["period"].iloc[val_end:n_total].tolist()

        # Engineer leak-free XGBoost tabular features
        xgb_df, feature_cols = engineer_xgb_features(series_df)
        # Align XGBoost split boundaries by exact DATE (identical test set as LSTM!)
        train_cutoff_date = series_df["date"].iloc[train_end - 1]
        val_cutoff_date = series_df["date"].iloc[val_end - 1]

        xgb_train = xgb_df[xgb_df["date"] <= train_cutoff_date].copy()
        xgb_val = xgb_df[(xgb_df["date"] > train_cutoff_date) & (xgb_df["date"] <= val_cutoff_date)].copy()
        xgb_test = xgb_df[xgb_df["date"] > val_cutoff_date].copy()

        # Persist per-commodity processed artifacts
        c_dir = out_root / key.lower()
        c_dir.mkdir(parents=True, exist_ok=True)

        series_df[["period", "date", "price"]].to_csv(c_dir / "clean_series.csv", index=False)
        joblib.dump(scaler, c_dir / "lstm_scaler.joblib")
        np.savez(
            c_dir / "lstm_sequences.npz",
            X_train=X_train,
            y_train=y_train,
            X_val=X_val,
            y_val=y_val,
            X_test=X_test,
            y_test=y_test,
            test_periods=np.array(test_dates),
            val_periods=np.array(val_dates),
        )
        xgb_train.to_csv(c_dir / "xgb_train.csv", index=False)
        xgb_val.to_csv(c_dir / "xgb_val.csv", index=False)
        xgb_test.to_csv(c_dir / "xgb_test.csv", index=False)

        c_meta = {
            "commodity": key,
            "source_column": col,
            "unit": spec["unit"],
            "proxy_note": spec["proxy_note"],
            "total_observations": n_total,
            "date_range": {
                "start": str(series_df["period"].iloc[0]),
                "end": str(series_df["period"].iloc[-1]),
            },
            "month_gaps": month_gaps,
            "duplicate_periods": duplicate_periods,
            "latest_price": float(series_df["price"].iloc[-1]),
            "min_price": float(series_df["price"].min()),
            "max_price": float(series_df["price"].max()),
            "train_period_range": [
                str(series_df["period"].iloc[0]),
                str(series_df["period"].iloc[train_end - 1]),
            ],
            "val_period_range": [
                str(series_df["period"].iloc[train_end]),
                str(series_df["period"].iloc[val_end - 1]),
            ],
            "test_period_range": [
                str(series_df["period"].iloc[val_end]),
                str(series_df["period"].iloc[-1]),
            ],
            "lstm_samples": {
                "train": int(len(X_train)),
                "val": int(len(X_val)),
                "test": int(len(X_test)),
            },
            "xgb_samples": {
                "train": int(len(xgb_train)),
                "val": int(len(xgb_val)),
                "test": int(len(xgb_test)),
            },
            "xgb_feature_columns": feature_cols,
            "scaler_train_min": float(scaler.data_min_[0]),
            "scaler_train_max": float(scaler.data_max_[0]),
            "sufficient_for_ml": n_total >= 200 and month_gaps == 0,
            "status": "READY",
        }
        (c_dir / "metadata.json").write_text(json.dumps(c_meta, indent=2), encoding="utf-8")
        summary["commodities"][key] = c_meta

    (out_root / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary
