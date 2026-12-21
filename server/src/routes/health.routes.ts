import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { env } from '../config/env';

const router = Router();

router.get('/health', async (_req: Request, res: Response, _next: NextFunction) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      status: 'ok',
      service: 'project-change-desk-api',
      database: 'connected',
      aiProviderConfigured: env.aiConfigured,
      aiModel: env.GROK_MODEL,
      timestamp: new Date().toISOString()
    });
  } catch {
    return res.status(503).json({
      status: 'degraded',
      service: 'project-change-desk-api',
      database: 'disconnected',
      timestamp: new Date().toISOString()
    });
  }
});

export default router;
