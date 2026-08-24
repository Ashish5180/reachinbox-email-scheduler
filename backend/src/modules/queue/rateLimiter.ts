import redisClientInstance from '../../config/redis.js';
import systemConfig from '../../config/index.js';
import type { RateLimitEvaluationResult } from '../../types/index.js';

/**
 * Atomic Redis Lua Script for the Token Bucket Algorithm
 *
 * Guarantees 100% thread-safe atomic token calculation in distributed environments:
 * 1. Computes continuous token accumulation: tokens += (delta_ms * refill_rate_per_ms)
 * 2. Caps tokens at max burst capacity: min(capacity, tokens)
 * 3. Consumes token if available (allowed = 1) or computes exact wait time (waitMs).
 * 4. Saves state and sets TTL in a single atomic Redis operation.
 */
const TOKEN_BUCKET_LUA_SCRIPT = `
local bucketKey = KEYS[1]
local capacity = tonumber(ARGV[1])
local refillRatePerMs = tonumber(ARGV[2])
local currentTimestampMs = tonumber(ARGV[3])
local requestedTokens = tonumber(ARGV[4])
local ttlSeconds = tonumber(ARGV[5])

local bucketData = redis.call('HMGET', bucketKey, 'tokens', 'lastRefill')
local currentTokens = tonumber(bucketData[1])
local lastRefillTimestamp = tonumber(bucketData[2])

if not currentTokens or not lastRefillTimestamp then
  -- Cold start initialization: bucket initializes at full capacity
  currentTokens = capacity
  lastRefillTimestamp = currentTimestampMs
else
  -- Continuous dynamic token replenishment
  local elapsedMs = math.max(0, currentTimestampMs - lastRefillTimestamp)
  local replenishedTokens = elapsedMs * refillRatePerMs
  currentTokens = math.min(capacity, currentTokens + replenishedTokens)
  lastRefillTimestamp = currentTimestampMs
end

if currentTokens >= requestedTokens then
  -- Token available: Consume and grant immediate dispatch clearance
  currentTokens = currentTokens - requestedTokens
  redis.call('HMSET', bucketKey, 'tokens', tostring(currentTokens), 'lastRefill', tostring(lastRefillTimestamp))
  redis.call('EXPIRE', bucketKey, ttlSeconds)
  return { 1, tostring(currentTokens), 0 }
else
  -- Bucket empty: Compute exact delay required to accumulate 1 token
  local neededTokens = requestedTokens - currentTokens
  local requiredWaitMs = math.ceil(neededTokens / refillRatePerMs)
  redis.call('HMSET', bucketKey, 'tokens', tostring(currentTokens), 'lastRefill', tostring(lastRefillTimestamp))
  redis.call('EXPIRE', bucketKey, ttlSeconds)
  return { 0, tostring(currentTokens), requiredWaitMs }
end
`;

/**
 * Enterprise Token Bucket Rate Limiter with Smart Dynamic Throttling
 *
 * Architecture & Pacing Mechanics:
 * - Solves the "Boundary Burst" flaw of fixed-window counters (which permits 2x limit at window boundaries).
 * - Enforces smooth continuous pacing across the 1-hour window (e.g. 200/hr = 1 token every 18 seconds).
 * - Allows small controlled bursts (e.g. up to 10 tokens) for optimal concurrency without overwhelming MTA.
 * - Dynamically adapts refill rate and triggers 15-min cooldowns upon receiving remote SMTP 429/503 signals.
 */
class TokenBucketOutreachRateLimiter {
  /**
   * Redis key for storing a sender's Token Bucket state (tokens + lastRefill).
   */
  public generateBucketKey(senderId: string): string {
    return `ratelimit:token_bucket:${senderId}`;
  }

  /**
   * Redis key for hourly usage telemetry tracking.
   */
  public generateHourBucketKey(senderId: string): string {
    const currentUtc = new Date();
    const hourPartition = currentUtc.toISOString().slice(0, 13); // "YYYY-MM-DDTHH"
    return `ratelimit:sender:${senderId}:${hourPartition}`;
  }

  private generateMultiplierKey(senderId: string): string {
    return `ratelimit:sender:${senderId}:throttle_multiplier`;
  }

  private generateCooldownKey(senderId: string): string {
    return `ratelimit:sender:${senderId}:cooldown_until`;
  }

  /**
   * Evaluates if a sender identity is eligible to dispatch using the Token Bucket algorithm.
   *
   * @param senderId Sending identity UUID
   * @param configuredQuotaOverride Optional custom hourly quota override
   * @returns Detailed rate limit evaluation result
   */
  public async evaluateSenderEligibility(
    senderId: string,
    configuredQuotaOverride?: number
  ): Promise<RateLimitEvaluationResult> {
    const bucketKey = this.generateBucketKey(senderId);
    const hourKey = this.generateHourBucketKey(senderId);
    const throttleKey = this.generateMultiplierKey(senderId);
    const cooldownKey = this.generateCooldownKey(senderId);

    const baseHourlyLimit =
      configuredQuotaOverride || systemConfig.outreachControls.defaultHourlyLimitPerSender;

    // 1. Fetch dynamic throttle multipliers & cooldown state
    const [rawUsageCount, rawMultiplier, rawCooldownUntil] = await redisClientInstance.mget(
      hourKey,
      throttleKey,
      cooldownKey
    );

    const currentHourlyUsage = rawUsageCount ? parseInt(rawUsageCount, 10) : 0;
    const throttleMultiplier = rawMultiplier ? parseInt(rawMultiplier, 10) : 1;

    let isThrottled = false;
    let cooldownUntil: string | null = null;
    let cooldownRemainingMs = 0;

    if (rawCooldownUntil) {
      const cooldownExpirationTimestamp = new Date(rawCooldownUntil).getTime();
      const currentTimestamp = Date.now();

      if (cooldownExpirationTimestamp > currentTimestamp) {
        isThrottled = true;
        cooldownUntil = rawCooldownUntil;
        cooldownRemainingMs = cooldownExpirationTimestamp - currentTimestamp;
      }
    }

    // 2. Adjust refill rate if sender is under dynamic penalty
    const effectiveHourlyLimit = isThrottled
      ? Math.max(1, Math.floor(baseHourlyLimit / throttleMultiplier))
      : baseHourlyLimit;

    // Max burst capacity = 10% of hourly limit (capped between 5 and 20)
    const maxBurstCapacity = Math.min(20, Math.max(5, Math.floor(effectiveHourlyLimit * 0.1)));

    // Refill rate: tokens per millisecond (effectiveHourlyLimit / 3,600,000 ms)
    const refillRatePerMs = effectiveHourlyLimit / 3600000;
    const currentNowMs = Date.now();
    const requestedTokens = 1;
    const bucketTtlSeconds = 7200; // 2 hours

    // If active dynamic cooldown lock is in effect, hold without consuming tokens
    if (isThrottled && cooldownRemainingMs > 0) {
      return {
        allowed: false,
        currentUsage: currentHourlyUsage,
        effectiveLimit: effectiveHourlyLimit,
        remainingCapacity: Math.max(0, effectiveHourlyLimit - currentHourlyUsage),
        isThrottled: true,
        throttleMultiplier,
        cooldownUntil,
        msUntilNextWindow: cooldownRemainingMs,
        bucketTokensRemaining: 0,
        bucketMaxCapacity: maxBurstCapacity,
        refillRatePerSecond: Math.round(refillRatePerMs * 1000 * 100) / 100,
      };
    }

    // 3. Execute Atomic Redis Token Bucket Evaluation
    const evalResult = (await redisClientInstance.eval(
      TOKEN_BUCKET_LUA_SCRIPT,
      1,
      bucketKey,
      maxBurstCapacity,
      refillRatePerMs,
      currentNowMs,
      requestedTokens,
      bucketTtlSeconds
    )) as [number, string, number];

    const isAllowed = evalResult[0] === 1;
    const remainingTokensInBucket = parseFloat(evalResult[1]);
    const waitTimeMs = evalResult[2];

    return {
      allowed: isAllowed,
      currentUsage: currentHourlyUsage,
      effectiveLimit: effectiveHourlyLimit,
      remainingCapacity: Math.max(0, effectiveHourlyLimit - currentHourlyUsage),
      isThrottled: false,
      throttleMultiplier,
      cooldownUntil: null,
      msUntilNextWindow: isAllowed ? 0 : Math.max(1000, waitTimeMs),
      bucketTokensRemaining: Math.max(0, Math.floor(remainingTokensInBucket)),
      bucketMaxCapacity: maxBurstCapacity,
      refillRatePerSecond: Math.round(refillRatePerMs * 1000 * 100) / 100,
    };
  }

  /**
   * Increments the hourly counter for historical telemetry and reporting.
   */
  public async incrementSenderUsageCounter(senderId: string): Promise<void> {
    const hourBucketKey = this.generateHourBucketKey(senderId);
    const pipeline = redisClientInstance.pipeline();
    pipeline.incr(hourBucketKey);
    pipeline.expire(hourBucketKey, 7200);
    await pipeline.exec();
  }

  /**
   * Applies an adaptive backoff penalty when downstream SMTP provider returns 429/503.
   */
  public async recordSmtpThrottlePenalty(
    senderId: string,
    errorSignal?: { statusCode?: number | string; message?: string }
  ): Promise<{ nextMultiplier: number; cooldownExpiresAt: Date }> {
    const throttleKey = this.generateMultiplierKey(senderId);
    const cooldownKey = this.generateCooldownKey(senderId);
    const bucketKey = this.generateBucketKey(senderId);

    const existingMultiplierRaw = await redisClientInstance.get(throttleKey);
    const nextMultiplier = existingMultiplierRaw
      ? Math.min(
          8,
          parseInt(existingMultiplierRaw, 10) *
            systemConfig.outreachControls.adaptiveBackoffFactor
        )
      : systemConfig.outreachControls.adaptiveBackoffFactor;

    const cooldownDurationSeconds =
      systemConfig.outreachControls.dynamicCooldownDurationSeconds;
    const cooldownExpiresAt = new Date(Date.now() + cooldownDurationSeconds * 1000);

    const atomicPipeline = redisClientInstance.pipeline();
    atomicPipeline.set(throttleKey, nextMultiplier.toString(), 'EX', cooldownDurationSeconds * 2);
    atomicPipeline.set(cooldownKey, cooldownExpiresAt.toISOString(), 'EX', cooldownDurationSeconds);
    // Drain the token bucket to enforce the backoff immediately
    atomicPipeline.hset(bucketKey, 'tokens', '0', 'lastRefill', Date.now().toString());
    await atomicPipeline.exec();

    console.warn(
      `[WARN] [TokenBucket] Adaptive penalty applied to sender ${senderId} (Signal: ${
        errorSignal?.statusCode || '429'
      }). Multiplier: ${nextMultiplier}x, Cooldown active until: ${cooldownExpiresAt.toLocaleTimeString()}`
    );

    return { nextMultiplier, cooldownExpiresAt };
  }

  /**
   * Resets Token Bucket and removes dynamic penalties for a sender.
   */
  public async resetSenderThrottle(senderId: string): Promise<void> {
    await redisClientInstance.del(
      this.generateBucketKey(senderId),
      this.generateMultiplierKey(senderId),
      this.generateCooldownKey(senderId)
    );
  }

  /**
   * Calculates milliseconds remaining until the top of the next hour boundary.
   */
  public computeMillisecondsUntilNextHourBoundary(): number {
    const currentTime = new Date();
    const nextHourBoundary = new Date(currentTime);
    nextHourBoundary.setHours(nextHourBoundary.getHours() + 1, 0, 0, 0);
    return nextHourBoundary.getTime() - currentTime.getTime();
  }

  // Alias methods for compatibility
  public check(senderId: string, customLimit?: number) {
    return this.evaluateSenderEligibility(senderId, customLimit);
  }

  public increment(senderId: string) {
    return this.incrementSenderUsageCounter(senderId);
  }

  public recordSmtpThrottle(
    senderId: string,
    errorInfo?: { statusCode?: number | string; message?: string }
  ) {
    return this.recordSmtpThrottlePenalty(senderId, errorInfo);
  }

  public clearThrottle(senderId: string) {
    return this.resetSenderThrottle(senderId);
  }

  public msUntilNextHourWindow() {
    return this.computeMillisecondsUntilNextHourBoundary();
  }
}

export const adaptiveRateLimiter = new TokenBucketOutreachRateLimiter();
export default adaptiveRateLimiter;
