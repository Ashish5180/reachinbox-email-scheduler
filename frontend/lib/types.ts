/**
 * ReachInbox Frontend -- Domain Type Definitions
 *
 * Mirrors the backend domain models to enforce strict type safety
 * across the API boundary. Every field maps 1:1 to the PostgreSQL
 * schema and Express response payloads defined in backend/src/types/.
 */

// ---------------------------------------------------------------------------
// Lifecycle & Status
// ---------------------------------------------------------------------------

export type JobLifecycleStatus =
  | 'scheduled'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'rate_limited'
  | 'throttled_backoff'
  | 'cancelled';

// ---------------------------------------------------------------------------
// User & Auth
// ---------------------------------------------------------------------------

export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
}

export interface AuthTokenPayload {
  token: string;
  refreshToken: string;
  user: UserProfile;
  message: string;
}

// ---------------------------------------------------------------------------
// Email Jobs
// ---------------------------------------------------------------------------

export interface EmailJob {
  id: string;
  user_id: string;
  sender_id: string;
  to_email: string;
  subject: string;
  body: string;
  scheduled_at: string;
  status: JobLifecycleStatus;
  bull_job_id: string | null;
  idempotency_key: string;
  sent_at: string | null;
  error_message: string | null;
  error_stack: string | null;
  attempt_count: number;
  retry_count: number;
  last_failed_at: string | null;
  preview_url: string | null;
  created_at: string;
  updated_at: string;
  sender_email?: string;
  sender_name?: string;
}

export interface ScheduleEmailPayload {
  senderEmail: string;
  subject: string;
  body: string;
  leads: string[];
  startTime: string;
  delayBetweenEmails: number;
  hourlyLimit: number;
}

export interface ScheduleEmailResponse {
  message: string;
  scheduledCount: number;
  skippedCount: number;
  skippedDetails: Array<{ toEmail: string; reason: string }>;
  sender: { id: string; email: string };
}

// ---------------------------------------------------------------------------
// Sender Identities
// ---------------------------------------------------------------------------

export interface SenderIdentity {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface CreateSenderResponse {
  message: string;
  sender: SenderIdentity;
  etherealCredentials: {
    user: string;
    pass: string;
    previewUrl: string;
  };
}

// ---------------------------------------------------------------------------
// Dashboard Stats
// ---------------------------------------------------------------------------

export interface DashboardStats {
  scheduled_count: string;
  sent_count: string;
  failed_count: string;
  processing_count: string;
  rate_limited_count: string;
  total_count: string;
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

export interface TimeSeriesBucket {
  hour: string;
  sent: number;
  rate_limited: number;
  failed: number;
  scheduled: number;
  total: number;
}

export interface HeatmapCell {
  dayOfWeek: number;
  dayName: string;
  hour: number;
  sentCount: number;
  failedCount: number;
  rateLimitedCount: number;
  successRate: number;
  optimalScore: number;
}

// ---------------------------------------------------------------------------
// Dead Letter Queue
// ---------------------------------------------------------------------------

export interface DLQSnapshot {
  totalFailed: number;
  retriableCount: number;
  smtp429Count: number;
  smtp503Count: number;
  otherErrorsCount: number;
  jobs: EmailJob[];
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages?: number;
}

// ---------------------------------------------------------------------------
// SSE Events
// ---------------------------------------------------------------------------

export interface SSEEvent {
  type: string;
  timestamp: string;
  data: Record<string, unknown>;
}
