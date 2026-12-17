# CONTEXT.md — Market Price, Availability & Price Forecasting ERP

## 1. Project Identity & Metadata
- **Project Title:** Development of ERP to show the market price and availability of different products & also predicting future price of product
- **Domain:** Machine Learning & Full-Stack Enterprise Web Development
- **Group Number:** 49
- **Academic Context:** B.Tech in Computer Science & Engineering (4th Year, 7th Semester)
- **Internal Guide:** Prof. Banani Saha (Professor & Dean, Dept. of CSE)
- **Team Members:**
  - Ronit Rajak (`23CS2031039`)
  - Akash Paul (`23CS2041002`)
  - Suman Bera (`23CS2031039`) *(verify roll number on official form before final submission)*
  - Sahel Mallick (`23CS2031041`)
  - Roshni Shaw (`23CS2031040`)

---

## 2. High-Level Objectives
1. **Real-Time Product Availability & Inventory ERP:** Track product stock across suppliers/warehouses, compute availability statuses (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`), record stock movements and stock reservations transactionally, and alert when stock drops below `reorder_level`.
2. **Market Price Intelligence & Real-Time Alerts:** Maintain time-series market prices per product and supplier/source (single entry and bulk feed ingestion), support multi-vendor price comparison, allow any user to configure personal Target Price (`<=`/`>=`) or Lowest Historical Rate alerts, and deliver instant in-app SSE + chime + Gmail notifications strictly to the alert creator.
3. **Reliable ML Future Price Forecasting:** Train and evaluate machine learning models on historical prices plus calendar, lag, rolling, momentum, and inventory context features to predict future prices across configurable horizons (7, 14, 30 days) with confidence intervals and procurement signals (`BUY_NOW`, `WAIT`, `HOLD`).
4. **Production-Grade Backend & RBAC:** Provide a fully fledged, well-structured Node.js/Express (ES Modules) backend with JWT auth + token rotation/revocation, Gmail verification, RBAC, Zod validation, Mongoose ACID transactions, audit logging, TTL caching, request tracing, compression, OpenAPI specification, scheduled cron jobs, automated Vitest/Supertest tests, and resilient HTTP integration with the Python ML service.

---

## 3. Implemented System Architecture
The application uses a **three-tier decoupled architecture** so business/ERP logic stays in Node.js while heavy numerical/ML training and inference run in Python:

1. **Frontend (`React 19` + `JavaScript` + `Vite` + `Tailwind CSS v4` + `DaisyUI v5` + `Zustand` + `React Hook Form` + `Recharts`)**
   - State management via **Zustand** (`useAuthStore`, `useUiStore` with `persist`, `useErpStore` with KPI/catalog/notifications/alerts state and real-time `receiveRealtimeNotification`, `useToastStore` for top-of-page alerts).
   - Forms validated with **React Hook Form** + `@hookform/resolvers/zod`.
   - Enterprise UI built with **DaisyUI v5**, Liquid Glass sliding auth (`LoginPage` without Quick Demo Credentials block & `VerifyEmailPage`), and a **subtle hybrid Claymorphism + Frosted Glassmorphism** authenticated ERP shell (`.erp-clay-shell` with opaque `.clay-popover` dropdowns, solid high-contrast inputs/selects, Dark `night` & Light `corporate` themes), full-width sticky top navigation bar with live SSE `NotificationBell` (Web Audio chime + mute toggle, `All`/`Unread` filters, all user/admin/price alerts unified in one inbox), hamburger-to-cross side drawer (`Layout`), `WaveLoader` transitions, floating `UserProfileMenu`, role-locked `System & Audit`, `PurchaseOrdersPage` (spaced filter tabs), `ProductsPage` (left-aligned spaced action buttons), `PricesPage` (personal Target Price & Lowest-Rate Alerts UI), `ForecastsPage` Live Accuracy & Drift Monitor, `AdminPage` (pending/reopened approvals, rejected-case role lock until `Reopen Case`, RBAC User Management, CSV audit export), `AccountSettingsPage`, and **Recharts** visualizations.
2. **Core ERP Backend (`Node.js` + `Express.js` + `JavaScript ESM` + `Mongoose` + `MongoDB Atlas`)**
   - REST API (`/api/v1/...`) with OpenAPI 3.0 contract (`GET /api/v1/openapi.json`) and real-time SSE stream (`GET /api/v1/notifications/stream` via `notificationBroker.js` with `compression` bypass).
   - Automatic Default Admin startup bootstrap (`ensureDefaultAdmin` in `backend/src/seed/defaultAdmin.js`) creating `admin@gmail.com` / `Admin@123` if no active approved admin exists; JWT access + rotating refresh tokens stored in MongoDB (`refresh_tokens` with TTL auto-expiry), role-selected registration (`VIEWER` immediate verification email; `MANAGER`/`ADMIN` queued for Admin approval + Bell notification before Gmail verification link is sent via `mailer.js`), rejected-case role lock (`updateUserRole` blocks `REJECTED` until reopened via `POST /users/:id/reopen`), 24h email verification, self-service profile & deletion (`GET/PATCH/DELETE /api/v1/auth/me`), and RBAC (`ADMIN`, `MANAGER`, `VIEWER`).
   - Zod schema validation (including 24-hex MongoDB ObjectId checks), Mongoose ACID transactions (`session.withTransaction`), TTL in-memory cache with prefix invalidation, `X-Request-Id` structured access logging, gzip `compression`, `helmet`, `cors`, auth rate limiting, and `node-cron` scheduled jobs.
   - Keeps trained `.joblib` artifacts on disk (`ml-service/artifacts/`) while persisting ML model metadata, versions, and metrics in MongoDB (`ml_model_registry`).
   - Calls the ML microservice over HTTP with `AbortSignal.timeout`, exponential backoff retries on 5xx/network failures (4xx errors fail fast), and a deterministic statistical fallback (`NODE_EWMA_TREND_FALLBACK`) if the ML service is offline.
3. **Machine Learning Service (`Python 3.12` + `FastAPI` + `scikit-learn` + `pandas` + `numpy` + `joblib` — v2.0.0)**
   - Handles chronological daily resampling, `31` causal features (`features.py`), `TimeSeriesSplit` walk-forward validation + top-2 `VotingRegressor` ensemble blending (`trainer.py`), multi-step recursive forecasting with dedicated asymmetric `P10`/`P90` quantile intervals (`predictor.py`), optional `X-Internal-API-Key` header verification on `/train` & `/predict` (`main.py`), and `unittest` test coverage (`tests/test_ml_service.py`).

---

## 4. Repository Structure
```text
ERP/
├── CONTEXT.md
├── PROJECT_DOCUMENTATION.md
├── README.md
├── .env.example
├── .gitignore
├── frontend/                  # React 19 + JavaScript + Vite + DaisyUI + Zustand + React Hook Form
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── api/               # Axios client (auto token refresh, API_BASE_URL) & endpoints
│       ├── components/        # Layout (SSE listener), NotificationBell, WaveLoader, UserProfileMenu, ThemeSlideToggle, StatusBadge, RecommendationBadge, ForecastChart
│       ├── pages/             # LoginPage, VerifyEmailPage, DashboardPage, ProductsPage, PricesPage, ForecastsPage, PurchaseOrdersPage, AdminPage, AccountSettingsPage
│       ├── store/             # Zustand stores (authStore.js, uiStore.js, erpStore.js, toastStore.js)
│       ├── utils/             # notificationSound.js (Web Audio synthesized chime & mute state)
│       ├── App.jsx
│       ├── main.jsx
│       └── index.css          # Tailwind CSS v4 + DaisyUI v5 plugin + liquid glass, waveform & hybrid clay-glass tokens
├── backend/                   # Node.js + Express.js + JavaScript ESM + Mongoose ERP backend
│   ├── tests/
│   │   ├── unit.test.js       # Vitest unit tests (5 tests: ObjectId, availability, cache, pagination, CSV)
│   │   └── api.test.js        # Supertest + SSE integration tests (12 tests: OpenAPI, auth, Admin approvals/reopen, RBAC, Atlas, notifications/alerts, SSE stream, PO restock)
│   ├── package.json
│   └── src/
│       ├── config/            # env, db (Mongoose + ACID tx), logger, mailer (shared deliverEmail), mlClient, openapi
│       ├── constants/         # enums.js
│       ├── middleware/        # auth (incl. authenticateStream), rbac, validate, requestContext, rateLimit, errorHandler
│       ├── models/            # Mongoose schemas & indexes (14 collections: User, RefreshToken, EmailVerificationToken, Supplier, Product, InventoryItem, InventoryMovement, PurchaseOrder, PriceHistory, PriceForecast, AuditLog, MlModelRegistry, Notification, PriceAlert)
│       ├── seed/              # defaultAdmin.js (ensureDefaultAdmin), seed.js & syncIndexes.js
│       ├── modules/
│       │   ├── auth/          # register, verify-email, resend-verification, login, refresh rotation, logout, change-password, me (GET/PATCH/DELETE), users, approve/reject/reopen, users/role
│       │   ├── notifications/ # real-time SSE stream (notificationBroker.js), per-user inbox CRUD, price alerts CRUD & evaluator
│       │   ├── suppliers/     # supplier CRUD & details
│       │   ├── products/      # catalog CRUD, filters, search, sorting, pagination
│       │   ├── purchase-orders/ # DRAFT -> APPROVED -> RECEIVED (ACID restock) / CANCELLED workflows
│       │   ├── inventory/     # overview, movements ledger, transactional movements & reservations
│       │   ├── prices/        # single & bulk price logging, history, vendor comparison
│       │   ├── forecasts/     # ML training trigger, model registry, forecast generation & fallback, latest query, live accuracy/drift
│       │   ├── dashboard/     # cached KPIs & summary metrics
│       │   ├── audit/         # paginated/date-filtered audit trail queries & CSV export (/export.csv)
│       │   └── reports/       # RFC-4180 CSV exports (inventory.csv, forecasts.csv)
│       ├── jobs/              # node-cron low-stock scan & weekly ML retraining
│       ├── utils/             # ApiError, asyncHandler, availability, cache, pagination, csv, validation
│       ├── app.js
│       └── server.js
└── ml-service/                # Python FastAPI ML forecasting service (v2.0.0)
    ├── app/
    │   ├── main.py            # FastAPI endpoints (/health, /train, /predict) + optional X-Internal-API-Key guard
    │   ├── features.py        # 31 causal features: median resampling, lags, rolling/EWMA, dispersion, calendar, supply
    │   ├── trainer.py         # TimeSeriesSplit, top-2 ensemble blending, quantile regressors, Naive benchmark
    │   ├── predictor.py       # Asymmetric P10/P50/P90 recursive forecast, intervals, fallback & recommendations
    │   └── schemas.py         # Pydantic v2 request/response models
    ├── tests/                 # test_ml_service.py (unittest suite)
    ├── artifacts/             # Saved .joblib models & .meta.json metrics per product
    ├── data/                  # sample_prices.csv
    └── requirements.txt
```

---

## 5. Core Database Schema (MongoDB Atlas + Mongoose)
Normalized collections in `backend/src/models/` with unique, compound, text, and TTL indexes:

- `users`: `_id`, `name`, `email` (unique), `passwordHash`, `role` (`ADMIN` | `MANAGER` | `VIEWER`), `approvalStatus` (`PENDING` | `APPROVED` | `REJECTED`), `approvedBy`, `approvedAt`, `phone`, `dob`, `address` (`street`, `area`, `city`, `state`, `postalCode`, `country`), `isActive`, `isEmailVerified`, `emailVerifiedAt`, `createdAt`, `updatedAt`
- `refresh_tokens`: `_id`, `userId`, `tokenHash`, `expiresAt` (TTL index `expireAfterSeconds: 0`), `revokedAt`, `userAgent`, `createdAt` (indexes `{ userId: 1, tokenHash: 1 }`, `{ userId: 1, revokedAt: 1 }`)
- `email_verification_tokens`: `_id`, `userId`, `tokenHash` (unique), `expiresAt` (TTL index `expireAfterSeconds: 0`), `usedAt`, `createdAt` (index `{ userId: 1, usedAt: 1 }`)
- `suppliers`: `_id`, `name` (unique), `contactEmail`, `phone`, `region`, `reliabilityScore`, `createdAt`, `updatedAt`
- `products`: `_id`, `sku` (unique), `name`, `category` (indexed), `unit`, `reorderLevel`, `targetSafetyStock`, `createdAt`, `updatedAt` (text index on `name`, `sku`, `category`)
- `inventory_items`: `_id`, `productId`, `supplierId`, `availableQty`, `reservedQty`, `unitCost`, `availabilityStatus` (`IN_STOCK` | `LOW_STOCK` | `OUT_OF_STOCK`), `lastRestockedAt`, `createdAt`, `updatedAt` (unique `{ productId: 1, supplierId: 1 }`)
- `inventory_movements`: `_id`, `productId`, `supplierId`, `changeQty`, `movementType` (`RESTOCK` | `SALE_OR_ISSUE` | `ADJUSTMENT` | `RETURN`), `reason`, `performedBy`, `createdAt` (index `{ productId: 1, createdAt: -1 }`)
- `purchase_orders`: `_id`, `poNumber` (unique), `productId`, `supplierId`, `quantity`, `unitPrice`, `totalAmount`, `status` (`DRAFT` | `APPROVED` | `RECEIVED` | `CANCELLED`), `sourceSignal`, `expectedDeliveryDate`, `notes`, `createdBy`, `approvedBy`, `receivedBy`, `approvedAt`, `receivedAt`, `createdAt`, `updatedAt` (indexes `{ status: 1, createdAt: -1 }`, `{ productId: 1, createdAt: -1 }`)
- `price_history`: `_id`, `productId`, `supplierId` (nullable), `price`, `currency` (default `INR`), `sourceType` (`SUPPLIER_FEED` | `MARKET_SURVEY` | `MANUAL_ENTRY`), `recordedAt` (indexes `{ productId: 1, recordedAt: -1 }`, `{ productId: 1, supplierId: 1, recordedAt: -1 }`)
- `price_forecasts`: `_id`, `productId`, `horizonDays`, `targetDate`, `predictedPrice`, `lowerBound`, `upperBound`, `modelName`, `modelVersion`, `mape`, `recommendation` (`BUY_NOW` | `WAIT` | `HOLD`), `createdAt` (indexes `{ productId: 1, targetDate: 1 }`, `{ productId: 1, horizonDays: 1, targetDate: 1 }`)
- `ml_model_registry`: `_id`, `productId` (unique), `productName`, `status` (`TRAINED` | `FALLBACK`), `modelName`, `modelVersion`, `artifactPath`, `metrics` (`mae`, `rmse`, `mape`, `directionalAccuracy`, `baselineMape`, `sampleCount`), `trainedAt`, `createdAt`, `updatedAt`
- `audit_logs`: `_id`, `userId` (nullable), `action`, `entityType`, `entityId`, `metadataJson`, `createdAt` (indexes `{ entityType: 1, createdAt: -1 }`, `{ userId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }`)
- `notifications`: `_id`, `userId`, `type` (`PRICE_TARGET_REACHED` | `LOWEST_PRICE_REACHED` | `ADMIN_ROLE_APPLICATION` | `LOW_STOCK_ALERT` | `PO_STATUS_UPDATE` | `SYSTEM`), `title`, `message`, `severity`, `isRead`, `readAt`, `link`, `metadataJson`, `createdAt`, `updatedAt` (indexes `{ userId: 1, isRead: 1, createdAt: -1 }`, `{ userId: 1, createdAt: -1 }`)
- `price_alerts`: `_id`, `userId`, `productId`, `supplierId` (nullable), `alertType` (`TARGET_PRICE` | `LOWEST_RATE`), `direction`, `targetPrice`, `isActive`, `notifyEmail`, `lastTriggeredAt`, `lastTriggeredPrice`, `createdAt`, `updatedAt` (indexes `{ productId: 1, isActive: 1 }`, `{ userId: 1, productId: 1, alertType: 1, createdAt: -1 }`)

---

## 6. Backend Engineering Standards (Node.js + Express + JavaScript)
- **Layered Architecture:** Routes -> Middleware (`requestContext` / `auth` / `rbac` / `validate`) -> Controllers -> Services -> Mongoose Models / ML Client / Cache. Database queries and external HTTP calls stay strictly inside services/clients.
- **Database Transactions (`runInTransaction`):** Uses `mongoose.startSession()` + `session.withTransaction(...)` with sequential session `await`s (as required by MongoDB replica-set transactions) for inventory movements, stock reservations, product/supplier mutations (with cascade cleanup), refresh token rotation, password changes, user role updates, and forecast persistence.
- **Automatic Availability Calculation:** `computeAvailabilityStatus(availableQty, reorderLevel)`:
  - `available_qty <= 0` -> `OUT_OF_STOCK`
  - `available_qty <= product.reorder_level` -> `LOW_STOCK`
  - Otherwise -> `IN_STOCK`
- **Caching & Performance:** TTL in-memory cache (`utils/cache.js`) on read-heavy endpoints (`dashboard/kpis`, `inventory/overview`, `suppliers`) with prefix invalidation on writes + `compression` middleware.
- **Validation, Tracing & Error Handling:** Validate bodies, params, and query strings with `zod` (including 24-hex ObjectId checks); attach `X-Request-Id` via `requestContext`; map MongoDB duplicate key (`11000`), `CastError`, and `ValidationError` uniformly in `errorHandler`.
- **Security & Reliability:** Hash passwords with `bcryptjs` (cost `10`), hash full refresh tokens with HMAC-SHA256 (`JWT_REFRESH_SECRET`) with reuse detection, use `helmet`, strict `cors`, `express-rate-limit` on `/api/v1/auth` endpoints, and `AbortSignal.timeout` + exponential backoff retry (for 5xx/network errors) when calling the ML service.
- **Pagination, Filtering & Sorting:** Supported across list endpoints (`?page=1&limit=20&search=...&category=...&status=...&sortBy=...&order=asc|desc`).

---

## 7. Backend API Endpoints (`/api/v1`)
- **System & Docs:**
  - `GET /api/v1/health` (checks MongoDB Atlas engine status, ML service, artifacts count, `registeredModels`, uptime, cache stats)
  - `GET /api/v1/openapi.json` (OpenAPI 3.0.3 specification)
- **Auth:**
  - `POST /api/v1/auth/register`
  - `POST /api/v1/auth/verify-email`
  - `GET /api/v1/auth/verify-email`
  - `POST /api/v1/auth/resend-verification`
  - `POST /api/v1/auth/login`
  - `POST /api/v1/auth/refresh`
  - `POST /api/v1/auth/logout`
  - `POST /api/v1/auth/change-password`
  - `GET /api/v1/auth/me`
  - `PATCH /api/v1/auth/me` (update own name, phone, dob, and complete address)
  - `DELETE /api/v1/auth/me` (permanently delete own account with `confirmText: "DELETE"`)
  - `GET /api/v1/auth/users` (`ADMIN`)
  - `POST /api/v1/auth/users/:id/approve` (`ADMIN` — approves pending `MANAGER`/`ADMIN` registration and dispatches Gmail verification link)
  - `POST /api/v1/auth/users/:id/reject` (`ADMIN` — rejects pending elevated role application & locks role selection)
  - `POST /api/v1/auth/users/:id/reopen` (`ADMIN` — reopens a rejected application back to `PENDING` so role selection unlocks)
  - `PATCH /api/v1/auth/users/:id/role` (`ADMIN` — updates another user's role; self-role changes blocked with `403`, rejected accounts blocked with `400` until reopened)
- **Real-Time Notifications & Price Alerts:**
  - `GET /api/v1/notifications/stream` (SSE real-time push stream accepting Bearer header or `?token=`)
  - `GET /api/v1/notifications` (per-user inbox list + unread count; backfills any pending admin role applications)
  - `PATCH /api/v1/notifications/read-all`, `PATCH /api/v1/notifications/:id/read`, `DELETE /api/v1/notifications/:id`
  - `GET /api/v1/notifications/alerts`, `POST /api/v1/notifications/alerts` (`TARGET_PRICE` / `LOWEST_RATE`), `PATCH /api/v1/notifications/alerts/:id`, `DELETE /api/v1/notifications/alerts/:id`
- **Suppliers:**
  - `GET /api/v1/suppliers`
  - `GET /api/v1/suppliers/:id`
  - `POST /api/v1/suppliers` (`ADMIN`, `MANAGER`)
  - `PATCH /api/v1/suppliers/:id` (`ADMIN`, `MANAGER`)
  - `DELETE /api/v1/suppliers/:id` (`ADMIN`)
- **Products:**
  - `GET /api/v1/products`
  - `GET /api/v1/products/:id`
  - `POST /api/v1/products` (`ADMIN`, `MANAGER`)
  - `PATCH /api/v1/products/:id` (`ADMIN`, `MANAGER`)
  - `DELETE /api/v1/products/:id` (`ADMIN`)
- **Inventory & Availability:**
  - `GET /api/v1/inventory/overview`
  - `GET /api/v1/inventory/movements`
  - `POST /api/v1/inventory/movements` (`ADMIN`, `MANAGER` — transactional restock/issue/adjust/return)
  - `POST /api/v1/inventory/reservations` (`ADMIN`, `MANAGER` — transactional reserve/release)
  - `GET /api/v1/inventory/:productId/movements`
- **Market Prices:**
  - `POST /api/v1/prices` (`ADMIN`, `MANAGER` — log single price point)
  - `POST /api/v1/prices/bulk` (`ADMIN`, `MANAGER` — bulk ingest up to 500 price points)
  - `GET /api/v1/prices/:productId/history?days=90&supplierId=...`
  - `GET /api/v1/prices/:productId/vendors`
- **ML Price Forecasting:**
  - `GET /api/v1/forecasts/models` (lists persisted ML model metadata, versions, and metrics from MongoDB `ml_model_registry`)
  - `POST /api/v1/forecasts/train` (`ADMIN`, `MANAGER` — trains/retrains via ML service and updates `ml_model_registry`)
  - `POST /api/v1/forecasts/:productId/generate` (`ADMIN`, `MANAGER` — stores & returns forecasts and updates `ml_model_registry`)
  - `GET /api/v1/forecasts/:productId/latest?horizonDays=14`
  - `GET /api/v1/forecasts/:productId/accuracy?horizonDays=14` (live Predicted vs Actual MAE/MAPE & drift monitoring)
- **Purchase Orders & Goods Receipt:**
  - `GET /api/v1/purchase-orders` (list/filter POs by `status` / `productId`)
  - `POST /api/v1/purchase-orders` (`ADMIN`, `MANAGER` — create `DRAFT` PO, including pre-fill from `BUY_NOW` signal or vendor quote)
  - `POST /api/v1/purchase-orders/:id/approve` (`ADMIN`, `MANAGER` — `DRAFT` -> `APPROVED`)
  - `POST /api/v1/purchase-orders/:id/receive` (`ADMIN`, `MANAGER` — `APPROVED` -> `RECEIVED` inside ACID transaction, restocking `inventory_items` & logging `RESTOCK` movement)
  - `POST /api/v1/purchase-orders/:id/cancel` (`ADMIN`, `MANAGER` — cancel `DRAFT` or `APPROVED` PO)
- **Dashboard, Audit & Reports:**
  - `GET /api/v1/dashboard/kpis`
  - `GET /api/v1/audit-logs` (`ADMIN`, `MANAGER` — supports `action`, `entityType`, `userId`, `duration`=`1m|3m|6m|custom`, `from`, `to`)
  - `GET /api/v1/audit-logs/export.csv` (`ADMIN`, `MANAGER` — exports all audit actions matching `duration` or custom `from`/`to` date range as CSV)
  - `GET /api/v1/reports/inventory.csv`
  - `GET /api/v1/reports/forecasts.csv`

---

## 8. Machine Learning Model Design (`ml-service/`)
- **Data Hygiene & Resampling (`features.py`):**
  - Sorts series chronologically per product, aggregates same-day quotes via daily median price (+ min/max/spread), and reindexes missing calendar days using strictly causal forward-fill (no future leakage).
- **Feature Engineering (`features.py` — 31 causal features):**
  - Lag features: `lag_1`, `lag_3`, `lag_7`, `lag_14`, `lag_30`
  - Rolling & EWMA statistics on `shift(1)`: `roll_mean_7`, `roll_std_7`, `roll_mean_14`, `roll_mean_30`, `roll_min_14`, `roll_max_14`, `ema_7`, `ema_14`, `volatility_14`
  - Momentum / dispersion features: `momentum_slope_7`, `pct_change_1d`, `pct_change_7d`, `price_to_roll_mean_14`, `quote_count`, `spread_pct`
  - Calendar & procurement cycle seasonality: `day_of_week`, `day_of_month`, `month`, `is_weekend`, `is_month_start`, `is_month_end`, `sin_day_of_year`, `cos_day_of_year`
  - Supply/availability context: `available_qty`, `stock_to_reorder_ratio`, `supplier_count`
- **Walk-Forward Validation, Ensembling & Quantile Intervals (`trainer.py` — v2.0.0):**
  - Uses `TimeSeriesSplit` (never random split) benchmarked against a Naive (`lag_1`) baseline, tracking `MAE`, `RMSE`, `MAPE`, and `Directional Accuracy`.
  - Evaluates `HistGradientBoostingRegressor`, `GradientBoostingRegressor`, `RandomForestRegressor`, `RidgeDriftRegressor` (plus `LightGBMRegressor` if installed) AND a `WeightedTop2Ensemble` (`60/40` `VotingRegressor` blend of top-2 estimators) on drift-residual targets (`price - lag_1`).
  - Trains dedicated quantile regressors (`loss="quantile"`, `quantile=0.10` & `0.90`) alongside empirical residual quantiles (`residual_q10`, `residual_q90`) inside `.joblib` bundles + `.meta.json` metadata.
- **Inference, Uncertainty & Procurement Signals (`predictor.py`):**
  - Multi-step recursive forecasting with horizon-damped deltas and `sqrt(h)`-scaled prediction intervals (`lower_bound`, `upper_bound`).
  - Falls back gracefully to `RollingTrendFallback` when a product has `< 35` daily observations.
  - Emits procurement signals using `P_current`, `P_mean_pred`, and threshold `max(3.0%, 0.5 * MAPE)`: `BUY_NOW`, `WAIT`, or `HOLD`.

---

## 9. Environment Variables (`.env.example`)
```env
# Backend
NODE_ENV=development
PORT=5000
MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/erp_price_db?retryWrites=true&w=majority"
JWT_ACCESS_SECRET="change_this_access_secret_min_32_chars_long"
JWT_REFRESH_SECRET="change_this_refresh_secret_min_32_chars_long"
JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"
ML_SERVICE_URL="http://127.0.0.1:8000"
ML_SERVICE_TIMEOUT_MS=15000
ML_SERVICE_API_KEY=""
CORS_ORIGIN="http://localhost:5173"
FRONTEND_URL="http://localhost:5173"
APP_BASE_URL="http://localhost:5173"
DEFAULT_ADMIN_NAME="PulseERP Admin"
DEFAULT_ADMIN_EMAIL="admin@gmail.com"
DEFAULT_ADMIN_PASSWORD="Admin@123"
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=465
SMTP_USER="your_sender@gmail.com"
SMTP_PASS="your_16_char_google_app_password"
SMTP_FROM="PulseERP <your_sender@gmail.com>"
GMAIL_WEBHOOK_URL=""
GMAIL_WEBHOOK_SECRET=""

# ML Service
ML_ARTIFACTS_DIR="./artifacts"
ML_DEFAULT_HORIZON_DAYS=14

# Frontend
VITE_API_BASE_URL="http://localhost:5000/api/v1"
```

---

## 10. Conventions & Demo Credentials
- Keep code modular, clean, and easy to explain during project reviews and viva.
- Whenever adding or modifying backend endpoints, update Zod schemas, services, OpenAPI spec (`backend/src/config/openapi.js`), backend tests (`backend/tests/`), and the frontend API client (`frontend/src/api/endpoints.js`) consistently.
- **Default Bootstrap Admin (auto-created on server startup if no active approved admin exists):**
  - `ADMIN`: `admin@gmail.com` / `Admin@123` (customizable via `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD`)
- **Full Seed Script (`npm run seed`) Accounts:**
  - `ADMIN`: `admin@erp.local` / `Admin@123`
  - `MANAGER`: `manager@erp.local` / `Manager@123`
  - `VIEWER`: `viewer@erp.local` / `Viewer@123`
