import { Request } from 'express';
import { Errors } from './errors';

export function getTenantContext(req: Request) {
  if (!req.auth || !req.auth.organisationId) {
    throw Errors.unauthorized();
  }
  return req.auth;
}

/**
 * Ensures any referenced entity belongs strictly to the caller's organisation.
 * Throws 404 (not 403) so cross-tenant resource IDs cannot be enumerated.
 */
export function assertSameTenant<T extends { organisationId: string }>(
  entity: T | null | undefined,
  organisationId: string,
  resourceLabel = 'Resource'
): T {
  if (!entity || entity.organisationId !== organisationId) {
    throw Errors.notFound(`${resourceLabel} not found`);
  }
  return entity;
}

/**
 * Explicit pick helper so client-supplied organisationId is never spread into writes.
 */
export function stripTenantOverride<T extends Record<string, unknown>>(obj: T): Omit<T, 'organisationId' | 'organisation_id'> {
  const copy = { ...obj };
  delete copy.organisationId;
  delete copy.organisation_id;
  return copy;
}
