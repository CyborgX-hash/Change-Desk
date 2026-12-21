import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { logger } from './utils/logger';
import { ensureUploadDir } from './utils/fileSecurity';

async function bootstrap() {
  ensureUploadDir();
  await prisma.$connect();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info('Project Change Desk API listening', {
      port: env.PORT,
      env: env.NODE_ENV,
      aiConfigured: env.aiConfigured,
      aiModel: env.GROK_MODEL
    });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start server', {
    error: err instanceof Error ? err.message : String(err)
  });
  process.exit(1);
});
