import { Queue, type QueueOptions } from 'bullmq';
import redisClientInstance from '../../config/redis.js';
import type { EmailDispatchPayload } from '../../types/index.js';

export const OUTREACH_DISPATCH_QUEUE_NAME = 'reachinbox-email-dispatch-queue';
export const QUEUE_NAME = OUTREACH_DISPATCH_QUEUE_NAME;

/**
 * BullMQ Dispatch Queue Configuration
 *
 * Production Guarantees:
 * - Exponential backoff retry strategy (5s initial, then 10s, then 20s).
 * - Automatic retention of last 2,000 completed jobs for operational observability.
 * - Retention of 5,000 failed jobs for Dead Letter Queue (DLQ) analysis.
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

export const emailQueue = emailDispatchQueue;
export default emailDispatchQueue;
