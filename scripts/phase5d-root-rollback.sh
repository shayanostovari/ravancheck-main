#!/usr/bin/env bash
set -euo pipefail
[[ "$EUID" -eq 0 ]] || { echo "Run from an authorized root shell." >&2; exit 2; }
ROOT=/opt/ravancheck-staging
STATE=/var/lib/ravancheck-phase5d
BACKUP_DIR="${1:-}"
[[ -n "$BACKUP_DIR" && -d "$BACKUP_DIR" ]] || { echo "Usage: $0 /opt/ravancheck-staging/.backups/phase5d-config-TIMESTAMP" >&2; exit 2; }
[[ -r "$BACKUP_DIR/compose.staging.yaml" && -r "$BACKUP_DIR/staging.conf" && -r "$BACKUP_DIR/.env.staging" ]] || { echo "The selected configuration backup is incomplete." >&2; exit 3; }

systemctl disable --now certbot.timer >/dev/null 2>&1 || true
rm -f /etc/letsencrypt/renewal-hooks/pre/50-ravancheck-staging-stop-nginx.sh \
  /etc/letsencrypt/renewal-hooks/post/50-ravancheck-staging-start-nginx.sh \
  /etc/letsencrypt/renewal-hooks/deploy/50-ravancheck-staging-reload-nginx.sh
cp -p "$BACKUP_DIR/compose.staging.yaml" "$ROOT/compose.staging.yaml"
cp -p "$BACKUP_DIR/staging.conf" "$ROOT/deploy/nginx/staging.conf"
cp -p "$BACKUP_DIR/.env.staging" "$ROOT/.env.staging"
cd "$ROOT"
docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-build --no-deps nginx backend frontend

# Only firewall rules recorded as added by Phase 5D are eligible for removal.
if [[ -s "$STATE/ufw-added-ports" ]]; then
  while IFS= read -r port; do
    [[ "$port" == 80 || "$port" == 443 ]] || continue
    ufw --force delete allow "$port/tcp"
  done < "$STATE/ufw-added-ports"
  rm -f "$STATE/ufw-added-ports"
fi

docker compose --env-file .env.staging -f compose.staging.yaml ps
echo 'Rollback restored only Compose/Nginx/non-secret env config and removed only Phase 5D firewall rules. DB and volumes were not touched.'
