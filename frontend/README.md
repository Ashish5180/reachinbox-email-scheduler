# ReachInbox — Intelligent Email Scheduler Dashboard (Frontend)

A high-performance, enterprise-grade Next.js 16 / React 19 web application for configuring email outreach campaigns, monitoring real-time dispatch telemetry via Server-Sent Events (SSE), inspecting Dead-Letter Queue (DLQ) diagnostics, and analyzing time-of-day engagement patterns.

---

## Technical Stack & Architecture

- **Framework**: Next.js 16.3 (Turbopack, App Router)
- **UI Runtime**: React 19.2 (Functional components, custom hooks)
- **Styling**: Tailwind CSS v4 (Light theme, Slate/Indigo palette)
- **Visualizations**: Recharts (24-Hour Time-Series Distribution & 7-Day Matrix Heatmap)
- **Icons**: Lucide React (MIT, tree-shakeable)
- **Date Formatting**: date-fns
- **Real-Time Engine**: Server-Sent Events (`EventSource`) with exponential backoff auto-reconnection

---

## Core Capabilities

1. **Authentication & Session Rehydration**
   - **Google OAuth 2.0**: Standard enterprise sign-in via backend Passport integration.
   - **Sandbox Demo Mode**: Instant one-click evaluator login without requiring Google API credentials.
   - **Persistent Context**: Automated session rehydration from `localStorage` and HTTP-only JWT cookies.

2. **Campaign Composer & Dispatch Management**
   - Multi-lead recipient input supporting comma-delimited text or direct CSV/TXT file imports.
   - Sender mailbox identity selector with automated Ethereal SMTP test mailbox provisioning.
   - Configurable inter-message delay (seconds) and token bucket hourly rate limits.
   - Quick time presets (*Send Now*, *+15 Min*, *Tomorrow 9 AM*).

3. **Multi-Tab Dashboard Views**
   - **Scheduled**: Paginated queue listing with real-time status badges and single-click cancellation.
   - **Sent**: Delivery history table with direct links to generated Ethereal test inbox previews.
   - **Analytics**: 24-hour delivery activity stacked bar chart and 7-day optimal send-time heatmap.
   - **Failed (DLQ)**: Dead-letter queue inspector with expandable stack traces, failure classification (SMTP 429/503/etc.), 1-click manual retry, and bulk retry-all.

4. **Live Telemetry Stream (SSE)**
   - Collapsible live event ticker streaming job lifecycle transitions (`job:scheduled`, `job:processing`, `job:completed`, `job:failed`, `job:rate_limited`, `job:retried`).
   - Connection status indicator (*Live*, *Connecting*, *Offline*, *Error*).

---

## Getting Started

### Prerequisites
- Node.js 18+ or 20+
- ReachInbox Backend running on `http://localhost:4000`

### Installation & Development
```bash
# 1. Install dependencies
npm install

# 2. Start development server (Port 3000)
npm run dev
```

### Production Build & Linting
```bash
# Type check and build optimized bundle
npm run build

# Run ESLint validation
npm run lint
```

---

## Environment Configuration

Create a `.env.local` file in `frontend/` if connecting to a non-default backend port:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```
