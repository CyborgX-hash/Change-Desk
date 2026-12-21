import { Router, Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody, validateParams } from '../middleware/validate';
import {
  createDocumentSchema,
  documentIdParamSchema,
  projectIdParamSchema,
  versionParamsSchema
} from '../validators/schemas';
import { assertSameTenant, getTenantContext } from '../utils/tenant';
import { Errors } from '../utils/errors';
import {
  removeFileQuietly,
  resolveSafeStoragePath,
  sanitizeDisplayFilename,
  uploadMiddleware,
  validateAndExtractUploadedFile
} from '../utils/fileSecurity';

const router = Router();

router.use(requireAuth);

// Create a new document inside a project (DESIGNER only)
router.post(
  '/projects/:projectId/documents',
  requireRole(Role.DESIGNER),
  validateParams(projectIdParamSchema),
  validateBody(createDocumentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const project = await prisma.project.findUnique({
        where: { id: req.params.projectId },
        select: { id: true, organisationId: true }
      });
      assertSameTenant(project, auth.organisationId, 'Project');

      const document = await prisma.document.create({
        data: {
          organisationId: auth.organisationId,
          projectId: project!.id,
          title: req.body.title,
          description: req.body.description || null,
          category: req.body.category,
          currentVersionNumber: 0
        }
      });

      return res.status(201).json({ document });
    } catch (err) {
      return next(err);
    }
  }
);

// Get document details with full immutable version history
router.get(
  '/documents/:documentId',
  validateParams(documentIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const document = await prisma.document.findUnique({
        where: { id: req.params.documentId },
        include: {
          project: {
            select: { id: true, name: true, code: true, organisationId: true }
          },
          versions: {
            orderBy: { versionNumber: 'desc' },
            select: {
              id: true,
              versionNumber: true,
              originalFilename: true,
              mimeType: true,
              fileSizeBytes: true,
              sha256Hash: true,
              extractedText: true,
              createdAt: true,
              uploadedBy: { select: { id: true, fullName: true, role: true } }
            }
          },
          comparisonRuns: {
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: {
              id: true,
              fromVersionId: true,
              toVersionId: true,
              status: true,
              provider: true,
              model: true,
              attemptCount: true,
              errorCode: true,
              errorMessage: true,
              completedAt: true,
              createdAt: true,
              _count: { select: { changes: true } }
            }
          }
        }
      });

      const scoped = assertSameTenant(document, auth.organisationId, 'Document');
      return res.json({
        document: {
          id: scoped.id,
          title: scoped.title,
          description: scoped.description,
          category: scoped.category,
          currentVersionNumber: scoped.currentVersionNumber,
          createdAt: scoped.createdAt,
          updatedAt: scoped.updatedAt,
          project: {
            id: scoped.project.id,
            name: scoped.project.name,
            code: scoped.project.code
          },
          versions: scoped.versions,
          comparisonRuns: scoped.comparisonRuns.map((r) => ({
            ...r,
            changeCount: r._count.changes
          }))
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Upload a new immutable document version (.txt or text-based .pdf) — DESIGNER only
router.post(
  '/documents/:documentId/versions',
  requireRole(Role.DESIGNER),
  validateParams(documentIdParamSchema),
  uploadMiddleware.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    const uploadedFile = req.file;
    try {
      if (!uploadedFile) {
        return next(Errors.badRequest('Please select a .txt or .pdf file to upload'));
      }

      const auth = getTenantContext(req);
      const document = await prisma.document.findUnique({
        where: { id: req.params.documentId },
        select: { id: true, projectId: true, organisationId: true, currentVersionNumber: true }
      });
      assertSameTenant(document, auth.organisationId, 'Document');

      const validated = await validateAndExtractUploadedFile(
        uploadedFile.path,
        uploadedFile.originalname
      );
      const safeOriginalFilename = sanitizeDisplayFilename(uploadedFile.originalname);

      const version = await prisma.$transaction(async (tx) => {
        const latest = await tx.documentVersion.findFirst({
          where: { documentId: document!.id, organisationId: auth.organisationId },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true }
        });
        const nextVersionNumber = (latest?.versionNumber ?? 0) + 1;

        const created = await tx.documentVersion.create({
          data: {
            organisationId: auth.organisationId,
            documentId: document!.id,
            projectId: document!.projectId,
            versionNumber: nextVersionNumber,
            originalFilename: safeOriginalFilename,
            storageKey: uploadedFile.filename,
            mimeType: validated.detectedMimeType,
            fileSizeBytes: validated.fileSizeBytes,
            sha256Hash: validated.sha256Hash,
            extractedText: validated.extractedText,
            uploadedById: auth.userId
          },
          select: {
            id: true,
            versionNumber: true,
            originalFilename: true,
            mimeType: true,
            fileSizeBytes: true,
            sha256Hash: true,
            extractedText: true,
            createdAt: true,
            uploadedBy: { select: { id: true, fullName: true, role: true } }
          }
        });

        await tx.document.update({
          where: { id: document!.id },
          data: { currentVersionNumber: nextVersionNumber }
        });

        return created;
      });

      return res.status(201).json({ version });
    } catch (err) {
      removeFileQuietly(uploadedFile?.path);
      return next(err);
    }
  }
);

// Get a single immutable version including extracted text
router.get(
  '/documents/:documentId/versions/:versionId',
  validateParams(versionParamsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const version = await prisma.documentVersion.findFirst({
        where: {
          id: req.params.versionId,
          documentId: req.params.documentId,
          organisationId: auth.organisationId
        },
        select: {
          id: true,
          documentId: true,
          projectId: true,
          versionNumber: true,
          originalFilename: true,
          mimeType: true,
          fileSizeBytes: true,
          sha256Hash: true,
          extractedText: true,
          createdAt: true,
          uploadedBy: { select: { id: true, fullName: true, role: true } }
        }
      });

      if (!version) {
        return next(Errors.notFound('Document version not found'));
      }

      return res.json({ version });
    } catch (err) {
      return next(err);
    }
  }
);

// Safely download the original uploaded file
router.get(
  '/documents/:documentId/versions/:versionId/download',
  validateParams(versionParamsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const version = await prisma.documentVersion.findFirst({
        where: {
          id: req.params.versionId,
          documentId: req.params.documentId,
          organisationId: auth.organisationId
        },
        select: {
          storageKey: true,
          originalFilename: true,
          mimeType: true
        }
      });

      if (!version) {
        return next(Errors.notFound('Document version not found'));
      }

      const safePath = resolveSafeStoragePath(version.storageKey);
      const safeName = sanitizeDisplayFilename(version.originalFilename);

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', version.mimeType);
      return res.download(safePath, safeName, (err) => {
        if (err && !res.headersSent) {
          return next(Errors.notFound('Stored document file is unavailable'));
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
