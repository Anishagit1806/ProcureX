PROCUREX — TRAINED ML INTEGRATION PATCH
=========================================

WHAT THIS PATCH CONNECTS
1. Material Price Forecasting:
   - Trained XGBoost regressors for Aluminum, Copper, Steel feedstock proxy, and Rubber TSR20.
   - Forecast horizons: 1, 3, or 6 months.
   - Shows actual model predictions and chronological holdout MAE/RMSE/MAPE.
   - MA-3 and EMA-6 remain visible only as statistical comparison baselines.

2. Shipment Risk Prediction:
   - Keeps the existing trained DataCo XGBoost classifier.
   - Adds a "Predict Real Dataset Sample" button that fetches a real DataCo record from the backend and returns a prediction.

3. CORS:
   - Allows the Vite frontend on localhost/127.0.0.1 ports 5173 and 5174.

IMPORTANT DATA HONESTY
- The DataCo classifier predicts shipment-level late-delivery risk, not automotive supplier risk.
- Steel forecast uses the World Bank iron-ore price series as an upstream feedstock proxy, not finished-steel prices.
- The current supplier CSV benchmark was previously audited as having very weak/near-zero predictive signal. This patch does not mislabel heuristic supplier scores as trained ML.
- Forecast values are model estimates, not guaranteed market prices.

INSTALL
1. Extract this ZIP into C:\Users\anish\ProcureX (the project root).
2. Allow Windows to merge folders and replace the files when prompted.
3. Keep the existing dataset folder and backend virtual environment.

RESTART BACKEND
Open PowerShell:
  cd C:\Users\anish\ProcureX\backend
  .\.venv\Scripts\Activate.ps1
  uvicorn app.main:app --reload

The backend must be running at http://127.0.0.1:8000.

FRONTEND
Keep the existing Vite terminal running. If it is stopped:
  cd C:\Users\anish\ProcureX\frontend
  npm run dev

Open the exact Vite URL shown in the terminal (the user previously had http://localhost:5174).

VERIFY
- Open http://127.0.0.1:8000/docs
- GET /api/ml/commodity-forecast?commodity=Aluminum&horizon=3
- In ProcureX, open Material Price Forecasting. Select a commodity and 1M/3M/6M.
- Open Shipment Risk Prediction and click "Predict Real Dataset Sample".

EXPECTED TESTED EXAMPLE (Aluminum, 3 months)
- 2026M12: 3091.7996
- 2027M01: 2934.0889
- 2027M02: 2934.6963
Holdout MAPE: 5.97% (chronological 85%/15% evaluation).

EXPECTED TESTED EXAMPLE (DataCo row index 0)
- Low Late-Delivery Risk
- Estimated probability: 40.11%
- Validation ROC-AUC: 0.7428

REPRODUCING COMMODITY TRAINING
From backend/ with the backend venv active:
  python -m ml.train_commodity_xgboost

This regenerates the four commodity model JSON files and metadata from the existing World Bank monthly workbook.
