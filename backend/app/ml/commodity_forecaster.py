"""Trained XGBoost commodity price forecasting service."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb

ROOT = Path(__file__).resolve().parents[3]
MODEL_DIR = ROOT / "backend" / "artifacts" / "models" / "commodities"
SERIES_PATH = ROOT / "dataset" / "commodity_prices" / "world_bank_monthly_prices.xlsx.xlsx"

COLUMN_MAP = {
    "Aluminum": "Aluminum",
    "Copper": "Copper",
    "Steel": "Iron ore, cfr spot",
    "Rubber": "Rubber, TSR20 **",
}
UNIT_MAP = {
    "Aluminum": "$/mt",
    "Copper": "$/mt",
    "Steel": "$/dmtu",
    "Rubber": "$/kg",
}


class CommodityForecaster:
    def __init__(self) -> None:
        metadata_path = MODEL_DIR / "metadata.json"
        if not metadata_path.exists():
            raise FileNotFoundError(f"Commodity model metadata missing: {metadata_path}")
        self.metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        self.models: dict[str, xgb.Booster] = {}
        for commodity, item in self.metadata["commodities"].items():
            model = xgb.Booster()
            model.load_model(str(MODEL_DIR / item["model_file"]))
            self.models[commodity] = model

        raw = pd.read_excel(SERIES_PATH, sheet_name="Monthly Prices", header=4)
        self.series: dict[str, list[float]] = {}
        self.last_period: dict[str, str] = {}
        for commodity, column in COLUMN_MAP.items():
            values = pd.to_numeric(raw.iloc[1:][column], errors="coerce").dropna()
            self.series[commodity] = values.astype(float).tolist()
            periods = raw.iloc[1:, 0].astype(str)
            valid = pd.to_numeric(raw.iloc[1:][column], errors="coerce").notna()
            self.last_period[commodity] = periods[valid].iloc[-1]

    @staticmethod
    def _features(history: list[float], month: int) -> pd.DataFrame:
        row: dict[str, float] = {}
        for lag in [1, 2, 3, 6, 12]:
            row[f"lag_{lag}"] = history[-lag]
        past = np.asarray(history, dtype=float)
        for window in [3, 6, 12]:
            chunk = past[-window:]
            row[f"roll_mean_{window}"] = float(np.mean(chunk))
            row[f"roll_std_{window}"] = float(np.std(chunk, ddof=1)) if window > 1 else 0.0
        row["month_sin"] = float(np.sin(2 * np.pi * month / 12.0))
        row["month_cos"] = float(np.cos(2 * np.pi * month / 12.0))
        return pd.DataFrame([row])

    def forecast(self, commodity: str, horizon: int = 3) -> dict:
        if commodity not in self.models:
            raise ValueError(f"Unsupported commodity: {commodity}")
        if horizon < 1 or horizon > 6:
            raise ValueError("Forecast horizon must be between 1 and 6 months.")

        history = list(self.series[commodity])
        model = self.models[commodity]
        metadata = self.metadata["commodities"][commodity]
        last_period = self.last_period[commodity]
        year, month = int(last_period[:4]), int(last_period[-2:])
        forecasts = []

        for step in range(1, horizon + 1):
            month += 1
            if month > 12:
                month = 1
                year += 1
            features = self._features(history, month)
            matrix = xgb.DMatrix(features[metadata["feature_columns"]])
            predicted = float(model.predict(matrix)[0])
            predicted = max(0.0, predicted)
            history.append(predicted)
            forecasts.append({
                "period": f"{year}M{month:02d}",
                "price": round(predicted, 4),
                "step": step,
            })

        return {
            "commodity": commodity,
            "model": self.metadata["model"],
            "dataset": self.metadata["dataset"],
            "target": self.metadata["target"],
            "unit": metadata["unit"],
            "last_observed_period": last_period,
            "latest_observed_price": round(float(self.series[commodity][-1]), 4),
            "horizon_months": horizon,
            "forecasts": forecasts,
            "evaluation": {
                "mae": round(float(metadata["mae"]), 4),
                "rmse": round(float(metadata["rmse"]), 4),
                "mape": round(float(metadata["mape"]), 2),
                "train_rows": metadata["train_rows"],
                "holdout_rows": metadata["test_rows"],
                "split": self.metadata["split"],
            },
        }


commodity_forecaster = CommodityForecaster()
