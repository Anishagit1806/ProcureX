"""DataCo Supply Chain preprocessing for shipment-level late-delivery risk.

CRITICAL SEPARATION:
- DataCo is generic retail/e-commerce logistics, NOT automotive supplier data.
- Strictly DROPS all post-delivery / leaky columns so predictions rely ONLY
  on information genuinely available at order placement time.
- Uses a chronological order-date split (70% train / 15% val / 15% test)
  to prevent temporal leakage.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

from ml.config import DATACO_CSV, PROCESSED_DIR

# Columns known to leak the delivery outcome (MUST be dropped before training)
LEAKY_COLUMNS_DROPPED = [
    "Delivery Status",
    "Days for shipping (real)",
    "Order Status",
    "shipping date (DateOrders)",
    "Benefit per order",
    "Order Profit Per Order",
    "Order Item Profit Ratio",
]

# Non-leaky pre-delivery features genuinely known when placing an order
NUMERIC_FEATURES = [
    "Days for shipment (scheduled)",
    "Order Item Product Price",
    "Order Item Quantity",
    "Order Item Discount Rate",
    "Sales per customer",
    "order_month",
    "order_dayofweek",
    "order_hour",
    "is_weekend",
]

CATEGORICAL_FEATURES = [
    "Shipping Mode",
    "Type",
    "Market",
    "Order Region",
    "Customer Segment",
    "Department Name",
    "Category Name",
]

TARGET_COL = "Late_delivery_risk"


def prepare_dataco(output_dir: Path | None = None) -> dict[str, Any]:
    """Validate, clean, drop leaky columns, and chronologically split DataCo."""
    if not DATACO_CSV.exists():
        raise FileNotFoundError(f"DataCo dataset not found: {DATACO_CSV}")

    out_dir = (output_dir or PROCESSED_DIR) / "dataco"
    out_dir.mkdir(parents=True, exist_ok=True)

    use_cols = (
        [
            "order date (DateOrders)",
            TARGET_COL,
            "Days for shipment (scheduled)",
            "Order Item Product Price",
            "Order Item Quantity",
            "Order Item Discount Rate",
            "Sales per customer",
        ]
        + CATEGORICAL_FEATURES
    )

    df = pd.read_csv(DATACO_CSV, encoding="latin-1", usecols=use_cols, low_memory=False)
    raw_rows = len(df)

    # Parse order date chronologically
    df["order_dt"] = pd.to_datetime(df["order date (DateOrders)"], errors="coerce")
    df = df.dropna(subset=["order_dt", TARGET_COL]).copy()
    df[TARGET_COL] = df[TARGET_COL].astype(int)

    # Calendar features known at order placement time
    df["order_month"] = df["order_dt"].dt.month.astype(int)
    df["order_dayofweek"] = df["order_dt"].dt.dayofweek.astype(int)
    df["order_hour"] = df["order_dt"].dt.hour.astype(int)
    df["is_weekend"] = (df["order_dayofweek"] >= 5).astype(int)

    # Fill any rare missing values safely
    for col in NUMERIC_FEATURES:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    for col in CATEGORICAL_FEATURES:
        df[col] = df[col].fillna("Unknown").astype(str).str.strip()

    # Drop invalid nulls on core numeric columns
    df = df.dropna(subset=["Days for shipment (scheduled)", "Order Item Quantity"]).copy()

    # Sort strictly chronologically by order date
    df = df.sort_values("order_dt").reset_index(drop=True)
    n = len(df)

    train_end = int(n * 0.70)
    val_end = int(n * 0.85)

    keep_cols = NUMERIC_FEATURES + CATEGORICAL_FEATURES + [TARGET_COL]
    train_df = df.iloc[:train_end][keep_cols].copy()
    val_df = df.iloc[train_end:val_end][keep_cols].copy()
    test_df = df.iloc[val_end:][keep_cols].copy()

    # Impute any remaining numeric NaNs with TRAIN medians only
    train_medians = train_df[NUMERIC_FEATURES].median().to_dict()
    for col, med in train_medians.items():
        train_df[col] = train_df[col].fillna(med)
        val_df[col] = val_df[col].fillna(med)
        test_df[col] = test_df[col].fillna(med)

    train_df.to_csv(out_dir / "train.csv", index=False)
    val_df.to_csv(out_dir / "val.csv", index=False)
    test_df.to_csv(out_dir / "test.csv", index=False)

    # Compute shipping-mode late-rate baseline on train only for audit transparency
    mode_late_rates = (
        train_df.groupby("Shipping Mode")[TARGET_COL].mean().round(4).to_dict()
    )

    meta = {
        "dataset": "DataCo Smart Supply Chain (Shipment-Level Late Delivery Risk)",
        "domain_warning": (
            "Generic retail/e-commerce supply-chain dataset. "
            "Predictions represent SHIPMENT-LEVEL delay risk, NOT automotive supplier risk."
        ),
        "prepared_at": datetime.now(timezone.utc).isoformat(),
        "source_file": str(DATACO_CSV.name),
        "raw_rows": int(raw_rows),
        "clean_rows": int(n),
        "dropped_rows": int(raw_rows - n),
        "target_column": TARGET_COL,
        "target_positive_rate": round(float(df[TARGET_COL].mean()), 4),
        "split_strategy": "chronological_70_15_15_by_order_date",
        "splits": {
            "train": {
                "rows": int(len(train_df)),
                "date_range": [
                    str(df["order_dt"].iloc[0]),
                    str(df["order_dt"].iloc[train_end - 1]),
                ],
                "positive_rate": round(float(train_df[TARGET_COL].mean()), 4),
            },
            "val": {
                "rows": int(len(val_df)),
                "date_range": [
                    str(df["order_dt"].iloc[train_end]),
                    str(df["order_dt"].iloc[val_end - 1]),
                ],
                "positive_rate": round(float(val_df[TARGET_COL].mean()), 4),
            },
            "test": {
                "rows": int(len(test_df)),
                "date_range": [
                    str(df["order_dt"].iloc[val_end]),
                    str(df["order_dt"].iloc[-1]),
                ],
                "positive_rate": round(float(test_df[TARGET_COL].mean()), 4),
            },
        },
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "leaky_columns_dropped": LEAKY_COLUMNS_DROPPED,
        "train_medians": {k: float(v) for k, v in train_medians.items()},
        "train_shipping_mode_late_rates": mode_late_rates,
        "sufficient_for_ml": True,
        "status": "READY",
    }
    (out_dir / "metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta
