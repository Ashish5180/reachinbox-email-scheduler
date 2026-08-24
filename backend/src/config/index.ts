import dotenv from 'dotenv';
dotenv.config();

/**
 * ReachInbox Engine Configuration Interface
 * Defines all environment-backed runtime parameters, rate-limit thresholds,
 * and security credentials required by the distributed scheduler.
 */
export interface SystemRuntimeConfiguration {
  readonly serverPort: number;
  readonly environment: 'development' | 'production' | 'test';

  readonly persistence: {
    readonly postgresUri: string;
    readonly redisUri: string;
  };

  readonly authentication: {
    readonly googleOAuth: {
      readonly clientId?: string;
      readonly clientSecret?: string;
      readonly callbackUri: string;
    };
    readonly tokenSecurity: {
      readonly accessSecret: string;
      readonly refreshSecret: string;
      readonly accessTtl: string;
      readonly refreshTtl: string;
    };
  };

  readonly outreachControls: {
    readonly defaultHourlyLimitPerSender: number;
    readonly workerConcurrencyLimit: number;
    readonly minimumInterMessageDelayMs: number;
    readonly adaptiveBackoffFactor: number;
    readonly dynamicCooldownDurationSeconds: number;
  };

  readonly webApplicationOrigin: string;
}

/**
 * Validated System Configuration Singleton
 */
const systemConfig: SystemRuntimeConfiguration = {
  serverPort: parseInt(process.env.PORT || '4000', 10),
  environment: (process.env.NODE_ENV as 'development' | 'production' | 'test') || 'development',

  persistence: {
    postgresUri: process.env.DATABASE_URL || '',
    redisUri: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  authentication: {
    googleOAuth: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackUri: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:4000/auth/google/callback',
    },
    tokenSecurity: {
      accessSecret: process.env.JWT_SECRET || 'reachinbox-jwt-secret-2024-prod',
      refreshSecret: process.env.JWT_REFRESH_SECRET || 'reachinbox-refresh-secret-2024-prod',
      accessTtl: '24h',
      refreshTtl: '7d',
    },
  },

  outreachControls: {
    defaultHourlyLimitPerSender: parseInt(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER || '200', 10),
    workerConcurrencyLimit: parseInt(process.env.WORKER_CONCURRENCY || '5', 10),
    minimumInterMessageDelayMs: parseInt(process.env.MIN_DELAY_BETWEEN_SENDS_MS || '2000', 10),
    adaptiveBackoffFactor: 2, // Exponential penalty multiplier on 429/503
    dynamicCooldownDurationSeconds: 900, // 15-minute sender reputation recovery window
  },

  webApplicationOrigin: process.env.FRONTEND_URL || 'http://localhost:3000',
};

export default systemConfig;
