# Market Price, Availability & Price Forecasting ERP (PulseERP)

**Group Number:** 49 · **Academic Context:** B.Tech in CSE (4th Year, 7th Semester)  
**Internal Guide:** Prof. Banani Saha (Professor & Dean, Dept. of CSE)

---

## 1. Architecture Overview

This project uses a **three-tier decoupled architecture**:

1. **Frontend (`frontend/`)** — React 19 (JavaScript `.jsx` / `.js`), Vite, Tailwind CSS v4, DaisyUI v5, Zustand, React Hook Form, Recharts  
   Role-aware UI featuring a Liquid Glass sliding Login/Register page (with role selector, hover shine buttons, field-lock `Loading.....` state, and top-of-page alerts), sticky top navigation bar with hamburger collapsible drawer, floating User Profile popover (first-letter avatar, sliding dark/light theme toggle, red hover-shine Sign Out), dedicated Account Settings page (full name, DOB, phone, complete address, locked email/role, password change, and confirmed permanent account deletion), Email Verification page, Dashboard KPIs, Products & Inventory ledger, Multi-Vendor Market Price Comparison, and ML Price Forecasting charts.
2. **Core ERP Backend (`backend/`)** — Node.js, Express (JavaScript ES Modules), Mongoose ODM, MongoDB Atlas  
   JWT access/refresh token rotation (`refresh_tokens` with TTL index), 24h email verification tokens (`email_verification_tokens`) delivered via Google Apps Script HTTPS webhook (`GMAIL_WEBHOOK_URL`) or Gmail SMTP (`nodemailer`), self-service profile updates & confirmed account deletion (`GET/PATCH/DELETE /api/v1/auth/me`), RBAC (`ADMIN`, `MANAGER`, `VIEWER`), Zod request validation, ACID stock transactions (`mongoose.startSession()`), deterministic availability calculation, audit logging, ML model metadata registry (`ml_model_registry`), CSV exports, OpenAPI 3.0 spec, and scheduled cron jobs (`node-cron`).
3. **ML Forecasting Service (`ml-service/`)** — Python 3.12, FastAPI, scikit-learn, pandas, joblib  
   Chronological daily resampling, causal lag/rolling/momentum/calendar/supply feature engineering, `TimeSeriesSplit` walk-forward validation benchmarked against Naive lag-1 baseline, drift-residual gradient boosting (`HistGradientBoostingRegressor`, `GradientBoostingRegressor`, `RandomForestRegressor`, `Ridge`), residual quantile prediction intervals, and procurement signals (`BUY_NOW`, `WAIT`, `HOLD`).

---

## 2. Prerequisites

- **Node.js** >= 20 (tested with Node `v24.21.0`)
- **MongoDB Atlas** cluster (or Replica Set connection string)
- **Python 3.12** (recommended for prebuilt `pydantic-core`, `numpy`, `pandas`, and `scikit-learn` wheels) with `pip` / `venv`

---

## 3. Local Setup & Running

### Step 1: MongoDB Atlas Cluster
Create a MongoDB Atlas cluster, allow your IP in Network Access, and copy your `mongodb+srv://...` connection string.

### Step 2: Core Backend (`backend/`)
```powershell
cd backend
copy .env.example .env
# Edit .env with your MONGODB_URI, JWT secrets, and GMAIL_WEBHOOK_URL / SMTP settings
npm install
npm run db:indexes
npm run seed
npm run dev
```
Backend runs at `http://localhost:5000` (`/api/v1/...`), and integration tests run with `npm test` (`vitest run`).

### Step 3: Python ML Service (`ml-service/`)
```powershell
cd ml-service
copy .env.example .env
py -3.12 -m venv .venv
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
# First-time dependency install:
# .\.venv\Scripts\pip.exe install -r requirements.txt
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

- `GET /api/v1/health`, `GET /api/v1/openapi.json` — System health check & OpenAPI 3.0.3 spec
- `POST /api/v1/auth/register`, `POST /api/v1/auth/verify-email`, `POST /api/v1/auth/resend-verification`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/change-password`
- `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me`, `DELETE /api/v1/auth/me`, `GET /api/v1/auth/users`, `PATCH /api/v1/auth/users/:id/role`
- `GET /api/v1/suppliers`, `GET /api/v1/suppliers/:id`, `POST /api/v1/suppliers`, `PATCH /api/v1/suppliers/:id`, `DELETE /api/v1/suppliers/:id`
- `GET /api/v1/products`, `GET /api/v1/products/:id`, `POST /api/v1/products`, `PATCH /api/v1/products/:id`, `DELETE /api/v1/products/:id`
- `GET /api/v1/inventory/overview`, `GET /api/v1/inventory/movements`, `POST /api/v1/inventory/movements`, `POST /api/v1/inventory/reservations`, `GET /api/v1/inventory/:productId/movements`
- `POST /api/v1/prices`, `POST /api/v1/prices/bulk`, `GET /api/v1/prices/:productId/history`, `GET /api/v1/prices/:productId/vendors`
- `GET /api/v1/forecasts/models`, `POST /api/v1/forecasts/train`, `POST /api/v1/forecasts/:productId/generate`, `GET /api/v1/forecasts/:productId/latest`
- `GET /api/v1/dashboard/kpis`, `GET /api/v1/audit-logs`
- `GET /api/v1/reports/inventory.csv`, `GET /api/v1/reports/forecasts.csv`
