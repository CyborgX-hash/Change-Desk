import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { validateParams } from '../middleware/validate';
import { notificationIdParamSchema } from '../validators/schemas';
import { getTenantContext } from '../utils/tenant';
import { Errors } from '../utils/errors';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const unreadOnly = req.query.unreadOnly === 'true';

    const notifications = await prisma.notification.findMany({
      where: {
        organisationId: auth.organisationId,
        recipientUserId: auth.userId,
        ...(unreadOnly ? { isRead: false } : {})
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        change: {
          select: {
            id: true,
            field: true,
            oldValue: true,
            newValue: true,
            suggestedAction: true,
            project: { select: { id: true, name: true, code: true } },
            document: { select: { id: true, title: true } }
          }
        }
      }
    });

    const unreadCount = await prisma.notification.count({
      where: {
        organisationId: auth.organisationId,
        recipientUserId: auth.userId,
        isRead: false
      }
    });

    return res.json({ notifications, unreadCount });
  } catch (err) {
    return next(err);
  }
});

router.get('/unread-count', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const unreadCount = await prisma.notification.count({
      where: {
        organisationId: auth.organisationId,
        recipientUserId: auth.userId,
        isRead: false
      }
    });
    return res.json({ unreadCount });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/:notificationId/read',
  validateParams(notificationIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const existing = await prisma.notification.findFirst({
        where: {
          id: req.params.notificationId,
          organisationId: auth.organisationId,
          recipientUserId: auth.userId
        }
      });

      if (!existing) {
        return next(Errors.notFound('Notification not found'));
      }

      const notification = await prisma.notification.update({
        where: { id: existing.id },
        data: {
          isRead: true,
          readAt: existing.readAt ?? new Date()
        }
      });

      return res.json({ notification });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/read-all', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const updated = await prisma.notification.updateMany({
      where: {
        organisationId: auth.organisationId,
        recipientUserId: auth.userId,
        isRead: false
      },
      data: {
        isRead: true,
        readAt: new Date()
      }
    });
    return res.json({ updatedCount: updated.count });
  } catch (err) {
    return next(err);
  }
});

export default router;
