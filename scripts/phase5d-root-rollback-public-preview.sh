#!/usr/bin/env bash
set -Eeuo pipefail
[[ ${EUID:-$(id -u)} -eq 0 ]] || { echo 'Run from an authorized root shell.' >&2; exit 2; }
[[ ${RESTORE_PRIVATE_BASIC_AUTH:-} == YES ]] || { echo 'This rollback restores private staging Nginx config with Basic Auth. Set RESTORE_PRIVATE_BASIC_AUTH=YES after explicit owner authorization.' >&2; exit 2; }
[[ -t 0 ]] || { echo 'Emergency private rollback requires an interactive terminal; automatic deployment rollback must never invoke this script.' >&2; exit 2; }
read -r -p 'Emergency only: type RESTORE PUBLIC TO PRIVATE BASIC AUTH to restore Basic Auth: ' emergency_approval
[[ "$emergency_approval" == 'RESTORE PUBLIC TO PRIVATE BASIC AUTH' ]] || { echo 'Emergency rollback confirmation did not match; no changes made.' >&2; exit 2; }
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/lib/phase5d-public-transaction.sh"
ROOT=/opt/ravancheck-staging
EMERGENCY_STATE="$ROOT/.phase5d-emergency-private-recovery"
BACKUP=${1:-}
PRECHECK_COMPOSE=''
DB_CID_BEFORE=''
DB_MOUNTS_HASH_BEFORE=''
RECOVERY_DB_CID=''
RECOVERY_DB_MOUNTS_HASH=''
[[ -n "$BACKUP" && -d "$BACKUP" ]] || { echo 'Usage: phase5d-root-rollback-public-preview.sh /opt/ravancheck-staging/.backups/phase5d-public-preview-TIMESTAMP' >&2; exit 2; }
phase5d_verify_snapshot "$BACKUP" || { echo 'Rollback snapshot is incomplete or failed checksum verification.' >&2; exit 3; }
if [[ ! -e "$BACKUP/snapshot-version" ]]; then
  read -r -p 'Legacy snapshot lacks timer enabled/masked history. Type KEEP CURRENT CERTBOT ENABLE MASK STATE to acknowledge: ' legacy_timer_ack
  [[ "$legacy_timer_ack" == 'KEEP CURRENT CERTBOT ENABLE MASK STATE' ]] || { echo 'Legacy timer limitation was not acknowledged; no changes made.' >&2; exit 3; }
  export PHASE5D_ACCEPT_LEGACY_TIMER_SNAPSHOT=YES
fi
phase5d_timer_restore_compatibility_check "$BACKUP" || { echo 'Timer state cannot be restored safely from this snapshot.' >&2; exit 3; }
LOCK_DIR="$ROOT/.phase5d-deploy.lock"
phase5d_acquire_lock "$LOCK_DIR" || { echo 'Another Phase 5D transaction is active or a stale lock requires manual inspection.' >&2; exit 3; }
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
emergency_cleanup() {
  local rc=$?
  trap - EXIT HUP INT TERM
  [[ -z "$PRECHECK_COMPOSE" ]] || rm -f -- "$PRECHECK_COMPOSE"
  phase5d_release_lock || { echo 'ERROR: emergency rollback lock cleanup failed.' >&2; rc=70; }
  exit "$rc"
}
trap emergency_cleanup EXIT
[[ ! -e /var/lib/ravancheck-phase5d/active-transaction ]] || { echo 'A public transaction recovery is pending; recover it before emergency private rollback.' >&2; exit 3; }
emergency_database_checkpoint() {
  local cid mounts project
  cid=$(docker compose --project-name ravancheck-staging --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml" ps -q db)
  [[ -n "$cid" ]] || return 1
  project=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$cid")
  [[ "$project" == ravancheck-staging ]] || { echo "Emergency rollback database project mismatch: $project" >&2; return 1; }
  DB_CID_BEFORE=$(docker inspect --format '{{.Id}}' "$cid" | tr '[:upper:]' '[:lower:]' | tr -d '\r\n')
  [[ "$DB_CID_BEFORE" =~ ^[0-9a-f]{64}$ ]] || return 1
  mounts=$(docker inspect --format '{{json .Mounts}}' "$DB_CID_BEFORE") || return 1
  DB_MOUNTS_HASH_BEFORE=$(printf '%s' "$mounts" | sha256sum | awk '{print $1}')
  printf '%s %s\n' "$DB_CID_BEFORE" "$DB_MOUNTS_HASH_BEFORE"
}
if [[ -e "$EMERGENCY_STATE" ]]; then
  previous=$(cat "$BACKUP/previous-release-target") || exit 3
  recovery=$(phase5d_read_recovery_state "$EMERGENCY_STATE") || { echo 'Emergency recovery journal is invalid; no changes made.' >&2; exit 3; }
  mapfile -t fields <<<"$recovery"
  [[ ${#fields[@]} -eq 7 && "${fields[2]}" == "$BACKUP" && "${fields[3]}" == "$previous" && "${fields[4]}" == private && "${fields[5]}" =~ ^[0-9a-f]{64}$ && "${fields[6]}" =~ ^[0-9a-f]{64}$ ]] || { echo 'Emergency journal refers to a different snapshot or lacks its database checkpoint.' >&2; exit 3; }
  RECOVERY_DB_CID=${fields[5]}
  RECOVERY_DB_MOUNTS_HASH=${fields[6]}
fi
previous=$(cat "$BACKUP/previous-release-target") || exit 3

# Validate the complete private Compose target and the actual private Nginx
# configuration in a disposable, network-isolated container before replacing
# any live files. The candidate container is never attached to production nets.
PRECHECK_COMPOSE="$ROOT/.phase5d-emergency-preflight-$$.yaml"
install -m 0600 -- "$BACKUP/compose.staging.yaml" "$PRECHECK_COMPOSE"
docker compose --project-name ravancheck-staging --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$PRECHECK_COMPOSE" config --quiet
nginx_cid=$(docker compose --project-name ravancheck-staging --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml" -f "$ROOT/compose.public-preview.yaml" ps -q nginx)
[[ -n "$nginx_cid" && -r "$ROOT/.secrets/staging.htpasswd" ]] || { echo 'Live Nginx or private htpasswd source is unavailable for isolated preflight.' >&2; exit 4; }
nginx_image=$(docker inspect --format '{{.Config.Image}}' "$nginx_cid")
private_dump=$(docker run --rm --network none --read-only --tmpfs /var/cache/nginx:rw,noexec,nosuid,size=16m --tmpfs /var/run:rw,noexec,nosuid,size=1m --tmpfs /var/log/nginx:rw,noexec,nosuid,size=4m -v "$BACKUP/staging.conf:/etc/nginx/conf.d/default.conf:ro" -v /etc/letsencrypt:/etc/letsencrypt:ro -v "$ROOT/.secrets/staging.htpasswd:/etc/nginx/auth/staging.htpasswd:ro" --entrypoint nginx "$nginx_image" -T 2>&1)
phase5d_verify_nginx_dump "$private_dump" "$BACKUP/staging.conf"
db_checkpoint=$(emergency_database_checkpoint) || { echo 'Could not capture the database ID and mount checkpoint.' >&2; exit 4; }
read -r current_db_id current_db_mounts_hash <<<"$db_checkpoint"
if [[ -n "$RECOVERY_DB_CID" && ( "$current_db_id" != "$RECOVERY_DB_CID" || "$current_db_mounts_hash" != "$RECOVERY_DB_MOUNTS_HASH" ) ]]; then echo 'Database ID or mounts changed after interrupted emergency rollback; refusing to continue.' >&2; exit 4; fi
DB_CID_BEFORE=$current_db_id
DB_MOUNTS_HASH_BEFORE=$current_db_mounts_hash
rm -f -- "$PRECHECK_COMPOSE"
PRECHECK_COMPOSE=''
phase5d_write_recovery_state "$EMERGENCY_STATE" activation-started "$BACKUP" "$previous" private "$DB_CID_BEFORE" "$DB_MOUNTS_HASH_BEFORE" || { echo 'Could not persist emergency recovery state.' >&2; exit 3; }

# Restore the loopback-only Compose and Nginx files first. No database or
# volume command is used by this rollback.
phase5d_atomic_install "$BACKUP/compose.staging.yaml" "$ROOT/compose.staging.yaml" 0644
phase5d_atomic_install "$BACKUP/staging.conf" "$ROOT/deploy/nginx/staging.conf" 0644
phase5d_restore_snapshot_files "$BACKUP" /etc/letsencrypt/renewal/ravancheck.ir.conf /usr/local/sbin/ravancheck-staging-nginx-reload
phase5d_restore_timer_state "$BACKUP"
cd "$ROOT"
docker compose --env-file .env.staging -f compose.staging.yaml config --quiet
old_cid=$(docker compose --env-file .env.staging -f compose.staging.yaml ps -q nginx)
docker compose --env-file .env.staging -f compose.staging.yaml up -d --force-recreate --no-build --no-deps nginx
nginx_cid=$(docker compose --env-file .env.staging -f compose.staging.yaml ps -q nginx)
[[ -n "$nginx_cid" ]] || { echo 'Emergency rollback Nginx container is missing.' >&2; exit 5; }
[[ "$nginx_cid" != "$old_cid" ]] || { echo 'Emergency rollback did not recreate only the Nginx container.' >&2; exit 5; }
db_after=$(emergency_database_checkpoint) || { echo 'Could not verify database after emergency rollback.' >&2; exit 5; }
[[ "$db_after" == "$DB_CID_BEFORE $DB_MOUNTS_HASH_BEFORE" ]] || { echo "Database ID or mount signature changed during emergency rollback: $db_after" >&2; exit 5; }
docker exec "$nginx_cid" nginx -t
phase5d_verify_nginx_config "$nginx_cid" "$ROOT/deploy/nginx/staging.conf" private
health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$nginx_cid")
[[ "$health" == healthy ]] || { echo "Emergency rollback Nginx is not healthy: $health" >&2; exit 5; }
ports=$(docker port "$nginx_cid")
[[ "$ports" == *'127.0.0.1:18080'* && "$ports" == *'127.0.0.1:18081'* && "$ports" == *'127.0.0.1:18443'* ]] || { echo "Emergency rollback ports are not loopback-only: $ports" >&2; exit 5; }
headers_file=$(mktemp)
status=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:18443:127.0.0.1 -D "$headers_file" -o /dev/null -w '%{http_code}' https://ravancheck.ir:18443/)
if [[ "$status" != 401 ]] || ! grep -qi '^WWW-Authenticate:' "$headers_file"; then
  rm -f "$headers_file"
  echo "Emergency rollback did not restore the expected private Basic Auth challenge: status=$status" >&2
  exit 5
fi
rm -f "$headers_file"
docker compose --env-file .env.staging -f compose.staging.yaml ps
ufw status verbose
phase5d_clear_recovery_state "$EMERGENCY_STATE" || { echo 'Emergency state restored but durable journal cleanup failed.' >&2; exit 70; }
echo 'EMERGENCY_PRIVATE_ROLLBACK_COMPLETED; existing firewall rules were preserved; database and volumes were not touched.'
