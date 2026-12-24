"""Master Stage 2 preprocessing runner for ProcureX.

Usage (from backend/ with Python 3.12 .venv activated):
    python -m ml.preprocessing.prepare_all
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from ml.config import PROCESSED_DIR
from ml.preprocessing.commodities import prepare_commodities
from ml.preprocessing.dataco import prepare_dataco
from ml.preprocessing.suppliers import prepare_suppliers


def main() -> int:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    print("=== ProcureX Stage 2: Data Preparation & Validation ===")

    print("\n[1/3] Preparing World Bank Monthly Commodity Prices...")
    comm_summary = prepare_commodities(PROCESSED_DIR)
    for k, m in comm_summary["commodities"].items():
        print(
            f"  - {k:8s}: {m['total_observations']:3d} obs "
            f"({m['date_range']['start']}->{m['date_range']['end']}), "
            f"gaps={m['month_gaps']}, "
            f"LSTM(tr/va/te)={m['lstm_samples']['train']}/{m['lstm_samples']['val']}/{m['lstm_samples']['test']}, "
            f"XGB(tr/va/te)={m['xgb_samples']['train']}/{m['xgb_samples']['val']}/{m['xgb_samples']['test']}"
        )

    print("\n[2/3] Preparing DataCo Shipment-Level Late-Delivery Dataset...")
    dc_meta = prepare_dataco(PROCESSED_DIR)
    print(
        f"  - Clean rows: {dc_meta['clean_rows']:,} | pos_rate={dc_meta['target_positive_rate']:.3f} | "
        f"splits={dc_meta['splits']['train']['rows']:,}/{dc_meta['splits']['val']['rows']:,}/{dc_meta['splits']['test']['rows']:,}"
    )

    print("\n[3/3] Preparing Supplier & PO Honest Benchmark Datasets...")
    sup_meta = prepare_suppliers(PROCESSED_DIR)
    print(
        f"  - Supplier benchmark: {sup_meta['supplier_level_benchmark']['train_rows']}/"
        f"{sup_meta['supplier_level_benchmark']['test_rows']} | "
        f"PO late benchmark: {sup_meta['po_late_benchmark']['train_rows']}/"
        f"{sup_meta['po_late_benchmark']['val_rows']}/{sup_meta['po_late_benchmark']['test_rows']} | "
        f"unmatched IDs={sup_meta['join_validation']['unmatched_supplier_ids']}"
    )

    report = {
        "stage": "Stage 2 - Data Preparation & Validation",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "python_version": sys.version,
        "commodities": comm_summary,
        "dataco": dc_meta,
        "suppliers": sup_meta,
    }
    report_path = PROCESSED_DIR / "stage2_validation_report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\nSaved full validation report: {report_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
