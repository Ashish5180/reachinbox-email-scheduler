# ==============================================================================
# ReachInbox Scheduler Backend - Service Automation Makefile
# ==============================================================================

.PHONY: help install redis-start redis-stop redis-status migrate build dev start test clean stop up restart

help:
	@echo "================================================================"
	@echo "   ReachInbox Backend Services Management"
	@echo "================================================================"
	@echo "  make up           - Start Redis, run migrations, and launch dev server"
	@echo "  make dev          - Run development server with live watch (tsx)"
	@echo "  make start        - Build and launch production server"
	@echo "  make test         - Run end-to-end integration test suite"
	@echo "  make migrate      - Run PostgreSQL database migrations & indexes"
	@echo "  make build        - Compile TypeScript to JavaScript (dist/)"
	@echo "  make redis-start  - Start Redis daemon (Homebrew / redis-server)"
	@echo "  make redis-stop   - Stop Redis daemon"
	@echo "  make redis-status - Check Redis connectivity (PING -> PONG)"
	@echo "  make stop         - Stop all active backend servers & Redis"
	@echo "  make clean        - Remove dist/ build folder & stop port listeners"
	@echo "================================================================"

install:
	@echo "[INFO] Installing backend dependencies..."
	npm install

redis-start:
	@echo "[INFO] Starting Redis daemon..."
	@if redis-cli ping >/dev/null 2>&1; then \
		echo "[INFO] Redis is already online."; \
	else \
		brew services start redis 2>/dev/null || redis-server --daemonize yes 2>/dev/null || echo "[WARN] Please ensure redis-server is installed."; \
		sleep 1; \
		if redis-cli ping >/dev/null 2>&1; then \
			echo "[INFO] Redis started successfully (PONG)."; \
		else \
			echo "[ERROR] Failed to start Redis."; \
		fi; \
	fi

redis-stop:
	@echo "[INFO] Stopping Redis service..."
	@brew services stop redis 2>/dev/null || redis-cli shutdown 2>/dev/null || true
	@echo "[INFO] Redis stopped."

redis-status:
	@echo "[INFO] Checking Redis status..."
	@if redis-cli ping >/dev/null 2>&1; then \
		echo "[INFO] Redis is ONLINE (PONG received)."; \
	else \
		echo "[WARN] Redis is OFFLINE."; \
	fi

migrate:
	@echo "[INFO] Running PostgreSQL migrations & composite indexes..."
	npm run migrate

build:
	@echo "[INFO] Compiling TypeScript source files..."
	npm run build

dev: redis-start
	@echo "[INFO] Starting ReachInbox Backend in Development mode..."
	npm run dev

start: build redis-start
	@echo "[INFO] Starting ReachInbox Backend in Production mode..."
	npm start

test: redis-start
	@echo "[INFO] Executing comprehensive E2E integration test suite..."
	npm test

stop: redis-stop
	@echo "[INFO] Terminating active backend listeners on ports 4000 & 4001..."
	@lsof -ti:4000,4001 | xargs kill -9 2>/dev/null || true
	@echo "[INFO] All services stopped."

clean:
	@echo "[INFO] Cleaning build artifacts..."
	@rm -rf dist/
	@lsof -ti:4000,4001 | xargs kill -9 2>/dev/null || true
	@echo "[INFO] Workspace clean."

up: redis-start migrate
	@echo "[INFO] Bootstrapping ReachInbox Backend Engine..."
	npm run dev

restart: stop up
