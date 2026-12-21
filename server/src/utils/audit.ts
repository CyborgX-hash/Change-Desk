import { Prisma } from '@prisma/client';
import { TenantTx } from '../config/prisma';
import { logger } from './logger';

export interface AuditEventInput {
  organisationId: string;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: 'SUCCESS' | 'DENIED' | 'FAILURE';
  ipAddress?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Writes a non-PII security audit record inside the active tenant transaction.
 * Never pass passwords, tokens, raw document text, or API keys in metadata.
 */
export async function recordAuditEvent(tx: TenantTx, input: AuditEventInput): Promise<void> {
  try {
    await tx.auditLog.create({
      data: {
        organisationId: input.organisationId,
        actorUserId: input.actorUserId ?? null,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        outcome: input.outcome,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue
      }
    });
  } catch (err) {
    logger.warn('Failed to write audit log entry', {
      action: input.action,
      error: err instanceof Error ? err.message : String(err)
    });
  }
}
