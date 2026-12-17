import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import http from 'http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { EmailVerificationTokenModel } from '../src/models/EmailVerificationToken.js';
import { InventoryItemModel } from '../src/models/InventoryItem.js';
import { InventoryMovementModel } from '../src/models/InventoryMovement.js';
import { NotificationModel } from '../src/models/Notification.js';
import { PriceAlertModel } from '../src/models/PriceAlert.js';
import { PriceForecastModel } from '../src/models/PriceForecast.js';
import { PriceHistoryModel } from '../src/models/PriceHistory.js';
import { ProductModel } from '../src/models/Product.js';
import { PurchaseOrderModel } from '../src/models/PurchaseOrder.js';
import { RefreshTokenModel } from '../src/models/RefreshToken.js';
import { SupplierModel } from '../src/models/Supplier.js';
import { UserModel } from '../src/models/User.js';
import { Role } from '../src/constants/enums.js';

const app = createApp();
const hasConfiguredMongo = !env.MONGODB_URI.includes('<username>') &&
    !env.MONGODB_URI.includes('<password>') &&
    !env.MONGODB_URI.includes('<cluster>');

describe('ERP Backend API Integration (Express + Mongoose)', () => {
    it('allows CORS preflight from project Vercel deployment origins', async () => {
        const res = await request(app)
            .options('/api/v1/auth/login')
            .set('Origin', 'https://enterprise-resource-planning-frontend-gf3mhsm9t.vercel.app')
            .set('Access-Control-Request-Method', 'POST');
        expect(res.status).toBe(204);
        expect(res.headers['access-control-allow-origin']).toBe('https://enterprise-resource-planning-frontend-gf3mhsm9t.vercel.app');
    });

    it('serves OpenAPI specification and attaches X-Request-Id header', async () => {
        const res = await request(app).get('/api/v1/openapi.json');
        expect(res.status).toBe(200);
        expect(res.headers['x-request-id']).toBeTruthy();
        expect(res.body.openapi).toBe('3.0.3');
        expect(res.body.paths['/products']).toBeDefined();
        expect(res.body.paths['/forecasts/models']).toBeDefined();
    });

    it('returns 401 when accessing protected routes without token', async () => {
        const res = await request(app).get('/api/v1/products');
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 400 VALIDATION_ERROR on invalid login payload', async () => {
        const res = await request(app)
            .post('/api/v1/auth/login')
            .send({ email: 'not-an-email', password: '' });
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 404 NOT_FOUND for unknown API routes', async () => {
        const res = await request(app).get('/api/v1/non-existent-endpoint');
        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('NOT_FOUND');
    });

    describe.skipIf(!hasConfiguredMongo)('Live MongoDB Atlas Integration', () => {
        const testRunId = Date.now();
        const adminEmail = `test-admin-${testRunId}@erp.local`;
        const viewerEmail = `test-viewer-${testRunId}@erp.local`;
        const adminPass = 'AdminTest@123';
        const viewerPass = 'ViewerTest@123';
        let testUserIds = [];

        beforeAll(async () => {
            await connectDatabase();
            const [adminHash, viewerHash] = await Promise.all([
                bcrypt.hash(adminPass, 10),
                bcrypt.hash(viewerPass, 10),
            ]);
            const verifiedAt = new Date();
            const [adminDoc, viewerDoc] = await UserModel.insertMany([
                {
                    name: 'Integration Test Admin',
                    email: adminEmail,
                    passwordHash: adminHash,
                    role: Role.ADMIN,
                    isActive: true,
                    isEmailVerified: true,
                    emailVerifiedAt: verifiedAt,
                },
                {
                    name: 'Integration Test Viewer',
                    email: viewerEmail,
                    passwordHash: viewerHash,
                    role: Role.VIEWER,
                    isActive: true,
                    isEmailVerified: true,
                    emailVerifiedAt: verifiedAt,
                },
            ]);
            testUserIds = [String(adminDoc._id), String(viewerDoc._id)];
        });

        afterAll(async () => {
            if (testUserIds.length > 0) {
                await NotificationModel.deleteMany({ userId: { $in: testUserIds } });
                await PriceAlertModel.deleteMany({ userId: { $in: testUserIds } });
                await RefreshTokenModel.deleteMany({ userId: { $in: testUserIds } });
                await UserModel.deleteMany({ _id: { $in: testUserIds } });
            }
            await disconnectDatabase();
        });

        it('enforces RBAC 403 for VIEWER attempting to create products or read audit logs', async () => {
            const loginRes = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: viewerEmail, password: viewerPass });

            expect(loginRes.status).toBe(200);
            const viewerToken = loginRes.body.data.tokens.accessToken;

            const createRes = await request(app)
                .post('/api/v1/products')
                .set('Authorization', `Bearer ${viewerToken}`)
                .send({
                sku: 'TEST-SKU-1',
                name: 'Test Product',
                category: 'Metals',
                unit: 'kg',
                reorderLevel: 10,
                targetSafetyStock: 50,
            });

            expect(createRes.status).toBe(403);
            expect(createRes.body.error.code).toBe('FORBIDDEN');

            const auditRes = await request(app)
                .get('/api/v1/audit-logs')
                .set('Authorization', `Bearer ${viewerToken}`);
            expect(auditRes.status).toBe(403);
        }, 15000);

        it('supports refresh token rotation, /health, /forecasts/models, /dashboard/kpis, and /audit-logs', async () => {
            const healthRes = await request(app).get('/api/v1/health');
            expect(healthRes.status).toBe(200);
            expect(healthRes.body.data.services.database).toBe('up');
            expect(healthRes.body.data.services.databaseEngine).toContain('MongoDB');

            const loginRes = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: adminEmail, password: adminPass });
            expect(loginRes.status).toBe(200);
            const { accessToken, refreshToken } = loginRes.body.data.tokens;

            const refreshRes = await request(app)
                .post('/api/v1/auth/refresh')
                .send({ refreshToken });
            expect(refreshRes.status).toBe(200);
            expect(refreshRes.body.data.tokens.refreshToken).not.toBe(refreshToken);

            // Reusing old rotated refresh token must fail
            const reuseRes = await request(app)
                .post('/api/v1/auth/refresh')
                .send({ refreshToken });
            expect(reuseRes.status).toBe(401);

            const [kpiRes, auditRes, modelsRes] = await Promise.all([
                request(app).get('/api/v1/dashboard/kpis').set('Authorization', `Bearer ${accessToken}`),
                request(app).get('/api/v1/audit-logs?limit=5').set('Authorization', `Bearer ${accessToken}`),
                request(app).get('/api/v1/forecasts/models').set('Authorization', `Bearer ${accessToken}`),
            ]);

            expect(kpiRes.status).toBe(200);
            expect(kpiRes.body.data.kpis.totalProducts).toBeGreaterThanOrEqual(8);
            expect(auditRes.status).toBe(200);
            expect(modelsRes.status).toBe(200);
            expect(Array.isArray(modelsRes.body.data)).toBe(true);
        }, 15000);

        it('executes full product, supplier, ACID inventory movement/reservation, price, forecast, and CSV report flows', async () => {
            const loginRes = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: adminEmail, password: adminPass });
            expect(loginRes.status).toBe(200);
            const adminToken = loginRes.body.data.tokens.accessToken;
            const authHeader = { Authorization: `Bearer ${adminToken}` };

            // 1. Me & Suppliers
            const [meRes, supRes] = await Promise.all([
                request(app).get('/api/v1/auth/me').set(authHeader),
                request(app).get('/api/v1/suppliers').set(authHeader),
            ]);
            expect(meRes.status).toBe(200);
            expect(meRes.body.data.role).toBe('ADMIN');
            expect(supRes.status).toBe(200);
            expect(supRes.body.data.length).toBeGreaterThanOrEqual(4);
            const supplierId = supRes.body.data[0].id;

            const supDetailRes = await request(app)
                .get(`/api/v1/suppliers/${supplierId}`)
                .set(authHeader);
            expect(supDetailRes.status).toBe(200);

            // 2. Create Product
            const sku = `TST-MNG-${Date.now()}`;
            const createProdRes = await request(app)
                .post('/api/v1/products')
                .set(authHeader)
                .send({
                sku,
                name: 'MongoDB Verification Alloy',
                category: 'Metals',
                unit: 'kg',
                reorderLevel: 25,
                targetSafetyStock: 100,
            });
            expect(createProdRes.status).toBe(201);
            const productId = createProdRes.body.data.id;

            try {
                // 3. ACID Inventory Restock + Issue + Insufficient Stock Guard + Reservation
                const restockRes = await request(app)
                    .post('/api/v1/inventory/movements')
                    .set(authHeader)
                    .send({
                    productId,
                    supplierId,
                    movementType: 'RESTOCK',
                    quantity: 60,
                    unitCost: 500,
                    reason: 'Vitest opening stock',
                });
                expect(restockRes.status).toBe(201);
                expect(restockRes.body.data.inventoryItem.availableQty).toBe(60);
                expect(restockRes.body.data.inventoryItem.availabilityStatus).toBe('IN_STOCK');

                const reserveRes = await request(app)
                    .post('/api/v1/inventory/reservations')
                    .set(authHeader)
                    .send({
                    productId,
                    supplierId,
                    action: 'RESERVE',
                    quantity: 15,
                    reason: 'Vitest reservation',
                });
                expect(reserveRes.status).toBe(200);
                expect(reserveRes.body.data.reservedQty).toBe(15);

                const releaseRes = await request(app)
                    .post('/api/v1/inventory/reservations')
                    .set(authHeader)
                    .send({
                    productId,
                    supplierId,
                    action: 'RELEASE',
                    quantity: 15,
                    reason: 'Vitest release',
                });
                expect(releaseRes.status).toBe(200);
                expect(releaseRes.body.data.reservedQty).toBe(0);

                const issueRes = await request(app)
                    .post('/api/v1/inventory/movements')
                    .set(authHeader)
                    .send({
                    productId,
                    supplierId,
                    movementType: 'SALE_OR_ISSUE',
                    quantity: 40,
                    reason: 'Vitest dispatch below reorder level',
                });
                expect(issueRes.status).toBe(201);
                expect(issueRes.body.data.inventoryItem.availableQty).toBe(20);
                expect(issueRes.body.data.inventoryItem.availabilityStatus).toBe('LOW_STOCK');

                const overIssueRes = await request(app)
                    .post('/api/v1/inventory/movements')
                    .set(authHeader)
                    .send({
                    productId,
                    supplierId,
                    movementType: 'SALE_OR_ISSUE',
                    quantity: 50,
                    reason: 'Should roll back cleanly',
                });
                expect(overIssueRes.status).toBe(400);

                const [movementsRes, overviewRes] = await Promise.all([
                    request(app).get(`/api/v1/inventory/${productId}/movements`).set(authHeader),
                    request(app).get('/api/v1/inventory/overview').set(authHeader),
                ]);
                expect(movementsRes.status).toBe(200);
                expect(movementsRes.body.data.items.length).toBe(2);
                expect(overviewRes.status).toBe(200);

                // 4. Single & Bulk Market Prices + Vendor Comparison
                const singlePriceRes = await request(app)
                    .post('/api/v1/prices')
                    .set(authHeader)
                    .send({
                    productId,
                    supplierId,
                    price: 512.5,
                    sourceType: 'SUPPLIER_FEED',
                });
                expect(singlePriceRes.status).toBe(201);

                const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
                const oneDayAgo = new Date(Date.now() - 86_400_000).toISOString();
                const bulkPriceRes = await request(app)
                    .post('/api/v1/prices/bulk')
                    .set(authHeader)
                    .send({
                    entries: [
                        { productId, price: 505, sourceType: 'MARKET_SURVEY', recordedAt: twoDaysAgo },
                        { productId, price: 515, sourceType: 'MARKET_SURVEY', recordedAt: oneDayAgo },
                    ],
                });
                expect(bulkPriceRes.status).toBe(201);
                expect(bulkPriceRes.body.data.insertedCount).toBe(2);

                const [histRes, vendRes] = await Promise.all([
                    request(app).get(`/api/v1/prices/${productId}/history?days=30`).set(authHeader),
                    request(app).get(`/api/v1/prices/${productId}/vendors`).set(authHeader),
                ]);
                expect(histRes.status).toBe(200);
                expect(histRes.body.data.analytics.count).toBe(3);
                expect(vendRes.status).toBe(200);
                expect(vendRes.body.data.vendors.length).toBeGreaterThanOrEqual(1);

                // 5. Forecast generation (works with Python ML service or fallback) + Latest + CSV Reports
                const genRes = await request(app)
                    .post(`/api/v1/forecasts/${productId}/generate`)
                    .set(authHeader)
                    .send({ horizonDays: 7 });
                expect(genRes.status).toBe(201);
                expect(genRes.body.data.forecasts.length).toBe(7);

                const latestRes = await request(app)
                    .get(`/api/v1/forecasts/${productId}/latest?horizonDays=7`)
                    .set(authHeader);
                expect(latestRes.status).toBe(200);
                expect(latestRes.body.data.hasForecast).toBe(true);

                const [invCsvRes, fcCsvRes] = await Promise.all([
                    request(app).get('/api/v1/reports/inventory.csv').set(authHeader),
                    request(app).get('/api/v1/reports/forecasts.csv').set(authHeader),
                ]);
                expect(invCsvRes.status).toBe(200);
                expect(invCsvRes.text).toContain(sku);
                expect(fcCsvRes.status).toBe(200);
                expect(fcCsvRes.text).toContain(sku);
            }
            finally {
                // 6. Clean up test product (verifies cascade delete inside transaction)
                const delRes = await request(app).delete(`/api/v1/products/${productId}`).set(authHeader);
                expect(delRes.status).toBe(200);
            }

            // 7. Logout revokes refresh sessions cleanly
            const logoutRes = await request(app).post('/api/v1/auth/logout').set(authHeader);
            expect(logoutRes.status).toBe(200);
            expect(logoutRes.body.data.loggedOut).toBe(true);
        }, 60000);

        it('requires admin approval for MANAGER/ADMIN registration before verification and login succeed', async () => {
            const email = `reg-role-${Date.now()}@erp.local`;
            const regRes = await request(app).post('/api/v1/auth/register').send({
                name: 'Role Select Test User',
                email,
                password: 'Password@123',
                role: 'MANAGER',
            });

            expect(regRes.status).toBe(201);
            expect(regRes.body.data.user.role).toBe('MANAGER');
            expect(regRes.body.data.user.approvalStatus).toBe('PENDING');
            expect(regRes.body.data.approvalRequired).toBe(true);
            expect(regRes.body.data.user.isEmailVerified).toBe(false);
            expect(regRes.body.data.verificationRequired).toBe(true);
            const createdId = regRes.body.data.user.id;

            try {
                // Pending login must be blocked with 403 APPROVAL_PENDING
                const pendingLogin = await request(app).post('/api/v1/auth/login').send({
                    email,
                    password: 'Password@123',
                });
                expect(pendingLogin.status).toBe(403);
                expect(pendingLogin.body.error.code).toBe('APPROVAL_PENDING');

                // Admin logs in and clicks OK / Approve
                const adminLogin = await request(app)
                    .post('/api/v1/auth/login')
                    .send({ email: adminEmail, password: adminPass });
                expect(adminLogin.status).toBe(200);
                const adminHeader = { Authorization: `Bearer ${adminLogin.body.data.tokens.accessToken}` };

                // Admin rejects first -> role selection becomes locked (400) -> Reopen -> role unlocked -> approve
                const rejectRes = await request(app)
                    .post(`/api/v1/auth/users/${createdId}/reject`)
                    .set(adminHeader);
                expect(rejectRes.status).toBe(200);
                expect(rejectRes.body.data.approvalStatus).toBe('REJECTED');

                const lockedRoleRes = await request(app)
                    .patch(`/api/v1/auth/users/${createdId}/role`)
                    .set(adminHeader)
                    .send({ role: 'VIEWER' });
                expect(lockedRoleRes.status).toBe(400);

                const reopenRes = await request(app)
                    .post(`/api/v1/auth/users/${createdId}/reopen`)
                    .set(adminHeader);
                expect(reopenRes.status).toBe(200);
                expect(reopenRes.body.data.approvalStatus).toBe('PENDING');

                const roleAfterReopenRes = await request(app)
                    .patch(`/api/v1/auth/users/${createdId}/role`)
                    .set(adminHeader)
                    .send({ role: 'VIEWER' });
                expect(roleAfterReopenRes.status).toBe(200);
                expect(roleAfterReopenRes.body.data.role).toBe('VIEWER');

                const approveRes = await request(app)
                    .post(`/api/v1/auth/users/${createdId}/approve`)
                    .set(adminHeader);
                expect(approveRes.status).toBe(200);
                expect(approveRes.body.data.user.approvalStatus).toBe('APPROVED');

                // Admin cannot change own role, but can change another user's role
                const adminId = adminLogin.body.data.user.id;
                const selfRoleRes = await request(app)
                    .patch(`/api/v1/auth/users/${adminId}/role`)
                    .set(adminHeader)
                    .send({ role: 'VIEWER' });
                expect(selfRoleRes.status).toBe(403);
                expect(selfRoleRes.body.error.code).toBe('FORBIDDEN');

                const otherRoleRes = await request(app)
                    .patch(`/api/v1/auth/users/${createdId}/role`)
                    .set(adminHeader)
                    .send({ role: 'MANAGER' });
                expect(otherRoleRes.status).toBe(200);

                // Approved but unverified login must now be blocked with 403 EMAIL_NOT_VERIFIED
                const blockedLogin = await request(app).post('/api/v1/auth/login').send({
                    email,
                    password: 'Password@123',
                });
                expect(blockedLogin.status).toBe(403);
                expect(blockedLogin.body.error.code).toBe('EMAIL_NOT_VERIFIED');

                // Insert a known verification token for this user and verify via API
                const rawToken = randomBytes(32).toString('hex');
                const tokenHash = createHash('sha256').update(rawToken).digest('hex');
                await EmailVerificationTokenModel.create({
                    userId: createdId,
                    tokenHash,
                    expiresAt: new Date(Date.now() + 60_000),
                });

                const verifyRes = await request(app)
                    .post('/api/v1/auth/verify-email')
                    .send({ token: rawToken });
                expect(verifyRes.status).toBe(200);
                expect(verifyRes.body.data.verified).toBe(true);

                // Verified login now succeeds and returns tokens
                const okLogin = await request(app).post('/api/v1/auth/login').send({
                    email,
                    password: 'Password@123',
                });
                expect(okLogin.status).toBe(200);
                expect(okLogin.body.data.user.isEmailVerified).toBe(true);
                expect(okLogin.body.data.tokens.accessToken).toBeTruthy();

                const userToken = okLogin.body.data.tokens.accessToken;
                const updateProfileRes = await request(app)
                    .patch('/api/v1/auth/me')
                    .set('Authorization', `Bearer ${userToken}`)
                    .send({
                    name: 'Updated Role User',
                    phone: '+91 9876543210',
                    dob: '2001-05-14',
                    address: {
                        street: '22 College Street',
                        area: 'Central Avenue',
                        city: 'Kolkata',
                        state: 'West Bengal',
                        postalCode: '700073',
                        country: 'India',
                    },
                });
                expect(updateProfileRes.status).toBe(200);
                expect(updateProfileRes.body.data.name).toBe('Updated Role User');
                expect(updateProfileRes.body.data.dob).toBe('2001-05-14');
                expect(updateProfileRes.body.data.address.city).toBe('Kolkata');

                const deleteRes = await request(app)
                    .delete('/api/v1/auth/me')
                    .set('Authorization', `Bearer ${userToken}`)
                    .send({ confirmText: 'DELETE' });
                expect(deleteRes.status).toBe(200);
                expect(deleteRes.body.data.deleted).toBe(true);

                const afterDeleteMe = await request(app)
                    .get('/api/v1/auth/me')
                    .set('Authorization', `Bearer ${userToken}`);
                expect(afterDeleteMe.status).toBe(401);
            }
            finally {
                await EmailVerificationTokenModel.deleteMany({ userId: createdId });
                await RefreshTokenModel.deleteMany({ userId: createdId });
                await UserModel.deleteOne({ _id: createdId });
            }
        }, 20000);

        it('exports audit logs CSV across 1m/3m/6m durations and custom from/to date range', async () => {
            const adminLogin = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: adminEmail, password: adminPass });
            expect(adminLogin.status).toBe(200);
            const adminToken = adminLogin.body.data.tokens.accessToken;

            const oneMonthRes = await request(app)
                .get('/api/v1/audit-logs/export.csv?duration=1m')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(oneMonthRes.status).toBe(200);
            expect(oneMonthRes.headers['content-type']).toContain('text/csv');
            expect(oneMonthRes.text).toContain('Timestamp (ISO),Action,Entity Type');

            const customRangeRes = await request(app)
                .get('/api/v1/audit-logs/export.csv?duration=custom&from=2025-01-01&to=2030-12-31')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(customRangeRes.status).toBe(200);
            expect(customRangeRes.headers['content-disposition']).toContain('audit-logs-2025-01-01-to-2030-12-31.csv');

            const invalidRangeRes = await request(app)
                .get('/api/v1/audit-logs/export.csv?duration=custom&from=2026-12-10&to=2026-12-01')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(invalidRangeRes.status).toBe(400);
        }, 15000);

        it('executes Purchase Order lifecycle (DRAFT -> APPROVED -> RECEIVED ACID restock) and forecast accuracy evaluation', async () => {
            const adminLogin = await request(app)
                .post('/api/v1/auth/login')
                .send({ email: adminEmail, password: adminPass });
            expect(adminLogin.status).toBe(200);
            const authHeader = { Authorization: `Bearer ${adminLogin.body.data.tokens.accessToken}` };

            const suffix = Date.now();
            let supplierId;
            let productId;
            let poId;

            try {
                const supRes = await request(app)
                    .post('/api/v1/suppliers')
                    .set(authHeader)
                    .send({
                    name: `Vitest PO Vendor ${suffix}`,
                    contactEmail: `po-${suffix}@vendor.local`,
                    phone: '+91-9876543210',
                    region: 'Pune',
                    reliabilityScore: 0.94,
                });
                expect(supRes.status).toBe(201);
                supplierId = supRes.body.data.id;

                const prodRes = await request(app)
                    .post('/api/v1/products')
                    .set(authHeader)
                    .send({
                    sku: `VITEST-PO-${suffix}`,
                    name: `Vitest PO Copper ${suffix}`,
                    category: 'Metals',
                    unit: 'kg',
                    reorderLevel: 40,
                    targetSafetyStock: 150,
                });
                expect(prodRes.status).toBe(201);
                productId = prodRes.body.data.id;

                // Seed historical + overlapping forecast/actual day to verify live accuracy telemetry
                const todayStr = new Date().toISOString().slice(0, 10);
                await PriceHistoryModel.create({
                    productId,
                    supplierId,
                    price: 920,
                    sourceType: 'MANUAL_ENTRY',
                    recordedAt: new Date(`${todayStr}T10:00:00.000Z`),
                });
                await PriceForecastModel.create({
                    productId,
                    horizonDays: 14,
                    targetDate: new Date(`${todayStr}T00:00:00.000Z`),
                    predictedPrice: 900,
                    lowerBound: 880,
                    upperBound: 925,
                    modelName: 'HistGradientBoostingRegressor',
                    modelVersion: '2.0.0',
                    mape: 3.5,
                    recommendation: 'BUY_NOW',
                });

                const accRes = await request(app)
                    .get(`/api/v1/forecasts/${productId}/accuracy?horizonDays=14`)
                    .set(authHeader);
                expect(accRes.status).toBe(200);
                expect(accRes.body.data.overlapCount).toBe(1);
                expect(accRes.body.data.realizedMae).toBe(20);
                expect(accRes.body.data.driftStatus).toBe('HEALTHY');

                const createPoRes = await request(app)
                    .post('/api/v1/purchase-orders')
                    .set(authHeader)
                    .send({
                    productId,
                    supplierId,
                    quantity: 85,
                    unitPrice: 910,
                    sourceSignal: 'BUY_NOW',
                    notes: 'Auto-created from BUY_NOW signal',
                });
                expect(createPoRes.status).toBe(201);
                expect(createPoRes.body.data.status).toBe('DRAFT');
                expect(createPoRes.body.data.totalAmount).toBe(77350);
                poId = createPoRes.body.data.id;

                const approveRes = await request(app)
                    .post(`/api/v1/purchase-orders/${poId}/approve`)
                    .set(authHeader);
                expect(approveRes.status).toBe(200);
                expect(approveRes.body.data.status).toBe('APPROVED');

                const receiveRes = await request(app)
                    .post(`/api/v1/purchase-orders/${poId}/receive`)
                    .set(authHeader);
                expect(receiveRes.status).toBe(200);
                expect(receiveRes.body.data.status).toBe('RECEIVED');

                const invDoc = await InventoryItemModel.findOne({ productId, supplierId }).lean();
                expect(invDoc).toBeTruthy();
                expect(invDoc.availableQty).toBe(85);
                expect(invDoc.availabilityStatus).toBe('IN_STOCK');
            }
            finally {
                if (poId)
                    await PurchaseOrderModel.deleteOne({ _id: poId });
                if (productId) {
                    await PriceForecastModel.deleteMany({ productId });
                    await PriceHistoryModel.deleteMany({ productId });
                    await InventoryMovementModel.deleteMany({ productId });
                    await InventoryItemModel.deleteMany({ productId });
                    await ProductModel.deleteOne({ _id: productId });
                }
                if (supplierId)
                    await SupplierModel.deleteOne({ _id: supplierId });
            }
        }, 20000);

        it('delivers targeted price-target & lowest-rate notifications only to the user who configured the alert', async () => {
            const [adminLogin, viewerLogin] = await Promise.all([
                request(app).post('/api/v1/auth/login').send({ email: adminEmail, password: adminPass }),
                request(app).post('/api/v1/auth/login').send({ email: viewerEmail, password: viewerPass }),
            ]);
            expect(adminLogin.status).toBe(200);
            expect(viewerLogin.status).toBe(200);
            const adminToken = adminLogin.body.data.tokens.accessToken;
            const viewerToken = viewerLogin.body.data.tokens.accessToken;
            const adminHeader = { Authorization: `Bearer ${adminToken}` };
            const viewerHeader = { Authorization: `Bearer ${viewerToken}` };

            const unique = Date.now();
            let productId = '';
            const sseServer = http.createServer(app);
            await new Promise((resolve) => sseServer.listen(0, '127.0.0.1', resolve));
            const serverPort = sseServer.address().port;
            const sseController = new AbortController();
            let sseText = '';
            let pumpPromise = Promise.resolve();

            try {
                // Open real-time SSE notification stream as VIEWER
                const sseRes = await fetch(
                    `http://127.0.0.1:${serverPort}/api/v1/notifications/stream?token=${encodeURIComponent(viewerToken)}`,
                    { signal: sseController.signal }
                );
                expect(sseRes.status).toBe(200);
                expect(sseRes.headers.get('content-type')).toContain('text/event-stream');

                const sseReader = sseRes.body.getReader();
                const decoder = new TextDecoder();
                pumpPromise = (async () => {
                    try {
                        while (true) {
                            const { value, done } = await sseReader.read();
                            if (done)
                                break;
                            sseText += decoder.decode(value, { stream: true });
                        }
                    }
                    catch {
                        // Stream aborted in cleanup
                    }
                })();

                const prodRes = await request(app)
                    .post('/api/v1/products')
                    .set(adminHeader)
                    .send({
                    sku: `ALT-SKU-${unique}`,
                    name: `Alert Test Copper ${unique}`,
                    category: 'Metals',
                    unit: 'kg',
                    reorderLevel: 10,
                    targetSafetyStock: 50,
                });
                expect(prodRes.status).toBe(201);
                productId = prodRes.body.data.id;

                // Seed baseline price of 900
                const basePriceRes = await request(app)
                    .post('/api/v1/prices')
                    .set(adminHeader)
                    .send({ productId, price: 900, sourceType: 'MARKET_SURVEY' });
                expect(basePriceRes.status).toBe(201);

                // Viewer configures TARGET_PRICE <= 850 and LOWEST_RATE alert
                const targetAlertRes = await request(app)
                    .post('/api/v1/notifications/alerts')
                    .set(viewerHeader)
                    .send({
                    productId,
                    alertType: 'TARGET_PRICE',
                    direction: 'BELOW',
                    targetPrice: 850,
                    notifyEmail: false,
                });
                expect(targetAlertRes.status).toBe(201);
                expect(targetAlertRes.body.data.triggeredImmediately).toBe(false);

                const lowestAlertRes = await request(app)
                    .post('/api/v1/notifications/alerts')
                    .set(viewerHeader)
                    .send({
                    productId,
                    alertType: 'LOWEST_RATE',
                    notifyEmail: false,
                });
                expect(lowestAlertRes.status).toBe(201);

                // Price goes up to 920 -> zero alerts should fire
                await request(app)
                    .post('/api/v1/prices')
                    .set(adminHeader)
                    .send({ productId, price: 920, sourceType: 'MARKET_SURVEY' });

                const beforeHit = await request(app)
                    .get('/api/v1/notifications')
                    .set(viewerHeader);
                expect(beforeHit.status).toBe(200);
                expect(beforeHit.body.data.unreadCount).toBe(0);

                // Price drops to 800 -> hits BOTH target <= 850 and lowest rate (< 900) for VIEWER only
                const dipPriceRes = await request(app)
                    .post('/api/v1/prices')
                    .set(adminHeader)
                    .send({ productId, price: 800, sourceType: 'MARKET_SURVEY' });
                expect(dipPriceRes.status).toBe(201);

                // Verify real-time SSE stream received both alert notifications immediately
                for (let i = 0; i < 20 && (!sseText.includes('PRICE_TARGET_REACHED') || !sseText.includes('LOWEST_PRICE_REACHED')); i += 1) {
                    await new Promise((r) => setTimeout(r, 50));
                }
                expect(sseText).toContain('event: connected');
                expect(sseText).toContain('event: notification');
                expect(sseText).toContain('PRICE_TARGET_REACHED');
                expect(sseText).toContain('LOWEST_PRICE_REACHED');

                const viewerNotifRes = await request(app)
                    .get('/api/v1/notifications')
                    .set(viewerHeader);
                expect(viewerNotifRes.status).toBe(200);
                expect(viewerNotifRes.body.data.unreadCount).toBe(2);
                const types = viewerNotifRes.body.data.items.map((n) => n.type).sort();
                expect(types).toEqual(['LOWEST_PRICE_REACHED', 'PRICE_TARGET_REACHED']);

                // Admin (who did NOT set any alert) must not receive viewer's personal price alert
                const adminNotifRes = await request(app)
                    .get('/api/v1/notifications')
                    .set(adminHeader);
                expect(adminNotifRes.status).toBe(200);
                const leakedToAdmin = adminNotifRes.body.data.items.filter(
                    (n) => n.metadata?.productId === productId
                );
                expect(leakedToAdmin.length).toBe(0);

                // Mark one read, then mark remaining read
                const firstNotifId = viewerNotifRes.body.data.items[0].id;
                const markOneRes = await request(app)
                    .patch(`/api/v1/notifications/${firstNotifId}/read`)
                    .set(viewerHeader);
                expect(markOneRes.status).toBe(200);
                expect(markOneRes.body.data.isRead).toBe(true);

                const markAllRes = await request(app)
                    .patch('/api/v1/notifications/read-all')
                    .set(viewerHeader);
                expect(markAllRes.status).toBe(200);
                expect(markAllRes.body.data.markedCount).toBe(1);
            }
            finally {
                sseController.abort();
                sseServer.closeAllConnections?.();
                await new Promise((resolve) => sseServer.close(resolve));
                await pumpPromise.catch(() => {});
                if (productId) {
                    await PriceAlertModel.deleteMany({ productId });
                    await PriceHistoryModel.deleteMany({ productId });
                    await ProductModel.deleteOne({ _id: productId });
                }
                if (testUserIds.length > 0) {
                    await NotificationModel.deleteMany({ userId: { $in: testUserIds } });
                }
            }
        }, 20000);
    });
});
