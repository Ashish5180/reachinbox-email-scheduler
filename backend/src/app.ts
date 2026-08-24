import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import systemConfig from './config/index.js';

// Route Handlers
import authenticationRouter from './modules/auth/auth.router.js';
import emailOutreachRouter from './modules/emails/emails.router.js';
import sendersManagementRouter from './modules/emails/senders.router.js';
import handleApplicationError from './middleware/errorHandler.js';

/**
 * ReachInbox Dispatch Engine — Express Application Factory
 * Configures global security middleware, cookie parsers, CORS headers,
 * and modular API routing boundaries.
 */
export const createExpressApplication = (): Express => {
  const application = express();

  // 1. Cross-Origin Resource Sharing (CORS)
  application.use(
    cors({
      origin: [
        systemConfig.webApplicationOrigin,
        'http://localhost:3000',
        'http://127.0.0.1:3000',
      ],
      credentials: true,
    })
  );

  // 2. Request Body Parsers & Cookie Decoder
  application.use(express.json({ limit: '10mb' }));
  application.use(express.urlencoded({ extended: true }));
  application.use(cookieParser());

  // 3. Request Access Logger
  if (systemConfig.environment !== 'test') {
    application.use(morgan('dev'));
  }

  // 4. Passport Authentication Core
  application.use(passport.initialize());

  // 5. System Health Check Endpoint
  application.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      service: 'reachinbox-scheduler-engine',
      runtime: 'TypeScript NodeNext',
      environment: systemConfig.environment,
      timestamp: new Date().toISOString(),
    });
  });

  // 6. Modular Route Registrations
  application.use('/auth', authenticationRouter);
  application.use('/api/emails', emailOutreachRouter);
  application.use('/api/senders', sendersManagementRouter);

  // 7. Route Not Found (404) Fallback
  application.use((req: Request, res: Response) => {
    res.status(404).json({
      error: 'RouteNotFound',
      message: `The requested endpoint ${req.method} ${req.path} does not exist on this server.`,
    });
  });

  // 8. Global Error Boundary Handler
  application.use(handleApplicationError);

  return application;
};

export const app = createExpressApplication();
export default app;
