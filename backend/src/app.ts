import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { checkDatabaseHealth } from './config/db';
import { env } from './config/env';
import { mlClient } from './config/mlClient';
import { openApiSpec } from './config/openapi';
import { errorHandler } from './middleware/errorHandler';
import { requestContext } from './middleware/requestContext';
import { MlModelRegistryModel } from './models/MlModelRegistry';
import { auditRoutes } from './modules/audit/audit.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes';
import { forecastsRoutes } from './modules/forecasts/forecasts.routes';
import { inventoryRoutes } from './modules/inventory/inventory.routes';
import { pricesRoutes } from './modules/prices/prices.routes';
import { productsRoutes } from './modules/products/products.routes';
import { reportsRoutes } from './modules/reports/reports.routes';
import { suppliersRoutes } from './modules/suppliers/suppliers.routes';
import { ApiError } from './utils/ApiError';
import { asyncHandler } from './utils/asyncHandler';
import { cache } from './utils/cache';

export function createApp() {
  const app = express();

  app.use(helmet());
  const configuredOrigins = env.CORS_ORIGIN.split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const projectVercelPattern = /^https:\/\/enterprise-resource-planning-[a-z0-9-]+\.vercel\.app$/;

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        const normalized = origin.replace(/\/+$/, '');
        if (
          configuredOrigins.includes('*') ||
          configuredOrigins.includes(normalized) ||
          projectVercelPattern.test(normalized)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(requestContext);

  app.get(
    '/api/v1/health',
    asyncHandler(async (_req, res) => {
      const dbStatus = await checkDatabaseHealth();
      let mlStatus: 'up' | 'down' = 'down';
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
      } catch {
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
    })
  );

  app.get('/api/v1/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/suppliers', suppliersRoutes);
  app.use('/api/v1/products', productsRoutes);
  app.use('/api/v1/inventory', inventoryRoutes);
  app.use('/api/v1/prices', pricesRoutes);
  app.use('/api/v1/forecasts', forecastsRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);
  app.use('/api/v1/audit-logs', auditRoutes);
  app.use('/api/v1/reports', reportsRoutes);

  app.use((req, _res, next) => {
    next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
  });

  app.use(errorHandler);

  return app;
}
