import { Router, Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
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

// List comparison runs for a document
router.get(
  '/documents/:documentId/comparisons',
  validateParams(documentIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const doc = await prisma.document.findUnique({
        where: { id: req.params.documentId },
        select: { id: true, organisationId: true }
      });
      assertSameTenant(doc, auth.organisationId, 'Document');

      const comparisons = await prisma.comparisonRun.findMany({
        where: { organisationId: auth.organisationId, documentId: doc!.id },
        orderBy: { createdAt: 'desc' },
        include: {
          fromVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
          toVersion: { select: { id: true, versionNumber: true, originalFilename: true } },
          initiatedBy: { select: { id: true, fullName: true } },
          _count: { select: { changes: true } }
        }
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

// Detailed comparison run with detected changes & evidence
router.get(
  '/comparisons/:comparisonId',
  validateParams(comparisonIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const comparison = await prisma.comparisonRun.findUnique({
        where: { id: req.params.comparisonId },
        include: {
          document: {
            select: {
              id: true,
              title: true,
              project: { select: { id: true, name: true, code: true } }
            }
          },
          fromVersion: { select: { id: true, versionNumber: true, originalFilename: true, extractedText: true } },
          toVersion: { select: { id: true, versionNumber: true, originalFilename: true, extractedText: true } },
          initiatedBy: { select: { id: true, fullName: true } }
        }
      });

      const scoped = assertSameTenant(comparison, auth.organisationId, 'Comparison');

      const changes = await prisma.change.findMany({
        where: {
          organisationId: auth.organisationId,
          documentId: scoped.documentId,
          fromVersionId: scoped.fromVersionId,
          toVersionId: scoped.toVersionId
        },
        orderBy: { createdAt: 'asc' },
        include: {
          evidence: true,
          latestReviewedBy: { select: { id: true, fullName: true, role: true } }
        }
      });

      return res.json({ comparison: scoped, changes });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
