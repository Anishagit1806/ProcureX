
import json
import urllib.request
import pandas as pd

from app.ml.dataco_predictor import INPUT_FEATURES

DATASET = "../dataset/supply_chain/DataCoSupplyChainDataset.csv"

# Load one real shipment record
df = pd.read_csv(DATASET, encoding="latin1")

record = df.loc[0, INPUT_FEATURES]

# Preserve numeric and categorical data types
payload = json.loads(record.to_json())

# Send the record to the running FastAPI endpoint
data = json.dumps(payload).encode("utf-8")

request = urllib.request.Request(
    "http://127.0.0.1:8000/api/ml/shipment-risk",
    data=data,
    headers={"Content-Type": "application/json"},
    method="POST",
)

with urllib.request.urlopen(request) as response:
    result = json.loads(response.read().decode("utf-8"))

print("\nPROCUREX SHIPMENT RISK PREDICTION")
print("--------------------------------")
print("Prediction:", result["prediction"])
print("Risk Probability:", result["risk_probability"], "%")
print("Model:", result["model"])
print("Dataset:", result["dataset"])
print("Validation AUC:", result["validation_auc"])
