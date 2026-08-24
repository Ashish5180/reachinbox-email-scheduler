# ReachInbox Scheduler Backend

Enterprise TypeScript email scheduling service with BullMQ, Redis, PostgreSQL, and Ethereal fake SMTP.

For the comprehensive system architecture, mathematical rate limiting proofs, and full API references, see the main [Project README](../README.md) and [LEARNING_LOG.md](../LEARNING_LOG.md).

## Quick Start via Makefile

```bash
# 1. Start Redis, run database migrations, and launch development server:
make up

# 2. Run development server with live watch:
make dev

# 3. Run full E2E automated test suite:
make test

# 4. Compile TypeScript to JavaScript (dist/):
make build

# 5. Stop all backend servers and Redis:
make stop

# 6. View all commands:
make help
```

## Environment Configuration

Ensure `.env` exists in this folder (copy from `.env.example`):

```bash
cp .env.example .env
```
