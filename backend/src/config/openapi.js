export const openApiSpec = {
    openapi: '3.0.3',
    info: {
        title: 'Market Price, Availability & Price Forecasting ERP API',
        version: '1.1.0',
        description: 'Production-grade Node.js/Express REST API for inventory availability, multi-vendor market price intelligence, RBAC security, audit logging, and ML price forecasting.',
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
            },
        },
    },
    security: [{ bearerAuth: [] }],
    paths: {
        '/health': {
            get: {
                summary: 'System health check (Database, ML Service, Cache)',
                security: [],
                responses: { '200': { description: 'Service status' } },
            },
        },
        '/auth/register': {
            post: { summary: 'Register account with role & send Gmail verification email', security: [], responses: { '201': { description: 'Created (verification required)' } } },
        },
        '/auth/verify-email': {
            post: { summary: 'Verify email address with token', security: [], responses: { '200': { description: 'Verified' } } },
            get: { summary: 'Verify email address via query token', security: [], responses: { '200': { description: 'Verified' } } },
        },
        '/auth/resend-verification': {
            post: { summary: 'Resend welcome/verification email', security: [], responses: { '200': { description: 'Sent if unverified' } } },
        },
        '/auth/login': {
            post: { summary: 'Authenticate and receive JWT access + refresh tokens', security: [], responses: { '200': { description: 'Authenticated' } } },
        },
        '/auth/refresh': {
            post: { summary: 'Rotate refresh token', security: [], responses: { '200': { description: 'Refreshed' } } },
        },
        '/auth/logout': {
            post: { summary: 'Revoke refresh token & log out', responses: { '200': { description: 'Logged out' } } },
        },
        '/auth/change-password': {
            post: { summary: 'Change current user password', responses: { '200': { description: 'Password updated' } } },
        },
        '/auth/me': {
            get: { summary: 'Get authenticated user profile', responses: { '200': { description: 'Profile' } } },
            patch: { summary: 'Update own profile (name, phone, dob, address)', responses: { '200': { description: 'Updated profile' } } },
            delete: { summary: 'Permanently delete own account', responses: { '200': { description: 'Account deleted' } } },
        },
        '/auth/users': {
            get: { summary: 'List all users (ADMIN)', responses: { '200': { description: 'Users list' } } },
        },
        '/auth/users/{id}/approve': {
            post: { summary: 'Approve pending MANAGER/ADMIN application & send Gmail verification (ADMIN)', responses: { '200': { description: 'Approved & emailed' } } },
        },
        '/auth/users/{id}/reject': {
            post: { summary: 'Decline pending MANAGER/ADMIN application (ADMIN)', responses: { '200': { description: 'Declined' } } },
        },
        '/suppliers': {
            get: { summary: 'List suppliers with pagination/search', responses: { '200': { description: 'Suppliers' } } },
            post: { summary: 'Create supplier (ADMIN, MANAGER)', responses: { '201': { description: 'Created' } } },
        },
        '/suppliers/{id}': {
            get: { summary: 'Get supplier details', responses: { '200': { description: 'Supplier' } } },
            patch: { summary: 'Update supplier (ADMIN, MANAGER)', responses: { '200': { description: 'Updated' } } },
            delete: { summary: 'Delete supplier (ADMIN)', responses: { '200': { description: 'Deleted' } } },
        },
        '/products': {
            get: { summary: 'List products with search, category, status, pagination, sorting', responses: { '200': { description: 'Products list' } } },
            post: { summary: 'Create product (ADMIN, MANAGER)', responses: { '201': { description: 'Created' } } },
        },
        '/products/{id}': {
            get: { summary: 'Get product details', responses: { '200': { description: 'Product' } } },
            patch: { summary: 'Update product (ADMIN, MANAGER)', responses: { '200': { description: 'Updated' } } },
            delete: { summary: 'Delete product (ADMIN)', responses: { '200': { description: 'Deleted' } } },
        },
        '/inventory/overview': {
            get: { summary: 'Aggregated availability counts & low-stock alerts', responses: { '200': { description: 'Overview' } } },
        },
        '/inventory/movements': {
            get: { summary: 'List global stock movements with filters', responses: { '200': { description: 'Movements' } } },
            post: { summary: 'Record transactional stock movement (ADMIN, MANAGER)', responses: { '201': { description: 'Recorded' } } },
        },
        '/inventory/reservations': {
            post: { summary: 'Reserve or release stock quantity transactionally (ADMIN, MANAGER)', responses: { '200': { description: 'Updated reservation' } } },
        },
        '/prices': {
            post: { summary: 'Log single market price point (ADMIN, MANAGER)', responses: { '201': { description: 'Logged' } } },
        },
        '/prices/bulk': {
            post: { summary: 'Bulk ingest supplier/market price feed (ADMIN, MANAGER)', responses: { '201': { description: 'Ingested' } } },
        },
        '/prices/{productId}/history': {
            get: { summary: 'Get historical price time series', responses: { '200': { description: 'History' } } },
        },
        '/prices/{productId}/vendors': {
            get: { summary: 'Compare current prices & availability across vendors', responses: { '200': { description: 'Comparison' } } },
        },
        '/forecasts/models': {
            get: { summary: 'List registered ML model metadata, versions, and metrics stored in MongoDB', responses: { '200': { description: 'Model registry' } } },
        },
        '/forecasts/train': {
            post: { summary: 'Train/retrain ML models via Python service (ADMIN, MANAGER)', responses: { '200': { description: 'Trained' } } },
        },
        '/forecasts/{productId}/generate': {
            post: { summary: 'Generate & store multi-day price forecast (ADMIN, MANAGER)', responses: { '201': { description: 'Generated' } } },
        },
        '/forecasts/{productId}/latest': {
            get: { summary: 'Get latest stored forecast & history', responses: { '200': { description: 'Forecast' } } },
        },
        '/forecasts/{productId}/accuracy': {
            get: { summary: 'Evaluate live Predicted vs Actual MAPE & model drift', responses: { '200': { description: 'Accuracy & drift telemetry' } } },
        },
        '/purchase-orders': {
            get: { summary: 'List purchase orders filtered by status or product', responses: { '200': { description: 'Purchase orders' } } },
            post: { summary: 'Create DRAFT purchase order (ADMIN, MANAGER)', responses: { '201': { description: 'Draft PO created' } } },
        },
        '/purchase-orders/{id}/approve': {
            post: { summary: 'Approve DRAFT purchase order (ADMIN, MANAGER)', responses: { '200': { description: 'PO approved' } } },
        },
        '/purchase-orders/{id}/receive': {
            post: { summary: 'Receive APPROVED PO & restock inventory transactionally (ADMIN, MANAGER)', responses: { '200': { description: 'PO received & restocked' } } },
        },
        '/purchase-orders/{id}/cancel': {
            post: { summary: 'Cancel DRAFT/APPROVED purchase order (ADMIN, MANAGER)', responses: { '200': { description: 'PO cancelled' } } },
        },
        '/dashboard/kpis': {
            get: { summary: 'Aggregated ERP KPIs', responses: { '200': { description: 'KPIs' } } },
        },
        '/audit-logs': {
            get: { summary: 'Query paginated & filtered audit trail (ADMIN, MANAGER)', responses: { '200': { description: 'Audit logs' } } },
        },
        '/reports/inventory.csv': {
            get: { summary: 'Download inventory CSV report', responses: { '200': { description: 'CSV stream' } } },
        },
        '/reports/forecasts.csv': {
            get: { summary: 'Download forecasts CSV report', responses: { '200': { description: 'CSV stream' } } },
        },
    },
};
