# Market Price, Availability & Price Forecasting ERP (PulseERP)

**Group Number:** 49 · **Academic Context:** B.Tech in CSE (4th Year, 7th Semester)  
**Internal Guide:** Prof. Banani Saha (Professor & Dean, Dept. of CSE)

---

## 1. Architecture Overview

This project uses a **three-tier decoupled architecture**:

1. **Frontend (`frontend/`)** — React 19, TypeScript, Vite, Tailwind CSS, Recharts  
   Role-aware UI for Dashboard KPIs, Products & Inventory ledger, Multi-Vendor Market Price Comparison, and ML Price Forecasting with confidence bands and procurement recommendations.
2. **Core ERP Backend (`backend/`)** — Node.js, Express, TypeScript, Mongoose ODM, MongoDB Atlas  
   JWT access/refresh token rotation (`refresh_tokens` with TTL index), RBAC (`ADMIN`, `MANAGER`, `VIEWER`), Zod request validation, ACID stock transactions (`mongoose.startSession()`), deterministic availability calculation, audit logging, ML model metadata registry (`ml_model_registry`), CSV exports, OpenAPI 3.0 spec, and scheduled cron jobs (`node-cron`).
3. **ML Forecasting Service (`ml-service/`)** — Python, FastAPI, scikit-learn, pandas, joblib  
   Chronological daily resampling, causal lag/rolling/momentum/calendar/supply feature engineering, `TimeSeriesSplit` walk-forward validation benchmarked against Naive lag-1 baseline, drift-residual gradient boosting (`HistGradientBoostingRegressor`, `GradientBoostingRegressor`, `RandomForestRegressor`, `Ridge`), residual quantile prediction intervals, and procurement signals (`BUY_NOW`, `WAIT`, `HOLD`).

---

## 2. Prerequisites

- **Node.js** >= 20 (tested with Node `v24.21.0`)
- **MongoDB Atlas** cluster (or Replica Set connection string)
- **Python** >= 3.10 with `pip` / `venv`

---

## 3. Local Setup & Running

### Step 1: MongoDB Atlas Cluster
Create a MongoDB Atlas cluster, allow your IP in Network Access, and copy your `mongodb+srv://...` connection string.

### Step 2: Core Backend (`backend/`)
```powershell
cd backend
copy .env.example .env
# Edit .env with your MONGODB_URI & strong JWT secrets
npm install
npm run db:indexes
npm run seed
npm run dev
```
Backend runs at `http://localhost:5000` (`/api/v1/...`).

### Step 3: Python ML Service (`ml-service/`)
```powershell
cd ml-service
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
ML service runs at `http://localhost:8000` (`GET /health`, `POST /train`, `POST /predict`).

### Step 4: Frontend (`frontend/`)
```powershell
cd frontend
copy .env.example .env
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

---

## 4. Demo Accounts (Seeded)

| Role | Email | Password | Permissions |
|---|---|---|---|
| `ADMIN` | `admin@erp.local` | `Admin@123` | Full access, product deletion, user role management |
| `MANAGER` | `manager@erp.local` | `Manager@123` | Create/edit products, stock movements, price logs, train & generate ML forecasts |
| `VIEWER` | `viewer@erp.local` | `Viewer@123` | Read-only dashboards, price charts, forecasts, CSV exports |

---

## 5. Key API Endpoints

- `GET /api/v1/health` — Database & ML service health check
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`
- `GET /api/v1/products`, `GET /api/v1/products/:id`, `POST /api/v1/products`, `PATCH /api/v1/products/:id`, `DELETE /api/v1/products/:id`
- `GET /api/v1/inventory/overview`, `POST /api/v1/inventory/movements`, `GET /api/v1/inventory/:productId/movements`
- `POST /api/v1/prices`, `GET /api/v1/prices/:productId/history`, `GET /api/v1/prices/:productId/vendors`
- `POST /api/v1/forecasts/train`, `POST /api/v1/forecasts/:productId/generate`, `GET /api/v1/forecasts/:productId/latest`
- `GET /api/v1/dashboard/kpis`
- `GET /api/v1/reports/inventory.csv`, `GET /api/v1/reports/forecasts.csv`
