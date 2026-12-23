#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-$ROOT/.secrets}"
install -d -m 0700 "$TARGET"
chmod 0700 "$TARGET"
umask 077
if [[ -e "$TARGET/db_password" || -e "$TARGET/django_secret_key" || -e "$TARGET/database_url" ]]; then
  echo "Secrets already exist; refusing to replace them." >&2
  exit 2
fi
db_password="$(openssl rand -hex 32)"
django_secret="$(openssl rand -base64 64 | tr -d '\n')"
printf '%s' "$db_password" > "$TARGET/db_password"
printf '%s' "$django_secret" > "$TARGET/django_secret_key"
printf 'postgresql://ravancheck:%s@db:5432/ravancheck_staging' "$db_password" > "$TARGET/database_url"
# Compose mounts file-backed secrets into containers as bind-mounted files.
# Keep the host directory owner-only, while allowing each non-root container
# UID to read only the files mounted into that service.
chmod 0644 "$TARGET/db_password" "$TARGET/django_secret_key" "$TARGET/database_url"
unset db_password django_secret
echo "Created protected staging secret files in $TARGET. Values were not printed."
