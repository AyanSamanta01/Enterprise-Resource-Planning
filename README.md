# Development of ERP to Show Market Price & Availability of Different Products & Predict Future Price (PulseERP)

**Group Number:** 49 · **Academic Context:** B.Tech in CSE (4th Year, 7th Semester)  
**Internal Guide:** Prof. Banani Saha (Professor & Dean, Dept. of CSE)  
**Full Presentation & Report Docs:** [PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md) · **Developer Context:** [CONTEXT.md](./CONTEXT.md)

---

## 1. Project Overview & Topic Alignment

**PulseERP** is a product-centric **Enterprise Resource Planning (ERP)** platform designed to solve three linked procurement and market-intelligence challenges for different products:

| Project Objective | What the System Delivers |
|---|---|
| **Product Catalog** | Manage diverse products (`SKU`, `name`, `category`, `unit`, `reorderLevel`, `targetSafetyStock`) with search, filter, sorting, and pagination. |
| **Product Availability** | Track live product stock across suppliers with automated `IN_STOCK`, `LOW_STOCK`, and `OUT_OF_STOCK` calculation and MongoDB ACID-transactional movements/reservations. |
| **Product Market Price** | Maintain single & bulk historical market prices per product, compare multi-vendor quotes, rank **Best Quote** suppliers, and inspect `30D`/`60D`/`90D`/`180D` price trends. |
| **Future Price Prediction** | Train ML forecasting models **per product** using walk-forward validation (`TimeSeriesSplit`), predict `7`/`14`/`30`-day prices with confidence intervals, and compute `BUY_NOW` / `WAIT` / `HOLD` procurement signals. |

---

## 2. Three-Tier Decoupled Architecture

```mermaid
flowchart LR
    U["User (ADMIN / MANAGER / VIEWER)"] --> FE["Frontend: React 19 + Vite + DaisyUI v5 + Recharts"]
    FE -->|"/api/v1 REST + JWT"| BE["Backend: Node.js + Express (ESM) + Mongoose"]
    BE -->|"ACID Transactions & Registry"| DB[("MongoDB Atlas Cloud")]
    BE -->|"HTTP /train & /predict + Fallback"| ML["ML Service: Python 3.12 + FastAPI + scikit-learn"]
    ML --> ART[(".joblib Models & .meta.json")]
    BE -->|"Gmail Verification Links"| MAIL["Apps Script Webhook / SMTP"]
```

1. **Frontend (`frontend/`)** — React 19 (JavaScript `.jsx` / `.js`), Vite, Tailwind CSS v4, DaisyUI v5, Zustand, React Hook Form, Recharts  
   Role-aware UI featuring a Liquid Glass sliding Login/Register page (with role selector, hover shine buttons, field-lock `Loading.....` state, and top-of-page alerts), plus a **subtle Claymorphism + Frosted Glassmorphism** authenticated workspace (subtle rounded corners, solid high-contrast selects/options, Dark `night` & Light `corporate` theme support) with a full-width sticky top navigation bar, hamburger-to-cross animated full-height flush side drawer, waveform loading transitions (`WaveLoader` across page loads and chart-only loading with `----` metric placeholders when switching day ranges on Prices & Forecasts), floating User Profile popover (first-letter avatar, sliding dark/light theme toggle, red hover-shine Sign Out), role-locked **System & Audit** access for `MANAGER`/`VIEWER` accounts, **Admin & Audit Center** (pending `MANAGER`/`ADMIN` registration approval workflow, fixed-column RBAC User Management with locked self-role, inline `Pending...` / `Apply` / `Cancel` -> `Role Active` workflow, same-role warning banner, and **Recent Audit Logs** top-right CSV Export/Download with `Date to Date`, `1 Month`, `3 Months`, `6 Months` durations), dedicated Account Settings page, Email Verification page, Dashboard KPIs, Products & Availability ledger, Multi-Vendor Market Price Comparison, and ML Price Forecasting charts.
2. **Core ERP Backend (`backend/`)** — Node.js, Express (JavaScript ES Modules), Mongoose ODM, MongoDB Atlas  
   JWT access/refresh token rotation (`refresh_tokens` with TTL index), role-based signup approval (`MANAGER`/`ADMIN` queued for Admin approval before Gmail verification link is dispatched; `VIEWER` verified immediately), 24h email verification tokens (`email_verification_tokens`) delivered via Google Apps Script HTTPS webhook (`GMAIL_WEBHOOK_URL`) or Gmail SMTP (`nodemailer`), self-service profile updates & confirmed account deletion (`GET/PATCH/DELETE /api/v1/auth/me`), RBAC (`ADMIN`, `MANAGER`, `VIEWER`) with `403` self-role modification guard, Zod request validation, ACID stock transactions (`mongoose.startSession()`), deterministic availability calculation, audit logging & date-ranged CSV export (`/api/v1/audit-logs/export.csv`), ML model metadata registry (`ml_model_registry`), CSV reports, OpenAPI 3.0 spec, and scheduled cron jobs (`node-cron`).
3. **ML Forecasting Service (`ml-service/`)** — Python 3.12, FastAPI, scikit-learn, pandas, joblib  
   Chronological daily resampling, 23 causal lag/rolling/momentum/calendar/supply features, `TimeSeriesSplit` walk-forward validation benchmarked against Naive lag-1 baseline, drift-residual training (`HistGradientBoostingRegressor`, `GradientBoostingRegressor`, `RandomForestRegressor`, `RidgeDriftRegressor`, plus optional `LightGBMRegressor`), residual quantile prediction intervals, `RollingTrendFallback` for `< 35` daily samples, and procurement signals (`BUY_NOW`, `WAIT`, `HOLD`).

---

## 3. Prerequisites

- **Node.js** >= 20 (tested with Node `v24.21.0`)
- **MongoDB Atlas** cluster (or Replica Set connection string)
- **Python 3.12** (recommended for prebuilt `pydantic-core`, `numpy`, `pandas`, and `scikit-learn` wheels) with `pip` / `venv`

---

## 4. Local Setup & Running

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

## 5. Demo Accounts (Seeded)

| Role | Email | Password | Permissions |
|---|---|---|---|
| `ADMIN` | `admin@erp.local` | `Admin@123` | Full access, product deletion, elevated registration approvals, user role management, audit export |
| `MANAGER` | `manager@erp.local` | `Manager@123` | Create/edit products, stock movements, price logs, train & generate ML forecasts |
| `VIEWER` | `viewer@erp.local` | `Viewer@123` | Read-only dashboards, availability views, price charts, forecasts, CSV exports |

---

## 6. Key API Endpoints

- `GET /api/v1/health`, `GET /api/v1/openapi.json` — System health check & OpenAPI 3.0.3 spec
- `POST /api/v1/auth/register`, `POST /api/v1/auth/verify-email`, `POST /api/v1/auth/resend-verification`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/change-password`
- `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me`, `DELETE /api/v1/auth/me`, `GET /api/v1/auth/users`, `POST /api/v1/auth/users/:id/approve`, `POST /api/v1/auth/users/:id/reject`, `PATCH /api/v1/auth/users/:id/role`
- `GET /api/v1/suppliers`, `GET /api/v1/suppliers/:id`, `POST /api/v1/suppliers`, `PATCH /api/v1/suppliers/:id`, `DELETE /api/v1/suppliers/:id`
- `GET /api/v1/products`, `GET /api/v1/products/:id`, `POST /api/v1/products`, `PATCH /api/v1/products/:id`, `DELETE /api/v1/products/:id`
- `GET /api/v1/inventory/overview`, `GET /api/v1/inventory/movements`, `POST /api/v1/inventory/movements`, `POST /api/v1/inventory/reservations`, `GET /api/v1/inventory/:productId/movements`
- `POST /api/v1/prices`, `POST /api/v1/prices/bulk`, `GET /api/v1/prices/:productId/history`, `GET /api/v1/prices/:productId/vendors`
- `GET /api/v1/forecasts/models`, `POST /api/v1/forecasts/train`, `POST /api/v1/forecasts/:productId/generate`, `GET /api/v1/forecasts/:productId/latest`
- `GET /api/v1/dashboard/kpis`, `GET /api/v1/audit-logs`, `GET /api/v1/audit-logs/export.csv`
- `GET /api/v1/reports/inventory.csv`, `GET /api/v1/reports/forecasts.csv`

---

## 7. Future Scope

- **Purchase Orders (PO) & Goods Receipt Notes (GRN):** Auto-generate draft POs for the **Best Quote** vendor directly from ML `BUY_NOW` signals and close receipts into `RESTOCK` movements.
- **Multi-Warehouse & Multi-Tenant Isolation:** Per-branch stock availability and localized freight-adjusted pricing across organizations.
- **Direct Quantile Forecasting & Conformal Calibration:** Upgrade ML models with direct multi-horizon quantile prediction (`P10`/`P50`/`P90`) + `Optuna` hyperparameter tuning and `statsforecast` ensembles.
- **Predicted vs. Actual Drift Monitoring:** Compare past `PriceForecast` records against incoming actual market prices to trigger automatic retraining when MAPE degrades.
- **Enterprise Scaling & CI/CD:** Redis distributed cache + BullMQ background ML queues, `httpOnly` refresh cookies, `pytest` ML unit tests, Playwright E2E coverage, and OpenTelemetry/Prometheus metrics.

> See [PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md) for full ER diagrams, sequence flows, ML equations, and viva Q&A.
