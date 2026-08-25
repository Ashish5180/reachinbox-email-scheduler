import { Redis, type RedisOptions } from 'ioredis';
import systemConfig from './index.js';

/**
 * Custom Redis Client Factory for BullMQ and Rate Limiting
 *
 * Architectural Note:
 * BullMQ requires `maxRetriesPerRequest: null` because it relies on blocking commands
 * (`BRPOPLPUSH`, `BLPOP`) which must not prematurely fail on transient retry counters.
 */
const redisUri = systemConfig.persistence.redisUri;
const isTls = redisUri.startsWith('rediss://');

const redisConnectionOptions: RedisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: false,
  ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
  retryStrategy: (times: number): number => {
    const delay = Math.min(times * 200, 3000);
    return delay;
  },
};

export const redisClientInstance = new Redis(
  redisUri,
  redisConnectionOptions
);

redisClientInstance.on('connect', () => {
  console.log('[INFO] [RedisEngine] Successfully connected to Redis instance');
});

redisClientInstance.on('ready', () => {
  console.log('[INFO] [RedisEngine] Redis connection ready for queue commands');
});

redisClientInstance.on('error', (connectionError: any) => {
  const errMsg = connectionError?.message || connectionError?.code || String(connectionError);
  console.error('[ERROR] [RedisEngine] Connection failure:', errMsg);
});

export default redisClientInstance;
