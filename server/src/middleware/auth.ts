import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma, withTenantDb } from '../config/prisma';
import { recordAuditEvent } from '../utils/audit';
import { Errors } from '../utils/errors';

interface JwtPayload {
  sub: string;
}

interface AuthLookupRow {
  id: string;
  organisation_id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  organisation_name: string;
  organisation_slug: string;
}

export function signSessionToken(params: {
  userId: string;
  role: Role;
  organisationId: string;
}): string {
  return jwt.sign(
    {
      sub: params.userId,
      role: params.role,
      organisationId: params.organisationId
    },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn']
    }
  );
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
    maxAge: 8 * 60 * 60 * 1000
  };
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : undefined;
    const token = req.cookies?.[env.COOKIE_NAME] || bearer;
    if (!token || typeof token !== 'string') {
      return next(Errors.unauthorized('Please sign in to access this resource'));
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as JwtPayload;
    } catch {
      return next(Errors.unauthorized('Invalid or expired session. Please sign in again.'));
    }

    if (!decoded?.sub || typeof decoded.sub !== 'string') {
      return next(Errors.unauthorized('Invalid session token'));
    }

    // Re-verify active status, role, and organisation from PostgreSQL via
    // SECURITY DEFINER lookup so `users` table remains strictly RLS-protected.
    const rows = await prisma.$queryRaw<AuthLookupRow[]>`
      SELECT id, organisation_id, email, full_name, role, is_active, organisation_name, organisation_slug
      FROM auth_lookup_user_by_id(${decoded.sub}::uuid)
    `;
    const user = rows[0];

    if (!user || !user.is_active) {
      return next(Errors.unauthorized('Account is inactive or no longer exists'));
    }

    req.auth = Object.freeze({
      userId: user.id,
      organisationId: user.organisation_id,
      organisationName: user.organisation_name,
      organisationSlug: user.organisation_slug,
      role: user.role,
      email: user.email,
      fullName: user.full_name
    });

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles: Role[]) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(Errors.unauthorized());
    }
    if (!allowedRoles.includes(req.auth.role)) {
      await withTenantDb(req.auth.organisationId, (tx) =>
        recordAuditEvent(tx, {
          organisationId: req.auth!.organisationId,
          actorUserId: req.auth!.userId,
          action: 'RBAC_DENIED',
          resourceType: 'ROUTE',
          resourceId: `${req.method} ${req.path}`,
          outcome: 'DENIED',
          ipAddress: req.ip,
          metadata: { role: req.auth!.role, requiredRoles: allowedRoles.join(',') }
        })
      ).catch(() => {});
      return next(
        Errors.forbidden(
          `This action requires one of the following roles: ${allowedRoles.join(', ')}`
        )
      );
    }
    return next();
  };
}
