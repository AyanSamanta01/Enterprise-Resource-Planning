# Development of ERP to Show the Market Price and Availability of Different Products & Also Predicting Future Price of Product (PulseERP)

> **Comprehensive Technical, Academic & Presentation Documentation**  
> **Program:** B.Tech in Computer Science & Engineering (4th Year, 7th Semester)  
> **Project Group:** Group 49  
> **Internal Guide:** Prof. Banani Saha (Professor & Dean, Dept. of CSE)  
> **Team Members:** Ronit Rajak (`23CS2031039`), Akash Paul (`23CS2041002`), Suman Bera (`23CS2031039`), Sahel Mallick (`23CS2031041`), Roshni Shaw (`23CS2031040`)

---

## 1. Abstract & Executive Overview

Industrial and commercial procurement teams routinely suffer from fragmented data: product catalogs live in one spreadsheet, supplier availability in phone/email threads, historical market price fluctuations in isolated invoices, and future purchase timing relies purely on intuition.

**PulseERP** is a full-stack, three-tier **Product Intelligence & Price Forecasting ERP** designed specifically around three tightly connected pillars of the project title:

1. **Product Catalog & Multi-Vendor Availability:** Centralizes every product (`Product`) with real-time supplier-level stock availability (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`), reorder thresholds, safety stock targets, and ACID-transactional stock movement/reservation ledgers.
2. **Product Market Price Intelligence:** Tracks time-series market prices per product and supplier (`MANUAL_ENTRY`, `SUPPLIER_FEED`, `MARKET_SURVEY`), computes period analytics (current price, period average, low/high, % change), and ranks vendors by quoted price, availability, and reliability (**Best Quote** badge).
3. **ML Future Price Forecasting & Procurement Decisioning:** Trains and benchmarks multiple time-series ML estimators **per product** using walk-forward validation (`TimeSeriesSplit`), forecasts `7`, `14`, or `30`-day future prices with `10th`–`90th` percentile confidence intervals, and generates actionable procurement recommendations (`BUY_NOW`, `WAIT`, `HOLD`).

---

## 2. Problem Statement & Topic Alignment

### 2.1 Why Traditional Inventory Tools Fall Short
Conventional inventory apps only answer *"How many units are in the warehouse today?"*. They fail to answer:
* **Which supplier** currently has the product available at the **lowest reliable market price**?
* **How volatile** has a product's market price been over the last `30`, `60`, `90`, or `180` days?
* **Should procurement buy today or defer bulk buying** based on data-driven `7–30` day future price forecasts?

### 2.2 Direct Alignment Between ERP Modules & Project Topic

| Project Title Pillar | Implemented System Component | Real User Outcome |
|---|---|---|
| **Different Products** | `Product` catalog (`products/` module, `ProductsPage`) | Manage SKUs, categories, units, reorder levels, safety stock targets, search, filter, and sort across diverse commodities (Metals, Polymers, Construction, Electronics, etc.). |
| **Availability of Products** | `InventoryItem` + `InventoryMovement` + `availability.js` | Deterministic `IN_STOCK` / `LOW_STOCK` / `OUT_OF_STOCK` computation per product across suppliers, atomic restocks/issues/reservations inside MongoDB ACID transactions, and scheduled low-stock scans. |
| **Market Price of Products** | `PriceHistory` + `PriceAlert` + `Notification` (`prices/` & `notifications/`, `PricesPage`, `NotificationBell`) | Single & bulk (`<= 500` records) market price ingestion, historical price trends (`30D`/`60D`/`90D`/`180D`), Best Quote ranking, and **real-time per-user Target Price & Lowest Historical Rate alerts** pushed over SSE + Web Audio chime + Gmail. |
| **Predicting Future Price of Product** | `ml-service/` + `MlModelRegistry` + `PriceForecast` (`ForecastsPage`) | Automated multi-model training, walk-forward validation (`MAE`, `RMSE`, `MAPE`, `Directional Accuracy`), multi-horizon forecasting (`7`/`14`/`30` days), confidence bands, and `BUY_NOW`/`WAIT`/`HOLD` recommendations. |

> **Important Clarification (Products vs. Stocks):** Inventory/stock tracking in PulseERP is **product-centric**—not generic financial or warehouse-only stockkeeping. Every stock record (`InventoryItem`), price point (`PriceHistory`), vendor comparison, and ML forecast (`PriceForecast`, `MlModelRegistry`) is bound to a `Product` (`productId`) so users can evaluate **availability + market price + future price trajectory together for any product**.

---

## 3. System Objectives

1. Provide a **role-aware web workspace** (`ADMIN`, `MANAGER`, `VIEWER`) with automatic default Admin bootstrap (`admin@gmail.com`), secure registration, Gmail verification, Admin approval gating for elevated roles (`MANAGER`/`ADMIN`), rejected-case role locking until explicitly reopened, self-service account management, and RBAC enforcement.
2. Track **real-time availability** of products across multiple suppliers with transactional stock movements and reservations using MongoDB Replica Set ACID transactions.
3. Maintain **historical market price intelligence & real-time alerts** with interactive trend visualizations, multi-vendor price/reliability comparisons, and SSE-driven personal Target Price / Lowest Rate notifications (with synthesized Web Audio chime & optional Gmail delivery) routed strictly to each alert creator.
4. Deliver an **automated Machine Learning forecasting engine** that avoids data leakage, benchmarks candidate algorithms against a Naive baseline, persists trained `.joblib` artifacts alongside MongoDB metrics, and degrades gracefully via deterministic statistical fallbacks if a product has sparse history (`< 35` daily points) or if the ML service is offline.
5. Maintain full **enterprise auditability** with structured request tracing (`X-Request-Id`), persistent `audit_logs`, and date-ranged CSV exports (`Date to Date`, `1 Month`, `3 Months`, `6 Months`).

---

## 4. Decoupled Three-Tier Architecture

The system separates UI presentation, ERP business transactions, and numerical ML computation into three independent services:

```mermaid
flowchart LR
    U["Browser User (ADMIN / MANAGER / VIEWER)"] --> FE["React 19 + Vite Frontend (Tailwind v4 + DaisyUI v5 + Zustand + Recharts)"]
    FE -->|"REST JSON + JWT Bearer Token (/api/v1)"| BE["Node.js + Express.js Backend (JavaScript ESM + Mongoose ODM + Zod + Cron)"]
    BE -->|"ACID Transactions + Queries + Model Registry"| DB[("MongoDB Atlas Cloud (14 Collections + Indexes)")]
    BE -->|"HTTP POST /train & /predict (Retry + Timeout + Fallback)"| ML["Python 3.12 FastAPI ML Service (scikit-learn + pandas + joblib)"]
    ML -->|"Save & Load .joblib + .meta.json"| ART[("ml-service/artifacts/")]
    BE -->|"24h Verification Links"| MAIL["Gmail Delivery (Apps Script Webhook / SMTP)"]
```

### Technology Stack Summary

| Layer | Technologies Used | Key Responsibilities |
|---|---|---|
| **Frontend (`frontend/`)** | React 19 (JavaScript `.jsx`/`.js`), Vite 7, Tailwind CSS v4, DaisyUI v5, Zustand, React Hook Form + Zod, Recharts, Axios, Lucide Icons, Web Audio API | Liquid Glass auth (`LoginPage`, `VerifyEmailPage`), Hybrid Claymorphism + Frosted Glassmorphism ERP shell (`.erp-clay-shell` + opaque `.clay-popover`), live `EventSource` SSE `NotificationBell` + audio chime toggle, `PricesPage` personal alert rules, `WaveLoader` transitions, `PurchaseOrdersPage`, Live ML Accuracy/Drift Monitor, interactive charts, role-gated views |
| **Backend (`backend/`)** | Node.js (ESM), Express.js, Mongoose ODM, MongoDB Atlas, `bcryptjs`, `jsonwebtoken`, Zod, `node-cron`, `compression`, `helmet`, `express-rate-limit`, Vitest + Supertest | Default Admin startup bootstrap, auth & refresh token rotation, Admin approval & rejected-case reopen (`POST /users/:id/reopen`), real-time SSE broker (`notificationBroker.js`), personal price-alert evaluator, Gmail verification & alert emails, RBAC middleware, ACID transactions, live forecast drift evaluation, TTL cache, OpenAPI 3.0.3 spec, CSV exports |
| **ML Service (`ml-service/` — v2.0.0)** | Python 3.12, FastAPI, Pydantic v2, `scikit-learn`, `pandas`, `numpy`, `joblib`, optional `lightgbm` | Causal daily resampling, `31` engineered features, `TimeSeriesSplit` cross-validation, top-2 ensemble blending, drift-residual training, asymmetric `P10`/`P90` quantile intervals, procurement signals, optional `X-Internal-API-Key` guard, `unittest` suite |

---

## 5. End-to-End Workflows

### 5.1 Authentication, Approval & Verification Flow

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant API as Express Auth API
    participant DB as MongoDB Atlas
    actor Admin
    participant Mail as Gmail Webhook / SMTP

    User->>FE: Register (Name, Email, Password, Role)
    FE->>API: POST /api/v1/auth/register
    API->>DB: Create User (bcrypt hash, role, isEmailVerified=false)
    alt Role == VIEWER
        API->>DB: Store 24h SHA-256 EmailVerificationToken
        API->>Mail: Send verification link
        API-->>FE: 201 Created (Immediate verification email sent)
    else Role == MANAGER or ADMIN
        API->>DB: Set approvalStatus=PENDING + Log ROLE_APPLICATION_PENDING
        API-->>FE: 201 Created (Pending Admin approval)
        Admin->>FE: Open System & Audit -> Click OK
        FE->>API: POST /api/v1/auth/users/:id/approve
        API->>DB: Set approvalStatus=APPROVED + Create VerificationToken
        API->>Mail: Dispatch Gmail verification link
    end
    User->>FE: Click Gmail Link (/verify-email?token=...)
    FE->>API: POST /api/v1/auth/verify-email
    API->>DB: Mark isEmailVerified=true
    User->>FE: Login -> Receive JWT Access (15m) + Refresh Token (7d)
```

### 5.2 Product Forecast Generation Pipeline

1. **Manager/Admin** selects a product and forecast horizon (`7`, `14`, or `30` days) on `ForecastsPage` and triggers **Train / Retrain Model** or **Generate Forecast**.
2. **Express Backend** (`forecasts.service.js`) loads historical `PriceHistory` points plus live supplier inventory context (`availableQty`, `reorderLevel`, `supplierCount`) from MongoDB Atlas.
3. **Resilient ML Call (`mlClient.js`):** Sends time-series data to Python `ml-service` (`POST /predict` or `POST /train`) with `AbortSignal.timeout` and exponential backoff retries on 5xx/network errors.
4. **ML Training & Prediction:**
   * If `>= 35` daily samples exist, `ml-service` trains/uses the best estimator from `TimeSeriesSplit`, forecasts step-by-step across the horizon, and returns predictions + intervals + metrics + procurement signal.
   * If `< 35` daily samples exist, `ml-service` activates `RollingTrendFallback`.
   * If `ml-service` is unreachable, Express computes a deterministic fallback (`NODE_EWMA_TREND_FALLBACK`) so the ERP never crashes.
5. **Transactional Persistence:** Express stores the forecast horizon in `price_forecasts`, updates model metadata in `ml_model_registry`, writes an `audit_logs` entry, and invalidates dashboard caches.

---

## 6. Database Schema & Entity Relationships (`MongoDB Atlas + Mongoose`)

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : owns
    USERS ||--o{ EMAIL_VERIFICATION_TOKENS : verifies
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ PRICE_ALERTS : configures
    USERS ||--o{ AUDIT_LOGS : triggers
    PRODUCTS ||--o{ PRICE_ALERTS : watched_by
    PRODUCTS ||--o{ INVENTORY_ITEMS : stocked_via
    SUPPLIERS ||--o{ INVENTORY_ITEMS : supplies
    PRODUCTS ||--o{ INVENTORY_MOVEMENTS : tracks
    SUPPLIERS ||--o{ INVENTORY_MOVEMENTS : involved_in
    PRODUCTS ||--o{ PURCHASE_ORDERS : ordered_for
    SUPPLIERS ||--o{ PURCHASE_ORDERS : fulfills
    PRODUCTS ||--o{ PRICE_HISTORY : priced_at
    SUPPLIERS ||--o{ PRICE_HISTORY : quotes
    PRODUCTS ||--o{ PRICE_FORECASTS : predicts
    PRODUCTS ||--o| ML_MODEL_REGISTRY : registers
```

### Indexed Collections Overview (`backend/src/models/`)

| Collection | Key Fields | Indexes & Guarantees |
|---|---|---|
| `users` | `name`, `email`, `passwordHash`, `role`, `approvalStatus`, `approvedBy`, `approvedAt`, `phone`, `dob`, `address`, `isActive`, `isEmailVerified` | Unique index on `email`; default/RBAC roles (`ADMIN`, `MANAGER`, `VIEWER`) |
| `refresh_tokens` | `userId`, `tokenHash`, `expiresAt`, `revokedAt`, `userAgent` | TTL index (`expireAfterSeconds: 0`) on `expiresAt`, `{ userId: 1, tokenHash: 1 }`, `{ userId: 1, revokedAt: 1 }` |
| `email_verification_tokens` | `userId`, `tokenHash`, `expiresAt`, `usedAt` | Unique `tokenHash`, TTL index on `expiresAt`, `{ userId: 1, usedAt: 1 }` |
| `suppliers` | `name`, `contactEmail`, `phone`, `region`, `reliabilityScore` | Unique `name` |
| `products` | `sku`, `name`, `category`, `unit`, `reorderLevel`, `targetSafetyStock` | Unique `sku`, indexed `category`, text index on `name`, `sku`, `category` |
| `inventory_items` | `productId`, `supplierId`, `availableQty`, `reservedQty`, `unitCost`, `availabilityStatus`, `lastRestockedAt` | Compound unique index `{ productId: 1, supplierId: 1 }` |
| `inventory_movements` | `productId`, `supplierId`, `changeQty`, `movementType`, `reason`, `performedBy` | Index `{ productId: 1, createdAt: -1 }` |
| `purchase_orders` | `poNumber`, `productId`, `supplierId`, `quantity`, `unitPrice`, `totalAmount`, `status`, `sourceSignal`, `approvedBy`, `receivedBy` | Unique `poNumber`, `{ status: 1, createdAt: -1 }`, `{ productId: 1, createdAt: -1 }` |
| `price_history` | `productId`, `supplierId`, `price`, `currency`, `sourceType`, `recordedAt` | `{ productId: 1, recordedAt: -1 }`, `{ productId: 1, supplierId: 1, recordedAt: -1 }` |
| `price_forecasts` | `productId`, `horizonDays`, `targetDate`, `predictedPrice`, `lowerBound`, `upperBound`, `modelName`, `modelVersion`, `mape`, `recommendation` | `{ productId: 1, targetDate: 1 }`, `{ productId: 1, horizonDays: 1, targetDate: 1 }` |
| `ml_model_registry` | `productId`, `productName`, `status`, `modelName`, `modelVersion`, `artifactPath`, `metrics`, `trainedAt` | Unique `productId` |
| `audit_logs` | `userId`, `action`, `entityType`, `entityId`, `metadataJson`, `createdAt` | `{ entityType: 1, createdAt: -1 }`, `{ userId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }` |
| `notifications` | `userId`, `type`, `title`, `message`, `severity`, `isRead`, `readAt`, `link`, `metadataJson` | `{ userId: 1, isRead: 1, createdAt: -1 }`, `{ userId: 1, createdAt: -1 }` |
| `price_alerts` | `userId`, `productId`, `supplierId`, `alertType`, `direction`, `targetPrice`, `isActive`, `notifyEmail`, `lastTriggeredAt`, `lastTriggeredPrice` | `{ productId: 1, isActive: 1 }`, `{ userId: 1, productId: 1, alertType: 1, createdAt: -1 }` |

---

## 7. Machine Learning Methodology (`ml-service/`)

### 7.1 Causal Time-Series Hygiene (`features.py`)
1. Raw price entries (`PriceHistory`) are sorted chronologically and aggregated per day using the **daily median price** (plus daily min/max price spread and quote count).
2. Missing calendar dates are reindexed daily (`freq="D"`) and forward-filled **strictly causally** (`ffill(limit=7).ffill()`) so future observations never leak backward into training rows.
3. All rolling and momentum features are shifted by 1 step (`shift(1)`) relative to the prediction target.

### 7.2 Engineered Features (`31` Columns in `FEATURE_COLUMNS`)
* **Lags:** `lag_1`, `lag_3`, `lag_7`, `lag_14`, `lag_30`
* **Rolling & Exponential Moving Statistics:** `roll_mean_7`, `roll_std_7`, `roll_mean_14`, `roll_mean_30`, `roll_min_14`, `roll_max_14`, `ema_7`, `ema_14`, `volatility_14`
* **Momentum, Dispersion & Return Ratios:** `momentum_slope_7`, `pct_change_1d`, `pct_change_7d`, `price_to_roll_mean_14`, `quote_count`, `spread_pct`
* **Calendar & Procurement Cycle Seasonality:** `day_of_week`, `day_of_month`, `month`, `is_weekend`, `is_month_start`, `is_month_end`, `sin_day_of_year`, `cos_day_of_year`
* **Supply & Availability Context:** `available_qty`, `stock_to_reorder_ratio`, `supplier_count`

### 7.3 Drift-Residual Target, Ensembling & Walk-Forward Validation (`trainer.py` — v2.0.0)
* **Target Variable:** Instead of predicting raw price levels directly (which causes tree models to clip or flatten on trending series), models predict the daily **drift residual**:  
  $$\Delta y_t = P_t - P_{t-1}$$  
  and reconstruct price via $\hat{P}_t = \max(1.0,\; P_{t-1} + \widehat{\Delta y_t})$.
* **Walk-Forward Cross-Validation:** Evaluates candidates using `TimeSeriesSplit` (`n_splits` between `2` and `4`), never random shuffling.
* **Candidate Models Evaluated per Product:**
  1. `HistGradientBoostingRegressor`
  2. `GradientBoostingRegressor`
  3. `RandomForestRegressor`
  4. `RidgeDriftRegressor` (`StandardScaler` + `Ridge(alpha=5.0)`)
  5. `LightGBMRegressor` (automatically included when `lightgbm` is installed)
  6. `WeightedTop2Ensemble` (`60% / 40%` `VotingRegressor` blend of top-2 estimators, promoted automatically when out-of-fold ensemble RMSE beats all single estimators)
* **Baseline Benchmark & Quantile Bundles:** Computes out-of-fold **MAE**, **RMSE**, **MAPE**, and **Directional Accuracy** against a **Naive (`lag_1`) baseline**, trains dedicated **asymmetric P10/P90 quantile regressors** (`HistGradientBoostingRegressor(loss="quantile")`) alongside empirical validation residual quantiles (`residual_q10`, `residual_q90`), and saves the bundle in `.joblib` + `.meta.json`.

### 7.4 Multi-Step Forecasting, Drift Telemetry & Procurement Signal Formula (`predictor.py`)
* Generates `h = 1..horizon_days` predictions recursively with horizon damping and asymmetric quantile + $\sqrt{h}$-scaled prediction bands (`lower_bound`, `upper_bound`).
* **Live Accuracy & Drift Evaluation (`GET /api/v1/forecasts/:productId/accuracy`):** Matches stored `PriceForecast` predictions against incoming actual `PriceHistory` prices on overlapping dates, computing **Live Realized MAE/MAPE** and raising `DRIFT_WARNING` when accuracy degrades beyond threshold.
* Computes the procurement recommendation threshold:  
  $$\tau = \max(3.0\%,\; 0.5 \times \text{MAPE})$$  
  and compares predicted horizon mean price $\bar{P}_{\text{pred}}$ against current price $P_{\text{current}}$:
  * **$\text{pct\_diff} \ge +\tau$:** `BUY_NOW` (expected price increase exceeds noise/MAPE tolerance)
  * **$\text{pct\_diff} \le -\tau$:** `WAIT` (expected price drop suggests deferring bulk procurement)
  * **Otherwise:** `HOLD` (expected change stays within tolerance band)

---

## 8. Role-Based Access Control (RBAC), Security & Verification

### 8.1 RBAC Permission Matrix

| Capability | `ADMIN` | `MANAGER` | `VIEWER` |
|---|---|---|---|
| View Dashboard, Products, Availability, Market Prices, Forecasts | Yes | Yes | Yes |
| Export Inventory & Forecast CSV Reports | Yes | Yes | Yes |
| Create/Edit Products & Suppliers; Record Stock Movements/Reservations | Yes | Yes | No (`403`) |
| Log Market Prices & Trigger ML Training / Forecast Generation | Yes | Yes | No (`403`) |
| Access **System & Audit** UI Page & Export Audit Trail CSV | Yes | Locked in UI (API allowed) | No (`403` + UI Lock) |
| Approve / Decline / Reopen `MANAGER` & `ADMIN` Registrations (Rejected Roles Locked) | Yes | No | No |
| Configure Personal Target Price / Lowest-Rate Alerts & Top Navbar Notification Bell | Yes | Yes | Yes |
| Manage Other Users' Roles (Own `ADMIN` Role Locked) | Yes | No | No |
| Self-Service Profile, Address, DOB, Password & Account Deletion | Yes | Yes | Yes |

### 8.2 Verification & Automated Test Suite
* **Backend Unit & Integration Tests (`cd backend; npm test`):**
  * `tests/unit.test.js`: `5` unit tests (ObjectId validation, availability thresholds, cache TTL/invalidation, pagination metadata, CSV escaping).
  * `tests/api.test.js`: `12` integration tests (`17` total passing) against live MongoDB Atlas (CORS preflight, OpenAPI 3.0.3 spec, 401/400/404 handling, RBAC 403 enforcement, refresh token rotation, ACID inventory movements/reservations, prices/forecasts/CSV reports, Admin approval + reject-lock + reopen workflow & self-role lock, profile update/account deletion, date-ranged Audit CSV export, Purchase Order `DRAFT -> APPROVED -> RECEIVED` ACID restock lifecycle, live Forecast Accuracy/Drift evaluation, per-user Target Price / Lowest Rate alerts, and live `/api/v1/notifications/stream` SSE delivery).
* **Python ML Service Tests (`cd ml-service; python -m unittest discover -s tests -v`):**
  * `tests/test_ml_service.py`: `4` unit tests verifying causal resampling & 31-feature engineering without NaNs/leakage, sparse fallback (<35 samples), v2.0.0 ensemble + quantile regressor training with monotonic `P10 <= P50 <= P90` prediction bands, and `X-Internal-API-Key` validation.
* **Frontend Production Build (`cd frontend; npm run build`):** Verified zero bundle errors across Vite 7 + React 19 production builds (`2208` modules transformed).

---

## 9. Future Scope & Enterprise Roadmap

To scale **PulseERP** from its current production-grade Academic/MVP foundation into a full multi-enterprise platform, the following enhancements are planned:

### 9.1 Implemented Upgrade Milestones + Remaining Enterprise Roadmap
1. **Completed — Automated Purchase Orders (PO) & Goods Receipt Notes (GRN):** `PurchaseOrder` module + `PurchaseOrdersPage` supporting `DRAFT -> APPROVED -> RECEIVED` (with atomic ACID inventory restocking) and one-click pre-fill from ML `BUY_NOW` signals and Best Quote vendor pricing.
2. **Completed — ML v2.0.0 Quantile Ensemble & Live Drift Monitor:** `31` causal features (including quote dispersion, EWMA, volatility, procurement month cycles), `WeightedTop2Ensemble` blending, asymmetric `P10`/`P90` quantile regressors, and live `Predicted vs Actual` accuracy/drift telemetry (`/api/v1/forecasts/:productId/accuracy`).
3. **Future — Multi-Warehouse & Multi-Tenant Isolation:** Introduce `warehouseId` and `organizationId` scoping so regional plants/branches track localized stock availability and freight-adjusted landed prices.
4. **Future — Live Supplier Portal & Macro Commodity Feeds:** Allow verified vendors to submit automated API/CSV quotes and ingest macro indicators (USD/INR, energy/commodity indices).
5. **Future — Conformal Calibration, `Optuna` Tuning & `statsforecast` Ensembles:** Wrap quantile models with `MAPIE` conformal guarantees and automated per-SKU hyperparameter search.
6. **Future — Distributed Scaling & Full E2E Observability:** Redis distributed cache + BullMQ background ML worker queues, `httpOnly` refresh cookies, Playwright frontend E2E tests, and OpenTelemetry/Prometheus telemetry.

---

## 10. Quick Viva & Presentation Reference

* **Q: Why build a separate Python ML service instead of running ML inside Node.js?**  
  *A:* Node.js excels at non-blocking I/O, JWT auth, and transactional MongoDB APIs, whereas Python provides the industry-standard scientific stack (`scikit-learn`, `pandas`, `numpy`, `joblib`) needed for causal feature engineering, `TimeSeriesSplit`, and ensemble training.
* **Q: How do you prevent data leakage in price forecasting?**  
  *A:* Raw quotes are aggregated causally per day, missing days use forward-fill only (no backward fill), lag/rolling features use `.shift(1)`, and model selection uses chronological `TimeSeriesSplit` instead of random K-Fold.
* **Q: What happens if a new product does not have enough price history or the ML service goes down?**  
  *A:* Below `35` daily observations, `ml-service` switches cleanly to `RollingTrendFallback`; if the Python server is offline, the Node.js backend catches HTTP errors after retries and serves a deterministic `NODE_EWMA_TREND_FALLBACK` forecast so the ERP remains operational.
* **Q: How are inventory concurrency and data consistency guaranteed?**  
  *A:* Stock adjustments, reservations, user role updates, and forecast persistence execute inside MongoDB Replica Set ACID transactions (`runInTransaction` via `mongoose.startSession()` + `session.withTransaction()`).
