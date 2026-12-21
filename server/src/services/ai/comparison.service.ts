import {
  ChangeStatus,
  ComparisonStatus,
  Department,
  EvidenceSide,
  ImpactType
} from '@prisma/client';
import { withTenantDb } from '../../config/prisma';
import { AppError, Errors } from '../../utils/errors';
import { assertSameTenant } from '../../utils/tenant';
import { recordAuditEvent } from '../../utils/audit';
import { computeChangeFingerprint, evaluateEvidenceGrounding } from './evidence';
import { GrokProvider } from './grok.provider';
import { AIProvider } from './types';

let activeProvider: AIProvider = new GrokProvider();

export function setAIProvider(provider: AIProvider) {
  activeProvider = provider;
}

export function resetAIProvider() {
  activeProvider = new GrokProvider();
}

function mapDepartment(dept: 'Marketing' | 'Sales'): Department {
  return dept === 'Marketing' ? Department.MARKETING : Department.SALES;
}

export async function runDocumentComparison(params: {
  organisationId: string;
  userId: string;
  documentId: string;
  fromVersionId?: string;
  toVersionId?: string;
}) {
  // Phase 1 (short RLS transaction): verify tenant ownership, load only the 2 versions' text, and create PENDING run
  const setup = await withTenantDb(params.organisationId, async (tx) => {
    const document = await tx.document.findFirst({
      where: { id: params.documentId, organisationId: params.organisationId },
      select: {
        id: true,
        organisationId: true,
        title: true,
        project: { select: { id: true, name: true, code: true } },
        versions: {
          orderBy: { versionNumber: 'asc' },
          select: {
            id: true,
            organisationId: true,
            versionNumber: true
          }
        }
      }
    });

    const scopedDoc = assertSameTenant(document, params.organisationId, 'Document');
    if (scopedDoc.versions.length < 2) {
      throw Errors.badRequest(
        'At least two document versions are required before running an AI comparison.'
      );
    }

    let fromMeta = params.fromVersionId
      ? scopedDoc.versions.find((v) => v.id === params.fromVersionId)
      : scopedDoc.versions[scopedDoc.versions.length - 2];
    let toMeta = params.toVersionId
      ? scopedDoc.versions.find((v) => v.id === params.toVersionId)
      : scopedDoc.versions[scopedDoc.versions.length - 1];

    if (!fromMeta || !toMeta) {
      throw Errors.notFound('Selected document version was not found in this document');
    }
    if (fromMeta.id === toMeta.id) {
      throw Errors.badRequest('Please select two different versions to compare');
    }
    if (fromMeta.versionNumber > toMeta.versionNumber) {
      const tmp = fromMeta;
      fromMeta = toMeta;
      toMeta = tmp;
    }

    // Selectively fetch extractedText ONLY for the 2 versions being compared
    const [fromVersion, toVersion, previousAttempts] = await Promise.all([
      tx.documentVersion.findFirstOrThrow({
        where: { id: fromMeta.id, organisationId: params.organisationId },
        select: { id: true, versionNumber: true, extractedText: true }
      }),
      tx.documentVersion.findFirstOrThrow({
        where: { id: toMeta.id, organisationId: params.organisationId },
        select: { id: true, versionNumber: true, extractedText: true }
      }),
      tx.comparisonRun.count({
        where: {
          organisationId: params.organisationId,
          documentId: scopedDoc.id,
          fromVersionId: fromMeta.id,
          toVersionId: toMeta.id
        }
      })
    ]);

    const run = await tx.comparisonRun.create({
      data: {
        organisationId: params.organisationId,
        documentId: scopedDoc.id,
        fromVersionId: fromVersion.id,
        toVersionId: toVersion.id,
        status: ComparisonStatus.PENDING,
        provider: activeProvider.name,
        model: activeProvider.model,
        attemptCount: previousAttempts + 1,
        initiatedById: params.userId
      }
    });

    return { scopedDoc, fromVersion, toVersion, run };
  });

  // Phase 2 (outside DB transaction): invoke external Grok API without holding DB connections/locks
  try {
    const result = await activeProvider.compareDocuments({
      projectName: setup.scopedDoc.project.name,
      documentTitle: setup.scopedDoc.title,
      fromVersionNumber: setup.fromVersion.versionNumber,
      fromText: setup.fromVersion.extractedText,
      toVersionNumber: setup.toVersion.versionNumber,
      toText: setup.toVersion.extractedText
    });

    // Phase 3 (atomic RLS transaction): persist validated changes, evidence, and audit log
    return await withTenantDb(params.organisationId, async (tx) => {
      const updatedRun = await tx.comparisonRun.update({
        where: { id: setup.run.id },
        data: {
          status: ComparisonStatus.COMPLETED,
          provider: result.provider,
          model: result.model,
          unchangedItems: result.payload.unchangedItems,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          completedAt: new Date()
        }
      });

      const createdChanges = [];
      let skippedDuplicates = 0;

      for (const item of result.payload.changes) {
        const fingerprint = computeChangeFingerprint({
          field: item.field,
          oldValue: item.oldValue,
          newValue: item.newValue
        });

        const existing = await tx.change.findUnique({
          where: {
            documentId_fromVersionId_toVersionId_fingerprint: {
              documentId: setup.scopedDoc.id,
              fromVersionId: setup.fromVersion.id,
              toVersionId: setup.toVersion.id,
              fingerprint
            }
          }
        });

        if (existing) {
          skippedDuplicates += 1;
          createdChanges.push(existing);
          continue;
        }

        const grounding = evaluateEvidenceGrounding({
          oldEvidence: item.oldEvidence,
          newEvidence: item.newEvidence,
          fromText: setup.fromVersion.extractedText,
          toText: setup.toVersion.extractedText,
          confidence: item.confidence
        });

        const uniqueDepts = Array.from(new Set(item.affectedDepartments.map(mapDepartment)));

        const change = await tx.change.create({
          data: {
            organisationId: params.organisationId,
            projectId: setup.scopedDoc.project.id,
            documentId: setup.scopedDoc.id,
            fromVersionId: setup.fromVersion.id,
            toVersionId: setup.toVersion.id,
            comparisonRunId: updatedRun.id,
            fingerprint,
            field: item.field,
            oldValue: item.oldValue,
            newValue: item.newValue,
            affectedDepartments: uniqueDepts,
            suggestedAction: item.suggestedAction,
            confidence: item.confidence,
            impactType:
              item.impactType === 'explicit' ? ImpactType.EXPLICIT : ImpactType.INFERRED,
            evidenceVerified: grounding.evidenceVerified,
            flaggedForManualReview: grounding.flaggedForManualReview,
            flagReason: grounding.flagReason,
            status: ChangeStatus.PENDING_REVIEW,
            evidence: {
              create: [
                {
                  sourceVersionId: setup.fromVersion.id,
                  side: EvidenceSide.OLD,
                  quote: item.oldEvidence,
                  verifiedInSource: grounding.oldVerified
                },
                {
                  sourceVersionId: setup.toVersion.id,
                  side: EvidenceSide.NEW,
                  quote: item.newEvidence,
                  verifiedInSource: grounding.newVerified
                }
              ]
            }
          },
          include: { evidence: true }
        });

        createdChanges.push(change);
      }

      await recordAuditEvent(tx, {
        organisationId: params.organisationId,
        actorUserId: params.userId,
        action: 'AI_COMPARISON_COMPLETED',
        resourceType: 'COMPARISON_RUN',
        resourceId: updatedRun.id,
        outcome: 'SUCCESS',
        metadata: {
          documentId: setup.scopedDoc.id,
          changesCreated: createdChanges.length - skippedDuplicates,
          skippedDuplicates
        }
      });

      return { run: updatedRun, changes: createdChanges, skippedDuplicates };
    });
  } catch (err) {
    const errorCode = err instanceof AppError ? err.code : 'AI_COMPARISON_FAILED';
    const errorMessage =
      err instanceof AppError
        ? err.message
        : 'AI comparison failed unexpectedly. Your documents are safe; please retry.';

    await withTenantDb(params.organisationId, async (tx) => {
      await tx.comparisonRun.update({
        where: { id: setup.run.id },
        data: {
          status: ComparisonStatus.FAILED,
          errorCode,
          errorMessage,
          completedAt: new Date()
        }
      });
      await recordAuditEvent(tx, {
        organisationId: params.organisationId,
        actorUserId: params.userId,
        action: 'AI_COMPARISON_FAILED',
        resourceType: 'COMPARISON_RUN',
        resourceId: setup.run.id,
        outcome: 'FAILURE',
        metadata: { errorCode }
      });
    });

    throw err;
  }
}
