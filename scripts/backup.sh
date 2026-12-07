#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="$BACKUP_DIR/notion_clone_${STAMP}.sql.gz"

echo "Creating Postgres backup at $OUT_FILE..."
pg_dump "${DATABASE_URL:-postgresql://postgres:postgres@localhost:5432/notion_clone}" | gzip > "$OUT_FILE"
echo "Backup complete: $OUT_FILE"
