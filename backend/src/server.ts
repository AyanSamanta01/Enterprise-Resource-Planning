import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { startScheduledJobs } from './jobs/scheduler';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`ERP Backend running on http://localhost:${env.PORT}`, {
      nodeEnv: env.NODE_ENV,
      mlServiceUrl: env.ML_SERVICE_URL,
    });
    startScheduledJobs();
  });

  async function shutdown(signal: string) {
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
