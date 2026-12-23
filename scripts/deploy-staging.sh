#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
test -r .env.staging || { echo "Missing .env.staging" >&2; exit 2; }
test -r .secrets/database_url -a -r .secrets/db_password -a -r .secrets/django_secret_key || {
  echo "Missing protected secret files; run generate-staging-secrets.sh first." >&2; exit 2;
}
docker image inspect ravancheck/backend:phase5 >/dev/null
docker image inspect ravancheck/frontend:phase5 >/dev/null
docker compose --env-file .env.staging -f compose.staging.yaml config --quiet
EXISTING_DB="$(docker compose --env-file .env.staging -f compose.staging.yaml ps --all -q db)"
EXISTING_VOLUME="$(docker volume ls -q --filter name=ravancheck-staging_pgdata)"
if [[ -n "$EXISTING_VOLUME" && -z "$EXISTING_DB" ]]; then
  echo "A PostgreSQL volume exists without its Compose container. Refusing to deploy until it is inspected and backed up." >&2
  exit 3
fi
if [[ -n "$EXISTING_DB" ]]; then
  DB_STATUS="$(docker inspect --format '{{.State.Status}}' "$EXISTING_DB")"
  if [[ "$DB_STATUS" != "running" ]]; then
    echo "Existing database is not running. Start it and complete an encrypted backup before updating." >&2
    exit 3
  fi
  scripts/backup-staging.sh
fi
docker compose --env-file .env.staging -f compose.staging.yaml pull db nginx
docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-build db
docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-build backend
docker compose --env-file .env.staging -f compose.staging.yaml run --rm --no-deps backend python manage.py migrate --noinput
docker compose --env-file .env.staging -f compose.staging.yaml run --rm --no-deps backend python manage.py collectstatic --noinput
docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-build frontend nginx
wait_healthy() {
  local service="$1" container status
  for _ in $(seq 1 60); do
    container="$(docker compose --env-file .env.staging -f compose.staging.yaml ps -q "$service")"
    if [[ -n "$container" ]]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container")"
      [[ "$status" == "healthy" ]] && return 0
      [[ "$status" == "unhealthy" ]] && break
    fi
    sleep 2
  done
  echo "Service did not become healthy: $service" >&2
  return 1
}
for service in db backend frontend nginx; do wait_healthy "$service"; done
docker compose --env-file .env.staging -f compose.staging.yaml exec -T nginx wget -q -O /dev/null http://127.0.0.1:8080/nginx-health
docker compose --env-file .env.staging -f compose.staging.yaml exec -T nginx wget -q -O /dev/null http://127.0.0.1:8080/api/v1/health/
docker compose --env-file .env.staging -f compose.staging.yaml exec -T nginx wget -q -O /dev/null http://127.0.0.1:8080/
docker compose --env-file .env.staging -f compose.staging.yaml ps
