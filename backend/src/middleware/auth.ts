import type { Request, Response, NextFunction, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import systemConfig from '../config/index.js';
import type { AuthenticatedIdentityContext } from '../types/index.js';

/**
 * Authentication Middleware
 *
 * Validates JSON Web Tokens (JWT) presented via either:
 * 1. `Authorization: Bearer <token>` HTTP Header (Primary for programmatic/API clients).
 * 2. `token` HTTP-Only Cookie (Fallback for browser sessions).
 *
 * Attaches the verified identity context to `req.user`.
 */
export const authenticateClientRequest: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    let bearerToken: string | null = null;

    // Check Authorization header
    const authorizationHeader = req.headers.authorization;
    if (authorizationHeader && authorizationHeader.startsWith('Bearer ')) {
      bearerToken = authorizationHeader.split(' ')[1];
    }

    // Fallback to cookie
    if (!bearerToken && req.cookies?.token) {
      bearerToken = req.cookies.token;
    }

    // Fallback to query parameter (required for EventSource / SSE since browser EventSource API does not support custom headers)
    if (!bearerToken && req.query?.token && typeof req.query.token === 'string') {
      bearerToken = req.query.token;
    }

    if (!bearerToken) {
      res.status(401).json({
        error: 'Authentication Required',
        message: 'No authorization token was provided with the request.',
      });
      return;
    }

    const verifiedPayload = jwt.verify(
      bearerToken,
      systemConfig.authentication.tokenSecurity.accessSecret
    ) as AuthenticatedIdentityContext;

    req.user = verifiedPayload;
    next();
  } catch (tokenVerificationError: any) {
    res.status(401).json({
      error: 'Invalid Credentials',
      message: 'The provided access token is expired or signature verification failed.',
    });
  }
};

export default authenticateClientRequest;
