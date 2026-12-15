#!/bin/bash
# ==============================================================================
# Automated PostgreSQL Backup to AWS S3
#
# Requirements:
# - Run this script from the directory containing docker-compose.yml
# - AWS CLI must be installed and configured (`aws configure`)
# - .env file must exist and contain POSTGRES_USER, POSTGRES_DB, and S3_BUCKET
# ==============================================================================

set -euo pipefail
umask 077

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
else
  echo "Error: .env file not found. Ensure you run this from the project root."
  exit 1
fi

if [ -z "${S3_BUCKET:-}" ]; then
  echo "Error: S3_BUCKET is not set in .env file. Please add S3_BUCKET=s3://your-bucket-name"
  exit 1
fi

TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
BACKUP_FILE="db-backup-${TIMESTAMP}.sql.gz"
BACKUP_PATH=$(mktemp "/tmp/db-backup-${TIMESTAMP}.XXXXXX.sql.gz")
trap 'rm -f "${BACKUP_PATH}"' EXIT

echo "[$(date)] Starting database backup..."

# Use `docker compose exec -T` to prevent TTY errors when running in cron.
# With pipefail enabled, a pg_dump failure aborts before uploading an empty archive.
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER}" "${POSTGRES_DB}" | gzip > "${BACKUP_PATH}"

if [ ! -s "${BACKUP_PATH}" ]; then
  echo "Error: Backup archive is empty."
  exit 1
fi

echo "[$(date)] Backup created locally at ${BACKUP_PATH} ($(du -h "${BACKUP_PATH}" | cut -f1))"

echo "[$(date)] Uploading to S3 bucket: ${S3_BUCKET}..."
aws s3 cp "${BACKUP_PATH}" "${S3_BUCKET}/${BACKUP_FILE}"

echo "[$(date)] Backup completed successfully!"
