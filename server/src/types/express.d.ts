import { Role } from '@prisma/client';

export interface AuthContext {
  userId: string;
  organisationId: string;
  organisationName: string;
  organisationSlug: string;
  role: Role;
  email: string;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      requestId?: string;
    }
  }
}
