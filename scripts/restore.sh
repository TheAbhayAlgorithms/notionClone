#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
TARGET_DB="${DATABASE_URL:-postgresql://postgres:postgres@localhost:5432/notion_clone}"

echo "Restoring $BACKUP_FILE into $TARGET_DB..."
gunzip -c "$BACKUP_FILE" | psql "$TARGET_DB"
echo "Restore complete."
