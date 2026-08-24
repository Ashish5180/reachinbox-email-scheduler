import { Router, type Request, type Response, type NextFunction } from 'express';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import jwt from 'jsonwebtoken';
import systemConfig from '../../config/index.js';
import { executeDatabaseQuery } from '../../config/database.js';
import authenticateClientRequest from '../../middleware/auth.js';
import type { UserAccountModel } from '../../types/index.js';

const authenticationRouter = Router();

// Configure Google OAuth 2.0 Strategy
if (
  systemConfig.authentication.googleOAuth.clientId &&
  systemConfig.authentication.googleOAuth.clientSecret
) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: systemConfig.authentication.googleOAuth.clientId,
        clientSecret: systemConfig.authentication.googleOAuth.clientSecret,
        callbackURL: systemConfig.authentication.googleOAuth.callbackUri,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const primaryEmail = profile.emails?.[0]?.value || 'user@reachinbox.test';
          const userDisplayName = profile.displayName || primaryEmail.split('@')[0];
          const googleUserIdentifier = profile.id;
          const userAvatarUrl = profile.photos?.[0]?.value || null;

          // Upsert user account in PostgreSQL
          const userUpsertQuery = await executeDatabaseQuery<UserAccountModel>(
            `INSERT INTO users (google_id, email, name, avatar_url)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (google_id) DO UPDATE SET
               name = EXCLUDED.name,
               avatar_url = EXCLUDED.avatar_url,
               updated_at = NOW()
             RETURNING *`,
            [googleUserIdentifier, primaryEmail, userDisplayName, userAvatarUrl]
          );

          done(null, userUpsertQuery.rows[0]);
        } catch (authStrategyError) {
          done(authStrategyError as Error, undefined);
        }
      }
    )
  );

  passport.serializeUser((user: any, done) => done(null, user));
  passport.deserializeUser((user: any, done) => done(null, user));
} else {
  console.warn('[WARN] [AuthEngine] Google OAuth credentials not fully set — OAuth routes disabled');
}

/**
 * Generates paired JWT Access and Refresh Tokens for an authenticated user context.
 */
export const issueUserAuthenticationTokens = (userAccount: {
  id: string;
  email: string;
  name?: string | null;
  avatar_url?: string | null;
}) => {
  const accessToken = jwt.sign(
    {
      id: userAccount.id,
      email: userAccount.email,
      name: userAccount.name,
      avatarUrl: userAccount.avatar_url,
    },
    systemConfig.authentication.tokenSecurity.accessSecret,
    { expiresIn: systemConfig.authentication.tokenSecurity.accessTtl as any }
  );

  const refreshToken = jwt.sign(
    { id: userAccount.id },
    systemConfig.authentication.tokenSecurity.refreshSecret,
    { expiresIn: systemConfig.authentication.tokenSecurity.refreshTtl as any }
  );

  return { accessToken, refreshToken };
};

export const generateTokens = issueUserAuthenticationTokens;

/**
 * Initiates Google OAuth redirection flow.
 */
authenticationRouter.get(
  '/google',
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

/**
 * Handles Google OAuth callback and sets authentication cookies.
 */
authenticationRouter.get(
  '/google/callback',
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${systemConfig.webApplicationOrigin}/login?error=auth_failed`,
  }),
  (req: Request, res: Response) => {
    const { accessToken, refreshToken } = issueUserAuthenticationTokens(req.user as any);

    // Set secure HTTP-only cookies
    res.cookie('token', accessToken, {
      httpOnly: true,
      secure: systemConfig.environment === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: systemConfig.environment === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    res.redirect(`${systemConfig.webApplicationOrigin}/dashboard?token=${accessToken}`);
  }
);

/**
 * POST /auth/demo-login
 * Instant developer/evaluator sandbox authentication without requiring Google OAuth keys.
 */
authenticationRouter.post(
  '/demo-login',
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const sandboxDemoEmail = 'demo@reachinbox.ai';
      const sandboxGoogleId = 'reachinbox-evaluator-demo-id';

      let userRecordResult = await executeDatabaseQuery<UserAccountModel>(
        'SELECT * FROM users WHERE email = $1',
        [sandboxDemoEmail]
      );

      let activeUserAccount: UserAccountModel;

      if (userRecordResult.rows.length === 0) {
        const insertResult = await executeDatabaseQuery<UserAccountModel>(
          `INSERT INTO users (google_id, email, name, avatar_url)
           VALUES ($1, $2, $3, $4)
           RETURNING *`,
          [sandboxGoogleId, sandboxDemoEmail, 'Demo Recruiter', 'https://avatar.vercel.sh/reachinbox']
        );
        activeUserAccount = insertResult.rows[0];
      } else {
        activeUserAccount = userRecordResult.rows[0];
      }

      const { accessToken, refreshToken } = issueUserAuthenticationTokens(activeUserAccount);

      res.cookie('token', accessToken, {
        httpOnly: true,
        secure: systemConfig.environment === 'production',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000,
      });

      res.json({
        message: 'Sandbox demo session authenticated successfully',
        token: accessToken,
        refreshToken,
        user: {
          id: activeUserAccount.id,
          email: activeUserAccount.email,
          name: activeUserAccount.name,
          avatar_url: activeUserAccount.avatar_url,
        },
      });
    } catch (demoLoginError) {
      next(demoLoginError);
    }
  }
);

/**
 * GET /auth/me
 * Retrieves current authenticated user profile.
 */
authenticationRouter.get(
  '/me',
  authenticateClientRequest,
  async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const userProfileQuery = await executeDatabaseQuery<UserAccountModel>(
        'SELECT id, email, name, avatar_url FROM users WHERE id = $1',
        [req.user.id]
      );

      if (userProfileQuery.rows.length === 0) {
        res.status(404).json({ error: 'User profile not found' });
        return;
      }

      res.json({ user: userProfileQuery.rows[0] });
    } catch (profileFetchError) {
      res.status(500).json({ error: 'Failed to retrieve user profile' });
    }
  }
);

/**
 * POST /auth/logout
 * Clears session cookies.
 */
authenticationRouter.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('token');
  res.clearCookie('refreshToken');
  res.json({ message: 'Session successfully terminated' });
});

export default authenticationRouter;
