"""Supplier & PO dataset preparation for an honest, leak-free risk benchmark.

IMPORTANT DATA AUDIT FINDING:
In Stage 1 we proved that suppliers.csv, purchase_orders.csv, and deliveries.csv
show near-zero correlation between features and both Risk_Level and Delivery_Status
(delay days are uniformly distributed in [-3, +14] => ~77.8% late rate across every
segment).

We prepare BOTH clean benchmark datasets honestly without fabricating signal:
1. Supplier-level Risk_Level benchmark (500 suppliers, stratified 75/25 split).
2. PO-level late-delivery benchmark (20,000 POs, chronological 70/15/15 split,
   using ONLY pre-delivery features + strictly historical supplier late rate).
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from ml.config import (
    DELIVERIES_CSV,
    PROCESSED_DIR,
    PURCHASE_ORDERS_CSV,
    RANDOM_SEED,
    SUPPLIERS_CSV,
)


def prepare_suppliers(output_dir: Path | None = None) -> dict[str, Any]:
    """Join suppliers, POs, and deliveries and create honest benchmark splits."""
    for p in (SUPPLIERS_CSV, PURCHASE_ORDERS_CSV, DELIVERIES_CSV):
        if not p.exists():
            raise FileNotFoundError(f"Required supplier dataset missing: {p}")

    out_dir = (output_dir or PROCESSED_DIR) / "suppliers"
    out_dir.mkdir(parents=True, exist_ok=True)

    sups = pd.read_csv(SUPPLIERS_CSV)
    pos = pd.read_csv(PURCHASE_ORDERS_CSV)
    dels = pd.read_csv(DELIVERIES_CSV)

    # Validate exact join integrity
    unmatched_sup = int((~pos["Supplier_ID"].isin(sups["Supplier_ID"])).sum())
    unmatched_po = int((~pos["PO_Number"].isin(dels["PO_Number"])).sum())
    dup_sup = int(sups["Supplier_ID"].duplicated().sum())
    dup_po = int(pos["PO_Number"].duplicated().sum())

    merged = (
        pos.merge(sups, on="Supplier_ID", how="inner")
        .merge(dels, on="PO_Number", how="inner")
    )
    merged["order_dt"] = pd.to_datetime(merged["Order_Date"])
    merged["req_dt"] = pd.to_datetime(merged["Requested_Date"])
    merged["act_dt"] = pd.to_datetime(merged["Actual_Date"])
    merged["scheduled_lead_days"] = (merged["req_dt"] - merged["order_dt"]).dt.days
    merged["delay_days"] = (merged["act_dt"] - merged["req_dt"]).dt.days
    merged["is_late"] = (merged["Delivery_Status"] == "Late").astype(int)
    merged["order_month"] = merged["order_dt"].dt.month.astype(int)
    merged["order_dayofweek"] = merged["order_dt"].dt.dayofweek.astype(int)

    # Sort chronologically for leak-free expanding historical supplier stats
    merged = merged.sort_values(["order_dt", "PO_Number"]).reset_index(drop=True)

    # Compute strictly PAST supplier delivery statistics (shifted by 1 per supplier)
    grp = merged.groupby("Supplier_ID")
    merged["hist_po_count"] = grp.cumcount()
    merged["hist_late_cum"] = grp["is_late"].cumsum() - merged["is_late"]
    merged["hist_delay_cum"] = grp["delay_days"].cumsum() - merged["delay_days"]
    merged["hist_late_rate"] = np.where(
        merged["hist_po_count"] > 0,
        merged["hist_late_cum"] / merged["hist_po_count"],
        np.nan,
    )
    merged["hist_avg_delay"] = np.where(
        merged["hist_po_count"] > 0,
        merged["hist_delay_cum"] / merged["hist_po_count"],
        np.nan,
    )

    # --- Task 1: Supplier-Level Risk_Level Benchmark (500 suppliers) ---
    sup_agg = (
        merged.groupby(["Supplier_ID", "Country", "Commodity", "Risk_Level"], as_index=False)
        .agg(
            order_count=("PO_Number", "count"),
            avg_unit_price=("Unit_Price", "mean"),
            std_unit_price=("Unit_Price", "std"),
            avg_qty=("Quantity", "mean"),
            total_spend=("Spend", "sum"),
            avg_lead_days=("scheduled_lead_days", "mean"),
            late_rate=("is_late", "mean"),
            avg_delay_days=("delay_days", "mean"),
        )
    )
    sup_agg["std_unit_price"] = sup_agg["std_unit_price"].fillna(0.0)
    sup_agg["target_risk_code"] = sup_agg["Risk_Level"].map({"Low": 0, "Medium": 1, "High": 2})

    sup_train, sup_test = train_test_split(
        sup_agg,
        test_size=0.25,
        random_state=RANDOM_SEED,
        stratify=sup_agg["target_risk_code"],
    )
    sup_train.to_csv(out_dir / "supplier_level_train.csv", index=False)
    sup_test.to_csv(out_dir / "supplier_level_test.csv", index=False)

    # --- Task 2: PO-Level Late-Delivery Benchmark (chronological 70/15/15) ---
    n_po = len(merged)
    po_train_end = int(n_po * 0.70)
    po_val_end = int(n_po * 0.85)

    po_num_cols = [
        "Quantity",
        "Unit_Price",
        "scheduled_lead_days",
        "order_month",
        "order_dayofweek",
        "hist_po_count",
        "hist_late_rate",
        "hist_avg_delay",
    ]
    po_cat_cols = ["Country", "Commodity", "Plant", "Buyer", "Risk_Level"]
    po_keep = po_num_cols + po_cat_cols + ["is_late"]

    po_train = merged.iloc[:po_train_end][po_keep].copy()
    po_val = merged.iloc[po_train_end:po_val_end][po_keep].copy()
    po_test = merged.iloc[po_val_end:][po_keep].copy()

    # Fill cold-start NaNs in hist_late_rate / hist_avg_delay using TRAIN priors only
    train_late_prior = float(po_train["is_late"].mean())
    train_delay_prior = float(merged.iloc[:po_train_end]["delay_days"].mean())
    for df_part in (po_train, po_val, po_test):
        df_part["hist_late_rate"] = df_part["hist_late_rate"].fillna(train_late_prior)
        df_part["hist_avg_delay"] = df_part["hist_avg_delay"].fillna(train_delay_prior)

    po_train.to_csv(out_dir / "po_late_train.csv", index=False)
    po_val.to_csv(out_dir / "po_late_val.csv", index=False)
    po_test.to_csv(out_dir / "po_late_test.csv", index=False)

    # Record verified linear correlations for audit proof
    corrs_with_risk = {
        "late_rate": round(float(sup_agg["late_rate"].corr(sup_agg["target_risk_code"])), 4),
        "avg_delay_days": round(float(sup_agg["avg_delay_days"].corr(sup_agg["target_risk_code"])), 4),
        "avg_unit_price": round(float(sup_agg["avg_unit_price"].corr(sup_agg["target_risk_code"])), 4),
        "avg_qty": round(float(sup_agg["avg_qty"].corr(sup_agg["target_risk_code"])), 4),
        "order_count": round(float(sup_agg["order_count"].corr(sup_agg["target_risk_code"])), 4),
    }
    corrs_with_po_late = {
        "Quantity": round(float(merged["Quantity"].corr(merged["is_late"])), 4),
        "Unit_Price": round(float(merged["Unit_Price"].corr(merged["is_late"])), 4),
        "scheduled_lead_days": round(float(merged["scheduled_lead_days"].corr(merged["is_late"])), 4),
    }

    meta = {
        "dataset": "Suppliers + Purchase Orders + Deliveries (Honest Benchmark)",
        "prepared_at": datetime.now(timezone.utc).isoformat(),
        "join_validation": {
            "suppliers_rows": int(len(sups)),
            "purchase_orders_rows": int(len(pos)),
            "deliveries_rows": int(len(dels)),
            "merged_rows": int(len(merged)),
            "unmatched_supplier_ids": unmatched_sup,
            "unmatched_po_numbers": unmatched_po,
            "duplicate_supplier_ids": dup_sup,
            "duplicate_po_numbers": dup_po,
        },
        "data_signal_warning": (
            "Synthetic/random distribution detected: delay_days spans [-3, +14] uniformly "
            "(~77.8% late rate across every Risk_Level, Country, Commodity, Plant, and Buyer). "
            "All linear correlations with both Risk_Level and Late status are near zero. "
            "Benchmarks are retained purely for honest scientific evaluation — DO NOT expect high ROC-AUC."
        ),
        "correlations_with_supplier_risk": corrs_with_risk,
        "correlations_with_po_late": corrs_with_po_late,
        "supplier_level_benchmark": {
            "train_rows": int(len(sup_train)),
            "test_rows": int(len(sup_test)),
            "split_strategy": "stratified_75_25_by_supplier_id",
            "class_counts": {k: int(v) for k, v in sup_agg["Risk_Level"].value_counts().to_dict().items()},
            "numeric_features": [
                "order_count",
                "avg_unit_price",
                "std_unit_price",
                "avg_qty",
                "total_spend",
                "avg_lead_days",
                "late_rate",
                "avg_delay_days",
            ],
            "categorical_features": ["Country", "Commodity"],
        },
        "po_late_benchmark": {
            "train_rows": int(len(po_train)),
            "val_rows": int(len(po_val)),
            "test_rows": int(len(po_test)),
            "split_strategy": "chronological_70_15_15_with_shifted_history",
            "overall_late_rate": round(float(merged["is_late"].mean()), 4),
            "numeric_features": po_num_cols,
            "categorical_features": po_cat_cols,
            "train_cold_start_late_prior": round(train_late_prior, 4),
            "train_cold_start_delay_prior": round(train_delay_prior, 4),
        },
        "sufficient_for_production_risk_ml": False,
        "status": "READY_FOR_HONEST_BENCHMARK",
    }
    (out_dir / "metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta
