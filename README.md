# ProcureX — AI-Powered Procurement Decision Support & Supplier Risk Prediction System

An integrated procurement decision-support system for the **Automobile and Automotive Industry** following the workflow:

**PREDICT → RECOMMEND → STRESS-TEST → SIMULATE → EXPLAIN**

---

## Project Structure

```text
ProcureX/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI entrypoint
│   │   ├── config.py        # Pydantic Settings loader (.env)
│   │   ├── database.py      # SQLAlchemy PostgreSQL setup (Stage 2)
│   │   ├── models/          # ORM models (Stage 2)
│   │   ├── schemas/         # Pydantic schemas (Stage 2)
│   │   ├── routes/          # Modular REST API routers (Stage 2+)
│   │   ├── services/        # ETL, decision engine, simulation, reports
│   │   ├── ml/              # LSTM, XGBoost, Random Forest, SHAP
│   │   └── utils/           # Validation, logging, helpers
│   ├── artifacts/
│   │   ├── models/          # Saved .keras / .joblib model files
│   │   └── reports/         # Generated CSV / PDF reports
│   ├── tests/               # Pytest automated tests
│   ├── .env                 # Local config (ignored by Git)
│   ├── .env.example         # Environment variable template
│   ├── .gitignore
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── .env.example
├── dataset/                 # Existing raw datasets (preserved untouched)
│   ├── commodity_prices/
│   ├── purchase_orders/
│   ├── supplier_data/
│   └── supply_chain/
├── documentation/
├── docker-compose.yml       # Optional local PostgreSQL 16 container
├── .gitignore
└── README.md
```

---

## Discovered Datasets (Stage 1 Inspection)

| Folder / File | Rows / Coverage | Notes |
| --- | --- | --- |
| `dataset/commodity_prices/world_bank_monthly_prices.xlsx.xlsx` | `Monthly Prices` sheet (809 rows, through `2026M11`, updated Dec 2, 2026) | Has `Aluminum`, `Copper`, `Rubber, TSR20 **`, `Rubber, RSS3`, and `Iron ore, cfr spot` (no direct finished-steel column; iron ore is the upstream proxy). Double `.xlsx.xlsx` extension preserved. |
| `dataset/commodity_prices/world_bank_annual_prices.xlsx.xlsx` | `Annual Prices (Nominal)` & `(Real)` | Used for long-term analysis only; never mixed directly with monthly series. |
| `dataset/supplier_data/suppliers.csv` | 500 suppliers | Columns: `Supplier_ID, Supplier_Name, Country, Commodity, Risk_Level` (322 Low, 134 Medium, 44 High). No `Unit_Price` or `Quality_Rating` columns. |
| `dataset/supplier_data/purchase_orders.csv` | 20,000 POs (`2025-01-01` to `2026-07-04`) | Columns: `PO_Number, Supplier_ID, Material_Number, Order_Date, Quantity, Unit_Price, Plant, Buyer, Spend`. |
| `dataset/supplier_data/deliveries.csv` | 20,000 records (15,547 Late, 4,453 On Time) | Columns: `PO_Number, Requested_Date, Actual_Date, Delivery_Status`. |
| `dataset/purchase_orders/` | Empty | Preserved as-is; PO data currently lives in `dataset/supplier_data/purchase_orders.csv`. |
| `dataset/supply_chain/DataCoSupplyChainDataset.csv` | 180,519 rows, 53 cols (~95.9 MB, Latin-1) | Generic supply-chain shipment dataset; used for shipment-level delay risk only (clearly separated from automotive supplier risk). |

---

## Environment Requirements

- **Python**: `3.11` or `3.12` strongly recommended for full TensorFlow/Keras (LSTM) + SHAP wheel compatibility.
  > **Note:** This machine currently has **Python 3.14.6** installed. FastAPI, SQLAlchemy, Pandas, Scikit-learn, and XGBoost can be installed, but official TensorFlow wheels on Windows typically require Python 3.11/3.12.
- **Node.js**: v18+ (verified `v26.13.1`, npm `11.20.0`)
- **PostgreSQL**: 14+ (not currently installed locally on Windows; Docker is available)

---

## Setup & Installation

### 1. Database (PostgreSQL)

**Option A — Using Docker (easiest, Docker is installed):**
```powershell
cd C:\Users\anish\ProcureX
docker compose up -d
```

**Option B — Local PostgreSQL Installation:**
1. Install PostgreSQL 16 from https://www.postgresql.org/download/windows/
2. Create a database named `procurex_db`.
3. Update `DATABASE_URL` in `backend/.env` with your real username and password.

### 2. Backend (FastAPI)

```powershell
cd C:\Users\anish\ProcureX\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

*(If TensorFlow fails to install on Python 3.14, install Python 3.12 and recreate `.venv` with `py -3.12 -m venv .venv`.)*

Start the backend server:
```powershell
uvicorn app.main:app --reload --port 8000
```

- API root: http://localhost:8000
- Health check: http://localhost:8000/api/health
- Swagger UI: http://localhost:8000/docs

### 3. Frontend (React + Vite + TypeScript)

```powershell
cd C:\Users\anish\ProcureX\frontend
Copy-Item .env.example .env
npm install
npm run dev
```

- Frontend app: http://localhost:5173

---

## Model Training (Implemented in Stage 4)

Training scripts for LSTM (TensorFlow/Keras), XGBoost forecasting, Random Forest supplier risk, and XGBoost supplier risk will be added and documented in Stage 4.

---

## Security Notes

- Never commit `backend/.env` or `frontend/.env` to Git.
- Never place `TWELVE_DATA_API_KEY` or database credentials in frontend `VITE_*` variables.
- World Bank Pink Sheet files are historical series — not live market feeds.

---

## Development Roadmap

- [x] **Stage 1** – Workspace inspection, folder scaffold, `.env`, `.env.example`, `.gitignore`, `requirements.txt`, Vite/React init, `README.md`
- [ ] **Stage 2** – Backend FastAPI + PostgreSQL ORM models & CRUD routes
- [ ] **Stage 3** – Data Engineering ETL pipeline & monitoring
- [ ] **Stage 4** – ML & DL models (LSTM, XGBoost, Random Forest)
- [ ] **Stage 5** – Integrated Procurement Decision Engine
- [ ] **Stage 6** – Stress-testing, Monte Carlo simulation, Baseline comparison & SHAP
- [ ] **Stage 7** – All 12 Frontend dashboard pages integrated with API
- [ ] **Stage 8** – Automated testing, verification & final documentation

### Future Scope (Out of Current Implementation)
- Agentic AI supplier negotiation with human approval
- Digital Twin supply chain simulation
- Generative AI reports in Tamil and English
- ESG and carbon-aware procurement
- Self-healing supply chain & automated backup switching
- ERP integration & IoT shipment tracking
