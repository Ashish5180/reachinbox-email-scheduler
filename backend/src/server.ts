import app from './app.js';
import systemConfig from './config/index.js';
import { executeDatabaseQuery } from './config/database.js';
import { redisClientInstance } from './config/redis.js';
import { startOutreachWorker, stopOutreachWorker } from './modules/queue/worker.js';
import { emailDispatchQueue } from './modules/queue/queue.js';

const launchApplicationServer = async (): Promise<void> => {
  try {
    // 1. Verify PostgreSQL Database Connectivity
    const dbTestResult = await executeDatabaseQuery('SELECT NOW() as now');
    console.log(`[INFO] [Bootstrap] Connected to PostgreSQL | Time: ${dbTestResult.rows[0].now}`);

    // 2. Verify Redis Connectivity
    await redisClientInstance.ping();

    // 3. Initialize BullMQ Background Queue Worker
    startOutreachWorker();
    console.log('[INFO] [Bootstrap] BullMQ outreach worker initialized');

    // 4. Start HTTP Server
    const serverInstance = app.listen(systemConfig.serverPort, () => {
      console.log(`[INFO] [Bootstrap] ReachInbox Engine listening on http://localhost:${systemConfig.serverPort}`);
    });

    // 5. Graceful Shutdown Handler
    const initiateGracefulShutdown = async (signalName: string) => {
      console.log(`\n[INFO] [Shutdown] ${signalName} received. Draining connections...`);
      serverInstance.close(async () => {
        await stopOutreachWorker();
        await emailDispatchQueue.close();
        await redisClientInstance.quit();
        console.log('[INFO] [Shutdown] Graceful shutdown complete. Process exiting.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => initiateGracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => initiateGracefulShutdown('SIGINT'));
  } catch (bootstrapError) {
    console.error('[ERROR] [Bootstrap] Fatal error during server startup:', bootstrapError);
    process.exit(1);
  }
};

launchApplicationServer();
