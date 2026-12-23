#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

[[ ${EUID:-$(id -u)} -eq 0 ]] || { echo 'Run this script from an authorized root shell.' >&2; exit 2; }
[[ ${INDEPENDENT_HOST_IDENTITY_CONFIRMED:-} == YES ]] || { echo 'Owner must confirm independently verified pinned SSH host identity.' >&2; exit 2; }
[[ ${PUBLIC_PREVIEW_APPROVED:-} == YES ]] || { echo 'Owner approval for public informational preview is required.' >&2; exit 2; }
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/lib/phase5d-public-transaction.sh"

ROOT=/opt/ravancheck-staging
CANDIDATE="$ROOT/.phase5d-candidate"
STATE=/var/lib/ravancheck-phase5d
RECOVERY_STATE="$STATE/active-transaction"
RELEASES="$ROOT/.phase5d-public-releases"
CURRENT_LINK="$ROOT/.phase5d-public-current"
STAMP="$(date -u +%Y%m%dT%H%M%S%N)-$$"
BACKUP=''
LOCK_DIR="$ROOT/.phase5d-deploy.lock"
RENEWAL=/etc/letsencrypt/renewal/ravancheck.ir.conf
HOOK=/usr/local/sbin/ravancheck-staging-nginx-reload
PUBLIC_CONF="$CURRENT_LINK/staging-public-preview.conf"
OVERLAY="$CURRENT_LINK/compose.public-preview.yaml"
LEGACY_PUBLIC_CONF="$ROOT/deploy/nginx/staging-public-preview.conf"
LEGACY_OVERLAY="$ROOT/compose.public-preview.yaml"
COMPOSE_PROJECT=ravancheck-staging
COMPOSE=(docker compose --project-name "$COMPOSE_PROJECT" --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml")
PUBLIC_COMPOSE=(docker compose --project-name "$COMPOSE_PROJECT" --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml" -f "$OVERLAY")
PREVIOUS_TARGET=''
ACTIVATED=0
SNAPSHOT_READY=0
CANARY=''
DB_CID_BEFORE=''
DB_MOUNTS_BEFORE_HASH=''

db_container_id() {
  local ids count full project_label
  ids=$("${COMPOSE[@]}" ps -q db)
  count=$(printf '%s\n' "$ids" | awk 'NF { n++ } END { print n+0 }')
  [[ "$count" == 1 ]] || { echo "Expected exactly one running $COMPOSE_PROJECT db container; Compose returned $count IDs: $ids" >&2; return 1; }
  full=$(docker inspect --format '{{.Id}}' "$ids" | tr '[:upper:]' '[:lower:]' | tr -d '\r\n')
  [[ "$full" =~ ^[0-9a-f]{64}$ ]] || { echo "Docker returned a noncanonical database container ID: $full" >&2; return 1; }
  project_label=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$full")
  [[ "$project_label" == "$COMPOSE_PROJECT" ]] || { echo "Database Compose project mismatch: expected=$COMPOSE_PROJECT actual=$project_label id=$full" >&2; return 1; }
  printf '%s\n' "$full"
}

db_mount_signature() {
  local id=$1
  docker inspect --format '{{range .Mounts}}{{printf "%s\t%s\t%s\t%s\t%t\t%s\n" .Type .Name .Source .Destination .RW .Propagation}}{{end}}' "$id" | LC_ALL=C sort
}

phase5d_verify_database_checkpoint() {
  local expected_id=$1 expected_mounts_hash=$2 actual_id actual_mounts_hash actual_mounts
  [[ -n "$expected_id" && "$expected_id" != none && -n "$expected_mounts_hash" && "$expected_mounts_hash" != none ]] || { echo 'Recovery journal has no database preservation checkpoint.' >&2; return 1; }
  actual_id=$(db_container_id) || return 1
  actual_mounts=$(db_mount_signature "$actual_id") || return 1
  actual_mounts_hash=$(printf '%s\n' "$actual_mounts" | sha256sum | awk '{print $1}') || return 1
  [[ "$actual_id" == "$expected_id" && "$actual_mounts_hash" == "$expected_mounts_hash" ]] || {
    echo "Database preservation checkpoint mismatch expected_id=$expected_id actual_id=$actual_id expected_mounts_sha256=$expected_mounts_hash actual_mounts_sha256=$actual_mounts_hash" >&2
    return 1
  }
}

phase5d_verify_public_runtime() {
  local expected_conf=$1 cid status headers_file attempt health path expected www_auth security_ok rc
  cid=$("${PUBLIC_COMPOSE[@]}" ps -q nginx) || return 1
  [[ -n "$cid" ]] || return 1
  docker exec "$cid" nginx -t >/dev/null 2>&1 || return 1
  phase5d_verify_nginx_config "$cid" "$expected_conf" || return 1
  health=''
  for attempt in $(seq 1 20); do
    health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null) || return 1
    [[ "$health" == healthy ]] && break
    sleep 1
  done
  [[ "$health" == healthy ]] || return 1
  for path in / /about /contact /pricing /admin/login/; do
    expected=200
    headers_file=$(mktemp) || return 1
    status=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:443:127.0.0.1 -D "$headers_file" -o /dev/null -w '%{http_code}' "https://ravancheck.ir$path" 2>/dev/null) || { rm -f "$headers_file"; return 1; }
    www_auth=$(grep -i '^WWW-Authenticate:' "$headers_file" || true)
    if [[ "$status" != "$expected" || -n "$www_auth" ]] || ! phase5d_check_security_headers "$headers_file"; then rm -f "$headers_file"; echo "Rollback public route verification failed: path=$path status=$status" >&2; return 1; fi
    rm -f "$headers_file"
  done
  for path in /api/v1/dashboard/overview/ /api/v1/clinic/overview/ /media/private/phase5d-rollback-check; do
    expected=401
    [[ "$path" == /media/* ]] && expected=404
    headers_file=$(mktemp) || return 1
    status=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:443:127.0.0.1 -D "$headers_file" -o /dev/null -w '%{http_code}' "https://ravancheck.ir$path" 2>/dev/null) || { rm -f "$headers_file"; return 1; }
    www_auth=$(grep -i '^WWW-Authenticate:' "$headers_file" || true)
    if [[ "$status" != "$expected" || -n "$www_auth" ]] || ! phase5d_check_security_headers "$headers_file"; then rm -f "$headers_file"; echo "Rollback private-route verification failed: path=$path status=$status" >&2; return 1; fi
    rm -f "$headers_file"
  done
}

phase5d_restore_previous_public() {
  local snapshot_dir=$1 target candidate=${3:-unknown} old_cid new_cid
  phase5d_verify_snapshot "$snapshot_dir" || { echo 'Rollback snapshot verification failed.' >&2; return 1; }
  target=$(cat "$snapshot_dir/previous-release-target") || return 1
  case "$target" in "$RELEASES"/*) ;; *) echo 'Snapshot release target is outside the public release directory.' >&2; return 1 ;; esac
  phase5d_timer_restore_compatibility_check "$snapshot_dir" || return 1
  phase5d_write_recovery_state "$RECOVERY_STATE" rollback-started "$snapshot_dir" "$target" "$candidate" "$DB_CID_BEFORE" "$DB_MOUNTS_BEFORE_HASH" || return 1
  phase5d_restore_release_link "$target" "$CURRENT_LINK" || return 1
  phase5d_restore_snapshot_files "$snapshot_dir" "$RENEWAL" "$HOOK" || return 1
  phase5d_restore_timer_state "$snapshot_dir" || return 1
  phase5d_verify_database_checkpoint "$DB_CID_BEFORE" "$DB_MOUNTS_BEFORE_HASH" || return 1
  "${PUBLIC_COMPOSE[@]}" config --quiet || return 1
  old_cid=$("${PUBLIC_COMPOSE[@]}" ps -q nginx) || return 1
  "${PUBLIC_COMPOSE[@]}" up -d --force-recreate --no-build --no-deps nginx || return 1
  new_cid=$("${PUBLIC_COMPOSE[@]}" ps -q nginx) || return 1
  [[ -n "$new_cid" && "$new_cid" != "$old_cid" ]] || { echo 'Rollback did not recreate only the Nginx container.' >&2; return 1; }
  phase5d_verify_public_runtime "$target/staging-public-preview.conf" || return 1
  phase5d_verify_database_checkpoint "$DB_CID_BEFORE" "$DB_MOUNTS_BEFORE_HASH" || return 1
}

rollback_on_error() {
  local rc=$? rollback_ok=1
  trap - EXIT HUP INT TERM
  if [[ $rc -ne 0 && $SNAPSHOT_READY -eq 1 && $ACTIVATED -eq 1 ]]; then
    echo "Deployment failed (exit $rc); restoring verified previous public release." >&2
    [[ -z "$CANARY" ]] || rm -f "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
    if ! phase5d_restore_previous_public "$BACKUP" "$PREVIOUS_TARGET" "$CANDIDATE_RELEASE"; then
      echo 'PUBLIC_ROLLBACK_FAILED; no Basic Auth fallback was attempted. Manual recovery is required.' >&2
      rollback_ok=0
    else
      if phase5d_clear_recovery_state "$RECOVERY_STATE"; then
        echo 'PUBLIC_ROLLBACK_VERIFIED; prior release, mounted and effective Nginx config, public routes, private API denial, HTTPS, and security headers passed.' >&2
      else
        echo 'PUBLIC_ROLLBACK_VERIFICATION_INCOMPLETE; configuration checks passed but durable journal cleanup failed.' >&2
        rollback_ok=0
      fi
    fi
    echo "Rollback snapshot: $BACKUP" >&2
  fi
  phase5d_release_lock || { echo 'ERROR: deployment lock cleanup failed.' >&2; rollback_ok=0; }
  if [[ $rc -ne 0 && $rollback_ok -eq 0 ]]; then exit 70; fi
  exit "$rc"
}
trap rollback_on_error EXIT
phase5d_install_signal_traps

[[ -d "$ROOT" && -r "$ROOT/.env.staging" ]] || { echo 'Staging deployment or environment file is missing.' >&2; exit 3; }
phase5d_acquire_lock "$LOCK_DIR" || { echo 'Another Phase 5D deployment is active or a stale lock requires manual inspection.' >&2; exit 3; }
install -d -m 0700 "$RELEASES" "$ROOT/.backups" "$STATE"
[[ ! -e "$ROOT/.phase5d-emergency-private-recovery" ]] || { echo 'Emergency private rollback recovery is pending; refusing public publication.' >&2; exit 3; }
if [[ ${PHASE5D_RECOVERY_ONLY:-NO} == YES && ! -e "$RECOVERY_STATE" ]]; then
  echo 'Recovery-only mode was requested, but no public transaction journal exists.' >&2
  exit 3
fi

if [[ -e "$RECOVERY_STATE" ]]; then
  recovery_text=$(phase5d_read_recovery_state "$RECOVERY_STATE") || { echo 'Durable recovery journal is unreadable; refusing a new deployment.' >&2; exit 3; }
  mapfile -t recovery_fields <<<"$recovery_text"
  [[ ${#recovery_fields[@]} -eq 7 ]] || { echo 'Durable recovery journal has the wrong field count.' >&2; exit 3; }
  recovery_phase=${recovery_fields[1]}
  recovery_snapshot=${recovery_fields[2]}
  recovery_previous=${recovery_fields[3]}
  recovery_candidate=${recovery_fields[4]}
  DB_CID_BEFORE=${recovery_fields[5]}
  DB_MOUNTS_BEFORE_HASH=${recovery_fields[6]}
  case "$recovery_snapshot" in "$ROOT/.backups/phase5d-public-preview-"*) ;; *) echo 'Recovery snapshot path is outside the expected backup directory.' >&2; exit 3 ;; esac
  case "$recovery_previous" in "$RELEASES"/*) ;; *) echo 'Recovery previous release is outside the managed release directory.' >&2; exit 3 ;; esac
  case "$recovery_candidate" in "$RELEASES"/*|unknown) ;; *) echo 'Recovery candidate path is outside the managed release directory.' >&2; exit 3 ;; esac
  phase5d_verify_snapshot "$recovery_snapshot" || { echo 'Durable recovery snapshot is invalid; refusing a new deployment.' >&2; exit 3; }
  [[ $(cat "$recovery_snapshot/previous-release-target") == "$recovery_previous" ]] || { echo 'Recovery journal and snapshot previous release disagree.' >&2; exit 3; }
  echo "Recovering interrupted Phase 5D transaction phase=$recovery_phase snapshot=$recovery_snapshot"
  SNAPSHOT_READY=1
  ACTIVATED=1
  BACKUP=$recovery_snapshot
  PREVIOUS_TARGET=$recovery_previous
  CANDIDATE_RELEASE=$recovery_candidate
  if ! phase5d_restore_previous_public "$recovery_snapshot" "$recovery_previous" "$recovery_candidate"; then
    SNAPSHOT_READY=0
    ACTIVATED=0
    echo 'Interrupted transaction recovery failed; journal preserved for manual recovery.' >&2
    exit 70
  fi
  SNAPSHOT_READY=0
  ACTIVATED=0
  BACKUP=''
  PREVIOUS_TARGET=''
  CANDIDATE_RELEASE=''
  phase5d_clear_recovery_state "$RECOVERY_STATE" || { echo 'Recovery succeeded but journal cleanup failed; refusing another transaction.' >&2; exit 70; }
fi
if [[ ${PHASE5D_RECOVERY_ONLY:-NO} == YES ]]; then
  echo 'INTERRUPTED_TRANSACTION_RECOVERY_COMPLETED; no new release was activated.'
  exit 0
fi
[[ -s "$CANDIDATE/staging-public-preview.conf" && -s "$CANDIDATE/compose.public-preview.yaml" ]] || { echo 'Public Nginx config or Compose overlay is missing from candidate directory.' >&2; exit 3; }

if [[ -L "$CURRENT_LINK" ]]; then
  PREVIOUS_TARGET=$(readlink -f -- "$CURRENT_LINK") || { echo 'Cannot resolve current public release pointer.' >&2; exit 3; }
  case "$PREVIOUS_TARGET" in "$RELEASES"/*) ;; *) echo 'Current public release pointer is outside the managed release directory.' >&2; exit 3 ;; esac
  phase5d_verify_release "$PREVIOUS_TARGET" || { echo 'Current public release manifest is missing or invalid.' >&2; exit 3; }
elif [[ -e "$CURRENT_LINK" ]]; then
  echo 'Current public release path exists but is not a symlink; refusing non-atomic activation.' >&2
  exit 3
else
  [[ -s "$LEGACY_PUBLIC_CONF" && -s "$LEGACY_OVERLAY" ]] || { echo 'Neither a managed public release nor the legacy public files exist.' >&2; exit 3; }
  PREVIOUS_TARGET="$RELEASES/legacy-$STAMP"
  phase5d_create_release "$PREVIOUS_TARGET" "$LEGACY_PUBLIC_CONF" "$LEGACY_OVERLAY" || { echo 'Could not migrate the existing public files into a verified release.' >&2; exit 3; }
  phase5d_atomic_switch_link "$PREVIOUS_TARGET" "$CURRENT_LINK" || { echo 'Could not create the atomic public release pointer.' >&2; exit 3; }
fi

for conf in "$PUBLIC_CONF" "$CANDIDATE/staging-public-preview.conf"; do
  if grep -Eq '^[[:space:]]*auth_basic(_user_file)?[[:space:]]' "$conf"; then echo "Basic Auth directive found in public config candidate: $conf" >&2; exit 3; fi
done
for compose_file in "$OVERLAY" "$CANDIDATE/compose.public-preview.yaml"; do
  if grep -q 'staging\.htpasswd' "$compose_file"; then echo "htpasswd mount found in public Compose candidate: $compose_file" >&2; exit 3; fi
done
[[ -r /etc/letsencrypt/live/ravancheck.ir/fullchain.pem && -r /etc/letsencrypt/live/ravancheck.ir/privkey.pem && -f "$RENEWAL" ]] || { echo 'Existing certificate/key or renewal configuration is unavailable to root.' >&2; exit 3; }

BACKUP=$(mktemp -d "$ROOT/.backups/phase5d-public-preview-${STAMP}-XXXXXX")
TIMER_ACTIVE_STATE=$(systemctl show --property=ActiveState --value certbot.timer)
TIMER_UNIT_FILE_STATE=$(systemctl is-enabled certbot.timer 2>/dev/null || true)
phase5d_create_snapshot "$BACKUP" "$PREVIOUS_TARGET" "$RENEWAL" "$HOOK" "$TIMER_ACTIVE_STATE" "$TIMER_UNIT_FILE_STATE" "$ROOT/compose.staging.yaml" "$ROOT/deploy/nginx/staging.conf" || { echo 'Rollback snapshot creation failed.' >&2; exit 3; }
phase5d_verify_snapshot "$BACKUP" || { echo 'Rollback snapshot failed checksum verification.' >&2; exit 3; }
SNAPSHOT_READY=1
ln -sfn "$BACKUP" "$STATE/latest-public-preview-backup"

CANDIDATE_RELEASE="$RELEASES/candidate-$STAMP"
phase5d_create_release "$CANDIDATE_RELEASE" "$CANDIDATE/staging-public-preview.conf" "$CANDIDATE/compose.public-preview.yaml" || { echo 'Could not create candidate release.' >&2; exit 3; }
CANDIDATE_COMPOSE=(docker compose --project-name "$COMPOSE_PROJECT" --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml" -f "$CANDIDATE_RELEASE/compose.public-preview.yaml")

cd "$ROOT"
for svc in db backend frontend nginx; do
  cid=$("${COMPOSE[@]}" ps -q "$svc")
  [[ -n "$cid" ]] || { echo "Missing running service: $svc" >&2; exit 4; }
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid")
  [[ "$health" == healthy ]] || { echo "$svc is not healthy: $health" >&2; exit 4; }
done
DB_CID_BEFORE=$(db_container_id)
DB_MOUNTS_BEFORE=$(db_mount_signature "$DB_CID_BEFORE")
DB_MOUNTS_BEFORE_HASH=$(printf '%s\n' "$DB_MOUNTS_BEFORE" | sha256sum | awk '{print $1}')
printf 'DATABASE_BEFORE project=%s container_id=%s mounts_begin\n%s\nDATABASE_BEFORE mounts_end\n' "$COMPOSE_PROJECT" "$DB_CID_BEFORE" "$DB_MOUNTS_BEFORE"
LIVE_NGINX=$("${COMPOSE[@]}" ps -q nginx)
[[ -n "$LIVE_NGINX" ]] || { echo 'Live Nginx container is missing.' >&2; exit 4; }
NGINX_IMAGE=$(docker inspect --format '{{.Config.Image}}' "$LIVE_NGINX")
[[ -n "$NGINX_IMAGE" ]] || { echo 'Could not identify the existing Nginx image for isolated config validation.' >&2; exit 4; }
nginx_project=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$LIVE_NGINX")
nginx_service=$(docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}}' "$LIVE_NGINX")
[[ "$nginx_project" == "$COMPOSE_PROJECT" && "$nginx_service" == nginx ]] || { echo "Live Nginx Compose identity mismatch: project=$nginx_project service=$nginx_service" >&2; exit 4; }
LIVE_NGINX_MOUNTS=$(docker inspect --format '{{range .Mounts}}{{println .Destination}}{{end}}' "$LIVE_NGINX")
grep -q '^/etc/letsencrypt$' <<<"$LIVE_NGINX_MOUNTS" || { echo 'Live Nginx has no certificate mount.' >&2; exit 4; }
if grep -q '^/etc/nginx/auth/staging.htpasswd$' <<<"$LIVE_NGINX_MOUNTS"; then echo 'Live Nginx still has an htpasswd mount; refusing public update.' >&2; exit 4; fi
LIVE_NGINX_EFFECTIVE=$(docker exec "$LIVE_NGINX" nginx -T 2>&1) || { echo 'Could not inspect effective live Nginx config.' >&2; exit 4; }
if grep -Eq '^[[:space:]]*auth_basic(_user_file)?[[:space:]]' <<<"$LIVE_NGINX_EFFECTIVE"; then echo 'Effective live Nginx config contains Basic Auth; refusing update.' >&2; exit 4; fi
LIVE_NGINX_PORTS=$(docker port "$LIVE_NGINX")
grep -Eq -- '-> (0\.0\.0\.0|\[::\]):80$' <<<"$LIVE_NGINX_PORTS" || { echo 'Live Nginx public HTTP binding is missing.' >&2; exit 4; }
grep -Eq -- '-> (0\.0\.0\.0|\[::\]):443$' <<<"$LIVE_NGINX_PORTS" || { echo 'Live Nginx public HTTPS binding is missing.' >&2; exit 4; }
ufw status | grep -q '^Status: active' || { echo 'UFW is not active.' >&2; exit 4; }
ufw status numbered | grep -Eq '38222/tcp[[:space:]]+ALLOW IN' || { echo 'Existing SSH 38222 UFW allow rule not found; refusing.' >&2; exit 4; }
ufw status numbered | grep -Eq '80/tcp.*ALLOW IN' || { echo 'Existing public HTTP 80 UFW rule is missing; refusing to alter firewall state.' >&2; exit 4; }
ufw status numbered | grep -Eq '443/tcp.*ALLOW IN' || { echo 'Existing public HTTPS 443 UFW rule is missing; refusing to alter firewall state.' >&2; exit 4; }
if iptables -S DOCKER-USER 2>/dev/null | grep -q '^-A'; then echo 'DOCKER-USER has existing policy; refusing to change or override it.' >&2; exit 4; fi
docker ps --format '{{.Names}} {{.Ports}}' | awk '$0 ~ /0\.0\.0\.0:|\[::\]:/ { if ($0 !~ /ravancheck-staging-nginx/) { print; bad=1 } } END { exit bad }' || { echo 'An unrelated Docker service is publicly published; refusing.' >&2; exit 4; }

phase5d_validate_candidate() {
  local release_dir=$1 nginx_dump
  CANDIDATE_COMPOSE=(docker compose --project-name "$COMPOSE_PROJECT" --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml" -f "$release_dir/compose.public-preview.yaml")
  "${CANDIDATE_COMPOSE[@]}" config --quiet || return 1
  nginx_dump=$(docker run --rm --network none --read-only --tmpfs /var/cache/nginx:rw,noexec,nosuid,size=16m --tmpfs /var/run:rw,noexec,nosuid,size=1m --tmpfs /var/log/nginx:rw,noexec,nosuid,size=4m -v "$release_dir/staging-public-preview.conf:/etc/nginx/conf.d/default.conf:ro" -v /etc/letsencrypt:/etc/letsencrypt:ro --entrypoint nginx "$NGINX_IMAGE" -T 2>&1) || { echo 'Candidate nginx -T validation failed.' >&2; return 1; }
  if grep -Eq '^[[:space:]]*auth_basic(_user_file)?[[:space:]]' <<<"$nginx_dump"; then echo 'Candidate effective Nginx config contains Basic Auth.' >&2; return 1; fi
  phase5d_verify_nginx_dump "$nginx_dump" "$release_dir/staging-public-preview.conf" || return 1
  for directive in 'add_header X-Robots-Tag' 'add_header Referrer-Policy' 'add_header X-Content-Type-Options' 'add_header X-Frame-Options' 'add_header Strict-Transport-Security'; do
    grep -Fq "$directive" <<<"$nginx_dump" || { echo "Candidate effective Nginx config is missing $directive." >&2; return 1; }
  done
}

phase5d_activate_live_release() {
  local release_dir=$1 cid old_cid health attempt
  ACTIVATED=1
  "${PUBLIC_COMPOSE[@]}" config --quiet || return 1
  old_cid=$("${PUBLIC_COMPOSE[@]}" ps -q nginx) || return 1
  "${PUBLIC_COMPOSE[@]}" up -d --force-recreate --no-build --no-deps nginx || return 1
  cid=$("${PUBLIC_COMPOSE[@]}" ps -q nginx) || return 1
  [[ -n "$cid" ]] || return 1
  [[ "$cid" != "$old_cid" ]] || { echo 'Nginx container ID did not change after forced recreation.' >&2; return 1; }
  docker exec "$cid" nginx -t || return 1
  phase5d_verify_nginx_config "$cid" "$release_dir/staging-public-preview.conf" || return 1
  health=''
  for attempt in $(seq 1 20); do
    health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null) || return 1
    [[ "$health" == healthy ]] && break
    sleep 1
  done
  [[ "$health" == healthy ]]
}

phase5d_journal_activation() {
  phase5d_write_recovery_state "$RECOVERY_STATE" activation-started "$BACKUP" "$PREVIOUS_TARGET" "$1" "$DB_CID_BEFORE" "$DB_MOUNTS_BEFORE_HASH"
}
phase5d_activate_release "$CANDIDATE_RELEASE" "$CURRENT_LINK" "$PREVIOUS_TARGET" phase5d_validate_candidate phase5d_activate_live_release phase5d_journal_activation || { echo 'Candidate release activation failed; rollback is running.' >&2; exit 5; }
phase5d_write_recovery_state "$RECOVERY_STATE" candidate-active "$BACKUP" "$PREVIOUS_TARGET" "$CANDIDATE_RELEASE" "$DB_CID_BEFORE" "$DB_MOUNTS_BEFORE_HASH"
for svc in db backend frontend nginx; do
  cid=$("${PUBLIC_COMPOSE[@]}" ps -q "$svc")
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid")
  [[ "$health" == healthy ]] || { echo "$svc failed health check after activation: $health" >&2; exit 5; }
done
DB_CID_AFTER=$(db_container_id)
DB_MOUNTS_AFTER=$(db_mount_signature "$DB_CID_AFTER")
if ! phase5d_database_guard "$DB_CID_BEFORE" "$DB_CID_AFTER" "$DB_MOUNTS_BEFORE" "$DB_MOUNTS_AFTER"; then
  echo 'Database identity or mount guard failed; rollback required.' >&2
  printf 'DATABASE_BEFORE project=%s container_id=%s mounts_begin\n%s\nDATABASE_BEFORE mounts_end\n' "$COMPOSE_PROJECT" "$DB_CID_BEFORE" "$DB_MOUNTS_BEFORE" >&2
  printf 'DATABASE_AFTER project=%s container_id=%s mounts_begin\n%s\nDATABASE_AFTER mounts_end\n' "$COMPOSE_PROJECT" "$DB_CID_AFTER" "$DB_MOUNTS_AFTER" >&2
  exit 5
fi
echo "PASS database identity and canonical mount guard project=$COMPOSE_PROJECT container_id=$DB_CID_AFTER"

probe() {
  expected=$1; url=$2; host=${3:-ravancheck.ir}
  headers_file=$(mktemp)
  printf 'PROBE_START utc=%s expected=%s url=%s\n' "$(date -u +%FT%TZ)" "$expected" "$url"
  set +e
  result=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve "$host:443:127.0.0.1" -D "$headers_file" -o /dev/null -w 'http=%{http_code} connect=%{time_connect}s ttfb=%{time_starttransfer}s total=%{time_total}s' "$url" 2>&1)
  rc=$?
  set -e
  www_auth=$(grep -i '^WWW-Authenticate:' "$headers_file" | tr -d '\r' | tr '\n' ',' || true)
  if [[ "$url" == https://* ]]; then
    security_ok=1
    phase5d_check_security_headers "$headers_file" || security_ok=0
  else
    security_ok=1
    grep -Eqi '^X-Robots-Tag:.*noindex' "$headers_file" || security_ok=0
  fi
  rm -f "$headers_file"
  result="$result www_auth=${www_auth:-none} security_headers=$security_ok"
  printf 'PROBE_RESULT utc=%s exit=%s %s\n' "$(date -u +%FT%TZ)" "$rc" "$result"
  [[ $rc -eq 0 && "$result" == "http=$expected "* && -z "$www_auth" && $security_ok -eq 1 ]] || { echo "HTTP probe failed: $url expected=$expected; Basic Auth and missing security headers are forbidden" >&2; return 1; }
}
probe_assessments_canonical() {
  local headers_file status rc location www_auth headers_ok=1
  headers_file=$(mktemp)
  printf 'PROBE_START utc=%s expected=307-and-canonical-200 url=https://ravancheck.ir/assessments/\n' "$(date -u +%FT%TZ)"
  set +e
  status=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:443:127.0.0.1 -D "$headers_file" -o /dev/null -w '%{http_code}' https://ravancheck.ir/assessments/ 2>&1)
  rc=$?
  set -e
  location=$(sed -n 's/^[Ll]ocation:[[:space:]]*//p' "$headers_file" | tail -n 1 | tr -d '\r')
  www_auth=$(grep -i '^WWW-Authenticate:' "$headers_file" | tr -d '\r' || true)
  phase5d_check_security_headers "$headers_file" || headers_ok=0
  rm -f "$headers_file"
  printf 'PROBE_RESULT utc=%s exit=%s status=%s location=%s\n' "$(date -u +%FT%TZ)" "$rc" "$status" "$location"
  case "$location" in /assessments|https://ravancheck.ir/assessments) ;; *) echo "Unexpected assessment canonical Location: $location" >&2; return 1 ;; esac
  [[ $rc -eq 0 && "$status" == 307 && -z "$www_auth" && $headers_ok -eq 1 ]] || { echo "Assessment canonical redirect failed: status=$status location=$location" >&2; return 1; }
  probe 200 https://ravancheck.ir/assessments
}
for path in / /about /contact /pricing /robots.txt /favicon.png; do probe 200 "https://ravancheck.ir$path"; done
probe_assessments_canonical
probe 404 https://ravancheck.ir/sitemap.xml
for path in /api/v1/public/content/ /api/v1/public/about/ /api/v1/public/contact/; do probe 200 "https://ravancheck.ir$path"; done
probe 200 https://www.ravancheck.ir/ www.ravancheck.ir
for path in /admin/login/ /login /register /api/v1/health/ /api/v1/auth/session/ /static/admin/css/base.css; do
  probe 200 "https://ravancheck.ir$path"
done
for path in /dashboard/ /clinic/; do probe 302 "https://ravancheck.ir$path"; done
probe 404 https://ravancheck.ir/assessment/synthetic-unknown-token
probe 302 https://ravancheck.ir/admin/
for path in /api/v1/dashboard/overview/ /api/v1/clinic/overview/; do
  probe 401 "https://ravancheck.ir$path"
done
for path in /api/v1/public/sitemap/ /api/v1/public/blog/ /api/v1/public/articles/ /api/v1/public/legal/privacy/ /api/v1/public/legal/terms/ /privacy /terms /blog/; do
  probe 404 "https://ravancheck.ir$path"
done
probe 404 https://ravancheck.ir/media/private/phase5d-public-access-check
probe 404 https://ravancheck.ir/media/public/phase5d-public-access-check
redirect=$(curl --noproxy '*' --silent --show-error --max-time 10 -o /dev/null -w '%{http_code} %{redirect_url}' --resolve ravancheck.ir:80:127.0.0.1 http://ravancheck.ir/)
[[ "$redirect" == '308 https://ravancheck.ir/' ]] || { echo "HTTP redirect failed: $redirect" >&2; exit 5; }
echo "PASS HTTP redirect $redirect"

install -d -m 0755 "$ROOT/.letsencrypt-webroot" "$ROOT/.letsencrypt-webroot/.well-known" "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge"
chmod 0755 "$ROOT/.letsencrypt-webroot" "$ROOT/.letsencrypt-webroot/.well-known" "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge"
CANARY="phase5d-$STAMP"
printf '%s\n' "$CANARY" >"$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
chmod 0644 "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
stat -c 'acme_canary_mode=%a owner=%U:%G path=%n' "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
acme_container=$(docker exec --user 101 "$nginx_cid" cat "/var/www/certbot/.well-known/acme-challenge/$CANARY")
[[ "$acme_container" == "$CANARY" ]] || { echo 'Nginx worker UID 101 cannot read the ACME canary through its read-only mount.' >&2; exit 5; }
echo 'PASS Nginx worker UID 101 can read the mounted ACME canary.'
acme=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:80:127.0.0.1 "http://ravancheck.ir/.well-known/acme-challenge/$CANARY")
rm -f "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
CANARY=''
[[ "$acme" == "phase5d-$STAMP" ]] || { echo 'ACME webroot challenge is not readable through HTTP.' >&2; exit 5; }

cat >"$HOOK" <<'HOOK'
#!/usr/bin/env bash
set -euo pipefail
cd /opt/ravancheck-staging
docker compose --project-name ravancheck-staging --env-file .env.staging -f compose.staging.yaml -f compose.public-preview.yaml exec -T nginx nginx -s reload
HOOK
chmod 0750 "$HOOK"
chown root:root "$HOOK"
certbot reconfigure --cert-name ravancheck.ir --authenticator webroot --webroot-path "$ROOT/.letsencrypt-webroot" --deploy-hook "$HOOK"
grep -q '^authenticator = webroot$' "$RENEWAL" || { echo 'Certbot did not save webroot authenticator.' >&2; exit 6; }
grep -Fq "webroot_path = $ROOT/.letsencrypt-webroot" "$RENEWAL" || { echo 'Certbot renewal webroot path is not saved.' >&2; exit 6; }
systemctl enable --now certbot.timer
certbot renew --cert-name ravancheck.ir --dry-run --run-deploy-hooks
systemctl is-active --quiet certbot.timer || { echo 'certbot.timer is not active.' >&2; exit 6; }
echo '--- Final firewall ---'
ufw status verbose
echo '--- Final service state ---'
"${PUBLIC_COMPOSE[@]}" ps
phase5d_clear_recovery_state "$RECOVERY_STATE" || { echo 'Deployment checks passed but durable recovery journal could not be cleared.' >&2; exit 70; }
echo "PUBLIC_PREVIEW_DEPLOYMENT_PASSED backup=$BACKUP"
