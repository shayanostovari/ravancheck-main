#!/usr/bin/env bash
set -euo pipefail

ROOT="${RAVANCHECK_STAGING_ROOT:-/opt/ravancheck-staging}"
cd "$ROOT"
COMPOSE=(docker compose --env-file .env.staging -f compose.staging.yaml)

for path in compose.staging.yaml deploy/nginx/staging.conf .env.staging; do
  [[ -r "$path" ]] || { echo "Missing required non-secret config: $path" >&2; exit 2; }
done
for service in db backend frontend nginx; do
  cid="$("${COMPOSE[@]}" ps -q "$service")"
  [[ -n "$cid" ]] || { echo "Missing current service: $service" >&2; exit 3; }
  state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid")"
  [[ "$state" == healthy ]] || { echo "Service is not healthy: $service ($state)" >&2; exit 3; }
done

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
config_backup="$ROOT/.backups/phase5d-config-$stamp"
install -d -m 0700 "$config_backup"
cp -p compose.staging.yaml deploy/nginx/staging.conf .env.staging "$config_backup/"
(cd "$config_backup" && sha256sum compose.staging.yaml staging.conf .env.staging > SHA256SUMS)
chmod 0600 "$config_backup"/*

# The existing helper prunes old DB backups; extend only this run's retention
# window so the Phase 5D checkpoint cannot delete any previous backup.
STAGING_BACKUP_RETENTION_DAYS=99999 bash scripts/backup-staging.sh

printf 'Config backup: %s\n' "$config_backup"
printf 'Database backup: newest encrypted .backups/ravancheck-staging-db-*.tar.gz.age\n'
printf 'Backup contains no secret files, media, users export, or patient data.\n'
