#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ ${EUID:-$(id -u)} -eq 0 ]] || { echo 'Run from an authorized root shell.' >&2; exit 2; }
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/lib/phase5d-public-transaction.sh"
ROOT=/opt/ravancheck-staging
PROJECT=ravancheck-phase5d-private-check
TEST_COMPOSE="$ROOT/.phase5d-candidate/compose.public-preview-private-test.yaml"
CURRENT_LINK="$ROOT/.phase5d-public-current"
COMPOSE=(docker compose --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml")
PUBLIC_COMPOSE=(docker compose --project-name ravancheck-staging --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$ROOT/compose.staging.yaml" -f "$CURRENT_LINK/compose.public-preview.yaml")
TEST=(docker compose -p "$PROJECT" -f "$TEST_COMPOSE")
LOCK_DIR="$ROOT/.phase5d-deploy.lock"
RECOVERY_STATE="$ROOT/.phase5d-private-check-recovery"
CANARY=''
ASSET_HTML=''
FAILURES=()
LOCK_ACQUIRED=0
TEST_CID=''

collect_diagnostics() {
  local rc=$? cleanup_rc=0 recovery_canary=''
  trap - EXIT HUP INT TERM
  if [[ $rc -ne 0 ]]; then
    echo "PRIVATE_PREVIEW_CHECK_FAILED exit=$rc utc=$(date -u +%FT%TZ)" >&2
    echo '--- Candidate Nginx logs ---' >&2
    "${TEST[@]}" logs --no-color --tail 120 nginx-private-candidate >&2 || true
    echo '--- Existing frontend/backend recent logs ---' >&2
    "${COMPOSE[@]}" logs --no-color --tail 100 frontend backend >&2 || true
    echo '--- Container resource snapshot ---' >&2
    docker stats --no-stream >&2 || true
  fi
  if [[ -z "$CANARY" && -s "$RECOVERY_STATE" ]]; then
    recovery_text=$(phase5d_read_recovery_state "$RECOVERY_STATE" 2>/dev/null || true)
    mapfile -t recovery_fields <<<"$recovery_text"
    if [[ ${#recovery_fields[@]} -eq 7 && "${recovery_fields[2]}" == none && "${recovery_fields[3]}" == none && "${recovery_fields[4]}" =~ ^private-check-[0-9]+$ && "${recovery_fields[5]}" == none && "${recovery_fields[6]}" == none ]]; then
      recovery_canary=${recovery_fields[4]}
    else
      echo 'ERROR: invalid private-check recovery marker preserved for manual inspection.' >&2
      cleanup_rc=1
    fi
  else
    recovery_canary=$CANARY
  fi
  if [[ -n "$recovery_canary" ]]; then rm -f "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$recovery_canary" || cleanup_rc=1; fi
  if [[ -n "$ASSET_HTML" ]]; then rm -f "$ASSET_HTML"; fi
  if [[ $cleanup_rc -eq 0 && ( -s "$RECOVERY_STATE" || -n "$TEST_CID" ) ]]; then
    "${TEST[@]}" down --remove-orphans || { echo 'ERROR: isolated candidate cleanup failed; recovery state retained.' >&2; cleanup_rc=1; }
  fi
  if [[ $cleanup_rc -eq 0 ]]; then phase5d_clear_recovery_state "$RECOVERY_STATE" || cleanup_rc=1; fi
  if [[ $LOCK_ACQUIRED -eq 1 ]]; then phase5d_release_lock || cleanup_rc=1; fi
  if [[ $rc -eq 0 && $cleanup_rc -ne 0 ]]; then rc=70; fi
  exit "$rc"
}
trap collect_diagnostics EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

[[ -r "$ROOT/.env.staging" && -r "$TEST_COMPOSE" ]] || { echo 'Required staging or private test files are missing.' >&2; exit 3; }
phase5d_acquire_lock "$LOCK_DIR" || { echo 'Another Phase 5D transaction is active or a stale lock needs inspection.' >&2; exit 3; }
LOCK_ACQUIRED=1
[[ ! -e /var/lib/ravancheck-phase5d/active-transaction && ! -e "$ROOT/.phase5d-emergency-private-recovery" ]] || { echo 'A deployment or emergency recovery journal is pending; refusing isolated checks.' >&2; exit 3; }
if [[ -e "$RECOVERY_STATE" ]]; then
  recovery_text=$(phase5d_read_recovery_state "$RECOVERY_STATE") || { echo 'Private preview recovery marker is invalid; refusing another test.' >&2; exit 3; }
  mapfile -t recovery_fields <<<"$recovery_text"
  [[ ${#recovery_fields[@]} -eq 7 && "${recovery_fields[2]}" == none && "${recovery_fields[3]}" == none && "${recovery_fields[4]}" =~ ^private-check-[0-9]+$ && "${recovery_fields[5]}" == none && "${recovery_fields[6]}" == none ]] || { echo 'Private preview recovery marker is malformed.' >&2; exit 3; }
  previous_canary=${recovery_fields[4]}
  "${TEST[@]}" down --remove-orphans || { echo 'Could not clean an interrupted isolated candidate; marker retained.' >&2; exit 70; }
  rm -f "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$previous_canary"
  phase5d_clear_recovery_state "$RECOVERY_STATE"
fi
[[ -L "$CURRENT_LINK" && -s "$CURRENT_LINK/staging-public-preview.conf" && -s "$CURRENT_LINK/compose.public-preview.yaml" ]] || { echo 'Active public release pointer or files are missing.' >&2; exit 3; }
if grep -Eq '^[[:space:]]*auth_basic(_user_file)?[[:space:]]' "$CURRENT_LINK/staging-public-preview.conf"; then echo 'Public Nginx config contains Basic Auth; refusing public preview check.' >&2; exit 3; fi
if "${PUBLIC_COMPOSE[@]}" config | grep -q 'staging\.htpasswd'; then echo 'Public Compose config still mounts htpasswd; refusing public preview check.' >&2; exit 3; fi
if grep -q 'staging\.htpasswd' "$TEST_COMPOSE"; then echo 'Isolated public candidate still mounts htpasswd; refusing public preview check.' >&2; exit 3; fi
LIVE_NGINX=$("${PUBLIC_COMPOSE[@]}" ps -q nginx)
[[ -n "$LIVE_NGINX" ]] || { echo 'Active public Nginx is missing.' >&2; exit 3; }
LIVE_EFFECTIVE=$(docker exec "$LIVE_NGINX" nginx -T 2>&1) || { echo 'Could not inspect active Nginx config.' >&2; exit 3; }
if grep -Eq '^[[:space:]]*auth_basic(_user_file)?[[:space:]]' <<<"$LIVE_EFFECTIVE"; then echo 'Effective Nginx config enables Basic Auth.' >&2; exit 3; fi
LIVE_MOUNTS=$(docker inspect --format '{{range .Mounts}}{{println .Destination}}{{end}}' "$LIVE_NGINX")
if grep -q '^/etc/nginx/auth/staging.htpasswd$' <<<"$LIVE_MOUNTS"; then echo 'Active Nginx has an htpasswd mount.' >&2; exit 3; fi

echo '--- Rollback health, firewall and published ports ---'
for svc in db backend frontend nginx; do
  cid=$("${PUBLIC_COMPOSE[@]}" ps -q "$svc")
  [[ -n "$cid" ]] || { echo "Missing post-rollback service: $svc" >&2; exit 4; }
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid")
  [[ "$health" == healthy ]] || { echo "$svc is not healthy after rollback: $health" >&2; exit 4; }
  echo "PASS service=$svc health=$health container=$cid"
done
ufw status verbose
ufw status numbered | grep -Eq '38222/tcp[[:space:]]+ALLOW IN' || { echo 'SSH 38222 rule is missing.' >&2; exit 4; }
ufw status numbered | grep -Eq '80/tcp.*ALLOW IN' || { echo 'Public HTTP 80 UFW rule is missing.' >&2; exit 4; }
ufw status numbered | grep -Eq '443/tcp.*ALLOW IN' || { echo 'Public HTTPS 443 UFW rule is missing.' >&2; exit 4; }
LIVE_NGINX=$("${PUBLIC_COMPOSE[@]}" ps -q nginx)
LIVE_PORTS=$(docker port "$LIVE_NGINX")
printf '%s\n' "$LIVE_PORTS"
docker inspect --format 'working_nginx_networks={{range $name,$value := .NetworkSettings.Networks}}{{$name}} {{end}}' "$LIVE_NGINX"
printf '%s\n' "$LIVE_PORTS" | grep -Eq -- '-> (0\.0\.0\.0|\[::\]):80$' || { echo 'Public HTTP port 80 is not bound by the existing Nginx service.' >&2; exit 4; }
printf '%s\n' "$LIVE_PORTS" | grep -Eq -- '-> (0\.0\.0\.0|\[::\]):443$' || { echo 'Public HTTPS port 443 is not bound by the existing Nginx service.' >&2; exit 4; }
DB_CID_BEFORE=$("${PUBLIC_COMPOSE[@]}" ps -q db)
DB_MOUNTS_BEFORE=$(docker inspect --format '{{json .Mounts}}' "$DB_CID_BEFORE")

echo '--- Start isolated Nginx candidate on loopback only ---'
"${TEST[@]}" config --quiet
CANARY="private-check-$(date -u +%s)"
phase5d_write_recovery_state "$RECOVERY_STATE" prepared none none "$CANARY"
"${TEST[@]}" up -d
TEST_CID=$("${TEST[@]}" ps -q nginx-private-candidate)
[[ -n "$TEST_CID" ]] || { echo 'Isolated Nginx candidate did not start.' >&2; exit 5; }
echo '--- Candidate port mapping and Nginx process state ---'
docker inspect --format 'HostConfig.PortBindings={{json .HostConfig.PortBindings}} NetworkSettings.Ports={{json .NetworkSettings.Ports}}' "$TEST_CID"
TEST_NETWORKS=$(docker inspect --format '{{range $name,$value := .NetworkSettings.Networks}}{{$name}} {{end}}' "$TEST_CID")
printf 'candidate_networks=%s\n' "$TEST_NETWORKS"
[[ "$TEST_NETWORKS" == *ravancheck-staging_private* && "$TEST_NETWORKS" == *ravancheck-staging_edge* ]] || { echo 'Candidate is not attached to both existing private and edge networks.' >&2; exit 5; }
HTTPS_MAP=$(docker port "$TEST_CID" 8443/tcp 2>/dev/null || true)
HTTP_MAP=$(docker port "$TEST_CID" 8080/tcp 2>/dev/null || true)
printf 'candidate_https_mapping=%s\ncandidate_http_mapping=%s\n' "$HTTPS_MAP" "$HTTP_MAP"
[[ "$HTTPS_MAP" == *'127.0.0.1:18444'* && "$HTTP_MAP" == *'127.0.0.1:18082'* ]] || { echo 'Candidate Docker host port mapping is absent or not loopback-only.' >&2; exit 5; }
ss -lntH | grep -E '(:18082|:18444)([[:space:]]|$)' || true
docker exec "$TEST_CID" nginx -t
TEST_EFFECTIVE=$(docker exec "$TEST_CID" nginx -T 2>&1) || { echo 'Candidate effective Nginx config could not be inspected.' >&2; exit 5; }
if grep -Eq '^[[:space:]]*auth_basic(_user_file)?[[:space:]]' <<<"$TEST_EFFECTIVE"; then echo 'Candidate effective Nginx config contains Basic Auth.' >&2; exit 5; fi
phase5d_verify_nginx_config "$TEST_CID" "$ROOT/.phase5d-candidate/staging-public-preview.conf" || { echo 'Isolated candidate mount or effective Nginx checksum mismatch.' >&2; exit 5; }

probe() {
  expected=$1
  url=$2
  host=$3
  port=$4
  headers_file=$(mktemp)
  printf 'PROBE_START utc=%s expected=%s url=%s\n' "$(date -u +%FT%TZ)" "$expected" "$url"
  set +e
  result=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve "$host:$port:127.0.0.1" -D "$headers_file" -o /dev/null -w 'http=%{http_code} connect=%{time_connect}s ttfb=%{time_starttransfer}s total=%{time_total}s' "$url" 2>&1)
  rc=$?
  set -e
  www_auth=$(grep -i '^WWW-Authenticate:' "$headers_file" | tr -d '\r' | tr '\n' ',' || true)
  if [[ "$url" == https://* ]]; then security_ok=1; phase5d_check_security_headers "$headers_file" || security_ok=0; else security_ok=1; grep -Eqi '^X-Robots-Tag:.*noindex' "$headers_file" || security_ok=0; fi
  rm -f "$headers_file"
  result="$result www_auth=${www_auth:-none} security_headers=$security_ok"
  printf 'PROBE_RESULT utc=%s exit=%s %s\n' "$(date -u +%FT%TZ)" "$rc" "$result"
  if [[ $rc -eq 0 && "$result" == "http=$expected "* && -z "$www_auth" && $security_ok -eq 1 ]]; then
    echo "PASS expected=$expected url=$url"
  else
    FAILURES+=("expected=$expected url=$url curl_exit=$rc result=$result")
    echo "FAIL expected=$expected url=$url curl_exit=$rc result=$result" >&2
  fi
  return 0
}

probe_method() {
  method=$1
  expected=$2
  url=$3
  host=$4
  port=$5
  security_ok=1
  headers_file=$(mktemp)
  printf 'PROBE_START utc=%s method=%s expected=%s url=%s\n' "$(date -u +%FT%TZ)" "$method" "$expected" "$url"
  set +e
  result=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --request "$method" --resolve "$host:$port:127.0.0.1" -D "$headers_file" -o /dev/null -w 'http=%{http_code} connect=%{time_connect}s ttfb=%{time_starttransfer}s total=%{time_total}s' "$url" 2>&1)
  rc=$?
  set -e
  www_auth=$(grep -i '^WWW-Authenticate:' "$headers_file" | tr -d '\r' | tr '\n' ',' || true)
  phase5d_check_security_headers "$headers_file" || security_ok=0
  rm -f "$headers_file"
  result="$result www_auth=${www_auth:-none} security_headers=${security_ok:-1}"
  printf 'PROBE_RESULT utc=%s method=%s exit=%s %s\n' "$(date -u +%FT%TZ)" "$method" "$rc" "$result"
  if [[ $rc -eq 0 && "$result" == "http=$expected "* && -z "$www_auth" && ${security_ok:-1} -eq 1 ]]; then
    echo "PASS method=$method expected=$expected url=$url"
  else
    FAILURES+=("method=$method expected=$expected url=$url curl_exit=$rc result=$result")
    echo "FAIL method=$method expected=$expected url=$url curl_exit=$rc result=$result" >&2
  fi
  return 0
}

probe_assessments_canonical() {
  headers_file=$(mktemp)
  printf 'PROBE_START utc=%s expected=307-and-canonical-200 url=https://ravancheck.ir:18444/assessments/\n' "$(date -u +%FT%TZ)"
  set +e
  status=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:18444:127.0.0.1 -D "$headers_file" -o /dev/null -w '%{http_code}' https://ravancheck.ir:18444/assessments/ 2>&1)
  rc=$?
  set -e
  location=$(sed -n 's/^[Ll]ocation:[[:space:]]*//p' "$headers_file" | tail -n 1 | tr -d '\r')
  www_auth=$(grep -i '^WWW-Authenticate:' "$headers_file" | tr -d '\r' || true)
  phase5d_check_security_headers "$headers_file" || security_ok=0
  rm -f "$headers_file"
  printf 'PROBE_RESULT utc=%s exit=%s status=%s location=%s\n' "$(date -u +%FT%TZ)" "$rc" "$status" "$location"
  case "$location" in
    /assessments|https://ravancheck.ir/assessments|https://ravancheck.ir:18444/assessments) canonical_location_ok=1 ;;
    *) canonical_location_ok=0 ;;
  esac
  if [[ $rc -eq 0 && "$status" == 307 && $canonical_location_ok -eq 1 && -z "$www_auth" && ${security_ok:-1} -eq 1 ]]; then
    echo "PASS slash canonical redirect location=$location"
  else
    FAILURES+=("expected=307-to-canonical-assessments url=https://ravancheck.ir:18444/assessments/ curl_exit=$rc status=$status location=$location")
    echo "FAIL assessments slash redirect curl_exit=$rc status=$status location=$location" >&2
  fi
  probe 200 https://ravancheck.ir:18444/assessments ravancheck.ir 18444
}

echo '--- Bounded Nginx/TLS readiness: up to 20 attempts, 250 ms interval, request max 1 s ---'
READY=0
for attempt in $(seq 1 20); do
  printf 'READINESS_START utc=%s attempt=%s/20 url=https://ravancheck.ir:18444/robots.txt\n' "$(date -u +%FT%TZ)" "$attempt"
  set +e
  readiness=$(curl --noproxy '*' --silent --show-error --connect-timeout 1 --max-time 1 --resolve ravancheck.ir:18444:127.0.0.1 -o /dev/null -w 'http=%{http_code} connect=%{time_connect}s ttfb=%{time_starttransfer}s total=%{time_total}s' https://ravancheck.ir:18444/robots.txt 2>&1)
  readiness_rc=$?
  set -e
  printf 'READINESS_RESULT utc=%s exit=%s %s\n' "$(date -u +%FT%TZ)" "$readiness_rc" "$readiness"
  if [[ $readiness_rc -eq 0 && "$readiness" == 'http=200 '* ]]; then READY=1; break; fi
  sleep 0.25
done
[[ $READY -eq 1 ]] || { echo 'Candidate did not become ready within the bounded ~25 s window.' >&2; exit 5; }

# Diagnose the previously timing-out route first. Keep its original 10 s cap.
probe 200 https://ravancheck.ir:18444/about ravancheck.ir 18444
probe_assessments_canonical
for path in / /contact /pricing /robots.txt /favicon.png; do
  probe 200 "https://ravancheck.ir:18444$path" ravancheck.ir 18444
done
probe 404 https://ravancheck.ir:18444/sitemap.xml ravancheck.ir 18444
ASSET_HTML=$(mktemp)
printf 'PROBE_START utc=%s expected=200 url=https://ravancheck.ir:18444/ (frontend asset discovery)\n' "$(date -u +%FT%TZ)"
set +e
homepage=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:18444:127.0.0.1 -o "$ASSET_HTML" -w 'http=%{http_code} connect=%{time_connect}s ttfb=%{time_starttransfer}s total=%{time_total}s' https://ravancheck.ir:18444/ 2>&1)
homepage_rc=$?
set -e
printf 'PROBE_RESULT utc=%s %s\n' "$(date -u +%FT%TZ)" "$homepage"
if [[ $homepage_rc -eq 0 && "$homepage" == 'http=200 '* ]]; then
  mapfile -t ASSET_PATHS < <(python3 -c 'import re,sys; s=open(sys.argv[1],encoding="utf-8").read(); print("\n".join(sorted({u.split("?")[0] for u in re.findall(r"(?:src|href)=[\"\x27]([^\"\x27]+)",s,re.I) if u.startswith("/assets/") and u.endswith((".js",".css"))})))' "$ASSET_HTML")
  if [[ ${#ASSET_PATHS[@]} -gt 0 ]]; then
    for asset in "${ASSET_PATHS[@]}"; do probe 200 "https://ravancheck.ir:18444$asset" ravancheck.ir 18444; done
  else
    FAILURES+=("expected=at-least-one-frontend-js-css-asset url=https://ravancheck.ir:18444/")
    echo 'FAIL no local frontend JS/CSS asset paths found in homepage HTML.' >&2
  fi
else
  FAILURES+=("expected=200-for-asset-discovery-homepage url=https://ravancheck.ir:18444/ curl_exit=$homepage_rc result=$homepage")
  echo "FAIL asset discovery homepage curl_exit=$homepage_rc result=$homepage" >&2
fi
rm -f "$ASSET_HTML"
ASSET_HTML=''
probe 200 https://www.ravancheck.ir:18444/ www.ravancheck.ir 18444
for path in \
  /api/v1/public/content/ \
  /api/v1/public/about/ \
  /api/v1/public/contact/ \
  ; do
  probe 200 "https://ravancheck.ir:18444$path" ravancheck.ir 18444
done
for path in /login /register; do
  probe 200 "https://ravancheck.ir:18444$path" ravancheck.ir 18444
done
for path in /dashboard/ /clinic/; do
  probe 302 "https://ravancheck.ir:18444$path" ravancheck.ir 18444
done
probe 404 https://ravancheck.ir:18444/assessment/synthetic-unknown-token ravancheck.ir 18444
for path in /admin/login/ /static/admin/css/base.css /api/v1/health/ /api/v1/auth/session/; do
  probe 200 "https://ravancheck.ir:18444$path" ravancheck.ir 18444
done
for path in /api/v1/dashboard/overview/ /api/v1/clinic/overview/; do
  probe 401 "https://ravancheck.ir:18444$path" ravancheck.ir 18444
done
for path in /api/v1/public/blog/ /api/v1/public/articles/ /api/v1/public/legal/privacy/ /api/v1/public/legal/terms/ /api/v1/public/sitemap/ /privacy /terms /blog/ /blog/staging-not-published; do
  probe 404 "https://ravancheck.ir:18444$path" ravancheck.ir 18444
done
probe 404 https://ravancheck.ir:18444/media/private/phase5d-public-access-check ravancheck.ir 18444
probe 404 https://ravancheck.ir:18444/media/public/phase5d-public-access-check ravancheck.ir 18444
probe 404 https://ravancheck.ir:18444/assessments/staging-not-published ravancheck.ir 18444
probe_method POST 403 https://ravancheck.ir:18444/ ravancheck.ir 18444
probe_method POST 403 https://ravancheck.ir:18444/api/v1/public/about/ ravancheck.ir 18444

printf 'PROBE_START utc=%s expected=308 url=http://ravancheck.ir:18082/\n' "$(date -u +%FT%TZ)"
set +e
redirect=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 --resolve ravancheck.ir:18082:127.0.0.1 -o /dev/null -w '%{http_code} %{redirect_url} %{time_total}s' http://ravancheck.ir:18082/ 2>&1)
redirect_rc=$?
set -e
echo "PROBE_RESULT utc=$(date -u +%FT%TZ) exit=$redirect_rc $redirect"
if [[ $redirect_rc -eq 0 && "$redirect" == '308 https://ravancheck.ir/ 0.'* ]]; then
  echo 'PASS HTTP redirect to HTTPS'
else
  FAILURES+=("expected=308-https-redirect url=http://ravancheck.ir:18082/ curl_exit=$redirect_rc result=$redirect")
  echo "FAIL HTTP redirect curl_exit=$redirect_rc result=$redirect" >&2
fi

install -d -m 0755 "$ROOT/.letsencrypt-webroot" "$ROOT/.letsencrypt-webroot/.well-known" "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge"
chmod 0755 "$ROOT/.letsencrypt-webroot" "$ROOT/.letsencrypt-webroot/.well-known" "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge"
printf '%s\n' "$CANARY" >"$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
chmod 0644 "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
stat -c 'acme_canary_mode=%a owner=%U:%G path=%n' "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
CONTAINER_CANARY=$(docker exec --user 101 "$TEST_CID" cat "/var/www/certbot/.well-known/acme-challenge/$CANARY")
[[ "$CONTAINER_CANARY" == "$CANARY" ]] || { echo 'Nginx worker UID 101 cannot read the ACME canary through its read-only mount.' >&2; exit 5; }
echo 'PASS Nginx worker UID 101 can read the mounted ACME canary.'
phase5d_write_recovery_state "$RECOVERY_STATE" candidate-active none none "$CANARY"
probe 200 "http://ravancheck.ir:18082/.well-known/acme-challenge/$CANARY" ravancheck.ir 18082
rm -f "$ROOT/.letsencrypt-webroot/.well-known/acme-challenge/$CANARY"
CANARY=''

DB_CID_AFTER=$("${PUBLIC_COMPOSE[@]}" ps -q db)
DB_MOUNTS_AFTER=$(docker inspect --format '{{json .Mounts}}' "$DB_CID_AFTER")
[[ "$DB_CID_BEFORE" == "$DB_CID_AFTER" && "$DB_MOUNTS_BEFORE" == "$DB_MOUNTS_AFTER" ]] || { echo 'Database identity or volume mounts changed during isolated checks.' >&2; exit 6; }
if [[ ${#FAILURES[@]} -gt 0 ]]; then
  echo '--- All route failures collected in this run ---' >&2
  printf 'FAILURE %s\n' "${FAILURES[@]}" >&2
  exit 1
fi
echo 'PUBLIC_PREVIEW_SECURITY_AND_ROUTE_CHECKS_PASSED; no public listeners or firewall rules were changed.'
