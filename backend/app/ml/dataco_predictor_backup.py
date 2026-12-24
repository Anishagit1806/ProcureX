
from pathlib import Path
import json

import pandas as pd
import xgboost as xgb


# Locate trained model artifacts
ROOT = Path(__file__).resolve().parents[3]
MODEL_DIR = ROOT / "backend" / "artifacts" / "models"

MODEL_PATH = MODEL_DIR / "dataco_xgboost.json"
FEATURE_PATH = MODEL_DIR / "dataco_features.json"
METRICS_PATH = MODEL_DIR / "dataco_metrics.json"

# Original input columns used during training
INPUT_FEATURES = [
    "Type",
    "Days for shipment (scheduled)",
    "Benefit per order",
    "Sales per customer",
    "Category Name",
    "Customer Segment",
    "Department Name",
    "Market",
    "Order Region",
    "Order Country",
    "Order State",
    "Shipping Mode",
    "Order Item Discount",
    "Order Item Discount Rate",
    "Order Item Product Price",
    "Order Item Quantity",
    "Order Item Profit Ratio",
    "Product Category Id",
    "Product Price",
]


class DataCoPredictor:

    def __init__(self):
        if not MODEL_PATH.exists():
            raise FileNotFoundError("Trained XGBoost model not found.")

        if not FEATURE_PATH.exists():
            raise FileNotFoundError("Model feature schema not found.")

        self.model = xgb.Booster()
        self.model.load_model(str(MODEL_PATH))

        with open(FEATURE_PATH, "r") as file:
            self.feature_columns = json.load(file)

        with open(METRICS_PATH, "r") as file:
            self.metrics = json.load(file)

    def sample_record(self, index: int = 0) -> dict:
        if index < 0:
            raise ValueError("Sample index must be zero or greater.")
        dataset_path = ROOT / "dataset" / "supply_chain" / "DataCoSupplyChainDataset.csv"
        if not dataset_path.exists():
            raise FileNotFoundError("DataCo shipment dataset not found.")
        frame = pd.read_csv(dataset_path, encoding="latin1", skiprows=range(1, index + 1), nrows=1)
        if frame.empty:
            raise ValueError(f"No DataCo record exists at index {index}.")
        row = frame.iloc[0]
        return {
            feature: (None if pd.isna(row[feature]) else row[feature].item() if hasattr(row[feature], "item") else row[feature])
            for feature in INPUT_FEATURES
        }

    def predict(self, record: dict):

        missing = [
            feature
            for feature in INPUT_FEATURES
            if feature not in record
        ]

        if missing:
            raise ValueError(
                f"Missing required input fields: {missing}"
            )

        # Reproduce the training preprocessing
        dataframe = pd.DataFrame(
            [{feature: record[feature] for feature in INPUT_FEATURES}]
        )

        dataframe = pd.get_dummies(
            dataframe,
            dummy_na=True
        )

        dataframe = dataframe.reindex(
            columns=self.feature_columns,
            fill_value=0
        )

        dataframe = dataframe.astype("float32").fillna(0)

        matrix = xgb.DMatrix(dataframe)

        probability = float(
            self.model.predict(
                matrix,
                iteration_range=(
                    0,
                    self.metrics["best_iteration"] + 1
                )
            )[0]
        )

        return {
            "prediction": (
                "High Late-Delivery Risk"
                if probability >= 0.5
                else "Low Late-Delivery Risk"
            ),
            "risk_probability": round(probability * 100, 2),
            "threshold": 50,
            "model": "XGBoost",
            "dataset": "DataCo Supply Chain",
            "validation_auc": self.metrics["validation_auc"],
        }


# Load model once when the service is imported
predictor = DataCoPredictor()
