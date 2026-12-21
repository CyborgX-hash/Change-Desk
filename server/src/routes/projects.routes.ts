import { Router, Request, Response, NextFunction } from 'express';
import { ChangeStatus, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody, validateParams } from '../middleware/validate';
import { createProjectSchema, projectIdParamSchema } from '../validators/schemas';
import { assertSameTenant, getTenantContext } from '../utils/tenant';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = getTenantContext(req);
    const projects = await prisma.project.findMany({
      where: { organisationId: auth.organisationId },
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, fullName: true, role: true } },
        _count: {
          select: {
            documents: true,
            documentVersions: true,
            changes: true
          }
        },
        changes: {
          where: { status: ChangeStatus.PENDING_REVIEW },
          select: { id: true }
        }
      }
    });

    const isDeptUser = auth.role === Role.MARKETING || auth.role === Role.SALES;
    return res.json({
      projects: projects.map((p) => ({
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
        pendingChangeCount: isDeptUser ? 0 : p.changes.length
      }))
    });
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
      // Explicitly bind organisationId and createdById from server-side identity only
      const project = await prisma.project.create({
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
      const project = await prisma.project.findUnique({
        where: { id: req.params.projectId },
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
      });

      const scopedProject = assertSameTenant(project, auth.organisationId, 'Project');

      const [pendingCount, approvedCount, rejectedCount] = await Promise.all([
        prisma.change.count({
          where: {
            organisationId: auth.organisationId,
            projectId: scopedProject.id,
            status: ChangeStatus.PENDING_REVIEW
          }
        }),
        prisma.change.count({
          where: {
            organisationId: auth.organisationId,
            projectId: scopedProject.id,
            status: ChangeStatus.APPROVED
          }
        }),
        prisma.change.count({
          where: {
            organisationId: auth.organisationId,
            projectId: scopedProject.id,
            status: ChangeStatus.REJECTED
          }
        })
      ]);

      const isDeptUser = auth.role === Role.MARKETING || auth.role === Role.SALES;
      return res.json({
        project: {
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
            pending: isDeptUser ? 0 : pendingCount,
            approved: approvedCount,
            rejected: isDeptUser ? 0 : rejectedCount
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
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
