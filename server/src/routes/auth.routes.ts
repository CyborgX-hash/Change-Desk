import { Router, Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma, withTenantDb } from '../config/prisma';
import { env } from '../config/env';
import { Errors } from '../utils/errors';
import { authLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { loginSchema, registerSchema } from '../validators/schemas';
import { getSessionCookieOptions, requireAuth, signSessionToken } from '../middleware/auth';
import { recordAuditEvent } from '../utils/audit';

interface AuthEmailLookupRow {
  id: string;
  organisation_id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  organisation_name: string;
  organisation_slug: string;
}

interface OrgRow {
  id: string;
  name: string;
  slug: string;
}

const router = Router();

router.get('/organisations', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const organisations = await prisma.$queryRaw<OrgRow[]>`
      SELECT id, name, slug FROM auth_list_organisations()
    `;
    return res.json({ organisations });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const email = req.body.email.toLowerCase();
      const { fullName, password, role, organisationSlug } = req.body as {
        fullName: string;
        password: string;
        role: Role;
        organisationSlug: string;
      };

      const existingRows = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM auth_lookup_user_by_email(${email})
      `;
      if (existingRows.length > 0) {
        return next(Errors.conflict('An account with this email already exists'));
      }

      const orgRows = await prisma.$queryRaw<OrgRow[]>`
        SELECT id, name, slug FROM auth_lookup_organisation_by_slug(${organisationSlug})
      `;
      const org = orgRows[0];
      if (!org) {
        return next(Errors.badRequest('Selected organisation was not found'));
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const createdRows = await prisma.$queryRaw<
        Array<{
          id: string;
          organisation_id: string;
          email: string;
          full_name: string;
          role: Role;
          is_active: boolean;
          organisation_name: string;
          organisation_slug: string;
        }>
      >`
        SELECT id, organisation_id, email, full_name, role, is_active, organisation_name, organisation_slug
        FROM auth_register_user(
          ${org.id}::uuid,
          ${email},
          ${passwordHash},
          ${fullName},
          ${role}::"Role"
        )
      `;
      const user = createdRows[0];

      await withTenantDb(user.organisation_id, (tx) =>
        recordAuditEvent(tx, {
          organisationId: user.organisation_id,
          actorUserId: user.id,
          action: 'AUTH_REGISTER',
          resourceType: 'USER',
          resourceId: user.id,
          outcome: 'SUCCESS',
          ipAddress: req.ip,
          metadata: { role: user.role }
        })
      );

      const token = signSessionToken({
        userId: user.id,
        role: user.role,
        organisationId: user.organisation_id
      });
      res.cookie(env.COOKIE_NAME, token, getSessionCookieOptions());

      return res.status(201).json({
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
          organisation: {
            id: user.organisation_id,
            name: user.organisation_name,
            slug: user.organisation_slug
          }
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const email = req.body.email.toLowerCase();
      const { password } = req.body;

      const rows = await prisma.$queryRaw<AuthEmailLookupRow[]>`
        SELECT id, organisation_id, email, password_hash, full_name, role, is_active, organisation_name, organisation_slug
        FROM auth_lookup_user_by_email(${email})
      `;
      const user = rows[0];

      // Constant-ish generic error to avoid user enumeration
      if (!user || !user.is_active) {
        return next(Errors.unauthorized('Invalid email or password'));
      }

      const passwordMatches = await bcrypt.compare(password, user.password_hash);
      if (!passwordMatches) {
        await withTenantDb(user.organisation_id, (tx) =>
          recordAuditEvent(tx, {
            organisationId: user.organisation_id,
            actorUserId: user.id,
            action: 'AUTH_LOGIN',
            resourceType: 'USER',
            resourceId: user.id,
            outcome: 'FAILURE',
            ipAddress: req.ip
          })
        );
        return next(Errors.unauthorized('Invalid email or password'));
      }

      await withTenantDb(user.organisation_id, (tx) =>
        recordAuditEvent(tx, {
          organisationId: user.organisation_id,
          actorUserId: user.id,
          action: 'AUTH_LOGIN',
          resourceType: 'USER',
          resourceId: user.id,
          outcome: 'SUCCESS',
          ipAddress: req.ip
        })
      );

      const token = signSessionToken({
        userId: user.id,
        role: user.role,
        organisationId: user.organisation_id
      });
      res.cookie(env.COOKIE_NAME, token, getSessionCookieOptions());

      return res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
          organisation: {
            id: user.organisation_id,
            name: user.organisation_name,
            slug: user.organisation_slug
          }
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/'
  });
  return res.json({ message: 'Signed out successfully' });
});

router.get('/me', requireAuth, (req: Request, res: Response) => {
  const auth = req.auth!;
  return res.json({
    user: {
      id: auth.userId,
      email: auth.email,
      fullName: auth.fullName,
      role: auth.role,
      organisation: {
        id: auth.organisationId,
        name: auth.organisationName,
        slug: auth.organisationSlug
      }
    }
  });
});

export default router;
