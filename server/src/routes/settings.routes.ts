import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';
import { getTenantContext } from '../utils/tenant';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const [organisation, users] = await Promise.all([
      prisma.organisation.findUnique({
        where: { id: auth.organisationId },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          settings: true,
          createdAt: true
        }
      }),
      prisma.user.findMany({
        where: { organisationId: auth.organisationId },
        orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true
        }
      })
    ]);

    return res.json({
      organisation,
      members: users,
      aiConfiguration: {
        provider: 'xAI Grok',
        configured: env.aiConfigured,
        model: env.GROK_MODEL,
        endpointHost: new URL(env.GROK_API_URL).host,
        timeoutMs: env.GROK_TIMEOUT_MS
      },
      uploadPolicy: {
        allowedFormats: ['.txt', '.pdf (text-based)'],
        maxFileSizeMb: env.MAX_FILE_SIZE_MB
      }
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
