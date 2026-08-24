/**
 * ReachInbox Dispatch Engine — Core Domain Type Definitions
 *
 * This module defines the strict domain models, lifecycle states,
 * and telemetry payload interfaces governing the email scheduling engine.
 */

/**
 * Valid lifecycle states for an email delivery job.
 * - `scheduled`: Queued and awaiting execution timestamp.
 * - `processing`: Actively picked up by a worker thread and dispatching via SMTP.
 * - `sent`: Successfully delivered and acknowledged by remote MTA.
 * - `failed`: Permanently failed after retry budget exhaustion (stored in DLQ).
 * - `rate_limited`: Suspended due to hourly sender quota; awaiting next window.
 * - `throttled_backoff`: Temporarily held in dynamic cooldown due to remote SMTP 429/503 signals.
 * - `cancelled`: Explicitly aborted by user before dispatch.
 */
export type JobLifecycleStatus =
  | 'scheduled'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'rate_limited'
  | 'throttled_backoff'
  | 'cancelled';

/**
 * Represents a registered user account in the system.
 */
export interface UserAccountModel {
  id: string;
  google_id: string;
  email: string;
  name?: string | null;
  avatar_url?: string | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * Identity payload attached to incoming authenticated Express requests.
 */
export interface AuthenticatedIdentityContext {
  id: string;
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
}

declare global {
  namespace Express {
    // Augment Express Request context with domain identity
    interface User extends AuthenticatedIdentityContext {}
  }
}

/**
 * Represents a provisioned SMTP sending identity (e.g. Ethereal / Custom MTA).
 */
export interface SenderIdentityRecord {
  id: string;
  user_id: string;
  name: string;
  email: string;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_pass: string;
  created_at: Date;
}

/**
 * Persistent database representation of an individual email dispatch task.
 */
export interface EmailJobRecord {
  id: string;
  user_id: string;
  sender_id: string;
  to_email: string;
  subject: string;
  body: string;
  scheduled_at: Date;
  status: JobLifecycleStatus;
  bull_job_id?: string | null;
  idempotency_key: string;
  sent_at?: Date | null;
  error_message?: string | null;
  error_stack?: string | null;
  attempt_count: number;
  retry_count: number;
  last_failed_at?: Date | null;
  preview_url?: string | null;
  created_at: Date;
  updated_at: Date;
  sender_email?: string;
  sender_name?: string;
}

/**
 * Message payload enqueued into BullMQ Redis sorted set.
 */
export interface EmailDispatchPayload {
  emailJobId: string;
  senderId: string;
  toEmail: string;
  subject: string;
  body: string;
  hourlyLimit: number;
  retryCount?: number;
  isManualRetry?: boolean;
}

/**
 * Evaluation response returned by the Adaptive Rate Limiter.
 */
export interface RateLimitEvaluationResult {
  /** Indicates whether the sender is cleared for immediate dispatch */
  allowed: boolean;
  /** Current number of dispatches recorded in current hourly window */
  currentUsage: number;
  /** Adjusted maximum allowed dispatches taking dynamic throttling into account */
  effectiveLimit: number;
  /** Remaining allowance before quota ceiling is reached */
  remainingCapacity: number;
  /** Flag indicating active SMTP backoff cooldown */
  isThrottled: boolean;
  /** Dynamic backoff multiplier (e.g., 1x, 2x, 4x, 8x) */
  throttleMultiplier: number;
  /** ISO timestamp when dynamic cooldown window expires */
  cooldownUntil: string | null;
  /** Milliseconds until the next dispatch opportunity */
  msUntilNextWindow: number;
  /** Current tokens remaining in Token Bucket */
  bucketTokensRemaining?: number;
  /** Maximum burst capacity of Token Bucket */
  bucketMaxCapacity?: number;
  /** Replenishment rate in tokens per second */
  refillRatePerSecond?: number;
}

/**
 * Real-time event payload pushed over Server-Sent Events (SSE).
 */
export interface RealtimeTelemetryEvent {
  type:
    | 'job:scheduled'
    | 'job:processing'
    | 'job:completed'
    | 'job:failed'
    | 'job:rate_limited'
    | 'job:retried'
    | 'job:cancelled'
    | 'stats:updated'
    | 'ping';
  userId?: string;
  timestamp: string;
  data: Record<string, unknown>;
}

/**
 * 24-Hour hourly metric bucket for delivery analytics.
 */
export interface TimeSeriesMetricBucket {
  hour: string; // e.g. "14:00"
  sent: number;
  rate_limited: number;
  failed: number;
  scheduled: number;
  total: number;
}

/**
 * Heatmap cell matrix representing temporal sending performance.
 */
export interface HeatmapPerformanceCell {
  dayOfWeek: number; // 0 (Sunday) to 6 (Saturday)
  dayName: string;
  hour: number; // 0 to 23
  sentCount: number;
  failedCount: number;
  rateLimitedCount: number;
  successRate: number; // 0 to 100%
  optimalScore: number; // Algorithmic recommendation index (0 - 100)
}

/**
 * Summary metrics of Dead Letter Queue (DLQ) state.
 */
export interface DeadLetterQueueSnapshot {
  totalFailed: number;
  retriableCount: number;
  smtp429Count: number;
  smtp503Count: number;
  otherErrorsCount: number;
  jobs: EmailJobRecord[];
}
