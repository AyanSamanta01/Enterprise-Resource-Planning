import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startScheduledJobs } from './jobs/scheduler.js';
import { ensureDefaultAdmin } from './seed/defaultAdmin.js';

async function bootstrap() {
    await connectDatabase();
    await ensureDefaultAdmin();

    const app = createApp();
    const server = app.listen(env.PORT, () => {
        logger.info(`ERP Backend running on http://localhost:${env.PORT}`, {
            nodeEnv: env.NODE_ENV,
            mlServiceUrl: env.ML_SERVICE_URL,
        });
        startScheduledJobs();
    });

    async function shutdown(signal) {
        logger.info(`Received ${signal}, shutting down gracefully...`);
        server.close(async () => {
            await disconnectDatabase();
            process.exit(0);
        });
    }

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
    logger.error('Failed to start ERP Backend', {
        error: err instanceof Error ? err.stack ?? err.message : String(err),
    });
    process.exit(1);
});
