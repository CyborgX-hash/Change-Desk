import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { Errors } from '../utils/errors';
import { authLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { loginSchema } from '../validators/schemas';
import { getSessionCookieOptions, requireAuth, signSessionToken } from '../middleware/auth';

const router = Router();

router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const email = req.body.email.toLowerCase();
      const { password } = req.body;

      const user = await prisma.user.findUnique({
        where: { email },
        include: {
          organisation: {
            select: { id: true, name: true, slug: true }
          }
        }
      });

      // Constant-ish generic error to avoid user enumeration
      if (!user || !user.isActive) {
        return next(Errors.unauthorized('Invalid email or password'));
      }

      const passwordMatches = await bcrypt.compare(password, user.passwordHash);
      if (!passwordMatches) {
        return next(Errors.unauthorized('Invalid email or password'));
      }

      const token = signSessionToken(user.id);
      res.cookie(env.COOKIE_NAME, token, getSessionCookieOptions());

      return res.json({
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          organisation: user.organisation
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
