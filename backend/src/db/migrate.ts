import { executeDatabaseQuery } from '../config/database.js';

/**
 * Database Schema Migration Runner
 *
 * Sets up PostgreSQL relational tables and composite indexes:
 * - users: Google OAuth identity store.
 * - senders: Multi-mailbox identities with individual SMTP credentials.
 * - email_jobs: Core state machine tracking jobs through scheduled -> processing -> sent/failed.
 *   Enforces uniqueness via `idempotency_key` to prevent duplicate submissions.
 * - Composite indexes: `(user_id, status)`, `(user_id, scheduled_at)`, and `(user_id, sent_at)`
 *   mirror the exact filter patterns used by the dashboard tabs to avoid full table scans.
 */
export const executeDatabaseMigrations = async (): Promise<void> => {
  console.log('[INFO] [MigrationEngine] Initializing ReachInbox database schema migrations...');

  // 1. Enable Cryptographic UUID Generator Extension
  await executeDatabaseQuery(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);

  // 2. Users Table
  await executeDatabaseQuery(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      google_id TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      name TEXT,
      avatar_url TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 3. Senders Table (Multi-Sender Outreach Architecture)
  await executeDatabaseQuery(`
    CREATE TABLE IF NOT EXISTS senders (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      smtp_host TEXT NOT NULL,
      smtp_port INT NOT NULL,
      smtp_user TEXT NOT NULL,
      smtp_pass TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      CONSTRAINT uq_user_sender_email UNIQUE(user_id, email)
    );
  `);

  // 4. Email Jobs Table (Outreach State Machine)
  await executeDatabaseQuery(`
    CREATE TABLE IF NOT EXISTS email_jobs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      sender_id UUID REFERENCES senders(id) ON DELETE CASCADE,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      scheduled_at TIMESTAMPTZ NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled',
      bull_job_id TEXT,
      idempotency_key TEXT UNIQUE NOT NULL,
      sent_at TIMESTAMPTZ,
      error_message TEXT,
      error_stack TEXT,
      attempt_count INT DEFAULT 0,
      retry_count INT DEFAULT 0,
      last_failed_at TIMESTAMPTZ,
      preview_url TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 5. Apply Backward-Compatible Column Additions
  await executeDatabaseQuery(`ALTER TABLE email_jobs ADD COLUMN IF NOT EXISTS error_stack TEXT;`);
  await executeDatabaseQuery(`ALTER TABLE email_jobs ADD COLUMN IF NOT EXISTS retry_count INT DEFAULT 0;`);
  await executeDatabaseQuery(`ALTER TABLE email_jobs ADD COLUMN IF NOT EXISTS last_failed_at TIMESTAMPTZ;`);
  await executeDatabaseQuery(`ALTER TABLE email_jobs ADD COLUMN IF NOT EXISTS preview_url TEXT;`);

  // 6. High-Performance Query Indexes
  // Index for queue polling & status filtering
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_status ON email_jobs(status);`);
  // Index for chronological scheduling sweeps
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_scheduled ON email_jobs(scheduled_at);`);
  // Index for user tenant isolation
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_user ON email_jobs(user_id);`);
  // Index for sender rate limit lookups
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_sender ON email_jobs(sender_id);`);
  // Index for BullMQ bridge mapping
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_bull ON email_jobs(bull_job_id);`);
  // Index for delivery history analytics
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_sent_at ON email_jobs(sent_at);`);

  // Composite Indexes for high-throughput multi-column tenant filtering
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_user_status ON email_jobs(user_id, status);`);
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_user_scheduled ON email_jobs(user_id, scheduled_at);`);
  await executeDatabaseQuery(`CREATE INDEX IF NOT EXISTS idx_email_jobs_user_sent_at ON email_jobs(user_id, sent_at);`);

  console.log('[INFO] [MigrationEngine] All database migrations and composite performance indexes applied successfully');
};



// Auto-run if invoked directly via CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  executeDatabaseMigrations()
    .then(() => process.exit(0))
    .catch((migrationError) => {
      console.error('[ERROR] [MigrationEngine] Migration terminated with error:', migrationError);
      process.exit(1);
    });
}
