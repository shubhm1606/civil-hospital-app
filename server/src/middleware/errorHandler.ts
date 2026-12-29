import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { UniqueConstraintError } from 'sequelize';

export class HttpError extends Error {
  statusCode: number;
  errors?: Record<string, string>;

  constructor(statusCode: number, message: string, errors?: Record<string, string>) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export function formatZodError(err: ZodError): Record<string, string> {
  const map: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || 'form';
    if (!map[key]) {
      map[key] = issue.message;
    }
  }
  return map;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(422).json({
      status: false,
      message: 'Validation failed. Please check the highlighted fields.',
      errors: formatZodError(err),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      status: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof UniqueConstraintError) {
    res.status(409).json({
      status: false,
      message: 'A record with this unique identifier already exists. Please retry.',
    });
    return;
  }

  console.error('[server-error]', err);
  res.status(500).json({
    status: false,
    message: 'An unexpected server error occurred.',
  });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
