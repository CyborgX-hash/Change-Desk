import { Router, Request, Response, NextFunction } from 'express';
import { withTenantDb } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { validateParams } from '../middleware/validate';
import { notificationIdParamSchema } from '../validators/schemas';
import { getTenantContext } from '../utils/tenant';
import { Errors } from '../utils/errors';
import { parseCursorPagination, sliceCursorPage } from '../utils/pagination';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const unreadOnly = req.query.unreadOnly === 'true';
    const { cursor, limit } = parseCursorPagination(req, 30, 100);

    const payload = await withTenantDb(auth.organisationId, async (tx) => {
      const [rows, unreadCount] = await Promise.all([
        tx.notification.findMany({
          where: {
            organisationId: auth.organisationId,
            recipientUserId: auth.userId,
            ...(unreadOnly ? { isRead: false } : {})
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
            id: true,
            department: true,
            changeId: true,
            title: true,
            message: true,
            isRead: true,
            readAt: true,
            createdAt: true,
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
        }),
        tx.notification.count({
          where: {
            organisationId: auth.organisationId,
            recipientUserId: auth.userId,
            isRead: false
          }
        })
      ]);

      const page = sliceCursorPage(rows, limit);
      return {
        notifications: page.items,
        unreadCount,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore
      };
    });

    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

router.get('/unread-count', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const unreadCount = await withTenantDb(auth.organisationId, (tx) =>
      tx.notification.count({
        where: {
          organisationId: auth.organisationId,
          recipientUserId: auth.userId,
          isRead: false
        }
      })
    );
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
      const notification = await withTenantDb(auth.organisationId, async (tx) => {
        const existing = await tx.notification.findFirst({
          where: {
            id: req.params.notificationId,
            organisationId: auth.organisationId,
            recipientUserId: auth.userId
          }
        });

        if (!existing) {
          throw Errors.notFound('Notification not found');
        }

        return tx.notification.update({
          where: { id: existing.id },
          data: {
            isRead: true,
            readAt: existing.readAt ?? new Date()
          }
        });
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
    const updated = await withTenantDb(auth.organisationId, (tx) =>
      tx.notification.updateMany({
        where: {
          organisationId: auth.organisationId,
          recipientUserId: auth.userId,
          isRead: false
        },
        data: {
          isRead: true,
          readAt: new Date()
        }
      })
    );
    return res.json({ updatedCount: updated.count });
  } catch (err) {
    return next(err);
  }
});

export default router;
