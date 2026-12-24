
from pathlib import Path
import json
import math

import pandas as pd
import xgboost as xgb


ROOT = Path(__file__).resolve().parents[3]
MODEL_DIR = ROOT / "backend" / "artifacts" / "models"

MODEL_PATH = MODEL_DIR / "dataco_xgboost.json"
FEATURE_PATH = MODEL_DIR / "dataco_features.json"
METRICS_PATH = MODEL_DIR / "dataco_metrics.json"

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

        with open(FEATURE_PATH, "r", encoding="utf-8") as file:
            self.feature_columns = json.load(file)

        with open(METRICS_PATH, "r", encoding="utf-8") as file:
            self.metrics = json.load(file)

    def sample_record(self, index: int = 0) -> dict:
        if index < 0:
            raise ValueError("Sample index must be zero or greater.")

        dataset_path = (
            ROOT / "dataset" / "supply_chain"
            / "DataCoSupplyChainDataset.csv"
        )

        if not dataset_path.exists():
            raise FileNotFoundError("DataCo shipment dataset not found.")

        frame = pd.read_csv(
            dataset_path,
            encoding="latin1",
            skiprows=range(1, index + 1),
            nrows=1,
        )

        if frame.empty:
            raise ValueError(f"No DataCo record exists at index {index}.")

        row = frame.iloc[0]

        return {
            feature: (
                None if pd.isna(row[feature])
                else row[feature].item()
                if hasattr(row[feature], "item")
                else row[feature]
            )
            for feature in INPUT_FEATURES
        }

    @staticmethod
    def _sigmoid(value: float) -> float:
        if value >= 0:
            return 1.0 / (1.0 + math.exp(-value))
        exp_value = math.exp(value)
        return exp_value / (1.0 + exp_value)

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

        dataframe = pd.DataFrame(
            [{feature: record[feature] for feature in INPUT_FEATURES}]
        )

        dataframe = pd.get_dummies(
            dataframe,
            dummy_na=True,
        )

        dataframe = dataframe.reindex(
            columns=self.feature_columns,
            fill_value=0,
        )

        dataframe = dataframe.astype("float32").fillna(0)

        matrix = xgb.DMatrix(dataframe)

        iteration_range = (
            0,
            self.metrics["best_iteration"] + 1,
        )

        # Original model prediction
        probability = float(
            self.model.predict(
                matrix,
                iteration_range=iteration_range,
            )[0]
        )

        # Native XGBoost TreeSHAP contributions
        contribution_matrix = self.model.predict(
            matrix,
            pred_contribs=True,
            iteration_range=iteration_range,
        )

        contributions = contribution_matrix[0]

        # Last element is the SHAP bias/base value
        base_value = float(contributions[-1])

        feature_values = contributions[:-1]

        if len(feature_values) != len(self.feature_columns):
            raise RuntimeError(
                "SHAP contribution count does not match model features."
            )

        explanation_items = []

        for feature, value in zip(
            self.feature_columns,
            feature_values,
        ):
            shap_value = float(value)

            explanation_items.append({
                "feature": feature,
                "shap_value": round(shap_value, 6),
                "impact": (
                    "Increases late-delivery risk"
                    if shap_value > 0
                    else "Reduces late-delivery risk"
                    if shap_value < 0
                    else "No significant contribution"
                ),
            })

        explanation_items.sort(
            key=lambda item: abs(item["shap_value"]),
            reverse=True,
        )

        raw_margin = base_value + sum(
            float(value) for value in feature_values
        )

        explained_probability = self._sigmoid(raw_margin)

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

            "explainability": {
                "method": "XGBoost Native TreeSHAP",
                "base_value": round(base_value, 6),
                "explained_probability": round(
                    explained_probability * 100, 2
                ),
                "contribution_scale": "Raw model output (log-odds)",
                "top_features": explanation_items[:10],
                "total_features_explained": len(explanation_items),
            },
        }


# Load model once when the service starts
predictor = DataCoPredictor()
