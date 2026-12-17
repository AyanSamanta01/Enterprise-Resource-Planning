import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { checkDatabaseHealth } from './config/db.js';
import { env } from './config/env.js';
import { mlClient } from './config/mlClient.js';
import { openApiSpec } from './config/openapi.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestContext } from './middleware/requestContext.js';
import { MlModelRegistryModel } from './models/MlModelRegistry.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { forecastsRoutes } from './modules/forecasts/forecasts.routes.js';
import { inventoryRoutes } from './modules/inventory/inventory.routes.js';
import { notificationsRoutes } from './modules/notifications/notifications.routes.js';
import { pricesRoutes } from './modules/prices/prices.routes.js';
import { productsRoutes } from './modules/products/products.routes.js';
import { purchaseOrdersRoutes } from './modules/purchase-orders/purchaseOrders.routes.js';
import { reportsRoutes } from './modules/reports/reports.routes.js';
import { suppliersRoutes } from './modules/suppliers/suppliers.routes.js';
import { ApiError } from './utils/ApiError.js';
import { asyncHandler } from './utils/asyncHandler.js';
import { cache } from './utils/cache.js';

export function createApp() {
    const app = express();

    app.use(helmet());
    const configuredOrigins = env.CORS_ORIGIN.split(',')
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter(Boolean);
    const projectVercelPattern = /^https:\/\/enterprise-resource-planning-[a-z0-9-]+\.vercel\.app$/;

    app.use(cors({
        origin(origin, callback) {
            if (!origin) {
                return callback(null, true);
            }
            const normalized = origin.replace(/\/+$/, '');
            if (configuredOrigins.includes('*') ||
                configuredOrigins.includes(normalized) ||
                projectVercelPattern.test(normalized)) {
                return callback(null, true);
            }
            return callback(null, false);
        },
        credentials: true,
    }));
    app.use(compression({
        filter(req, res) {
            if (req.path === '/api/v1/notifications/stream') {
                return false;
            }
            return compression.filter(req, res);
        },
    }));
    app.use(express.json({ limit: '2mb' }));
    app.use(requestContext);

    app.get('/api/v1/health', asyncHandler(async (_req, res) => {
        const dbStatus = await checkDatabaseHealth();
        let mlStatus = 'down';
        let mlArtifacts = 0;
        let registeredModels = 0;

        if (dbStatus === 'up') {
            registeredModels = await MlModelRegistryModel.countDocuments().catch(() => 0);
        }

        try {
            const mlHealth = await mlClient.health();
            if (mlHealth.status === 'ok') {
                mlStatus = 'up';
                mlArtifacts = mlHealth.artifacts_count ?? 0;
            }
        }
        catch {
            mlStatus = 'down';
        }

        const overall = dbStatus === 'up' && mlStatus === 'up' ? 'ok' : 'degraded';
        res.status(dbStatus === 'up' ? 200 : 503).json({
            success: dbStatus === 'up',
            data: {
                status: overall,
                timestamp: new Date().toISOString(),
                uptimeSeconds: Math.round(process.uptime()),
                services: {
                    database: dbStatus,
                    databaseEngine: 'MongoDB Atlas (Mongoose)',
                    mlService: mlStatus,
                    mlArtifacts,
                    registeredModels,
                },
                cache: cache.stats(),
            },
        });
    }));

    app.get('/api/v1/openapi.json', (_req, res) => {
        res.json(openApiSpec);
    });

    app.use('/api/v1/auth', authRoutes);
    app.use('/api/v1/suppliers', suppliersRoutes);
    app.use('/api/v1/products', productsRoutes);
    app.use('/api/v1/purchase-orders', purchaseOrdersRoutes);
    app.use('/api/v1/inventory', inventoryRoutes);
    app.use('/api/v1/prices', pricesRoutes);
    app.use('/api/v1/forecasts', forecastsRoutes);
    app.use('/api/v1/dashboard', dashboardRoutes);
    app.use('/api/v1/audit-logs', auditRoutes);
    app.use('/api/v1/reports', reportsRoutes);
    app.use('/api/v1/notifications', notificationsRoutes);

    app.use((req, _res, next) => {
        next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
    });

    app.use(errorHandler);

    return app;
}
