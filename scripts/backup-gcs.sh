#!/bin/bash
# ==============================================================================
# Automated PostgreSQL Backup to Google Cloud Storage (GCS)
#
# Requirements:
# - Run this script from the directory containing docker-compose.yml
# - Google Cloud CLI (`gcloud`) must be installed and authenticated with a
#   service account that has roles/storage.objectCreator on the bucket
# - .env file must exist and contain POSTGRES_USER, POSTGRES_DB, and GCS_BUCKET
#   (e.g. GCS_BUCKET=gs://your-bucket-name)
# - Retention (15 days) is enforced by the bucket lifecycle rule, not by this script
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

if [[ "${GCS_BUCKET:-}" != gs://* ]]; then
  echo "Error: GCS_BUCKET must be set in .env (e.g. GCS_BUCKET=gs://your-bucket-name)"
  exit 1
fi
GCS_BUCKET="${GCS_BUCKET%/}"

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

gzip -t "${BACKUP_PATH}"

echo "[$(date)] Backup created locally at ${BACKUP_PATH} ($(du -h "${BACKUP_PATH}" | cut -f1))"

echo "[$(date)] Uploading to GCS bucket: ${GCS_BUCKET}..."
gcloud storage cp --quiet "${BACKUP_PATH}" "${GCS_BUCKET}/${BACKUP_FILE}"

echo "[$(date)] Backup completed successfully!"
