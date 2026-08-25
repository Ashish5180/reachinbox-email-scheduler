import { Worker, type WorkerOptions } from 'bullmq';
import redisClientInstance from '../../config/redis.js';
import systemConfig from '../../config/index.js';
import { executeEmailDispatchJob } from './processor.js';
import { OUTREACH_DISPATCH_QUEUE_NAME } from './queue.js';
import type { EmailDispatchPayload } from '../../types/index.js';

let activeWorkerInstance: Worker<EmailDispatchPayload> | null = null;

/**
 * Starts the BullMQ background worker supervisor.
 *
 * Why BullMQ limiter instead of manual setTimeout / sleep in processor:
 * - The built-in limiter (max: 1, duration: 2000ms) coordinates across all
 *   concurrency slots at the Redis level.
 * - If a worker process restarts mid-delay, manual setTimeout state is lost,
 *   whereas BullMQ manages delayed state persistently in Redis.
 */
export const startOutreachWorker = (): Worker<EmailDispatchPayload> => {
  const workerOptions: WorkerOptions = {
    connection: redisClientInstance,
    concurrency: systemConfig.outreachControls.workerConcurrencyLimit,
    limiter: {
      max: 1,
      duration: systemConfig.outreachControls.minimumInterMessageDelayMs,
    },
  };

  activeWorkerInstance = new Worker<EmailDispatchPayload>(
    OUTREACH_DISPATCH_QUEUE_NAME,
    executeEmailDispatchJob,
    workerOptions
  );

  activeWorkerInstance.on('completed', (job, completionResult) => {
    console.log(
      `[INFO] [WorkerEngine] Job ${job.id} finalized successfully:`,
      (completionResult as any)?.status || 'completed'
    );
  });

  activeWorkerInstance.on('failed', (job, failureError) => {
    console.error(
      `[ERROR] [WorkerEngine] Job ${job?.id} failed during execution:`,
      failureError.message
    );
  });

  activeWorkerInstance.on('error', (workerError: Error) => {
    console.error('[ERROR] [WorkerEngine] Critical worker error:', workerError.message);
  });

  activeWorkerInstance.on('ready', () => {
    console.log(
      `[INFO] [WorkerEngine] Worker supervisor online | Concurrency=${systemConfig.outreachControls.workerConcurrencyLimit} | Inter-message delay=${systemConfig.outreachControls.minimumInterMessageDelayMs}ms`
    );
  });

  return activeWorkerInstance;
};



/**
 * Gracefully drains and closes the BullMQ worker connection.
 */
export const stopOutreachWorker = async (): Promise<void> => {
  if (activeWorkerInstance) {
    await activeWorkerInstance.close();
    console.log('[INFO] [WorkerEngine] Worker supervisor gracefully disconnected');
  }
};


