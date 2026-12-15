import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { ApiError } from '../utils/ApiError';

interface MongoDuplicateKeyError extends Error {
  code?: number;
  keyValue?: Record<string, unknown>;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  const requestId = req.requestId;

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      requestId,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      requestId,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: err.flatten(),
      },
    });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      success: false,
      requestId,
      error: {
        code: 'INVALID_IDENTIFIER',
        message: `Invalid identifier for field "${err.path}"`,
      },
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({
      success: false,
      requestId,
      error: {
        code: 'DATABASE_VALIDATION_ERROR',
        message: err.message,
        details: err.errors,
      },
    });
  }

  const mongoErr = err as MongoDuplicateKeyError;
  if (mongoErr && typeof mongoErr === 'object' && mongoErr.code === 11000) {
    return res.status(409).json({
      success: false,
      requestId,
      error: {
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: 'A record with the same unique identifier already exists',
        details: mongoErr.keyValue,
      },
    });
  }

  logger.error('Unhandled error', {
    requestId,
    method: req.method,
    path: req.originalUrl,
    error: err instanceof Error ? err.stack ?? err.message : String(err),
  });

  return res.status(500).json({
    success: false,
    requestId,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected error occurred'
          : err instanceof Error
            ? err.message
            : 'Unknown error',
    },
  });
}
