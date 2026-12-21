import { Request } from 'express';

export interface CursorPaginationParams {
  cursor?: string;
  limit: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseCursorPagination(
  req: Request,
  defaultLimit = 25,
  maxLimit = 100
): CursorPaginationParams {
  const rawCursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : undefined;
  const cursor = rawCursor && UUID_REGEX.test(rawCursor) ? rawCursor : undefined;

  const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : NaN;
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(maxLimit, rawLimit))
    : defaultLimit;

  return { cursor, limit };
}

export function sliceCursorPage<T extends { id: string }>(
  rows: T[],
  limit: number
): { items: T[]; nextCursor: string | null; hasMore: boolean } {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
  return { items, nextCursor, hasMore };
}
