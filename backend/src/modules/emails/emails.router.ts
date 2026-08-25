import { Router, type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import { executeDatabaseQuery } from '../../config/database.js';
import { provisionEtherealTestIdentity } from '../../config/mailer.js';
import emailDispatchQueue from '../queue/queue.js';
import telemetryEventBus from '../events/eventBus.js';
import authenticateClientRequest from '../../middleware/auth.js';
import type {
  EmailJobRecord,
  SenderIdentityRecord,
  TimeSeriesMetricBucket,
  HeatmapPerformanceCell,
  DeadLetterQueueSnapshot,
} from '../../types/index.js';

const emailOutreachRouter = Router();

// Protect all email dispatch endpoints with JWT auth
emailOutreachRouter.use(authenticateClientRequest);

/**
 * GET /api/emails/events
 * Real-Time Telemetry Stream via Server-Sent Events (SSE).
 * Pushes worker state changes, dispatch completions, and rate-limit triggers directly to clients.
 */
emailOutreachRouter.get('/events', (req: Request, res: Response) => {
  const userAccountId = req.user!.id;

  // Configure non-buffering SSE streaming headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Prevents proxy buffering on Nginx / Reverse Proxies
  res.flushHeaders();

  // Send initial connection handshake event
  res.write(
    `event: connected\ndata: ${JSON.stringify({
      message: 'Subscribed to ReachInbox real-time telemetry stream',
      userAccountId,
      timestamp: new Date().toISOString(),
    })}\n\n`
  );

  // Register client stream with EventBus
  const unregisterClientCallback = telemetryEventBus.registerClientStream(userAccountId, res);

  req.on('close', () => {
    unregisterClientCallback();
  });
});

/**
 * POST /api/emails/schedule
 *
 * Schedules a batch of outreach emails.
 *
 * Why UNNEST + addBulk instead of a loop:
 * - A 500-lead campaign looped sequentially would trigger 500 DB queries + 500 Redis round-trips (1000 network calls).
 * - UNNEST vectorizes arrays into Postgres columns, inserting all rows in 1 single SQL query.
 * - BullMQ `addBulk` enqueues all delayed jobs in a single pipelined Redis operation.
 *
 * Why deterministic SHA-256 idempotency keys:
 * - Hashing `userId:senderId:recipient:subject:scheduledAt` produces an identical key if the user double-clicks submit.
 * - PostgreSQL `ON CONFLICT (idempotency_key) DO NOTHING` skips duplicates cleanly without throwing errors.
 */
emailOutreachRouter.post(
  '/schedule',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        senderEmail,
        subject,
        body,
        leads,
        startTime,
        delayBetweenEmails,
        hourlyLimit,
      } = req.body;

      if (!senderEmail || !subject || !body || !leads || !startTime) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Required fields: senderEmail, subject, body, leads, startTime.',
        });
        return;
      }

      if (!Array.isArray(leads) || leads.length === 0) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'leads must be a non-empty array of email addresses.',
        });
        return;
      }

      const scheduledStartDate = new Date(startTime);
      if (isNaN(scheduledStartDate.getTime())) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'startTime must be a valid ISO 8601 timestamp.',
        });
        return;
      }

      const interEmailDelaySeconds = parseInt(delayBetweenEmails, 10) || 2;
      const effectiveHourlyLimit = parseInt(hourlyLimit, 10) || 200;
      const userAccountId = req.user!.id;

      // 1. Resolve or Auto-Provision Sender Identity
      let senderLookupQuery = await executeDatabaseQuery<SenderIdentityRecord>(
        'SELECT * FROM senders WHERE user_id = $1 AND email = $2',
        [userAccountId, senderEmail]
      );

      let activeSender: SenderIdentityRecord;
      if (senderLookupQuery.rows.length === 0) {
        const etherealIdentity = await provisionEtherealTestIdentity();

        const insertSenderQuery = await executeDatabaseQuery<SenderIdentityRecord>(
          `INSERT INTO senders (user_id, name, email, smtp_host, smtp_port, smtp_user, smtp_pass)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [
            userAccountId,
            senderEmail.split('@')[0],
            senderEmail,
            etherealIdentity.account.host,
            etherealIdentity.account.port,
            etherealIdentity.account.user,
            etherealIdentity.account.pass,
          ]
        );
        activeSender = insertSenderQuery.rows[0];
        console.log(`[INFO] [ScheduleEngine] Created Ethereal sender: ${etherealIdentity.account.user}`);
      } else {
        activeSender = senderLookupQuery.rows[0];
      }

      // 2. Build Columnar Memory Vectors for Bulk Insertion (O(N) CPU)
      const userIds: string[] = [];
      const senderIds: string[] = [];
      const toEmails: string[] = [];
      const subjects: string[] = [];
      const bodies: string[] = [];
      const scheduledAts: Date[] = [];
      const idempotencyKeys: string[] = [];
      const uniqueKeysMap = new Map<string, { toEmail: string; scheduledAt: Date }>();

      for (let i = 0; i < leads.length; i++) {
        const recipientEmail = leads[i].trim();
        if (!recipientEmail) continue;

        // Calculate staggered schedule timestamp: startTime + (index * delay)
        const computedScheduledAt = new Date(
          scheduledStartDate.getTime() + i * interEmailDelaySeconds * 1000
        );

        // Compute SHA-256 Idempotency Key
        const uniqueIdempotencyKey = crypto
          .createHash('sha256')
          .update(
            `${userAccountId}:${activeSender.id}:${recipientEmail}:${subject}:${computedScheduledAt.toISOString()}`
          )
          .digest('hex');

        userIds.push(userAccountId);
        senderIds.push(activeSender.id);
        toEmails.push(recipientEmail);
        subjects.push(subject);
        bodies.push(body);
        scheduledAts.push(computedScheduledAt);
        idempotencyKeys.push(uniqueIdempotencyKey);

        uniqueKeysMap.set(uniqueIdempotencyKey, {
          toEmail: recipientEmail,
          scheduledAt: computedScheduledAt,
        });
      }

      if (userIds.length === 0) {
        res.status(400).json({ error: 'No valid recipient email addresses provided.' });
        return;
      }

      // 3. Single-Query Columnar UNNEST Bulk SQL Insertion (1 Network Round-Trip)
      const bulkInsertResult = await executeDatabaseQuery<{
        id: string;
        to_email: string;
        scheduled_at: Date;
        idempotency_key: string;
      }>(
        `INSERT INTO email_jobs (
           user_id, sender_id, to_email, subject, body, scheduled_at, idempotency_key
         )
         SELECT * FROM UNNEST(
           $1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[], $6::timestamptz[], $7::text[]
         )
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id, to_email, scheduled_at, idempotency_key`,
        [
          userIds,
          senderIds,
          toEmails,
          subjects,
          bodies,
          scheduledAts,
          idempotencyKeys,
        ]
      );

      const insertedRecords = bulkInsertResult.rows;
      const insertedKeySet = new Set(insertedRecords.map((r) => r.idempotency_key));

      // Track duplicates that were skipped by PostgreSQL ON CONFLICT
      const skippedDuplicates: Array<{ toEmail: string; reason: string }> = [];
      for (const [key, meta] of uniqueKeysMap) {
        if (!insertedKeySet.has(key)) {
          skippedDuplicates.push({
            toEmail: meta.toEmail,
            reason: 'duplicate_idempotency_key_detected',
          });
        }
      }

      // 4. Single-Step BullMQ Atomic Bulk Enqueue (1 Redis Pipeline Round-Trip)
      const bulkQueuePayloads = insertedRecords.map((record) => ({
        name: 'send-email',
        data: {
          emailJobId: record.id,
          senderId: activeSender.id,
          toEmail: record.to_email,
          subject,
          body,
          hourlyLimit: effectiveHourlyLimit,
        },
        opts: {
          delay: Math.max(0, new Date(record.scheduled_at).getTime() - Date.now()),
          jobId: record.id, // Enforces queue-level deduplication
        },
      }));

      if (bulkQueuePayloads.length > 0) {
        await emailDispatchQueue.addBulk(bulkQueuePayloads);

        // Update bull_job_id in single batch
        const insertedIds = insertedRecords.map((r) => r.id);
        await executeDatabaseQuery(
          'UPDATE email_jobs SET bull_job_id = id WHERE id = ANY($1::uuid[])',
          [insertedIds]
        );
      }

      // 5. Emit Real-Time Telemetry Events
      for (const record of insertedRecords) {
        telemetryEventBus.broadcastTelemetry({
          type: 'job:scheduled',
          userId: userAccountId,
          timestamp: new Date().toISOString(),
          data: {
            jobId: record.id,
            toEmail: record.to_email,
            subject,
            scheduledAt: new Date(record.scheduled_at).toISOString(),
          },
        });
      }

      res.status(201).json({
        message: `Successfully scheduled ${insertedRecords.length} outreach emails`,
        scheduledCount: insertedRecords.length,
        skippedCount: skippedDuplicates.length,
        skippedDetails: skippedDuplicates,
        sender: { id: activeSender.id, email: activeSender.email },
      });
    } catch (scheduleError) {
      next(scheduleError);
    }
  }
);

/**
 * GET /api/emails/dlq
 * Dead Letter Queue (DLQ) Management Endpoint.
 * Retrieves all failed jobs with error stacks and failure categorizations.
 */
emailOutreachRouter.get('/dlq', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userAccountId = req.user!.id;

    const failedJobsQuery = await executeDatabaseQuery<EmailJobRecord>(
      `SELECT ej.*, s.email as sender_email, s.name as sender_name
       FROM email_jobs ej
       LEFT JOIN senders s ON ej.sender_id = s.id
       WHERE ej.user_id = $1 AND ej.status = 'failed'
       ORDER BY ej.last_failed_at DESC NULLS LAST, ej.updated_at DESC`,
      [userAccountId]
    );

    const jobs = failedJobsQuery.rows;
    let smtp429Count = 0;
    let smtp503Count = 0;
    let otherErrorsCount = 0;

    for (const job of jobs) {
      const err = job.error_message || '';
      if (err.includes('429')) smtp429Count++;
      else if (err.includes('503') || err.includes('550')) smtp503Count++;
      else otherErrorsCount++;
    }

    const dlqSnapshot: DeadLetterQueueSnapshot = {
      totalFailed: jobs.length,
      retriableCount: jobs.length,
      smtp429Count,
      smtp503Count,
      otherErrorsCount,
      jobs,
    };

    res.json(dlqSnapshot);
  } catch (dlqFetchError) {
    next(dlqFetchError);
  }
});

/**
 * POST /api/emails/:id/retry
 * Single-Click Manual Retry for Failed / DLQ Jobs.
 */
emailOutreachRouter.post(
  '/:id/retry',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const emailJobId = req.params.id as string;
      const userAccountId = req.user!.id;

      const jobQuery = await executeDatabaseQuery<EmailJobRecord>(
        `SELECT ej.*, s.email as sender_email
         FROM email_jobs ej
         LEFT JOIN senders s ON ej.sender_id = s.id
         WHERE ej.id = $1 AND ej.user_id = $2`,
        [emailJobId, userAccountId]
      );

      if (jobQuery.rows.length === 0) {
        res.status(404).json({ error: 'Email job not found in system records' });
        return;
      }

      const jobRecord = jobQuery.rows[0];

      // Reset state and increment manual retry counter
      await executeDatabaseQuery(
        `UPDATE email_jobs 
         SET status = 'scheduled', retry_count = retry_count + 1, error_message = NULL, error_stack = NULL, updated_at = NOW() 
         WHERE id = $1`,
        [emailJobId]
      );

      // Re-enqueue into BullMQ immediately
      await emailDispatchQueue.add(
        'send-email',
        {
          emailJobId: jobRecord.id,
          senderId: jobRecord.sender_id,
          toEmail: jobRecord.to_email,
          subject: jobRecord.subject,
          body: jobRecord.body,
          hourlyLimit: 200,
          retryCount: (jobRecord.retry_count || 0) + 1,
          isManualRetry: true,
        },
        {
          delay: 0,
          jobId: `manual-retry-${jobRecord.id}-${Date.now()}`,
        }
      );

      telemetryEventBus.broadcastTelemetry({
        type: 'job:retried',
        userId: userAccountId,
        timestamp: new Date().toISOString(),
        data: {
          jobId: jobRecord.id,
          toEmail: jobRecord.to_email,
          retryCount: (jobRecord.retry_count || 0) + 1,
        },
      });

      res.json({
        message: 'Job re-enqueued for immediate delivery',
        id: emailJobId,
        status: 'scheduled',
        retryCount: (jobRecord.retry_count || 0) + 1,
      });
    } catch (retryError) {
      next(retryError);
    }
  }
);

/**
 * POST /api/emails/dlq/retry-all
 * Bulk Retry for All Dead Letter Queue Jobs.
 */
emailOutreachRouter.post(
  '/dlq/retry-all',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;

      const failedJobsQuery = await executeDatabaseQuery<EmailJobRecord>(
        `SELECT * FROM email_jobs WHERE user_id = $1 AND status = 'failed'`,
        [userAccountId]
      );

      const failedRecords = failedJobsQuery.rows;
      let retriedCount = 0;

      for (const job of failedRecords) {
        await executeDatabaseQuery(
          `UPDATE email_jobs 
           SET status = 'scheduled', retry_count = retry_count + 1, error_message = NULL, error_stack = NULL, updated_at = NOW() 
           WHERE id = $1`,
          [job.id]
        );

        await emailDispatchQueue.add(
          'send-email',
          {
            emailJobId: job.id,
            senderId: job.sender_id,
            toEmail: job.to_email,
            subject: job.subject,
            body: job.body,
            hourlyLimit: 200,
            retryCount: (job.retry_count || 0) + 1,
            isManualRetry: true,
          },
          {
            delay: 400 * retriedCount, // Stagger retries to avoid burst
            jobId: `bulk-retry-${job.id}-${Date.now()}`,
          }
        );

        retriedCount++;
      }

      res.json({
        message: `Successfully re-enqueued ${retriedCount} failed jobs`,
        retriedCount,
      });
    } catch (bulkRetryError) {
      next(bulkRetryError);
    }
  }
);

/**
 * GET /api/emails/analytics/timeseries
 * Computes 24-Hour Time-Series Metrics (Sent vs Rate-Limited vs Failed vs Scheduled).
 */
emailOutreachRouter.get(
  '/analytics/timeseries',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;

      const timeSeriesQuery = await executeDatabaseQuery<{
        hour_bucket: string;
        sent_count: string;
        rate_limited_count: string;
        failed_count: string;
        scheduled_count: string;
        total_count: string;
      }>(
        `WITH hours AS (
           SELECT generate_series(
             date_trunc('hour', NOW() - INTERVAL '23 hours'),
             date_trunc('hour', NOW()),
             '1 hour'::interval
           ) AS hour_bucket
         )
         SELECT
           to_char(h.hour_bucket, 'HH24:00') as hour_bucket,
           COUNT(ej.id) FILTER (WHERE ej.status = 'sent' AND date_trunc('hour', ej.sent_at) = h.hour_bucket) as sent_count,
           COUNT(ej.id) FILTER (WHERE ej.status IN ('rate_limited', 'throttled_backoff') AND date_trunc('hour', ej.updated_at) = h.hour_bucket) as rate_limited_count,
           COUNT(ej.id) FILTER (WHERE ej.status = 'failed' AND date_trunc('hour', ej.updated_at) = h.hour_bucket) as failed_count,
           COUNT(ej.id) FILTER (WHERE ej.status = 'scheduled' AND date_trunc('hour', ej.scheduled_at) = h.hour_bucket) as scheduled_count,
           COUNT(ej.id) FILTER (WHERE date_trunc('hour', ej.created_at) = h.hour_bucket) as total_count
         FROM hours h
         LEFT JOIN email_jobs ej ON ej.user_id = $1 AND (
           date_trunc('hour', ej.created_at) = h.hour_bucket OR
           date_trunc('hour', ej.sent_at) = h.hour_bucket OR
           date_trunc('hour', ej.updated_at) = h.hour_bucket
         )
         GROUP BY h.hour_bucket
         ORDER BY h.hour_bucket ASC`,
        [userAccountId]
      );

      const timeseriesData: TimeSeriesMetricBucket[] = timeSeriesQuery.rows.map((row) => ({
        hour: row.hour_bucket,
        sent: parseInt(row.sent_count, 10) || 0,
        rate_limited: parseInt(row.rate_limited_count, 10) || 0,
        failed: parseInt(row.failed_count, 10) || 0,
        scheduled: parseInt(row.scheduled_count, 10) || 0,
        total: parseInt(row.total_count, 10) || 0,
      }));

      res.json({ timeseries: timeseriesData });
    } catch (analyticsError) {
      next(analyticsError);
    }
  }
);

/**
 * GET /api/emails/analytics/heatmap
 * Computes 7-Day x 24-Hour Temporal Heatmap Matrix for Optimal Outreach Windows.
 */
emailOutreachRouter.get(
  '/analytics/heatmap',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

      const heatmapQuery = await executeDatabaseQuery<{
        day_of_week: string;
        hour_of_day: string;
        sent_count: string;
        failed_count: string;
        rate_limited_count: string;
      }>(
        `SELECT
           EXTRACT(DOW FROM scheduled_at)::int as day_of_week,
           EXTRACT(HOUR FROM scheduled_at)::int as hour_of_day,
           COUNT(*) FILTER (WHERE status = 'sent') as sent_count,
           COUNT(*) FILTER (WHERE status = 'failed') as failed_count,
           COUNT(*) FILTER (WHERE status IN ('rate_limited', 'throttled_backoff')) as rate_limited_count
         FROM email_jobs
         WHERE user_id = $1
         GROUP BY day_of_week, hour_of_day
         ORDER BY day_of_week ASC, hour_of_day ASC`,
        [userAccountId]
      );

      const cellAggregationMap = new Map<
        string,
        { sent: number; failed: number; rateLimited: number }
      >();

      for (const row of heatmapQuery.rows) {
        cellAggregationMap.set(`${row.day_of_week}_${row.hour_of_day}`, {
          sent: parseInt(row.sent_count, 10) || 0,
          failed: parseInt(row.failed_count, 10) || 0,
          rateLimited: parseInt(row.rate_limited_count, 10) || 0,
        });
      }

      const heatmapMatrix: HeatmapPerformanceCell[] = [];
      for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        for (let hourIndex = 0; hourIndex < 24; hourIndex++) {
          const stats = cellAggregationMap.get(`${dayIndex}_${hourIndex}`) || {
            sent: 0,
            failed: 0,
            rateLimited: 0,
          };
          const totalDispatches = stats.sent + stats.failed + stats.rateLimited;
          const successRatio =
            totalDispatches > 0 ? Math.round((stats.sent / totalDispatches) * 100) : 100;

          // Compute business hour weighting (9 AM - 5 PM)
          const isBusinessHours = hourIndex >= 9 && hourIndex <= 17;
          const businessBonus = isBusinessHours ? 20 : 0;
          const optimalScore = Math.min(
            100,
            Math.max(
              0,
              Math.round(successRatio * 0.7 + businessBonus + (stats.sent > 0 ? 10 : 0))
            )
          );

          heatmapMatrix.push({
            dayOfWeek: dayIndex,
            dayName: dayNames[dayIndex],
            hour: hourIndex,
            sentCount: stats.sent,
            failedCount: stats.failed,
            rateLimitedCount: stats.rateLimited,
            successRate: successRatio,
            optimalScore,
          });
        }
      }

      res.json({ heatmap: heatmapMatrix });
    } catch (heatmapError) {
      next(heatmapError);
    }
  }
);

/**
 * GET /api/emails/stats
 * Dashboard KPI Summary Aggregate.
 */
emailOutreachRouter.get(
  '/stats',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;

      const statsQuery = await executeDatabaseQuery<{
        scheduled_count: string;
        sent_count: string;
        failed_count: string;
        processing_count: string;
        rate_limited_count: string;
        total_count: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'scheduled') as scheduled_count,
           COUNT(*) FILTER (WHERE status = 'sent') as sent_count,
           COUNT(*) FILTER (WHERE status = 'failed') as failed_count,
           COUNT(*) FILTER (WHERE status = 'processing') as processing_count,
           COUNT(*) FILTER (WHERE status IN ('rate_limited', 'throttled_backoff')) as rate_limited_count,
           COUNT(*) as total_count
         FROM email_jobs WHERE user_id = $1`,
        [userAccountId]
      );

      res.json({ stats: statsQuery.rows[0] });
    } catch (statsError) {
      next(statsError);
    }
  }
);

/**
 * GET /api/emails
 * Paginated and filterable list of all outreach jobs.
 */
emailOutreachRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userAccountId = req.user!.id;
    const { status, page = '1', limit = '50' } = req.query;
    const pageNumber = parseInt(page as string, 10);
    const limitNumber = parseInt(limit as string, 10);
    const queryOffset = (pageNumber - 1) * limitNumber;

    let baseSql = `SELECT ej.*, s.email as sender_email, s.name as sender_name
                   FROM email_jobs ej
                   LEFT JOIN senders s ON ej.sender_id = s.id
                   WHERE ej.user_id = $1`;
    const parameterBindings: any[] = [userAccountId];
    let bindingIndex = 2;

    if (status) {
      baseSql += ` AND ej.status = $${bindingIndex}`;
      parameterBindings.push(status);
      bindingIndex++;
    }

    const countQuery = await executeDatabaseQuery<{ count: string }>(
      baseSql.replace(
        'SELECT ej.*, s.email as sender_email, s.name as sender_name',
        'SELECT COUNT(*)'
      ),
      parameterBindings
    );
    const totalMatchingRecords = parseInt(countQuery.rows[0].count, 10);

    baseSql += ` ORDER BY ej.scheduled_at ASC LIMIT $${bindingIndex} OFFSET $${bindingIndex + 1}`;
    parameterBindings.push(limitNumber, queryOffset);

    const paginatedRecords = await executeDatabaseQuery<EmailJobRecord>(
      baseSql,
      parameterBindings
    );

    res.json({
      data: paginatedRecords.rows,
      total: totalMatchingRecords,
      page: pageNumber,
      limit: limitNumber,
      totalPages: Math.ceil(totalMatchingRecords / limitNumber),
    });
  } catch (listError) {
    next(listError);
  }
});

/**
 * GET /api/emails/scheduled
 * Active scheduler queue listing (`scheduled`, `rate_limited`, `throttled_backoff`, `processing`).
 */
emailOutreachRouter.get(
  '/scheduled',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;
      const { page = '1', limit = '50' } = req.query;
      const pageNumber = parseInt(page as string, 10);
      const limitNumber = parseInt(limit as string, 10);
      const queryOffset = (pageNumber - 1) * limitNumber;

      const totalCountQuery = await executeDatabaseQuery<{ count: string }>(
        `SELECT COUNT(*) FROM email_jobs WHERE user_id = $1 AND status IN ('scheduled', 'rate_limited', 'throttled_backoff', 'processing')`,
        [userAccountId]
      );
      const totalCount = parseInt(totalCountQuery.rows[0].count, 10);

      const recordsQuery = await executeDatabaseQuery<EmailJobRecord>(
        `SELECT ej.*, s.email as sender_email, s.name as sender_name
         FROM email_jobs ej
         LEFT JOIN senders s ON ej.sender_id = s.id
         WHERE ej.user_id = $1 AND ej.status IN ('scheduled', 'rate_limited', 'throttled_backoff', 'processing')
         ORDER BY ej.scheduled_at ASC
         LIMIT $2 OFFSET $3`,
        [userAccountId, limitNumber, queryOffset]
      );

      res.json({
        data: recordsQuery.rows,
        total: totalCount,
        page: pageNumber,
        limit: limitNumber,
      });
    } catch (scheduledListError) {
      next(scheduledListError);
    }
  }
);

/**
 * GET /api/emails/sent
 * Delivered and failed dispatch history.
 */
emailOutreachRouter.get(
  '/sent',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userAccountId = req.user!.id;
      const { page = '1', limit = '50' } = req.query;
      const pageNumber = parseInt(page as string, 10);
      const limitNumber = parseInt(limit as string, 10);
      const queryOffset = (pageNumber - 1) * limitNumber;

      const totalCountQuery = await executeDatabaseQuery<{ count: string }>(
        `SELECT COUNT(*) FROM email_jobs WHERE user_id = $1 AND status IN ('sent', 'failed')`,
        [userAccountId]
      );
      const totalCount = parseInt(totalCountQuery.rows[0].count, 10);

      const recordsQuery = await executeDatabaseQuery<EmailJobRecord>(
        `SELECT ej.*, s.email as sender_email, s.name as sender_name
         FROM email_jobs ej
         LEFT JOIN senders s ON ej.sender_id = s.id
         WHERE ej.user_id = $1 AND ej.status IN ('sent', 'failed')
         ORDER BY ej.sent_at DESC NULLS LAST, ej.updated_at DESC
         LIMIT $2 OFFSET $3`,
        [userAccountId, limitNumber, queryOffset]
      );

      res.json({
        data: recordsQuery.rows,
        total: totalCount,
        page: pageNumber,
        limit: limitNumber,
      });
    } catch (sentListError) {
      next(sentListError);
    }
  }
);

/**
 * GET /api/emails/:id
 * Retrieves individual email dispatch record with error stack trace.
 */
emailOutreachRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const emailJobQuery = await executeDatabaseQuery<EmailJobRecord>(
      `SELECT ej.*, s.email as sender_email, s.name as sender_name
       FROM email_jobs ej
       LEFT JOIN senders s ON ej.sender_id = s.id
       WHERE ej.id = $1 AND ej.user_id = $2`,
      [req.params.id, req.user!.id]
    );

    if (emailJobQuery.rows.length === 0) {
      res.status(404).json({ error: 'Email dispatch record not found' });
      return;
    }

    res.json({ email: emailJobQuery.rows[0] });
  } catch (fetchSingleJobError) {
    next(fetchSingleJobError);
  }
});

/**
 * DELETE /api/emails/:id
 * Cancels a scheduled outreach email and removes it from BullMQ queue.
 */
emailOutreachRouter.delete(
  '/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const emailJobId = req.params.id;
      const userAccountId = req.user!.id;

      const recordQuery = await executeDatabaseQuery<EmailJobRecord>(
        'SELECT * FROM email_jobs WHERE id = $1 AND user_id = $2',
        [emailJobId, userAccountId]
      );

      if (recordQuery.rows.length === 0) {
        res.status(404).json({ error: 'Email dispatch record not found' });
        return;
      }

      const emailJobRecord = recordQuery.rows[0];
      if (emailJobRecord.status === 'sent') {
        res.status(400).json({
          error: 'Invalid Action',
          message: 'Cannot cancel an email job that has already been dispatched.',
        });
        return;
      }

      // Remove from BullMQ delayed sorted set if job ID is known
      if (emailJobRecord.bull_job_id) {
        try {
          const bullJob = await emailDispatchQueue.getJob(emailJobRecord.bull_job_id);
          if (bullJob) {
            await bullJob.remove();
          }
        } catch (queueRemovalError: any) {
          console.warn(
            `[WARN] [CancelEngine] Could not remove BullMQ job ${emailJobRecord.bull_job_id}:`,
            queueRemovalError.message
          );
        }
      }

      // Update state in database
      await executeDatabaseQuery(
        `UPDATE email_jobs SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [emailJobId]
      );

      telemetryEventBus.broadcastTelemetry({
        type: 'job:cancelled',
        userId: userAccountId,
        timestamp: new Date().toISOString(),
        data: { jobId: emailJobId },
      });

      res.json({ message: 'Email dispatch successfully cancelled', id: emailJobId });
    } catch (cancelError) {
      next(cancelError);
    }
  }
);

export default emailOutreachRouter;
