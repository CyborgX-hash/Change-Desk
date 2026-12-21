import fs from 'fs';
import { Router, Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { withTenantDb } from '../config/prisma';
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
  sanitizeDisplayFilename,
  uploadMiddleware,
  validateAndExtractUploadedFile
} from '../utils/fileSecurity';
import {
  createSignedDownloadToken,
  deletePrivateObjectQuietly,
  getPrivateObjectPathOrStreamUrl,
  putPrivateObject,
  verifySignedDownloadToken
} from '../services/storage/objectStorage.service';
import { recordAuditEvent } from '../utils/audit';

const router = Router();

// Short-lived signed URL download endpoint (token carries HMAC signature + expiry + tenant binding)
router.get('/documents/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!token) {
      return next(Errors.unauthorized('Missing download token'));
    }

    const payload = verifySignedDownloadToken(token);

    // Verify inside RLS transaction that the version still exists in that tenant
    await withTenantDb(payload.orgId, async (tx) => {
      const version = await tx.documentVersion.findFirst({
        where: {
          id: payload.verId,
          documentId: payload.docId,
          organisationId: payload.orgId
        },
        select: { id: true }
      });
      if (!version) {
        throw Errors.notFound('Document version not found');
      }
    });

    const target = await getPrivateObjectPathOrStreamUrl({
      organisationId: payload.orgId,
      storageKey: payload.storageKey
    });

    if (target.kind === 'redirect') {
      return res.redirect(302, target.url);
    }

    const safeName = sanitizeDisplayFilename(payload.filename);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', payload.mimeType);
    return res.download(target.filePath, safeName);
  } catch (err) {
    return next(err);
  }
});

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
      const document = await withTenantDb(auth.organisationId, async (tx) => {
        const project = await tx.project.findFirst({
          where: { id: req.params.projectId, organisationId: auth.organisationId },
          select: { id: true, organisationId: true }
        });
        assertSameTenant(project, auth.organisationId, 'Project');

        const created = await tx.document.create({
          data: {
            organisationId: auth.organisationId,
            projectId: project!.id,
            title: req.body.title,
            description: req.body.description || null,
            category: req.body.category,
            currentVersionNumber: 0
          }
        });

        await recordAuditEvent(tx, {
          organisationId: auth.organisationId,
          actorUserId: auth.userId,
          action: 'DOCUMENT_CREATED',
          resourceType: 'DOCUMENT',
          resourceId: created.id,
          outcome: 'SUCCESS',
          ipAddress: req.ip
        });

        return created;
      });

      return res.status(201).json({ document });
    } catch (err) {
      return next(err);
    }
  }
);

// Get document details with version metadata (selective projection: omits extractedText)
router.get(
  '/documents/:documentId',
  validateParams(documentIdParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const scoped = await withTenantDb(auth.organisationId, async (tx) => {
        const document = await tx.document.findFirst({
          where: { id: req.params.documentId, organisationId: auth.organisationId },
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

        return assertSameTenant(document, auth.organisationId, 'Document');
      });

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
      const validated = await validateAndExtractUploadedFile(
        uploadedFile.path,
        uploadedFile.originalname
      );
      const safeOriginalFilename = sanitizeDisplayFilename(uploadedFile.originalname);
      const fileBuffer = fs.readFileSync(uploadedFile.path);

      // Persist raw binary in private tenant-partitioned object storage, then remove Multer temp file
      await putPrivateObject({
        organisationId: auth.organisationId,
        storageKey: uploadedFile.filename,
        buffer: fileBuffer,
        mimeType: validated.detectedMimeType
      });
      removeFileQuietly(uploadedFile.path);

      const version = await withTenantDb(auth.organisationId, async (tx) => {
        const document = await tx.document.findFirst({
          where: { id: req.params.documentId, organisationId: auth.organisationId },
          select: { id: true, projectId: true, organisationId: true }
        });
        assertSameTenant(document, auth.organisationId, 'Document');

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

        await recordAuditEvent(tx, {
          organisationId: auth.organisationId,
          actorUserId: auth.userId,
          action: 'DOCUMENT_VERSION_UPLOADED',
          resourceType: 'DOCUMENT_VERSION',
          resourceId: created.id,
          outcome: 'SUCCESS',
          ipAddress: req.ip,
          metadata: {
            documentId: document!.id,
            versionNumber: nextVersionNumber,
            fileSizeBytes: validated.fileSizeBytes
          }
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

// Get a single immutable version including extracted text (on-demand)
router.get(
  '/documents/:documentId/versions/:versionId',
  validateParams(versionParamsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const version = await withTenantDb(auth.organisationId, (tx) =>
        tx.documentVersion.findFirst({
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
        })
      );

      if (!version) {
        return next(Errors.notFound('Document version not found'));
      }

      return res.json({ version });
    } catch (err) {
      return next(err);
    }
  }
);

// Issue short-lived signed download URL for an authorised user
router.get(
  '/documents/:documentId/versions/:versionId/download-url',
  validateParams(versionParamsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const version = await withTenantDb(auth.organisationId, async (tx) => {
        const found = await tx.documentVersion.findFirst({
          where: {
            id: req.params.versionId,
            documentId: req.params.documentId,
            organisationId: auth.organisationId
          },
          select: {
            id: true,
            storageKey: true,
            originalFilename: true,
            mimeType: true
          }
        });
        if (!found) {
          throw Errors.notFound('Document version not found');
        }

        await recordAuditEvent(tx, {
          organisationId: auth.organisationId,
          actorUserId: auth.userId,
          action: 'DOCUMENT_SIGNED_URL_ISSUED',
          resourceType: 'DOCUMENT_VERSION',
          resourceId: found.id,
          outcome: 'SUCCESS',
          ipAddress: req.ip
        });

        return found;
      });

      const signed = createSignedDownloadToken({
        orgId: auth.organisationId,
        docId: req.params.documentId,
        verId: version.id,
        userId: auth.userId,
        storageKey: version.storageKey,
        filename: version.originalFilename,
        mimeType: version.mimeType
      });

      return res.json({
        downloadUrl: `/api/documents/download?token=${encodeURIComponent(signed.token)}`,
        expiresAt: signed.expiresAt
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Direct authorised download (backward compatible)
router.get(
  '/documents/:documentId/versions/:versionId/download',
  validateParams(versionParamsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const version = await withTenantDb(auth.organisationId, (tx) =>
        tx.documentVersion.findFirst({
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
        })
      );

      if (!version) {
        return next(Errors.notFound('Document version not found'));
      }

      const target = await getPrivateObjectPathOrStreamUrl({
        organisationId: auth.organisationId,
        storageKey: version.storageKey
      });

      if (target.kind === 'redirect') {
        return res.redirect(302, target.url);
      }

      const safeName = sanitizeDisplayFilename(version.originalFilename);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Type', version.mimeType);
      return res.download(target.filePath, safeName, (err) => {
        if (err && !res.headersSent) {
          return next(Errors.notFound('Stored document file is unavailable'));
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Delete a document version (DESIGNER only; blocked if referenced by APPROVED changes)
router.delete(
  '/documents/:documentId/versions/:versionId',
  requireRole(Role.DESIGNER),
  validateParams(versionParamsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = getTenantContext(req);
      const { documentId, versionId } = req.params;

      const deleted = await withTenantDb(auth.organisationId, async (tx) => {
        const version = await tx.documentVersion.findFirst({
          where: {
            id: versionId,
            documentId,
            organisationId: auth.organisationId
          },
          select: {
            id: true,
            versionNumber: true,
            storageKey: true
          }
        });

        if (!version) {
          throw Errors.notFound('Document version not found');
        }

        const approvedRef = await tx.change.findFirst({
          where: {
            organisationId: auth.organisationId,
            documentId,
            status: 'APPROVED',
            OR: [{ fromVersionId: versionId }, { toVersionId: versionId }]
          },
          select: { id: true }
        });

        if (approvedRef) {
          throw Errors.conflict(
            'Cannot delete a version that has approved changes in the official feed.'
          );
        }

        const relatedChanges = await tx.change.findMany({
          where: {
            organisationId: auth.organisationId,
            documentId,
            OR: [{ fromVersionId: versionId }, { toVersionId: versionId }]
          },
          select: { id: true }
        });
        const changeIds = relatedChanges.map((c) => c.id);

        if (changeIds.length > 0) {
          await tx.notification.deleteMany({
            where: { organisationId: auth.organisationId, changeId: { in: changeIds } }
          });
          await tx.reviewDecision.deleteMany({
            where: { organisationId: auth.organisationId, changeId: { in: changeIds } }
          });
          await tx.changeEvidence.deleteMany({
            where: { organisationId: auth.organisationId, changeId: { in: changeIds } }
          });
          await tx.change.deleteMany({
            where: { organisationId: auth.organisationId, id: { in: changeIds } }
          });
        }

        await tx.comparisonRun.deleteMany({
          where: {
            organisationId: auth.organisationId,
            documentId,
            OR: [{ fromVersionId: versionId }, { toVersionId: versionId }]
          }
        });

        await tx.documentVersion.delete({
          where: { id: versionId }
        });

        const remainingLatest = await tx.documentVersion.findFirst({
          where: { organisationId: auth.organisationId, documentId },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true }
        });
        const currentVersionNumber = remainingLatest?.versionNumber ?? 0;

        await tx.document.update({
          where: { id: documentId },
          data: { currentVersionNumber }
        });

        await recordAuditEvent(tx, {
          organisationId: auth.organisationId,
          actorUserId: auth.userId,
          action: 'DOCUMENT_VERSION_DELETED',
          resourceType: 'DOCUMENT_VERSION',
          resourceId: versionId,
          outcome: 'SUCCESS',
          ipAddress: req.ip,
          metadata: { documentId, versionNumber: version.versionNumber }
        });

        return { storageKey: version.storageKey, currentVersionNumber };
      });

      await deletePrivateObjectQuietly({
        organisationId: auth.organisationId,
        storageKey: deleted.storageKey
      });

      return res.json({
        deletedVersionId: versionId,
        currentVersionNumber: deleted.currentVersionNumber
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
