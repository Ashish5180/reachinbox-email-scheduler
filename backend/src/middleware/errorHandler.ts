import type { Request, Response, NextFunction } from 'express';
import systemConfig from '../config/index.js';

/**
 * Global Error Handler Middleware
 *
 * Express 5 requires the 4-parameter signature to recognize this as error
 * middleware. Stack traces are included in dev mode but stripped in production
 * to avoid leaking internal paths or DB schema details to API consumers.
 */
export const centralizedErrorHandler = (
  error: any,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  console.error('[ERROR] [ErrorHandler] Uncaught exception in request lifecycle:');
  console.error(error);

  const statusCode = error.statusCode || error.status || 500;
  const isProduction = systemConfig.environment === 'production';

  res.status(statusCode).json({
    error: error.name || 'InternalServerError',
    message: error.message || 'An unexpected error occurred during operation processing',
    ...(isProduction ? {} : { stack: error.stack }),
  });
};

export default centralizedErrorHandler;
