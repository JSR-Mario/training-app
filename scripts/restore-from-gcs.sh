#!/bin/bash
# ==============================================================================
# Automated PostgreSQL Restore from Google Cloud Storage (GCS)
#
# Usage: ./scripts/restore-from-gcs.sh <date-or-uri>
# Example 1: ./scripts/restore-from-gcs.sh 2026-06-25
# Example 2: ./scripts/restore-from-gcs.sh gs://my-bucket/db-backup-2026-06-25.sql.gz
# ==============================================================================

set -euo pipefail
umask 077

if [ -z "${1:-}" ]; then
  echo "Error: Please provide a date (YYYY-MM-DD) or a GCS URI."
  echo "Usage: $0 2026-06-25"
  exit 1
fi

ARG=$1
LOCAL_FILE=$(mktemp "/tmp/restore-db.XXXXXX.sql.gz")
trap 'rm -f "${LOCAL_FILE}"' EXIT

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
else
  echo "Error: .env file not found. Run this from the project root."
  exit 1
fi

if [[ "$ARG" == gs://* ]]; then
  GCS_URI="$ARG"
else
  if [[ "${GCS_BUCKET:-}" != gs://* ]]; then
    echo "Error: GCS_BUCKET must be set in .env (e.g. GCS_BUCKET=gs://your-bucket-name)"
    exit 1
  fi
  GCS_BUCKET="${GCS_BUCKET%/}"

  echo "[$(date)] Searching for backup on date: ${ARG} in ${GCS_BUCKET}..."
  GCS_URI=$(gcloud storage ls "${GCS_BUCKET}/db-backup-${ARG}*" 2>/dev/null | sort | tail -n 1 || true)

  if [ -z "${GCS_URI}" ]; then
    echo "Error: No backup found for date ${ARG} in ${GCS_BUCKET}."
    exit 1
  fi

  echo "[$(date)] Found latest backup for that date: ${GCS_URI}"
fi

echo "[$(date)] 1. Downloading backup from GCS: ${GCS_URI}"
gcloud storage cp --quiet "${GCS_URI}" "${LOCAL_FILE}"

echo "[$(date)] 2. Warning: This will overwrite existing data."
read -p "Are you sure you want to restore this database? (y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "Restore cancelled."
  exit 1
fi

echo "[$(date)] 3. Restoring database into postgres container..."
gunzip -c "${LOCAL_FILE}" | docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"

echo "[$(date)] Restore completed!"
