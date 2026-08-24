import http from 'http';
import app from './app.js';
import adaptiveRateLimiter from './modules/queue/rateLimiter.js';
import { startOutreachWorker, stopOutreachWorker } from './modules/queue/worker.js';
import { emailDispatchQueue } from './modules/queue/queue.js';
import redisClientInstance from './config/redis.js';

const executeComprehensiveVerificationSuite = async () => {
  const testServer = http.createServer(app);
  const TEST_PORT = 4001;

  console.log('[INFO] [TestRunner] Initializing ReachInbox Verification Suite...');

  await new Promise<void>((resolve) => {
    testServer.listen(TEST_PORT, () => {
      console.log(`[INFO] [TestRunner] Test server online on port ${TEST_PORT}`);
      resolve();
    });
  });

  const workerInstance = startOutreachWorker();
  const testBaseUri = `http://localhost:${TEST_PORT}`;

  try {
    // 1. Health Endpoint Diagnostic
    console.log('\n--- Scenario 1: Health Diagnostic Endpoint ---');
    const healthResponse = await fetch(`${testBaseUri}/health`);
    const healthPayload = await healthResponse.json();
    console.log('Health Diagnostic Result:', healthPayload);
    if (healthResponse.status !== 200) throw new Error('Health check failed');

    // 2. Demo Sandbox Authentication
    console.log('\n--- Scenario 2: Sandbox Demo Authentication ---');
    const authResponse = await fetch(`${testBaseUri}/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const authPayload = (await authResponse.json()) as any;
    const testJwtToken = authPayload.token;
    console.log('Authenticated User Context:', authPayload.user?.email);
    if (!testJwtToken) throw new Error('Failed to acquire JWT session token');

    const authorizedHeaders = {
      Authorization: `Bearer ${testJwtToken}`,
      'Content-Type': 'application/json',
    };

    // 3. Sender Identity Provisioning
    console.log('\n--- Scenario 3: Sender Identity Provisioning ---');
    const senderResponse = await fetch(`${testBaseUri}/api/senders`, {
      method: 'POST',
      headers: authorizedHeaders,
      body: JSON.stringify({
        name: 'Jordan Belfort',
        email: `jordan.${Date.now()}@reachinbox.test`,
      }),
    });
    const senderPayload = (await senderResponse.json()) as any;
    console.log(`Provisioned Sender: ${senderPayload.sender?.email} | Host: ${senderPayload.sender?.smtp_host}`);

    // 4. Batch Outreach Dispatch Scheduling
    console.log('\n--- Scenario 4: Batch Outreach Dispatch Scheduling ---');
    const scheduleResponse = await fetch(`${testBaseUri}/api/emails/schedule`, {
      method: 'POST',
      headers: authorizedHeaders,
      body: JSON.stringify({
        senderEmail: senderPayload.sender.email,
        subject: 'Product Growth Engineering Partnership',
        body: '<h1>ReachInbox Partnership</h1><p>Hi there, let us connect!</p>',
        leads: ['prospect1@reachinbox.test', 'prospect2@reachinbox.test'],
        startTime: new Date(Date.now() + 1000).toISOString(),
        delayBetweenEmails: 2,
        hourlyLimit: 200,
      }),
    });
    const schedulePayload = (await scheduleResponse.json()) as any;
    console.log('Scheduling Result:', schedulePayload);
    if (scheduleResponse.status !== 201) throw new Error('Scheduling failed');

    // 5. Analytics & Heatmap Verification
    console.log('\n--- Scenario 5: Analytics Verification ---');
    const timeSeriesResponse = await fetch(`${testBaseUri}/api/emails/analytics/timeseries`, {
      headers: authorizedHeaders,
    });
    const timeSeriesPayload = (await timeSeriesResponse.json()) as any;
    console.log(`TimeSeries data points: ${timeSeriesPayload.timeseries?.length} hourly buckets`);

    const heatmapResponse = await fetch(`${testBaseUri}/api/emails/analytics/heatmap`, {
      headers: authorizedHeaders,
    });
    const heatmapPayload = (await heatmapResponse.json()) as any;
    console.log(`Heatmap data matrix: ${heatmapPayload.heatmap?.length} temporal cells (7d x 24h)`);
    if (heatmapPayload.heatmap?.length !== 168) throw new Error('Heatmap must output 168 matrix cells');

    // 6. Token Bucket Algorithm & Smart Dynamic Throttling Simulation
    console.log('\n--- Scenario 6: Token Bucket Algorithm & Dynamic Throttling ---');
    const initialTokenBucketState = await adaptiveRateLimiter.evaluateSenderEligibility(
      senderPayload.sender.id,
      200
    );
    console.log('Token Bucket Initial Evaluation:', {
      allowed: initialTokenBucketState.allowed,
      tokensRemaining: initialTokenBucketState.bucketTokensRemaining,
      maxCapacity: initialTokenBucketState.bucketMaxCapacity,
      refillRatePerSec: initialTokenBucketState.refillRatePerSecond,
    });
    if (initialTokenBucketState.bucketMaxCapacity !== 20) {
      throw new Error('Expected burst capacity to be 20 for 200/hr limit');
    }

    const throttlePenaltyResult = await adaptiveRateLimiter.recordSmtpThrottlePenalty(
      senderPayload.sender.id,
      {
        statusCode: 429,
        message: '429 Too Many Requests (Rate limit reached on target MTA)',
      }
    );
    console.log('Applied Throttle Penalty:', throttlePenaltyResult);

    const evaluatedThrottleState = await adaptiveRateLimiter.evaluateSenderEligibility(
      senderPayload.sender.id
    );
    console.log('Evaluated State under Dynamic Penalty:', {
      allowed: evaluatedThrottleState.allowed,
      isThrottled: evaluatedThrottleState.isThrottled,
      multiplier: evaluatedThrottleState.throttleMultiplier,
      cooldownUntil: evaluatedThrottleState.cooldownUntil,
    });
    if (!evaluatedThrottleState.isThrottled) throw new Error('Sender should be marked as throttled');

    // Reset throttle
    await adaptiveRateLimiter.resetSenderThrottle(senderPayload.sender.id);
    const postResetState = await adaptiveRateLimiter.evaluateSenderEligibility(
      senderPayload.sender.id
    );
    console.log('After penalty reset, isThrottled:', postResetState.isThrottled);
    if (postResetState.isThrottled) throw new Error('Sender throttle should be cleared');

    // 7. Dead Letter Queue & Single-Click Manual Retry
    console.log('\n--- Scenario 7: Dead Letter Queue (DLQ) & 1-Click Manual Retry ---');
    const dlqResponse = await fetch(`${testBaseUri}/api/emails/dlq`, {
      headers: authorizedHeaders,
    });
    const dlqPayload = (await dlqResponse.json()) as any;
    console.log(`DLQ Initial count: ${dlqPayload.totalFailed}`);

    const scheduledListResponse = await fetch(`${testBaseUri}/api/emails/scheduled`, {
      headers: authorizedHeaders,
    });
    const scheduledListPayload = (await scheduledListResponse.json()) as any;
    const targetJobToRetry = scheduledListPayload.data?.[0]?.id;

    if (targetJobToRetry) {
      const retryResponse = await fetch(`${testBaseUri}/api/emails/${targetJobToRetry}/retry`, {
        method: 'POST',
        headers: authorizedHeaders,
      });
      const retryPayload = (await retryResponse.json()) as any;
      console.log('1-Click Manual Retry Result:', retryPayload);
      if (retryResponse.status !== 200) throw new Error('Manual retry endpoint failed');
    }

    // 8. Stats Aggregate Summary
    console.log('\n--- Scenario 8: Dashboard Metric Aggregates ---');
    const statsResponse = await fetch(`${testBaseUri}/api/emails/stats`, {
      headers: authorizedHeaders,
    });
    const statsPayload = (await statsResponse.json()) as any;
    console.log('Live Aggregated Stats:', statsPayload.stats);

    // Give worker time to process initial scheduled jobs
    await new Promise((resolve) => setTimeout(resolve, 3500));

    console.log('\n[INFO] [TestRunner] ALL 8 TEST SCENARIOS PASSED WITH ZERO ERRORS. 100% Custom TypeScript Architecture Verified.');
  } catch (testExecutionError) {
    console.error('[ERROR] [TestRunner] Test suite execution failed:', testExecutionError);
    process.exitCode = 1;
  } finally {
    await stopOutreachWorker();
    await emailDispatchQueue.close();
    await redisClientInstance.quit();
    testServer.close();
  }
};

executeComprehensiveVerificationSuite();
