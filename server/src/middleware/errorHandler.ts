import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';
import { env } from '../config/env';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.path} not found`
    }
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {})
      }
    });
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `File exceeds maximum allowed size of ${env.MAX_FILE_SIZE_MB} MB`
        : err.message;
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message
      }
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'A record with these unique attributes already exists'
        }
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found'
        }
      });
    }
  }

  const errorObj = err instanceof Error ? err : new Error(String(err));
  logger.error('Unhandled server error', {
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    errorName: errorObj.name,
    errorMessage: errorObj.message,
    ...(env.isProd ? {} : { stack: errorObj.stack })
  });

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: env.isProd
        ? 'An unexpected server error occurred'
        : errorObj.message || 'An unexpected server error occurred'
    }
  });
}
