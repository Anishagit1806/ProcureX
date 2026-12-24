
import json
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT.parent / "dataset" / "supplier_data"
ARTIFACTS = ROOT / "artifacts" / "models"
ARTIFACTS.mkdir(parents=True, exist_ok=True)


# 1. Load datasets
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


# 2. Historical supplier features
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


# 3. Prepare features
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

categorical = [
    "Supplier_ID",
    "Country",
    "Commodity",
    "Material_Number",
    "Plant",
    "Buyer",
]

X = pd.get_dummies(
    data[features],
    columns=categorical,
    dtype=int,
)

X = X.replace([np.inf, -np.inf], np.nan).fillna(0)
y = data["Target"]


# 4. Chronological split
split = int(len(data) * 0.80)

X_train = X.iloc[:split]
X_test = X.iloc[split:]

y_train = y.iloc[:split]
y_test = y.iloc[split:]

print("Training records:", len(X_train))
print("Testing records:", len(X_test))
print("Training late rate:", round(y_train.mean(), 4))
print("Testing late rate:", round(y_test.mean(), 4))


# 5. Define models
# 5. Define models
models = {
    "XGBoost Classifier": xgb.XGBClassifier(
        n_estimators=500,
        max_depth=3,
        learning_rate=0.03,
        min_child_weight=10,
        subsample=0.85,
        colsample_bytree=0.85,
        reg_lambda=5,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    ),

    "XGBoost Random Forest": xgb.XGBRFClassifier(
        n_estimators=500,
        max_depth=8,
        subsample=0.85,
        colsample_bynode=0.85,
        reg_lambda=5,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    ),
}


# 6. Train and evaluate
# 6. Train and evaluate without scikit-learn
results = []


def calculate_auc(actual, probabilities):
    positives = probabilities[actual == 1]
    negatives = probabilities[actual == 0]

    if len(positives) == 0 or len(negatives) == 0:
        return None

    comparisons = (
        positives[:, None] > negatives[None, :]
    ).sum()

    ties = (
        positives[:, None] == negatives[None, :]
    ).sum()

    return float(
        (comparisons + 0.5 * ties)
        / (len(positives) * len(negatives))
    )


for name, model in models.items():

    print(f"\nTraining {name}...")
    model.fit(X_train, y_train)

    probabilities = model.predict_proba(X_test)[:, 1]
    predictions = (probabilities >= 0.5).astype(int)

    actual = y_test.to_numpy()

    tp = int(((actual == 1) & (predictions == 1)).sum())
    tn = int(((actual == 0) & (predictions == 0)).sum())
    fp = int(((actual == 0) & (predictions == 1)).sum())
    fn = int(((actual == 1) & (predictions == 0)).sum())

    accuracy = (tp + tn) / len(actual)
    precision = tp / max(tp + fp, 1)
    recall = tp / max(tp + fn, 1)
    f1 = (
        2 * precision * recall
        / max(precision + recall, 1e-12)
    )

    metrics = {
        "Model": name,
        "Accuracy": accuracy,
        "Precision": precision,
        "Recall": recall,
        "F1 Score": f1,
        "ROC-AUC": calculate_auc(actual, probabilities),
        "Confusion Matrix": [[tn, fp], [fn, tp]],
    }

    results.append(metrics)
    print(json.dumps(metrics, indent=4))


# 7. Compare models
comparison = pd.DataFrame(results)

comparison.to_csv(
    ARTIFACTS / "supplier_model_comparison.csv",
    index=False,
)

print("\n========== MODEL COMPARISON ==========")

print(
    comparison[
        [
            "Model",
            "Accuracy",
            "Precision",
            "Recall",
            "F1 Score",
            "ROC-AUC",
        ]
    ].to_string(index=False)
)

print("\nComparison saved to:")
print(ARTIFACTS / "supplier_model_comparison.csv")

# 7. Compare models
comparison = pd.DataFrame(results)

comparison.to_csv(
    ARTIFACTS / "supplier_model_comparison.csv",
    index=False,
)

print("\n========== MODEL COMPARISON ==========")

print(
    comparison[
        [
            "Model",
            "Accuracy",
            "Precision",
            "Recall",
            "F1 Score",
            "ROC-AUC",
        ]
    ].to_string(index=False)
)

best_model = comparison.loc[
    comparison["ROC-AUC"].idxmax(), "Model"
]

print("\nBest model based on ROC-AUC:", best_model)

print(
    "\nComparison saved to:",
    ARTIFACTS / "supplier_model_comparison.csv",
)
