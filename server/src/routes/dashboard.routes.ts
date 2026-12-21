import { Router, Request, Response, NextFunction } from 'express';
import { ChangeStatus, Department, Role } from '@prisma/client';
import { withTenantDb } from '../config/prisma';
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

    const summary = await withTenantDb(orgId, async (tx) => {
      const [
        totalProjects,
        totalDocuments,
        changeCountsByStatus,
        deptApprovedCount,
        unreadNotifications,
        recentUploads,
        recentApprovedChanges,
        recentNotifications,
        pendingQueuePreview
      ] = await Promise.all([
        tx.project.count({ where: { organisationId: orgId } }),
        tx.document.count({ where: { organisationId: orgId } }),
        // Single grouped aggregation instead of 3 separate COUNT queries
        isDeptUser
          ? Promise.resolve([])
          : tx.change.groupBy({
              by: ['status'],
              where: { organisationId: orgId },
              _count: { _all: true }
            }),
        isDeptUser
          ? tx.change.count({
              where: { organisationId: orgId, status: ChangeStatus.APPROVED, ...deptFilter }
            })
          : Promise.resolve(0),
        tx.notification.count({
          where: { organisationId: orgId, recipientUserId: auth.userId, isRead: false }
        }),
        tx.documentVersion.findMany({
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
        tx.change.findMany({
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
        tx.notification.findMany({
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
          : tx.change.findMany({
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

      const countMap = new Map<ChangeStatus, number>();
      for (const row of changeCountsByStatus) {
        countMap.set(row.status, row._count._all);
      }

      return {
        metrics: {
          totalProjects,
          totalDocuments,
          pendingReviews: isDeptUser ? 0 : (countMap.get(ChangeStatus.PENDING_REVIEW) ?? 0),
          approvedChanges: isDeptUser
            ? deptApprovedCount
            : (countMap.get(ChangeStatus.APPROVED) ?? 0),
          rejectedChanges: isDeptUser ? 0 : (countMap.get(ChangeStatus.REJECTED) ?? 0),
          unreadNotifications
        },
        recentUploads,
        recentApprovedChanges,
        recentNotifications,
        pendingQueuePreview
      };
    });

    return res.json(summary);
  } catch (err) {
    return next(err);
  }
});

export default router;
