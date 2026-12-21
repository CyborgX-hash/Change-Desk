import { Prisma, PrismaClient } from '@prisma/client';
import { env } from '../config/env';

function buildPooledDatabaseUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', String(env.DB_CONNECTION_LIMIT));
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', String(env.DB_POOL_TIMEOUT_SEC));
    }
    if ((env.isProd || env.DB_SSL_REQUIRE) && !parsed.searchParams.has('sslmode')) {
      parsed.searchParams.set('sslmode', 'require');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: buildPooledDatabaseUrl(env.DATABASE_URL)
      }
    },
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
  });

if (!env.isProd) {
  globalForPrisma.prisma = prisma;
}

export type TenantTx = Prisma.TransactionClient;

/**
 * Executes database operations inside a Prisma interactive transaction with
 * PostgreSQL transaction-local tenant context (`app.current_organisation_id`).
 * Because `set_config(..., true)` is scoped to the current transaction, pooled
 * connections never leak tenant state across requests.
 */
export async function withTenantDb<T>(
  organisationId: string,
  fn: (tx: TenantTx) => Promise<T>
): Promise<T> {
  if (!organisationId) {
    throw new Error('Missing organisationId for tenant database transaction');
  }
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_organisation_id', ${organisationId}, true)`;
      return fn(tx);
    },
    {
      maxWait: 10000,
      timeout: 15000
    }
  );
}
