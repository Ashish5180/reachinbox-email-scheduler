import { Redis, type RedisOptions } from 'ioredis';
import systemConfig from './index.js';

/**
 * Custom Redis Client Factory for BullMQ and Rate Limiting
 *
 * Architectural Note:
 * BullMQ requires `maxRetriesPerRequest: null` because it relies on blocking commands
 * (`BRPOPLPUSH`, `BLPOP`) which must not prematurely fail on transient retry counters.
 */
const redisConnectionOptions: RedisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: false,
  retryStrategy: (times: number): number => {
    // Exponential reconnection strategy with jitter
    const delay = Math.min(times * 100, 3000);
    return delay;
  },
};

export const redisClientInstance = new Redis(
  systemConfig.persistence.redisUri,
  redisConnectionOptions
);

redisClientInstance.on('connect', () => {
  console.log('[INFO] [RedisEngine] Successfully connected to Redis instance');
});

redisClientInstance.on('ready', () => {
  console.log('[INFO] [RedisEngine] Redis cluster connection ready for queue commands');
});

redisClientInstance.on('error', (connectionError: Error) => {
  console.error('[ERROR] [RedisEngine] Connection failure:', connectionError.message);
});

export default redisClientInstance;
