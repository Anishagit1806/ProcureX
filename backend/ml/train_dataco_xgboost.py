
from pathlib import Path
import json

import numpy as np
import pandas as pd
import xgboost as xgb


# Project paths
ROOT = Path(__file__).resolve().parents[2]
DATASET = ROOT / "dataset" / "supply_chain" / "DataCoSupplyChainDataset.csv"
MODEL_DIR = ROOT / "backend" / "artifacts" / "models"
MODEL_DIR.mkdir(parents=True, exist_ok=True)

print("Loading DataCo dataset...")
df = pd.read_csv(DATASET, encoding="latin1")

TARGET = "Late_delivery_risk"
DATE_COL = "order date (DateOrders)"

# Features available at order/shipment planning time.
# Excludes actual delivery outcomes, status and identifying information.
FEATURES = [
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

required = [TARGET, DATE_COL]
missing = [c for c in required + FEATURES if c not in df.columns]
if missing:
    raise ValueError(f"Missing dataset columns: {missing}")

df[DATE_COL] = pd.to_datetime(df[DATE_COL], errors="coerce")
df = df.dropna(subset=[TARGET, DATE_COL])
df = df.sort_values(DATE_COL).reset_index(drop=True)

# Chronological split: earlier records for training,
# later records for validation.
split = int(len(df) * 0.80)
train_df = df.iloc[:split].copy()
test_df = df.iloc[split:].copy()

y_train = train_df[TARGET].astype(int)
y_test = test_df[TARGET].astype(int)

X_train = pd.get_dummies(train_df[FEATURES], dummy_na=True)
X_test = pd.get_dummies(test_df[FEATURES], dummy_na=True)

# Ensure validation has exactly the training feature columns.
X_test = X_test.reindex(columns=X_train.columns, fill_value=0)

X_train = X_train.astype("float32").fillna(0)
X_test = X_test.astype("float32").fillna(0)

print("Training records:", len(X_train))
print("Validation records:", len(X_test))
print("Input features:", len(X_train.columns))

dtrain = xgb.DMatrix(X_train, label=y_train)
dtest = xgb.DMatrix(X_test, label=y_test)

params = {
    "objective": "binary:logistic",
    "eval_metric": ["logloss", "auc"],
    "max_depth": 6,
    "learning_rate": 0.08,
    "subsample": 0.85,
    "colsample_bytree": 0.85,
    "seed": 42,
    "tree_method": "hist",
}

print("\nTraining XGBoost model...")

evaluation = {}
model = xgb.train(
    params,
    dtrain,
    num_boost_round=350,
    evals=[(dtrain, "train"), (dtest, "validation")],
    early_stopping_rounds=30,
    evals_result=evaluation,
    verbose_eval=25,
)

# Predictions on the held-out chronological validation set.
probabilities = model.predict(
    dtest,
    iteration_range=(0, model.best_iteration + 1)
)
predictions = (probabilities >= 0.5).astype(int)

actual = y_test.to_numpy()

tp = int(((predictions == 1) & (actual == 1)).sum())
tn = int(((predictions == 0) & (actual == 0)).sum())
fp = int(((predictions == 1) & (actual == 0)).sum())
fn = int(((predictions == 0) & (actual == 1)).sum())

accuracy = (tp + tn) / max(len(actual), 1)
precision = tp / max(tp + fp, 1)
recall = tp / max(tp + fn, 1)
f1 = 2 * precision * recall / max(precision + recall, 1e-12)

metrics = {
    "accuracy": accuracy,
    "precision": precision,
    "recall": recall,
    "f1_score": f1,
    "validation_auc": evaluation["validation"]["auc"][-1],
    "best_iteration": model.best_iteration,
    "training_rows": len(X_train),
    "validation_rows": len(X_test),
    "dataset": "DataCo Supply Chain",
    "prediction_target": "Shipment-Level Late-Delivery Risk",
}

# Save trained model and input feature schema.
model.save_model(str(MODEL_DIR / "dataco_xgboost.json"))

with open(MODEL_DIR / "dataco_features.json", "w") as f:
    json.dump(list(X_train.columns), f, indent=2)

with open(MODEL_DIR / "dataco_metrics.json", "w") as f:
    json.dump(metrics, f, indent=2)

importance = model.get_score(importance_type="gain")
importance_df = pd.DataFrame(
    list(importance.items()),
    columns=["feature", "gain"]
).sort_values("gain", ascending=False)

importance_df.to_csv(
    MODEL_DIR / "dataco_feature_importance.csv",
    index=False
)

print("\nTRAINING COMPLETED")
print("Accuracy:", round(accuracy, 4))
print("Precision:", round(precision, 4))
print("Recall:", round(recall, 4))
print("F1-score:", round(f1, 4))
print("Validation ROC-AUC:", round(metrics["validation_auc"], 4))
print("\nModel saved at:", MODEL_DIR)
