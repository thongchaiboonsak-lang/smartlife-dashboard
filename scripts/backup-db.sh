#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB_FILE="${APP_DIR}/data/smartlife.db"
BACKUP_DIR="${APP_DIR}/backups"
RETENTION_DAYS=14

if [[ ! -f "${DB_FILE}" ]]; then
  echo "Database not found at ${DB_FILE}"
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
BACKUP_FILE="${BACKUP_DIR}/smartlife_${TIMESTAMP}.db"

if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "${DB_FILE}" ".backup '${BACKUP_FILE}'"
else
  cp "${DB_FILE}" "${BACKUP_FILE}"
fi

gzip -f "${BACKUP_FILE}"
find "${BACKUP_DIR}" -name "smartlife_*.db.gz" -type f -mtime +${RETENTION_DAYS} -delete

echo "Backup created: ${BACKUP_FILE}.gz"
