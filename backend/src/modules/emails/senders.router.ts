import { Router, type Request, type Response, type NextFunction } from 'express';
import { executeDatabaseQuery } from '../../config/database.js';
import { provisionEtherealTestIdentity } from '../../config/mailer.js';
import authenticateClientRequest from '../../middleware/auth.js';
import type { SenderIdentityRecord } from '../../types/index.js';

const sendersManagementRouter = Router();

// Protect all sender identity endpoints
sendersManagementRouter.use(authenticateClientRequest);

/**
 * GET /api/senders
 * Lists all sending identities configured for the active user account.
 */
sendersManagementRouter.get(
  '/',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;
      const sendersListQuery = await executeDatabaseQuery<SenderIdentityRecord>(
        'SELECT id, name, email, created_at FROM senders WHERE user_id = $1 ORDER BY created_at DESC',
        [userAccountId]
      );
      res.json({ senders: sendersListQuery.rows });
    } catch (fetchSendersError) {
      next(fetchSendersError);
    }
  }
);

/**
 * POST /api/senders
 * Creates and auto-provisions a new sending mailbox with isolated Ethereal SMTP credentials.
 * Body: { name: string, email: string }
 */
sendersManagementRouter.post(
  '/',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;
      const { name, email } = req.body;

      if (!name || !email) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Both sender name and email address are required.',
        });
        return;
      }

      // Check if mailbox identity is already registered for this tenant
      const existingSenderQuery = await executeDatabaseQuery<SenderIdentityRecord>(
        'SELECT * FROM senders WHERE user_id = $1 AND email = $2',
        [userAccountId, email]
      );

      if (existingSenderQuery.rows.length > 0) {
        res.status(409).json({
          error: 'Duplicate Sender',
          message: 'A sending identity with this email address is already configured.',
          sender: existingSenderQuery.rows[0],
        });
        return;
      }

      // Auto-provision an Ethereal SMTP test mailbox
      const etherealIdentity = await provisionEtherealTestIdentity();

      const insertSenderQuery = await executeDatabaseQuery<SenderIdentityRecord>(
        `INSERT INTO senders (user_id, name, email, smtp_host, smtp_port, smtp_user, smtp_pass)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, name, email, created_at`,
        [
          userAccountId,
          name,
          email,
          etherealIdentity.account.host,
          etherealIdentity.account.port,
          etherealIdentity.account.user,
          etherealIdentity.account.pass,
        ]
      );

      res.status(201).json({
        message: 'Sender identity provisioned successfully',
        sender: insertSenderQuery.rows[0],
        etherealCredentials: {
          user: etherealIdentity.account.user,
          pass: etherealIdentity.account.pass,
          previewUrl: 'https://ethereal.email',
        },
      });
    } catch (createSenderError) {
      next(createSenderError);
    }
  }
);

export default sendersManagementRouter;
