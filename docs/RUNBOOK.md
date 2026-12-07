# Production & Operations Runbook

## 1. One-Command Local Setup

```bash
docker compose up -d && pnpm install && npx prisma migrate dev && pnpm db:seed && pnpm dev
```

## 2. Health & Observability Endpoints

- **Health Check**: `GET /api/health` — verifies PostgreSQL connectivity (`SELECT 1`), reports `dbLatencyMs`, `uptimeSeconds`, and `metrics`. Returns `503` if DB is unreachable.
- **Latency & Error Metrics**: `GET /api/metrics` — reports `totalRequests`, `errorCount`, `errorRate`, and `p95LatencyMs`.
- **Error Reporting**: Set `SENTRY_DSN` in environment variables to forward unhandled server/trace errors to Sentry.

## 3. Daily Backups & Tested Restore

- **Automated Daily Backup** (cron `0 2 * * *`):
  ```bash
  ./scripts/backup.sh
  ```
- **Restore Procedure**:
  1. Stop web & realtime containers (`docker compose -f docker-compose.prod.yml stop web realtime`).
  2. Restore target dump:
     ```bash
     ./scripts/restore.sh ./backups/notion_clone_YYYYMMDD_HHMMSS.sql.gz
     ```
  3. Verify row counts and run `GET /api/health`.
  4. Start web & realtime containers.

## 4. Rollback Procedure

1. Check out the previous known-good release tag (`git checkout <tag>`).
2. If a migration must be reverted, restore from the pre-deploy backup using `./scripts/restore.sh`.
3. Rebuild and restart services:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
