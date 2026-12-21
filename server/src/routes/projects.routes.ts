import { Router, Request, Response, NextFunction } from 'express';
import { ChangeStatus, Role } from '@prisma/client';
import { withTenantDb } from '../config/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody, validateParams } from '../middleware/validate';
import { createProjectSchema, projectIdParamSchema } from '../validators/schemas';
import { assertSameTenant, getTenantContext } from '../utils/tenant';
import { parseCursorPagination, sliceCursorPage } from '../utils/pagination';
import { recordAuditEvent } from '../utils/audit';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const { cursor, limit } = parseCursorPagination(req, 25, 100);
    const isDeptUser = auth.role === Role.MARKETING || auth.role === Role.SALES;

    const page = await withTenantDb(auth.organisationId, async (tx) => {
      const rows = await tx.project.findMany({
        where: { organisationId: auth.organisationId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          name: true,
          code: true,
          description: true,
          location: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          createdBy: { select: { id: true, fullName: true, role: true } },
          _count: {
            select: {
              documents: true,
              documentVersions: true
            }
          }
        }
      });

      const sliced = sliceCursorPage(rows, limit);
      const projectIds = sliced.items.map((p) => p.id);

      // Single grouped query for pending change counts (avoids N+1 or loading change IDs)
      const pendingByProject =
        !isDeptUser && projectIds.length > 0
          ? await tx.change.groupBy({
              by: ['projectId'],
              where: {
                organisationId: auth.organisationId,
                projectId: { in: projectIds },
                status: ChangeStatus.PENDING_REVIEW
              },
              _count: { _all: true }
            })
          : [];

      const pendingMap = new Map(pendingByProject.map((r) => [r.projectId, r._count._all]));

      return {
        projects: sliced.items.map((p) => ({
          id: p.id,
          name: p.name,
          code: p.code,
          description: p.description,
          location: p.location,
          status: p.status,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          createdBy: p.createdBy,
          documentCount: p._count.documents,
          versionCount: p._count.documentVersions,
          pendingChangeCount: isDeptUser ? 0 : (pendingMap.get(p.id) ?? 0)
        })),
        nextCursor: sliced.nextCursor,
        hasMore: sliced.hasMore
      };
    });

    return res.json(page);
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireRole(Role.DESIGNER),
  validateBody(createProjectSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const project = await withTenantDb(auth.organisationId, async (tx) => {
        const created = await tx.project.create({
          data: {
            organisationId: auth.organisationId,
            createdById: auth.userId,
            name: req.body.name,
            code: req.body.code,
            description: req.body.description || null,
            location: req.body.location || null
          },
          include: {
            createdBy: { select: { id: true, fullName: true, role: true } }
          }
        });

        await recordAuditEvent(tx, {
          organisationId: auth.organisationId,
          actorUserId: auth.userId,
          action: 'PROJECT_CREATED',
          resourceType: 'PROJECT',
          resourceId: created.id,
          outcome: 'SUCCESS',
          ipAddress: req.ip,
          metadata: { code: created.code }
        });

        return created;
      });

      return res.status(201).json({ project });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/:projectId',
  validateParams(projectIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const isDeptUser = auth.role === Role.MARKETING || auth.role === Role.SALES;

      const payload = await withTenantDb(auth.organisationId, async (tx) => {
        const [project, statusCounts] = await Promise.all([
          tx.project.findFirst({
            where: { id: req.params.projectId, organisationId: auth.organisationId },
            include: {
              createdBy: { select: { id: true, fullName: true, role: true } },
              documents: {
                orderBy: { createdAt: 'desc' },
                include: {
                  versions: {
                    orderBy: { versionNumber: 'desc' },
                    take: 1,
                    select: {
                      id: true,
                      versionNumber: true,
                      originalFilename: true,
                      createdAt: true,
                      uploadedBy: { select: { id: true, fullName: true } }
                    }
                  },
                  _count: {
                    select: {
                      versions: true,
                      comparisonRuns: true,
                      changes: true
                    }
                  }
                }
              }
            }
          }),
          tx.change.groupBy({
            by: ['status'],
            where: {
              organisationId: auth.organisationId,
              projectId: req.params.projectId
            },
            _count: { _all: true }
          })
        ]);

        const scopedProject = assertSameTenant(project, auth.organisationId, 'Project');
        const countMap = new Map(statusCounts.map((s) => [s.status, s._count._all]));

        return {
          id: scopedProject.id,
          name: scopedProject.name,
          code: scopedProject.code,
          description: scopedProject.description,
          location: scopedProject.location,
          status: scopedProject.status,
          createdAt: scopedProject.createdAt,
          updatedAt: scopedProject.updatedAt,
          createdBy: scopedProject.createdBy,
          changeCounts: {
            pending: isDeptUser ? 0 : (countMap.get(ChangeStatus.PENDING_REVIEW) ?? 0),
            approved: countMap.get(ChangeStatus.APPROVED) ?? 0,
            rejected: isDeptUser ? 0 : (countMap.get(ChangeStatus.REJECTED) ?? 0)
          },
          documents: scopedProject.documents.map((doc) => ({
            id: doc.id,
            title: doc.title,
            description: doc.description,
            category: doc.category,
            currentVersionNumber: doc.currentVersionNumber,
            versionCount: doc._count.versions,
            comparisonCount: doc._count.comparisonRuns,
            latestVersion: doc.versions[0] || null,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt
          }))
        };
      });

      return res.json({ project: payload });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
