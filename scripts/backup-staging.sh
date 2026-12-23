#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$ROOT/.local/bin:$PATH"
command -v age >/dev/null || { echo "age is required on the staging host." >&2; exit 2; }
RECIPIENT_FILE="${STAGING_BACKUP_RECIPIENT_FILE:-$ROOT/.secrets/age-backup-recipient}"
[[ -r "$RECIPIENT_FILE" ]] || { echo "A protected age recipient file is required." >&2; exit 2; }
RECIPIENT="$(tr -d '\r\n' < "$RECIPIENT_FILE")"
[[ "$RECIPIENT" == age1* ]] || { echo "Invalid age recipient." >&2; exit 2; }

RETENTION_DAYS="${STAGING_BACKUP_RETENTION_DAYS:-14}"
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || { echo "Retention must be a nonnegative integer." >&2; exit 2; }
BACKUP_DIR="${STAGING_BACKUP_DIR:-$ROOT/.backups}"
install -d -m 0700 "$BACKUP_DIR"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/ravancheck-backup.XXXXXXXX")"
chmod 0700 "$WORK"
cleanup() { rm -rf -- "$WORK"; }
trap cleanup EXIT INT TERM
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
ARCHIVE="$BACKUP_DIR/ravancheck-staging-db-$STAMP.tar.gz.age"

docker compose --env-file .env.staging -f compose.staging.yaml exec -T db \
  pg_dump -U ravancheck -d ravancheck_staging --format=custom > "$WORK/database.dump"
tar -C "$WORK" -czf "$WORK/database.tar.gz" database.dump
age -r "$RECIPIENT" -o "$ARCHIVE" "$WORK/database.tar.gz"
chmod 0600 "$ARCHIVE"
find "$BACKUP_DIR" -type f -name 'ravancheck-staging-db-*.tar.gz.age' -mtime "+$RETENTION_DAYS" -delete
printf 'Encrypted database backup written: %s\n' "$ARCHIVE"
printf 'Contents: PostgreSQL custom-format database dump only; no media, secrets, environment files, or deployment package.\n'
