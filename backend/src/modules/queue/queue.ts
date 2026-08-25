import { Queue, type QueueOptions } from 'bullmq';
import redisClientInstance from '../../config/redis.js';
import type { EmailDispatchPayload } from '../../types/index.js';

export const OUTREACH_DISPATCH_QUEUE_NAME = 'reachinbox-email-dispatch-queue';

/**
 * BullMQ Dispatch Queue
 *
 * Retry strategy uses exponential backoff (5s → 10s → 20s) so transient
 * SMTP failures get retried without hammering the mail server. After 3
 * attempts the job stays in 'failed' state for DLQ inspection rather than
 * silently dropping. Retention limits (2k completed, 5k failed) keep Redis
 * memory bounded while preserving enough history for the analytics queries.
 */
const queueOptions: QueueOptions = {
  connection: redisClientInstance,
  defaultJobOptions: {
    removeOnComplete: { count: 2000 },
    removeOnFail: { count: 5000 },
    attempts: 3, // 3 automatic retries before moving to DLQ
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
  },
};

export const emailDispatchQueue = new Queue<EmailDispatchPayload>(
  OUTREACH_DISPATCH_QUEUE_NAME,
  queueOptions
);

emailDispatchQueue.on('error', (queueError: Error) => {
  console.error('[ERROR] [DispatchQueue] BullMQ internal error:', queueError.message);
});

export default emailDispatchQueue;
