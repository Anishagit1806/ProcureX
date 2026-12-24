"""Train one XGBoost next-month price model for each World Bank commodity series.

Run from backend/ with the ProcureX Python environment activated:
    python -m ml.train_commodity_xgboost
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.metrics import mean_absolute_error, mean_squared_error, mean_absolute_percentage_error

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "dataset" / "commodity_prices" / "world_bank_monthly_prices.xlsx.xlsx"
OUTPUT = ROOT / "backend" / "artifacts" / "models" / "commodities"
COLUMNS = {
    "Aluminum": "Aluminum",
    "Copper": "Copper",
    "Steel": "Iron ore, cfr spot",
    "Rubber": "Rubber, TSR20 **",
}
UNITS = {"Aluminum": "$/mt", "Copper": "$/mt", "Steel": "$/dmtu", "Rubber": "$/kg"}
LAGS = [1, 2, 3, 6, 12]
WINDOWS = [3, 6, 12]


def feature_frame(series: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    out = series.copy()
    for lag in LAGS:
        out[f"lag_{lag}"] = out["price"].shift(lag)
    past = out["price"].shift(1)
    for window in WINDOWS:
        out[f"roll_mean_{window}"] = past.rolling(window).mean()
        out[f"roll_std_{window}"] = past.rolling(window).std()
    month = out["date"].dt.month
    out["month_sin"] = np.sin(2 * np.pi * month / 12)
    out["month_cos"] = np.cos(2 * np.pi * month / 12)
    features = [c for c in out.columns if c.startswith("lag_") or c.startswith("roll_")]
    features += ["month_sin", "month_cos"]
    return out.dropna().reset_index(drop=True), features


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    raw = pd.read_excel(SOURCE, sheet_name="Monthly Prices", header=4)
    metadata = {
        "model": "XGBoost Regressor",
        "dataset": "World Bank Commodity Price Data (Pink Sheet) — Monthly Prices",
        "target": "Next-month commodity price",
        "forecasting_method": "Recursive multi-step XGBoost regression",
        "split": "Chronological 85% train / 15% holdout for evaluation; deployment model refit on all available observations",
        "commodities": {},
    }

    for commodity, column in COLUMNS.items():
        series = pd.DataFrame({
            "period": raw.iloc[1:, 0].astype(str).values,
            "price": pd.to_numeric(raw.iloc[1:][column], errors="coerce").values,
        }).dropna()
        series = series[series["period"].str.match(r"^\d{4}M\d{2}$")].copy()
        series["date"] = pd.to_datetime(series["period"].str.replace("M", "-", regex=False), format="%Y-%m")
        series = series.sort_values("date").reset_index(drop=True)

        supervised, features = feature_frame(series)
        split = int(len(supervised) * 0.85)
        train, holdout = supervised.iloc[:split], supervised.iloc[split:]
        params = {
            "objective": "reg:squarederror", "eval_metric": "rmse",
            "max_depth": 4, "eta": 0.035, "subsample": 0.85,
            "colsample_bytree": 0.9, "seed": 42, "tree_method": "hist", "lambda": 2,
        }
        evaluation = {}
        eval_model = xgb.train(
            params,
            xgb.DMatrix(train[features], label=train["price"]),
            num_boost_round=600,
            evals=[(xgb.DMatrix(holdout[features], label=holdout["price"]), "validation")],
            early_stopping_rounds=50,
            evals_result=evaluation,
            verbose_eval=False,
        )
        prediction = eval_model.predict(
            xgb.DMatrix(holdout[features]),
            iteration_range=(0, eval_model.best_iteration + 1),
        )
        mae = mean_absolute_error(holdout["price"], prediction)
        rmse = mean_squared_error(holdout["price"], prediction) ** 0.5
        mape = mean_absolute_percentage_error(holdout["price"], prediction) * 100

        # Refit the deployed model on every available supervised observation.
        final_model = xgb.train(
            params,
            xgb.DMatrix(supervised[features], label=supervised["price"]),
            num_boost_round=eval_model.best_iteration + 1,
            verbose_eval=False,
        )
        model_file = f"{commodity.lower()}_xgboost.json"
        final_model.save_model(str(OUTPUT / model_file))
        metadata["commodities"][commodity] = {
            "mae": float(mae), "rmse": float(rmse), "mape": float(mape),
            "best_iteration": int(eval_model.best_iteration),
            "train_rows": int(len(train)), "test_rows": int(len(holdout)),
            "last_period": str(series["period"].iloc[-1]),
            "latest_price": float(series["price"].iloc[-1]),
            "unit": UNITS[commodity], "source_column": column,
            "feature_columns": features, "model_file": model_file,
        }
        print(f"{commodity}: MAE={mae:.4f}, RMSE={rmse:.4f}, MAPE={mape:.2f}%")

    (OUTPUT / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Saved trained commodity models and metadata to {OUTPUT}")


if __name__ == "__main__":
    main()
