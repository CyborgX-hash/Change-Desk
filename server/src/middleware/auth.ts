import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';

interface JwtPayload {
  sub: string;
}

export function signSessionToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn']
  });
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
    const token = req.cookies?.[env.COOKIE_NAME];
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

    // Always re-fetch user + organisation from PostgreSQL so deactivated users or
    // changed roles/organisations take effect immediately — never trust stale JWT claims
    // or any client-supplied organisationId.
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        organisationId: true,
        organisation: {
          select: {
            id: true,
            name: true,
            slug: true
          }
        }
      }
    });

    if (!user || !user.isActive || !user.organisation) {
      return next(Errors.unauthorized('Account is inactive or no longer exists'));
    }

    req.auth = Object.freeze({
      userId: user.id,
      organisationId: user.organisationId,
      organisationName: user.organisation.name,
      organisationSlug: user.organisation.slug,
      role: user.role,
      email: user.email,
      fullName: user.fullName
    });

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(Errors.unauthorized());
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        Errors.forbidden(
          `This action requires one of the following roles: ${allowedRoles.join(', ')}`
        )
      );
    }
    return next();
  };
}
