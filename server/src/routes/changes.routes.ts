import { Router, Request, Response, NextFunction } from 'express';
import { ChangeStatus, DecisionType, Department, Role } from '@prisma/client';
import { withTenantDb } from '../config/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody, validateParams } from '../middleware/validate';
import { changeIdParamSchema, reviewChangeSchema } from '../validators/schemas';
import { assertSameTenant, getTenantContext } from '../utils/tenant';
import { Errors } from '../utils/errors';
import { parseCursorPagination, sliceCursorPage } from '../utils/pagination';
import { recordAuditEvent } from '../utils/audit';

const router = Router();

router.use(requireAuth);

const changeInclude = {
  project: { select: { id: true, name: true, code: true } },
  document: { select: { id: true, title: true } },
  fromVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
  toVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
  evidence: { orderBy: { side: 'asc' as const } },
  latestReviewedBy: { select: { id: true, fullName: true, role: true } },
  decisions: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      reviewer: { select: { id: true, fullName: true, role: true } }
    }
  }
};

// Pending changes awaiting reviewer decision (cursor-paginated)
router.get(
  '/pending',
  requireRole(Role.DESIGNER, Role.REVIEWER),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
      const { cursor, limit } = parseCursorPagination(req, 25, 100);

      const page = await withTenantDb(auth.organisationId, async (tx) => {
        const rows = await tx.change.findMany({
          where: {
            organisationId: auth.organisationId,
            status: ChangeStatus.PENDING_REVIEW,
            ...(projectId ? { projectId } : {})
          },
          orderBy: [{ flaggedForManualReview: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          include: changeInclude
        });

        const sliced = sliceCursorPage(rows, limit);
        return {
          changes: sliced.items,
          nextCursor: sliced.nextCursor,
          hasMore: sliced.hasMore
        };
      });

      return res.json(page);
    } catch (err) {
      return next(err);
    }
  }
);

// Official approved changes feed (cursor-paginated)
router.get('/approved', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    const deptParam =
      typeof req.query.department === 'string' ? req.query.department.toUpperCase() : undefined;
    const { cursor, limit } = parseCursorPagination(req, 25, 100);

    const isDeptUser = auth.role === Role.MARKETING || auth.role === Role.SALES;
    let departmentFilter: Department | undefined;

    if (isDeptUser) {
      departmentFilter = auth.role as Department;
    } else if (deptParam === 'MARKETING' || deptParam === 'SALES') {
      departmentFilter = deptParam as Department;
    }

    const page = await withTenantDb(auth.organisationId, async (tx) => {
      const rows = await tx.change.findMany({
        where: {
          organisationId: auth.organisationId,
          status: ChangeStatus.APPROVED,
          ...(projectId ? { projectId } : {}),
          ...(departmentFilter ? { affectedDepartments: { has: departmentFilter } } : {})
        },
        orderBy: [{ latestReviewedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: changeInclude
      });

      const sliced = sliceCursorPage(rows, limit);
      return {
        changes: sliced.items,
        nextCursor: sliced.nextCursor,
        hasMore: sliced.hasMore
      };
    });

    return res.json(page);
  } catch (err) {
    return next(err);
  }
});

// Rejected changes list (cursor-paginated)
router.get(
  '/rejected',
  requireRole(Role.DESIGNER, Role.REVIEWER),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const { cursor, limit } = parseCursorPagination(req, 25, 100);

      const page = await withTenantDb(auth.organisationId, async (tx) => {
        const rows = await tx.change.findMany({
          where: {
            organisationId: auth.organisationId,
            status: ChangeStatus.REJECTED
          },
          orderBy: [{ latestReviewedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          include: changeInclude
        });

        const sliced = sliceCursorPage(rows, limit);
        return {
          changes: sliced.items,
          nextCursor: sliced.nextCursor,
          hasMore: sliced.hasMore
        };
      });

      return res.json(page);
    } catch (err) {
      return next(err);
    }
  }
);

// Immutable review decision audit history (cursor-paginated)
router.get(
  '/decisions',
  requireRole(Role.DESIGNER, Role.REVIEWER),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const { cursor, limit } = parseCursorPagination(req, 30, 100);

      const page = await withTenantDb(auth.organisationId, async (tx) => {
        const rows = await tx.reviewDecision.findMany({
          where: { organisationId: auth.organisationId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          include: {
            reviewer: { select: { id: true, fullName: true, role: true } },
            change: {
              select: {
                id: true,
                field: true,
                oldValue: true,
                newValue: true,
                status: true,
                affectedDepartments: true,
                project: { select: { id: true, name: true, code: true } },
                document: { select: { id: true, title: true } }
              }
            }
          }
        });

        const sliced = sliceCursorPage(rows, limit);
        return {
          decisions: sliced.items,
          nextCursor: sliced.nextCursor,
          hasMore: sliced.hasMore
        };
      });

      return res.json(page);
    } catch (err) {
      return next(err);
    }
  }
);

// Single change detail
router.get(
  '/:changeId',
  validateParams(changeIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const scoped = await withTenantDb(auth.organisationId, async (tx) => {
        const change = await tx.change.findFirst({
          where: { id: req.params.changeId, organisationId: auth.organisationId },
          include: changeInclude
        });
        return assertSameTenant(change, auth.organisationId, 'Change');
      });

      if (auth.role === Role.MARKETING || auth.role === Role.SALES) {
        if (
          scoped.status !== ChangeStatus.APPROVED ||
          !scoped.affectedDepartments.includes(auth.role as Department)
        ) {
          return next(
            Errors.forbidden('This change is not published to your department feed')
          );
        }
      }

      return res.json({ change: scoped });
    } catch (err) {
      return next(err);
    }
  }
);

// Approve or reject a pending change (REVIEWER only, atomic RLS transaction)
router.post(
  '/:changeId/review',
  requireRole(Role.REVIEWER),
  validateParams(changeIdParamSchema),
  validateBody(reviewChangeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const { decision, comment } = req.body as {
        decision: 'APPROVED' | 'REJECTED';
        comment: string;
      };

      const result = await withTenantDb(auth.organisationId, async (tx) => {
        const existing = await tx.change.findFirst({
          where: { id: req.params.changeId, organisationId: auth.organisationId },
          include: {
            project: { select: { name: true, code: true } },
            document: { select: { title: true } }
          }
        });

        const scoped = assertSameTenant(existing, auth.organisationId, 'Change');

        if (scoped.status !== ChangeStatus.PENDING_REVIEW) {
          throw Errors.conflict(
            `This change has already been ${scoped.status.toLowerCase()} and cannot be reviewed again.`
          );
        }

        const now = new Date();
        const nextStatus =
          decision === 'APPROVED' ? ChangeStatus.APPROVED : ChangeStatus.REJECTED;

        const updatedCount = await tx.change.updateMany({
          where: {
            id: scoped.id,
            organisationId: auth.organisationId,
            status: ChangeStatus.PENDING_REVIEW
          },
          data: {
            status: nextStatus,
            latestReviewedById: auth.userId,
            latestReviewedAt: now,
            latestReviewComment: comment
          }
        });

        if (updatedCount.count === 0) {
          throw Errors.conflict('This change has already been reviewed by another session.');
        }

        const decisionRecord = await tx.reviewDecision.create({
          data: {
            organisationId: auth.organisationId,
            changeId: scoped.id,
            reviewerId: auth.userId,
            decision:
              decision === 'APPROVED' ? DecisionType.APPROVED : DecisionType.REJECTED,
            comment
          },
          include: {
            reviewer: { select: { id: true, fullName: true, role: true } }
          }
        });

        let notificationsCreated = 0;

        if (decision === 'APPROVED' && scoped.affectedDepartments.length > 0) {
          const targetRoles = scoped.affectedDepartments.map((d) =>
            d === Department.MARKETING ? Role.MARKETING : Role.SALES
          );

          const recipients = await tx.user.findMany({
            where: {
              organisationId: auth.organisationId,
              isActive: true,
              role: { in: targetRoles }
            },
            select: { id: true, role: true }
          });

          if (recipients.length > 0) {
            const created = await tx.notification.createMany({
              data: recipients.map((user) => ({
                organisationId: auth.organisationId,
                recipientUserId: user.id,
                department:
                  user.role === Role.MARKETING ? Department.MARKETING : Department.SALES,
                changeId: scoped.id,
                title: `Approved Change: ${scoped.field} (${scoped.project.name})`,
                message: `${scoped.field} updated from "${scoped.oldValue}" to "${scoped.newValue}". Suggested action: ${scoped.suggestedAction}`
              }))
            });
            notificationsCreated = created.count;
          }
        }

        await recordAuditEvent(tx, {
          organisationId: auth.organisationId,
          actorUserId: auth.userId,
          action: decision === 'APPROVED' ? 'CHANGE_APPROVED' : 'CHANGE_REJECTED',
          resourceType: 'CHANGE',
          resourceId: scoped.id,
          outcome: 'SUCCESS',
          ipAddress: req.ip,
          metadata: { notificationsCreated }
        });

        const updatedChange = await tx.change.findFirst({
          where: { id: scoped.id, organisationId: auth.organisationId },
          include: changeInclude
        });

        return {
          change: updatedChange,
          decision: decisionRecord,
          notificationsCreated
        };
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
