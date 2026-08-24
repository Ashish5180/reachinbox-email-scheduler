import type { Request, Response, NextFunction } from 'express';
import systemConfig from '../config/index.js';

/**
 * Enterprise Centralized Error Handler Middleware
 *
 * Catches unhandled asynchronous rejections, formats uniform error envelopes,
 * and masks internal infrastructure stack traces in production environments.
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
