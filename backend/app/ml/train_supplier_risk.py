
import json
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT.parent / "dataset" / "supplier_data"
ARTIFACTS = ROOT / "artifacts" / "models"
ARTIFACTS.mkdir(parents=True, exist_ok=True)


# 1. Load and combine datasets
suppliers = pd.read_csv(DATA / "suppliers.csv")
deliveries = pd.read_csv(DATA / "deliveries.csv")
orders = pd.read_csv(DATA / "purchase_orders.csv")

data = (
    orders.merge(deliveries, on="PO_Number")
    .merge(
        suppliers[["Supplier_ID", "Country", "Commodity"]],
        on="Supplier_ID",
    )
)

data["Order_Date"] = pd.to_datetime(data["Order_Date"])
data["Requested_Date"] = pd.to_datetime(data["Requested_Date"])

data["Target"] = (
    data["Delivery_Status"].str.strip().str.lower() == "late"
).astype(int)

data["Days_To_Requested"] = (
    data["Requested_Date"] - data["Order_Date"]
).dt.days

data["Order_Month"] = data["Order_Date"].dt.month

data = data.sort_values(
    ["Order_Date", "Supplier_ID", "PO_Number"]
).reset_index(drop=True)


# 2. Create historical supplier features
# All orders on the same date receive the same previous-history values.
daily = (
    data.groupby(["Supplier_ID", "Order_Date"], as_index=False)
    .agg(
        Daily_Order_Count=("Target", "size"),
        Daily_Late_Count=("Target", "sum"),
    )
)

daily = daily.sort_values(
    ["Supplier_ID", "Order_Date"]
).reset_index(drop=True)

daily["Previous_Order_Count"] = (
    daily.groupby("Supplier_ID")["Daily_Order_Count"]
    .transform(lambda s: s.cumsum().shift(fill_value=0))
)

daily["Previous_Late_Count"] = (
    daily.groupby("Supplier_ID")["Daily_Late_Count"]
    .transform(lambda s: s.cumsum().shift(fill_value=0))
)

daily["Previous_Late_Rate"] = (
    daily["Previous_Late_Count"]
    / daily["Previous_Order_Count"].replace(0, np.nan)
).fillna(0)

data = data.merge(
    daily[
        [
            "Supplier_ID",
            "Order_Date",
            "Previous_Order_Count",
            "Previous_Late_Count",
            "Previous_Late_Rate",
        ]
    ],
    on=["Supplier_ID", "Order_Date"],
    how="left",
)

print("\nHISTORICAL SUPPLIER FEATURES CREATED")
print(
    data[
        [
            "Supplier_ID",
            "Order_Date",
            "Previous_Order_Count",
            "Previous_Late_Count",
            "Previous_Late_Rate",
        ]
    ].head(10).to_string(index=False)
)


# 3. Prepare model features
features = [
    "Supplier_ID",
    "Quantity",
    "Unit_Price",
    "Days_To_Requested",
    "Order_Month",
    "Previous_Order_Count",
    "Previous_Late_Count",
    "Previous_Late_Rate",
    "Country",
    "Commodity",
    "Material_Number",
    "Plant",
    "Buyer",
]

categorical_features = [
    "Supplier_ID",
    "Country",
    "Commodity",
    "Material_Number",
    "Plant",
    "Buyer",
]

X = pd.get_dummies(
    data[features],
    columns=categorical_features,
    dtype=int,
)

X = X.replace([np.inf, -np.inf], np.nan).fillna(0)
y = data["Target"]


# 4. Chronological train/test split
split = int(len(data) * 0.80)

X_train = X.iloc[:split]
X_test = X.iloc[split:]

y_train = y.iloc[:split]
y_test = y.iloc[split:]

print("\nTRAINING RECORDS:", len(X_train))
print("TESTING RECORDS:", len(X_test))


# 5. Train XGBoost
model = xgb.XGBClassifier(
    n_estimators=500,
    max_depth=3,
    learning_rate=0.03,
    min_child_weight=10,
    subsample=0.85,
    colsample_bytree=0.85,
    reg_lambda=5,
    gamma=0.1,
    eval_metric="logloss",
    random_state=42,
    n_jobs=-1,
)

print("\nTraining improved Supplier Risk XGBoost model...")
model.fit(X_train, y_train)


# 6. Evaluate model
prob = model.predict_proba(X_test)[:, 1]

# Default classification threshold
pred = (prob >= 0.5).astype(int)

actual = y_test.to_numpy()

tp = int(((actual == 1) & (pred == 1)).sum())
tn = int(((actual == 0) & (pred == 0)).sum())
fp = int(((actual == 0) & (pred == 1)).sum())
fn = int(((actual == 1) & (pred == 0)).sum())

accuracy = (tp + tn) / max(len(actual), 1)
precision = tp / max(tp + fp, 1)
recall = tp / max(tp + fn, 1)
f1 = (
    2 * precision * recall
    / max(precision + recall, 1e-12)
)

# AUC using pairwise ranking
positives = prob[actual == 1]
negatives = prob[actual == 0]

if len(positives) and len(negatives):
    comparisons = (
        positives[:, None] > negatives[None, :]
    ).sum()

    ties = (
        positives[:, None] == negatives[None, :]
    ).sum()

    auc = float(
        (comparisons + 0.5 * ties)
        / (len(positives) * len(negatives))
    )
else:
    auc = None

metrics = {
    "accuracy": float(accuracy),
    "precision": float(precision),
    "recall": float(recall),
    "f1_score": float(f1),
    "roc_auc": auc,
    "training_records": len(X_train),
    "testing_records": len(X_test),
    "confusion_matrix": [[tn, fp], [fn, tp]],
}

print("\nIMPROVED MODEL PERFORMANCE")
print(json.dumps(metrics, indent=4))


# 7. Generate supplier risk results from test-period predictions
# This avoids using in-sample predictions for supplier-level reporting.
test_results = data.iloc[split:].copy()

test_results["Predicted_Late_Probability"] = prob

supplier_results = (
    test_results.groupby("Supplier_ID")
    .agg(
        Predicted_Risk_Probability=(
            "Predicted_Late_Probability", "mean"
        ),
        Total_Orders=("PO_Number", "count"),
        Actual_Late_Rate=("Target", "mean"),
    )
    .reset_index()
)

low = float(
    supplier_results["Predicted_Risk_Probability"].quantile(1 / 3)
)

high = float(
    supplier_results["Predicted_Risk_Probability"].quantile(2 / 3)
)


def risk_label(value):
    if value <= low:
        return "Low"
    elif value <= high:
        return "Medium"
    return "High"


supplier_results["Predicted_Risk_Level"] = (
    supplier_results["Predicted_Risk_Probability"]
    .apply(risk_label)
)

supplier_results["Predicted_Risk_Score"] = (
    supplier_results["Predicted_Risk_Probability"] * 100
).round(2)

supplier_results = supplier_results.merge(
    suppliers[
        ["Supplier_ID", "Supplier_Name", "Country", "Commodity"]
    ],
    on="Supplier_ID",
    how="left",
)

supplier_results.to_csv(
    ARTIFACTS / "supplier_risk_predictions.csv",
    index=False,
)


# 8. Save model and metadata
model.save_model(
    ARTIFACTS / "supplier_risk_model.json"
)

metadata = {
    "model": "XGBoost Classifier",
    "target": "Historical Late Delivery",
    "features": features,
    "encoded_features": X.columns.tolist(),
    "risk_method": (
        "Average predicted late-delivery probability "
        "on chronological test-period orders"
    ),
    "low_threshold": low,
    "high_threshold": high,
    "metrics": metrics,
}

with open(
    ARTIFACTS / "supplier_risk_metadata.json", "w"
) as f:
    json.dump(metadata, f, indent=4)


# 9. Display feature importance
importance = sorted(
    zip(X.columns, model.feature_importances_),
    key=lambda item: item[1],
    reverse=True,
)

print("\nTOP 15 FEATURE IMPORTANCES")

for name, value in importance[:15]:
    print(f"{name}: {value:.6f}")


print("\nSUPPLIER RISK DISTRIBUTION")
print(
    supplier_results["Predicted_Risk_Level"]
    .value_counts()
)

print("\nSUPPLIERS INCLUDED IN TEST RESULTS:")
print(len(supplier_results))

print("\nSUCCESS: IMPROVED MODEL TRAINING COMPLETED")
print("Model:", ARTIFACTS / "supplier_risk_model.json")
print("Predictions:", ARTIFACTS / "supplier_risk_predictions.csv")
print("Metadata:", ARTIFACTS / "supplier_risk_metadata.json")
