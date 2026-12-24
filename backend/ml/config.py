"""Shared paths and reproducibility constants for the ProcureX ML pipeline."""

from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent
DATASET_DIR = PROJECT_ROOT / "dataset"

COMMODITY_XLSX = DATASET_DIR / "commodity_prices" / "world_bank_monthly_prices.xlsx.xlsx"
SUPPLIERS_CSV = DATASET_DIR / "supplier_data" / "suppliers.csv"
PURCHASE_ORDERS_CSV = DATASET_DIR / "supplier_data" / "purchase_orders.csv"
DELIVERIES_CSV = DATASET_DIR / "supplier_data" / "deliveries.csv"
DATACO_CSV = DATASET_DIR / "supply_chain" / "DataCoSupplyChainDataset.csv"

PROCESSED_DIR = BACKEND_ROOT / "artifacts" / "processed"
MODELS_DIR = BACKEND_ROOT / "artifacts" / "models"
EVAL_DIR = BACKEND_ROOT / "artifacts" / "evaluation"

RANDOM_SEED = 42

# Commodities mapped strictly to exact headers inside World Bank Monthly Prices sheet
COMMODITY_COLUMN_MAP = {
    "Aluminum": {"sheet_col": "Aluminum", "unit": "$/mt", "proxy_note": None},
    "Copper": {"sheet_col": "Copper", "unit": "$/mt", "proxy_note": None},
    "Steel": {
        "sheet_col": "Iron ore, cfr spot",
        "unit": "$/dmtu",
        "proxy_note": (
            "World Bank Pink Sheet contains no direct finished-steel price series. "
            "Iron ore, cfr spot is used transparently as the upstream steel feedstock proxy."
        ),
    },
    "Rubber": {
        "sheet_col": "Rubber, TSR20 **",
        "unit": "$/kg",
        "proxy_note": (
            "Valid TSR20 series begins in 1999M01 (335 contiguous monthly observations). "
            "Rubber, RSS3 (803 observations) is also tracked separately in metadata for comparison."
        ),
    },
}

# Chronological split ratios for time-series forecasting (no shuffling!)
TS_TRAIN_RATIO = 0.70
TS_VAL_RATIO = 0.15
TS_TEST_RATIO = 0.15
LSTM_LOOKBACK = 12
