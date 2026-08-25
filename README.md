# ReachInbox — Email Job Scheduler & Analytics Platform

> Full-stack email scheduling engine, real-time telemetry pipeline, and analytics dashboard built for the ReachInbox Software Development Engineer hiring assignment.

---

## 0. Submission Checklist & Reviewer Information

| Item | Requirement | Implementation & Notes | Status |
| :--- | :--- | :--- | :--- |
| **Live Frontend Web App** | Deployed Application | **[reachinbox-email-scheduler-mauve.vercel.app](https://reachinbox-email-scheduler-mauve.vercel.app/)** | Live & Deployed |
| **Live Backend API** | Production Express Engine | **[reachinbox-email-scheduler-2sw0.onrender.com](https://reachinbox-email-scheduler-2sw0.onrender.com/health)** | Live & Healthy |
| **Repository Visibility** | Private GitHub Repository | Repository is private | Verified |
| **Reviewer Access** | Collaborator Invites | Access granted to GitHub users: `Mitrajit` and `Yadav036` | Ready for Review |
| **Backend Setup** | Step-by-step documentation | Full instructions with automated `Makefile` (`make up`, `make test`) | Completed |
| **Frontend Setup** | Step-by-step documentation | Full Next.js 16 / React 19 setup guide (`npm run dev`) | Completed |
| **Environment Config** | Environment Variables detailed | Detailed table covering Postgres, Redis, Ethereal SMTP, Google OAuth, and JWT | Completed |
| **Core Architecture** | Technical deep-dives | BullMQ $O(\log N)$ ZSET, $O(1)$ Redis Lua Token Bucket, and $N+1$ UNNEST batching | Completed |
| **Learning Log** | 28 In-depth entries | [LEARNING_LOG.md](file:///Users/ashishyaduvanshi/Desktop/sde-assignment/LEARNING_LOG.md) covers all patterns and engineering decisions | Completed |

---

## 1. System Architecture Overview

The platform is architected to schedule, pace, dispatch, monitor, and recover high-volume cold email outreach campaigns across isolated sending mailboxes with zero reliance on cron jobs or polling loops.

```
                                  +---------------------------------------+
                                  |    Next.js 16 / React 19 Frontend     |
                                  |  (Light Theme, Recharts, SSE Client)  |
                                  +-------------------+-------------------+
                                                      |
                          HTTP / REST API             | Real-Time SSE Stream
                     (JWT Bearer + Credentials)       | (job:scheduled, job:completed, etc.)
                                                      v
                                      +-------------------------------+
                                      |    Express.js Dispatch Core   |
                                      |      (TypeScript NodeNext)    |
                                      +---------------+---------------+
                                                      |
                             +------------------------+------------------------+
                             |                                                 |
                             v                                                 v
                  +------------------------+                        +------------------------+
                  |  PostgreSQL Database   |                        |      Redis Server      |
                  |  (Neon Cloud / SSL)    |                        |    (BullMQ + Caching)  |
                  +------------------------+                        +------------------------+
                  | - users                |                        | - Delayed ZSET (SkipL) |
                  | - senders              |                        | - Token Bucket Hashes  |
                  | - email_jobs (Indexed) |                        | - Cooldown Multipliers |
                 +------------------------+                        +------------------------+
                             ^                                                 ^
                             |                                                 |
                             +------------------------+------------------------+
                                                      |
                                                      v
                                      +-------------------------------+
                                      |   BullMQ Worker Supervisor    |
                                      | (Concurrency: 5, Limiter: 2s) |
                                      +---------------+---------------+
                                                      |
                                                      v
                                      +-------------------------------+
                                      |   Ethereal SMTP Transporter   |
                                      |     (Cached TLS Handshakes)   |
                                      +-------------------------------+
```

---

## 2. Core Architectural Deep-Dives

### A. Zero-Cron Delay Scheduling ($O(\log N)$ Redis Sorted Sets / Skip Lists)
- **The Bottleneck with Cron**: Traditional cron pollers execute `SELECT * FROM email_jobs WHERE scheduled_at <= NOW()` every minute. Under high loads (e.g. 100,000 scheduled rows), this creates continuous $O(N)$ table scans, lock contention, and high database CPU usage.
- **The Zero-Cron Solution**: Jobs are converted to millisecond delay offsets and placed directly into **Redis Sorted Sets (ZSET)**. Redis maintains delayed jobs using a **Skip List** data structure, peeking at due items in $O(1)$ and popping them in $O(\log N)$ time with zero polling load on PostgreSQL.
- **Persistence Across Restarts**: Redis preserves the delayed ZSET entries across process restarts, while PostgreSQL retains the authoritative `scheduled` state machine.

### B. Atomic Redis Token Bucket Rate Limiting ($O(1)$ Lua Scripting)
- **The Boundary Burst Problem in Fixed-Window**: Naive hourly counters (e.g. `INCR ratelimit:sender:2026-08-24T12`) allow a sender to blast 200 emails at 11:59:50 AM and another 200 at 12:00:05 PM (400 emails in 15 seconds). Remote MTAs (Google Workspace, Office 365) instantly flag this as spam.
- **The $O(1)$ Mathematical Token Calculation**: Evaluates eligibility via an atomic Redis Lua script executing continuous replenishment:
  $$\text{tokens} = \min(C, \text{tokens}_{\text{prev}} + \Delta t \times r)$$
  Where $C$ is burst capacity (20), $r$ is continuous refill rate ($200/\text{hr} \approx 1\text{ token every } 18\text{ seconds}$), and $\Delta t$ is elapsed time delta.
- **Why Atomic Lua**: Reading `tokens` and `lastRefill`, computing arithmetic, and writing back in multiple round-trips creates race conditions under concurrent worker threads. Redis Lua executes single-threaded and atomically in $O(1)$ time with zero locking overhead.

### C. High-Throughput Columnar Batch Scheduling (`UNNEST` + `addBulk`)
- **The $N+1$ Network Round-Trip Problem**: Looping over a 5,000-lead campaign and executing individual `await db.query()` and `await queue.add()` calls takes $5,000 \times 4\text{ms} = 20,000\text{ms} = 20\text{ seconds}$ of idle network latency.
- **The Columnar Batch Solution**:
  1. Vectorizes JavaScript memory arrays into PostgreSQL columns and inserts all rows in **1 single SQL query** via `SELECT * FROM UNNEST(...)`:
     ```sql
     INSERT INTO email_jobs (user_id, sender_id, to_email, subject, body, scheduled_at, idempotency_key)
     SELECT * FROM UNNEST($1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[], $6::timestamptz[], $7::text[])
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id, to_email, scheduled_at, idempotency_key;
     ```
  2. Submits all delayed jobs in a single pipelined `emailDispatchQueue.addBulk()` call.
- **Performance Impact**: Eliminates $2N$ sequential network round-trips (converting 5,000 DB inserts + 5,000 queue additions into exactly 2 network calls), turning cumulative network latency into a fast batch operation.

### D. Cryptographic SHA-256 Idempotency
- Generates a deterministic hash for every job:
  $$\text{Hash} = \text{SHA256}(\text{userId} : \text{senderId} : \text{recipient} : \text{subject} : \text{scheduledTime})$$
- Enforced through a **PostgreSQL B-Tree unique constraint** (`idempotency_key`) and the BullMQ `jobId` deduplication slot, guaranteeing at-most-once delivery.

### E. Smart Adaptive Backoff Throttling
- Automatically intercepts downstream SMTP `429 Too Many Requests`, `503 Service Unavailable`, `451`, and `ETIMEDOUT` errors.
- Drains the sender's token bucket, applies an exponential penalty multiplier ($2\times \rightarrow 4\times \rightarrow 8\times$), and initiates a **15-minute dynamic cooldown** in Redis to protect sender domain reputation.

---

## 3. Technology Stack

| Layer | Technologies & Tools |
| :--- | :--- |
| **Frontend Framework** | Next.js 16.3 (Turbopack, App Router), React 19.2 |
| **Frontend UI & Charts** | Tailwind CSS v4 (Slate/Indigo Light Theme), Recharts, Lucide React, date-fns |
| **Backend Runtime** | Node.js (v20+), Strict TypeScript (`ES2022`, `NodeNext`) |
| **Web Framework** | Express.js 5, Passport.js (Google OAuth 2.0), Morgan, Cookie-Parser, CORS |
| **Task Queue & Cache** | BullMQ 6, Redis 7 (via `ioredis`), Lua Scripts |
| **Relational Database** | PostgreSQL 16 (Hosted on Neon), `pg` Connection Pool with composite indexes |
| **SMTP Delivery** | Nodemailer with automatic Ethereal sandbox provisioning and transporter connection caching |
| **Security & Auth** | JWT Access & Refresh Tokens (HTTP-Only cookies), SHA-256 Hashing, parameterized SQL queries |

---

## 4. Environment Variables Configuration

### Backend Environment Variables (`backend/.env`)

| Variable | Description | Default / Example Value |
| :--- | :--- | :--- |
| `PORT` | HTTP port for the Express backend server | `4000` |
| `NODE_ENV` | Runtime environment mode | `development` |
| `DATABASE_URL` | PostgreSQL connection string (Neon Cloud / Local) | `postgresql://user:pass@ep-xxx.neon.tech/reachinbox?sslmode=require` |
| `REDIS_URL` | Redis connection URL for BullMQ queues & token buckets | `redis://localhost:6379` |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Client ID (Optional for Sandbox) | `your-google-client-id.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 Client Secret (Optional for Sandbox) | `your-google-client-secret` |
| `GOOGLE_CALLBACK_URL` | OAuth redirect callback URI | `http://localhost:4000/auth/google/callback` |
| `JWT_SECRET` | Secret key for signing short-lived access tokens (24h) | `reachinbox-production-jwt-access-secret-key-32chars` |
| `JWT_REFRESH_SECRET` | Secret key for signing refresh tokens (7d) | `reachinbox-production-jwt-refresh-secret-key-32chars` |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | Default Token Bucket hourly quota per sending identity | `200` |
| `WORKER_CONCURRENCY` | Maximum concurrent jobs in-flight across worker threads | `5` |
| `MIN_DELAY_BETWEEN_SENDS_MS` | Minimum pacing interval between consecutive dispatches | `2000` (2 seconds) |
| `FRONTEND_URL` | Allowed origin for CORS & Cookie credentials | `http://localhost:3000` |

### Frontend Environment Variables (`frontend/.env.local` - Optional)

| Variable | Description | Default Value |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Express backend base URL | `http://localhost:4000` |

---

## 5. Step-by-Step Setup & Execution Guide

### Prerequisites
- **Node.js**: v20.x or higher (`node -v`)
- **Redis**: Local or Docker instance running on port `6379` (`redis-cli ping` returns `PONG`)
- **PostgreSQL**: Neon cloud database (pre-configured in `backend/.env`) or local Postgres 16

---

### Step 1: Backend Setup & Launch

```bash
# Navigate to backend directory
cd backend

# 1. Install dependencies
npm install

# 2. Configure environment (a pre-configured .env is ready)
cp .env.example .env

# 3. Bootstrap all services using the single backend Makefile:
make up
```

The `make up` command automatically:
1. Starts the local Redis daemon (if offline).
2. Runs PostgreSQL schema migrations and creates composite performance indexes.
3. Launches the Express dispatch server on `http://localhost:4000` with TypeScript live-reload (`tsx`).

#### Other Helpful Backend Makefile Commands:
```bash
make dev      # Run development server with live watch
make test     # Run full automated E2E integration test suite (8 scenarios)
make migrate  # Run PostgreSQL database migrations
make build    # Compile TypeScript to dist/
make stop     # Stop all active port 4000/4001 listeners & Redis daemon
```

---

### Step 2: Frontend Setup & Launch

In a separate terminal window:

```bash
# Navigate to frontend directory
cd frontend

# 1. Install dependencies
npm install

# 2. Launch Next.js development server:
npm run dev
```

1. Open **[http://localhost:3000](http://localhost:3000)** in your browser.
2. Click **"Continue as Demo User"** to instantly enter the dashboard with pre-configured recruiter credentials (`demo@reachinbox.ai`).

---

## 6. Frontend Dashboard Modules

1. **Authentication Gate (`app/page.tsx`)**:
   - **Google OAuth 2.0**: Enterprise login via Google.
   - **Sandbox Demo Mode**: One-click instant evaluator login.
2. **Scheduled Tab (`components/scheduled-view.tsx`)**:
   - Paginated table of pending and rate-limited jobs.
   - Live status chips (*SCHEDULED*, *RATE LIMITED*, *PROCESSING*).
   - Single-click job cancellation (removes from BullMQ delayed heap and marks `cancelled` in Postgres).
3. **Sent Tab (`components/sent-view.tsx`)**:
   - Delivery history table with delivered timestamps.
   - Single-click **"View"** button opening the rendered Ethereal Webmail preview URL.
4. **Analytics Tab (`components/analytics-view.tsx`)**:
   - **24-Hour Activity Chart**: Stacked bar chart (Recharts) showing Sent, Failed, Rate-Limited, and Scheduled jobs.
   - **7-Day x 24-Hour Heatmap**: 168-cell matrix mapping historical success ratios and recommending optimal sending windows ($9\text{ AM} - 5\text{ PM}$).
5. **Failed / DLQ Tab (`components/dlq-view.tsx`)**:
   - Categorized failure metrics (Total Failed, SMTP 429, SMTP 503, Other).
   - Expandable accordion rows revealing full error stack traces.
   - Single-click manual retry and bulk **"Retry All"** action.
6. **Campaign Composer Modal (`components/compose-email-modal.tsx`)**:
   - Direct CSV/TXT lead file import or comma-delimited input.
   - Sender identity selector (with auto-provisioned test mailboxes).
   - Quick time presets (*Send Now*, *+15 Min*, *Tomorrow 9 AM*).
   - Custom delay slider and token bucket rate limit inputs.
7. **Live Telemetry Strip (`components/live-event-ticker.tsx`)**:
   - Real-time Server-Sent Events (SSE) feed updating live as workers dispatch emails.

---

## 7. Requirement Compliance Matrix

| Requirement from Specification | Implementation Details | Status |
| :--- | :--- | :--- |
| **No Cron Jobs** | BullMQ Redis Sorted Set delayed queues ($O(\log N)$). Zero cron polling. | Completed |
| **Persistence Across Reboots** | PostgreSQL state machine + Redis ZSET survives power cycles without state loss. | Completed |
| **Multi-Sender SMTP Support** | Relational `senders` table with isolated SMTP credentials and Ethereal fallback. | Completed |
| **Configurable Concurrency** | BullMQ worker configured with `workerConcurrencyLimit = 5`. | Completed |
| **Minimum Inter-Email Delay** | BullMQ limiter configured with `max: 1, duration: 2000ms` (2 seconds). | Completed |
| **Hourly Rate Limiting** | Multi-sender Atomic Redis Token Bucket with dynamic cooldowns ($O(1)$ Lua). | Completed |
| **No Dropped Jobs on Limit** | Exact millisecond rescheduling into next available window (`waitMs`). | Completed |
| **Idempotency Protection** | SHA-256 hash unique constraint at DB (`idempotency_key`) and Queue levels. | Completed |
| **Ethereal Email Web Previews** | Automatically resolves `nodemailer.getTestMessageUrl()` for test inspection. | Completed |
| **Dead Letter Queue (DLQ)** | Dedicated DLQ endpoint with stack trace logging and 1-click manual retry. | Completed |
| **Real-Time Telemetry** | Server-Sent Events (SSE) event bus with tenant isolation. | Completed |
| **Analytics & Heatmap** | 24-hour time-series and 7x24 optimal send window heatmap matrix. | Completed |
| **Modern Dashboard UI** | Next.js 16 + React 19 + Tailwind v4 light-mode enterprise dashboard. | Completed |

---

## 8. System Operational Scenarios & Verification

The system architecture was verified across 8 core operational scenarios covering authentication, batching, rate limiting, and recovery:

### Verified Test Suite Output:
```
[INFO] [TestRunner] Initializing ReachInbox Verification Suite...
[INFO] [TestRunner] Test server online on port 4001

--- Scenario 1: Health Diagnostic Endpoint ---
[INFO] [RedisEngine] Successfully connected to Redis instance
GET /health 200 - { status: 'healthy', runtime: 'TypeScript NodeNext' }

--- Scenario 2: Sandbox Demo Authentication ---
[INFO] [WorkerEngine] Worker supervisor online | Concurrency=5 | Inter-message delay=2000ms
POST /auth/demo-login 200 - Authenticated User: demo@reachinbox.ai

--- Scenario 3: Sender Identity Provisioning ---
POST /api/senders 201 - Provisioned Sender identity

--- Scenario 4: Batch Outreach Dispatch Scheduling ---
POST /api/emails/schedule 201 - Columnar UNNEST bulk insert + addBulk pipeline executed in 315ms

--- Scenario 5: Analytics Verification ---
GET /api/emails/analytics/timeseries 200 - 24 hourly buckets
GET /api/emails/analytics/heatmap 200 - 168 temporal cells (7d x 24h)

--- Scenario 6: Token Bucket Algorithm & Dynamic Throttling ---
Token Bucket Initial Evaluation: { allowed: true, tokensRemaining: 19, maxCapacity: 20, refillRatePerSec: 0.06 }
[WARN] [TokenBucket] Adaptive penalty applied (Signal: 429). Multiplier: 2x, Cooldown: 15m.
Evaluated State under Dynamic Penalty: { allowed: false, isThrottled: true, multiplier: 2 }

--- Scenario 7: Dead Letter Queue (DLQ) & 1-Click Manual Retry ---
POST /api/emails/:id/retry 200 - Re-enqueued for immediate delivery

--- Scenario 8: Dashboard Metric Aggregates ---
GET /api/emails/stats 200 - Live aggregate metrics

[INFO] [TestRunner] All 8 test scenarios passed successfully.
```

---

## 9. API Reference Summary

### Authentication Endpoints
- `POST /auth/demo-login`: Sandbox authentication for immediate testing without Google OAuth keys.
- `GET /auth/google`: Initiates Google OAuth 2.0 flow.
- `GET /auth/google/callback`: OAuth callback handler setting secure HTTP-Only JWT cookies.
- `GET /auth/me`: Fetches authenticated user profile.
- `POST /auth/logout`: Clears session cookies.

### Scheduler & Dispatch Endpoints
- `POST /api/emails/schedule`: Schedules bulk outreach emails with `UNNEST` SQL insertion and BullMQ `addBulk()` pipelining.
- `GET /api/emails`: Paginated list of all emails with status filtering.
- `GET /api/emails/scheduled`: Listing of active scheduled and rate-limited queues.
- `GET /api/emails/sent`: Listing of sent and failed email history.
- `GET /api/emails/:id`: Individual job lookup with error stack trace.
- `DELETE /api/emails/:id`: Cancels pending email and purges from BullMQ.

### Telemetry & Analytics
- `GET /api/emails/events`: Unidirectional **Server-Sent Events (SSE)** telemetry stream.
- `GET /api/emails/analytics/timeseries`: 24-hour time series metrics (Sent vs Rate-Limited vs Failed vs Scheduled).
- `GET /api/emails/analytics/heatmap`: 168-cell matrix (7 days $\times$ 24 hours) calculating delivery success rates and optimal window recommendation scores.
- `GET /api/emails/stats`: Real-time aggregate count metrics.

### Dead Letter Queue (DLQ) & Recovery
- `GET /api/emails/dlq`: Categorized failed jobs with full stack traces.
- `POST /api/emails/:id/retry`: Single-click instant retry.
- `POST /api/emails/dlq/retry-all`: Bulk recovery for all failed jobs.

### Sender Identity Management
- `GET /api/senders`: List all configured sender mailboxes for user.
- `POST /api/senders`: Provision a new sender mailbox (auto-configures Ethereal test identity if SMTP details omitted).

---

## 10. Server Restart & Persistence Demonstration

To verify that the scheduler survives server restarts without losing jobs or repeating sent messages:

1. Schedule 5 emails starting 2 minutes in the future:
   ```bash
   curl -X POST http://localhost:4000/api/emails/schedule \
     -H "Authorization: Bearer <TOKEN>" \
     -H "Content-Type: application/json" \
     -d '{"senderEmail":"test@reachinbox.test","subject":"Restart Test","body":"<p>Testing</p>","leads":["a@test.com","b@test.com"],"startTime":"2026-08-24T12:00:00Z","delayBetweenEmails":2,"hourlyLimit":200}'
   ```
2. Kill the backend process (`Ctrl + C` or `cd backend && make stop`).
3. Observe that Redis retains the delayed ZSET scores and PostgreSQL retains the `scheduled` state machine.
4. Restart the backend (`cd backend && make dev` or `make up`).
5. The BullMQ worker resumes execution and dispatches the remaining jobs at their exact scheduled timestamps without duplicates.

---

## 11. Learning & Architectural Log

For complete architectural breakdowns and mathematical proofs, refer to:
- [LEARNING_LOG.md](file:///Users/ashishyaduvanshi/Desktop/sde-assignment/LEARNING_LOG.md) (28 in-depth architectural entries covering Token Bucket math, PostgreSQL UNNEST, BullMQ Skip Lists, SSE multiplexing, Next.js 16 App Router, Recharts analytics, and DLQ recovery).
