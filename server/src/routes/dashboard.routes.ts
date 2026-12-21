import { Router, Request, Response, NextFunction } from 'express';
import { ChangeStatus, Department, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { getTenantContext } from '../utils/tenant';

const router = Router();

router.use(requireAuth);

router.get('/summary', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const orgId = auth.organisationId;
    const isDeptUser = auth.role === Role.MARKETING || auth.role === Role.SALES;
    const deptFilter = isDeptUser ? { affectedDepartments: { has: auth.role as Department } } : {};

    const [
      totalProjects,
      totalDocuments,
      pendingReviews,
      approvedChanges,
      rejectedChanges,
      unreadNotifications,
      recentUploads,
      recentApprovedChanges,
      recentNotifications,
      pendingQueuePreview
    ] = await Promise.all([
      prisma.project.count({ where: { organisationId: orgId } }),
      prisma.document.count({ where: { organisationId: orgId } }),
      prisma.change.count({
        where: { organisationId: orgId, status: ChangeStatus.PENDING_REVIEW }
      }),
      prisma.change.count({
        where: { organisationId: orgId, status: ChangeStatus.APPROVED, ...deptFilter }
      }),
      prisma.change.count({
        where: { organisationId: orgId, status: ChangeStatus.REJECTED }
      }),
      prisma.notification.count({
        where: { organisationId: orgId, recipientUserId: auth.userId, isRead: false }
      }),
      prisma.documentVersion.findMany({
        where: { organisationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          versionNumber: true,
          originalFilename: true,
          mimeType: true,
          fileSizeBytes: true,
          createdAt: true,
          uploadedBy: { select: { id: true, fullName: true, role: true } },
          document: { select: { id: true, title: true } },
          project: { select: { id: true, name: true, code: true } }
        }
      }),
      prisma.change.findMany({
        where: { organisationId: orgId, status: ChangeStatus.APPROVED, ...deptFilter },
        orderBy: { latestReviewedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          field: true,
          oldValue: true,
          newValue: true,
          affectedDepartments: true,
          suggestedAction: true,
          latestReviewedAt: true,
          impactType: true,
          project: { select: { id: true, name: true, code: true } },
          document: { select: { id: true, title: true } }
        }
      }),
      prisma.notification.findMany({
        where: { organisationId: orgId, recipientUserId: auth.userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          title: true,
          message: true,
          department: true,
          isRead: true,
          changeId: true,
          createdAt: true
        }
      }),
      isDeptUser
        ? Promise.resolve([])
        : prisma.change.findMany({
            where: { organisationId: orgId, status: ChangeStatus.PENDING_REVIEW },
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: {
              id: true,
              field: true,
              oldValue: true,
              newValue: true,
              confidence: true,
              impactType: true,
              flaggedForManualReview: true,
              affectedDepartments: true,
              createdAt: true,
              project: { select: { id: true, name: true, code: true } },
              document: { select: { id: true, title: true } }
            }
          })
    ]);

    return res.json({
      metrics: {
        totalProjects,
        totalDocuments,
        pendingReviews: isDeptUser ? 0 : pendingReviews,
        approvedChanges,
        rejectedChanges: isDeptUser ? 0 : rejectedChanges,
        unreadNotifications
      },
      recentUploads,
      recentApprovedChanges,
      recentNotifications,
      pendingQueuePreview
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
