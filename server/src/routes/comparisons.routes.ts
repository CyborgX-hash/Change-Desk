import { Router, Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { withTenantDb } from '../config/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { aiLimiter } from '../middleware/rateLimit';
import { validateBody, validateParams } from '../middleware/validate';
import {
  compareDocumentsSchema,
  comparisonIdParamSchema,
  documentIdParamSchema
} from '../validators/schemas';
import { assertSameTenant, getTenantContext } from '../utils/tenant';
import { runDocumentComparison } from '../services/ai/comparison.service';

const router = Router();

router.use(requireAuth);

// Trigger or retry AI comparison (DESIGNER only, rate-limited)
router.post(
  '/documents/:documentId/compare',
  requireRole(Role.DESIGNER),
  aiLimiter,
  validateParams(documentIdParamSchema),
  validateBody(compareDocumentsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const result = await runDocumentComparison({
        organisationId: auth.organisationId,
        userId: auth.userId,
        documentId: req.params.documentId,
        fromVersionId: req.body.fromVersionId,
        toVersionId: req.body.toVersionId
      });

      return res.status(201).json({
        comparison: result.run,
        changes: result.changes,
        skippedDuplicates: result.skippedDuplicates
      });
    } catch (err) {
      return next(err);
    }
  }
);

// List comparison runs for a document (DESIGNER & REVIEWER only)
router.get(
  '/documents/:documentId/comparisons',
  requireRole(Role.DESIGNER, Role.REVIEWER),
  validateParams(documentIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const comparisons = await withTenantDb(auth.organisationId, async (tx) => {
        const doc = await tx.document.findFirst({
          where: { id: req.params.documentId, organisationId: auth.organisationId },
          select: { id: true, organisationId: true }
        });
        assertSameTenant(doc, auth.organisationId, 'Document');

        return tx.comparisonRun.findMany({
          where: { organisationId: auth.organisationId, documentId: doc!.id },
          orderBy: { createdAt: 'desc' },
          include: {
            fromVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
            toVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
            initiatedBy: { select: { id: true, fullName: true } },
            _count: { select: { changes: true } }
          }
        });
      });

      return res.json({
        comparisons: comparisons.map((c) => ({
          ...c,
          changeCount: c._count.changes
        }))
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Detailed comparison run (DESIGNER & REVIEWER only; selective projection omits extractedText)
router.get(
  '/comparisons/:comparisonId',
  requireRole(Role.DESIGNER, Role.REVIEWER),
  validateParams(comparisonIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const result = await withTenantDb(auth.organisationId, async (tx) => {
        const comparison = await tx.comparisonRun.findFirst({
          where: { id: req.params.comparisonId, organisationId: auth.organisationId },
          include: {
            document: {
              select: {
                id: true,
                title: true,
                project: { select: { id: true, name: true, code: true } }
              }
            },
            fromVersion: {
              select: { id: true, versionNumber: true, originalFilename: true }
            },
            toVersion: {
              select: { id: true, versionNumber: true, originalFilename: true }
            },
            initiatedBy: { select: { id: true, fullName: true } }
          }
        });

        const scoped = assertSameTenant(comparison, auth.organisationId, 'Comparison');

        const changes = await tx.change.findMany({
          where: {
            organisationId: auth.organisationId,
            documentId: scoped.documentId,
            fromVersionId: scoped.fromVersionId,
            toVersionId: scoped.toVersionId
          },
          orderBy: { createdAt: 'asc' },
          include: {
            project: { select: { id: true, name: true, code: true } },
            document: { select: { id: true, title: true } },
            fromVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
            toVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
            evidence: { orderBy: { side: 'asc' } },
            latestReviewedBy: { select: { id: true, fullName: true, role: true } },
            decisions: {
              orderBy: { createdAt: 'desc' },
              include: {
                reviewer: { select: { id: true, fullName: true, role: true } }
              }
            }
          }
        });

        return { comparison: scoped, changes };
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
