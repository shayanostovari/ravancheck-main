#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

ROOT=${PHASE5D_ROOT:-/opt/ravancheck-staging}
BUNDLE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
RUN_ID=${PHASE5D_RUN_ID:-$(basename -- "$BUNDLE")}
PROJECT="ravancheck-v-${RUN_ID#phase5d-check-}"
PROJECT=$(printf '%s' "$PROJECT" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')
WORK="$BUNDLE/work"
COMPOSE="$WORK/compose.yaml"
WEBROOT="$WORK/webroot"
CONF="$BUNDLE/staging-public-preview.conf"
LOCAL_OVERLAY="$BUNDLE/compose.public-preview.yaml"
START_ATTEMPTED=0
BASELINE_READY=0
KEEP_DIAGNOSTICS=0
HTTP_PORT=''
HTTPS_PORT=''
NGINX_CID=''
DB_CID=''
FAIL=0

service_id() {
  local service=$1 ids count
  ids=$(docker ps -q --filter 'label=com.docker.compose.project=ravancheck-staging' --filter "label=com.docker.compose.service=$service") || return 1
  count=$(printf '%s\n' "$ids" | awk 'NF {n++} END {print n+0}')
  [[ "$count" == 1 ]] || { echo "Expected one live $service container; got=$count ids=$ids" >&2; return 1; }
  printf '%s\n' "$ids"
}

auth_basic_active() {
  awk '
    /^[[:space:]]*auth_basic[[:space:]]+/ {
      line=$0
      sub(/^[[:space:]]*auth_basic[[:space:]]+/, "", line)
      if (line !~ /^off[[:space:]]*;/) print
    }
  ' "$1"
}

capture_live_https() {
  local output_file=$1 path expected headers status rc auth missing selected invalid=0
  : >"$output_file"
  while IFS='|' read -r path expected; do
    headers=$(mktemp "$WORK/live-headers.XXXXXX") || return 1
    set +e
    status=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 \
      -D "$headers" -o /dev/null -w '%{http_code}' "https://ravancheck.ir$path" 2>/dev/null)
    rc=$?
    set -e
    auth=$(grep -i '^WWW-Authenticate:' "$headers" 2>/dev/null | tr -d '\r' | tr '\n' ',' || true)
    missing=''
    for h in Strict-Transport-Security X-Robots-Tag Referrer-Policy X-Content-Type-Options X-Frame-Options; do
      grep -qi "^${h}:" "$headers" 2>/dev/null || missing="${missing}${h},"
    done
    selected=$(grep -iE '^(Strict-Transport-Security|X-Robots-Tag|Referrer-Policy|X-Content-Type-Options|X-Frame-Options|Location):' "$headers" 2>/dev/null | tr -d '\r' | sort | tr '\n' ';' || true)
    printf 'path=%s|expected=%s|curl_exit=%s|status=%s|www_auth=%s|missing_headers=%s|headers=%s\n' \
      "$path" "$expected" "$rc" "$status" "${auth:-none}" "${missing:-none}" "${selected:-none}" >>"$output_file"
    if [[ $rc -ne 0 || "$status" != "$expected" || -n "$auth" || -n "$missing" ]]; then invalid=1; fi
    rm -f -- "$headers"
  done <<'ROUTES'
/|200
/about|200
/contact|200
/pricing|200
/admin/login/|200
/api/v1/dashboard/overview/|401
/api/v1/clinic/overview/|403
/media/private/phase5d-validation-check|404
ROUTES
  return "$invalid"
}

capture_live_state() {
  local output_file=$1 service cid health db_mounts
  : >"$output_file"
  for service in db backend frontend nginx; do
    cid=$(service_id "$service") || return 1
    health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid") || return 1
    printf 'SERVICE=%s|ID=%s|HEALTH=%s\n' "$service" "$cid" "$health" >>"$output_file"
    [[ "$health" == healthy ]] || return 1
  done
  DB_CID=$(service_id db) || return 1
  db_mounts=$(docker inspect "$DB_CID" --format '{{json .Mounts}}' | python3 -c 'import json,sys; a=json.load(sys.stdin); a=sorted(a,key=lambda x:(x.get("Destination",""),x.get("Name",""),x.get("Source",""))); print(json.dumps(a,sort_keys=True,separators=(",",":")))') || return 1
  printf 'DB_MOUNTS=%s\n' "$db_mounts" >>"$output_file"
  {
    docker volume ls -q | grep '^ravancheck-staging_' | sort | while IFS= read -r volume; do
      [[ -n "$volume" ]] || continue
      docker volume inspect "$volume" --format 'VOLUME={{.Name}}|MOUNTPOINT={{.Mountpoint}}'
    done
  } >>"$output_file"
  NGINX_CID=$(service_id nginx) || return 1
  printf 'NGINX_PORTS=%s\n' "$(docker port "$NGINX_CID" | tr '\n' ';')" >>"$output_file"
  {
    echo 'UFW_BEGIN'
    ufw status numbered
    echo 'UFW_END'
  } >>"$output_file"
}

probe_https() {
  local expected=$1 path=$2 headers status rc auth missing
  headers=$(mktemp "$WORK/candidate-headers.XXXXXX") || return 1
  printf 'PROBE_START utc=%s expected=%s path=%s\n' "$(date -u +%FT%TZ)" "$expected" "$path"
  set +e
  status=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 \
    --resolve "ravancheck.ir:$HTTPS_PORT:127.0.0.1" -D "$headers" -o /dev/null -w '%{http_code}' \
    "https://ravancheck.ir:$HTTPS_PORT$path" 2>&1)
  rc=$?
  set -e
  auth=$(grep -i '^WWW-Authenticate:' "$headers" | tr -d '\r' | tr '\n' ',' || true)
  missing=''
  for h in Strict-Transport-Security X-Robots-Tag Referrer-Policy X-Content-Type-Options X-Frame-Options; do
    grep -qi "^${h}:" "$headers" || missing="${missing}${h},"
  done
  printf 'PROBE_RESULT utc=%s exit=%s expected=%s status=%s www_auth=%s missing_headers=%s path=%s\n' \
    "$(date -u +%FT%TZ)" "$rc" "$expected" "$status" "${auth:-none}" "${missing:-none}" "$path"
  if [[ $rc -ne 0 || "$status" != "$expected" || -n "$auth" || -n "$missing" ]]; then
    echo "FAIL HTTPS expected=$expected actual=$status path=$path" >&2
    FAIL=1
  fi
  rm -f -- "$headers"
}

diagnostics() {
  echo "--- diagnostics project=$PROJECT ---" >&2
  docker compose -p "$PROJECT" -f "$COMPOSE" ps -a >&2 || true
  docker compose -p "$PROJECT" -f "$COMPOSE" logs --no-color --tail 160 >&2 || true
  docker ps -a --filter "label=com.docker.compose.project=$PROJECT" >&2 || true
}

cleanup() {
  local rc=$? cleanup_failed=0
  trap - EXIT HUP INT TERM
  if [[ $START_ATTEMPTED -eq 1 ]]; then
    if [[ $rc -ne 0 || $FAIL -ne 0 ]]; then diagnostics; KEEP_DIAGNOSTICS=1; fi
    if ! docker compose -p "$PROJECT" -f "$COMPOSE" down --remove-orphans; then
      echo 'ISOLATED_COMPOSE_CLEANUP_FAILED' >&2
      diagnostics
      KEEP_DIAGNOSTICS=1
      cleanup_failed=1
    elif docker ps -aq --filter "label=com.docker.compose.project=$PROJECT" | grep -q .; then
      echo 'ISOLATED_PROJECT_CONTAINERS_REMAIN' >&2
      diagnostics
      KEEP_DIAGNOSTICS=1
      cleanup_failed=1
    else
      echo 'ISOLATED_PROJECT_REMOVED_ONLY'
    fi
  fi

  # این snapshot بعد از down اجرا می‌شود؛ در نتیجه cleanup هم در مقایسه لحاظ است.
  if [[ $BASELINE_READY -eq 1 ]]; then
    if ! capture_live_state "$WORK/live-state-after.txt"; then
      echo 'LIVE_SERVICE_HEALTH_OR_STATE_CHECK_FAILED_AFTER_CLEANUP' >&2
      KEEP_DIAGNOSTICS=1
      cleanup_failed=1
    fi
    if ! capture_live_https "$WORK/live-https-after.txt"; then
      echo 'LIVE_HTTPS_RESPONSES_INVALID_AFTER_CLEANUP' >&2
      KEEP_DIAGNOSTICS=1
      cleanup_failed=1
    fi
    if ! cmp -s "$WORK/live-state-before.txt" "$WORK/live-state-after.txt"; then
      echo 'LIVE_STATE_CHANGED_AFTER_CLEANUP' >&2
      diff -u "$WORK/live-state-before.txt" "$WORK/live-state-after.txt" >&2 || true
      KEEP_DIAGNOSTICS=1
      cleanup_failed=1
    else
      echo 'LIVE_SERVICES_DB_MOUNTS_VOLUMES_FIREWALL_AND_PORTS_UNCHANGED'
    fi
    if ! cmp -s "$WORK/live-https-before.txt" "$WORK/live-https-after.txt"; then
      echo 'LIVE_HTTPS_CHANGED_AFTER_CLEANUP' >&2
      diff -u "$WORK/live-https-before.txt" "$WORK/live-https-after.txt" >&2 || true
      KEEP_DIAGNOSTICS=1
      cleanup_failed=1
    else
      echo 'LIVE_HTTPS_RESPONSES_VALID_AND_UNCHANGED'
    fi
  fi

  if [[ $cleanup_failed -ne 0 ]]; then rc=70; fi
  if [[ $rc -ne 0 || $FAIL -ne 0 ]]; then KEEP_DIAGNOSTICS=1; fi
  if [[ $KEEP_DIAGNOSTICS -eq 1 ]]; then
    echo "VALIDATION_DIAGNOSTICS_PRESERVED=$BUNDLE" >&2
  else
    rm -rf -- "$BUNDLE"
    echo 'UNIQUE_VALIDATION_DIRECTORY_CLEANED'
  fi
  [[ $FAIL -eq 0 && $cleanup_failed -eq 0 ]] || rc=1
  exit "$rc"
}

if [[ ${PHASE5D_VALIDATION_LIBRARY_ONLY:-NO} == YES ]]; then
  return 0 2>/dev/null || exit 0
fi
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

[[ $(id -u) -eq 0 ]] || { echo 'Run from an authorized root shell.' >&2; exit 2; }
[[ -d "$ROOT" && -r "$ROOT/.env.staging" ]] || { echo 'Staging root or env file is unavailable.' >&2; exit 3; }
[[ ! -e /var/lib/ravancheck-phase5d/active-transaction ]] || { echo 'Public transaction recovery is pending.' >&2; exit 3; }
[[ ! -e "$ROOT/.phase5d-emergency-private-recovery" ]] || { echo 'Emergency private recovery is pending.' >&2; exit 3; }
[[ ! -e "$ROOT/.phase5d-private-check-recovery" ]] || { echo 'Prior private check recovery is pending.' >&2; exit 3; }
[[ -s "$CONF" && -s "$LOCAL_OVERLAY" ]] || { echo 'Uploaded validation config is missing.' >&2; exit 3; }

mkdir -m 0700 -- "$WORK" "$WEBROOT" "$WEBROOT/.well-known" "$WEBROOT/.well-known/acme-challenge"
chmod 0755 "$WEBROOT" "$WEBROOT/.well-known" "$WEBROOT/.well-known/acme-challenge"

NGINX_CID=$(service_id nginx)
DB_CID=$(service_id db)
NGINX_IMAGE=$(docker inspect --format '{{.Config.Image}}' "$NGINX_CID")
LIVE_IMAGE_ID=$(docker inspect --format '{{.Image}}' "$NGINX_CID")
LIVE_CONF_SOURCE=$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/etc/nginx/conf.d/default.conf"}}{{.Source}}{{end}}{{end}}' "$NGINX_CID")
[[ -n "$LIVE_CONF_SOURCE" && -f "$LIVE_CONF_SOURCE" ]] || { echo 'Live Nginx config mount source missing.' >&2; exit 4; }

echo "LIVE_NGINX_CONFIG_SOURCE=$(readlink -f -- "$LIVE_CONF_SOURCE")"
echo "LIVE_NGINX_CONFIG_SHA256=$(sha256sum "$LIVE_CONF_SOURCE" | awk '{print $1}')"
echo "LOCAL_CANDIDATE_CONFIG_SHA256=$(sha256sum "$CONF" | awk '{print $1}')"
if cmp -s -- "$LIVE_CONF_SOURCE" "$CONF"; then echo 'LIVE_AND_LOCAL_NGINX_CONFIG=MATCH'; else echo 'LIVE_AND_LOCAL_NGINX_CONFIG=MISMATCH (report only)'; fi

if [[ -L "$ROOT/.phase5d-public-current/compose.public-preview.yaml" ]]; then
  LIVE_OVERLAY=$(readlink -f -- "$ROOT/.phase5d-public-current/compose.public-preview.yaml")
elif [[ -s "$ROOT/compose.public-preview.yaml" ]]; then
  LIVE_OVERLAY=$(readlink -f -- "$ROOT/compose.public-preview.yaml")
else
  LIVE_OVERLAY=''
fi
if [[ -n "$LIVE_OVERLAY" && -r "$LIVE_OVERLAY" ]]; then
  echo "LIVE_PUBLIC_OVERLAY_PATH=$LIVE_OVERLAY"
  echo "LIVE_PUBLIC_OVERLAY_SHA256=$(sha256sum "$LIVE_OVERLAY" | awk '{print $1}')"
  echo "LOCAL_PUBLIC_OVERLAY_SHA256=$(sha256sum "$LOCAL_OVERLAY" | awk '{print $1}')"
  if cmp -s -- "$LIVE_OVERLAY" "$LOCAL_OVERLAY"; then echo 'LIVE_AND_LOCAL_PUBLIC_OVERLAY=MATCH'; else echo 'LIVE_AND_LOCAL_PUBLIC_OVERLAY=MISMATCH (report only)'; fi
else
  echo 'LIVE_PUBLIC_OVERLAY_SOURCE=NOT_FOUND; actual mounts and effective config will be checked.'
fi

LIVE_MOUNTS=$(docker inspect --format '{{range .Mounts}}{{println .Source "=>" .Destination}}{{end}}' "$NGINX_CID")
printf '%s\n' "$LIVE_MOUNTS"
LIVE_DUMP="$WORK/live-nginx-T.txt"
docker exec "$NGINX_CID" nginx -T >"$LIVE_DUMP" 2>&1
LIVE_ACTIVE_AUTH=$(auth_basic_active "$LIVE_DUMP")
if [[ -n "$LIVE_ACTIVE_AUTH" ]]; then
  echo 'LIVE_ACTIVE_BASIC_AUTH_FOUND:' >&2
  printf '%s\n' "$LIVE_ACTIVE_AUTH" >&2
  exit 5
fi
echo "LIVE_AUTH_BASIC_OFF_COUNT=$(grep -Ec '^[[:space:]]*auth_basic[[:space:]]+off[[:space:]]*;' "$LIVE_DUMP" || true)"
if grep -qiE 'staging\.htpasswd|/etc/nginx/auth' <<<"$LIVE_MOUNTS"; then
  echo 'LIVE_HTPASSWD_STATUS=LEGACY_UNUSED_MOUNT (no active auth_basic directive)'
else
  echo 'LIVE_HTPASSWD_STATUS=ABSENT'
fi

LIVE_SERVICES=(db backend frontend nginx)
capture_live_state "$WORK/live-state-before.txt"
if ! capture_live_https "$WORK/live-https-before.txt"; then
  cat "$WORK/live-https-before.txt"
  echo 'LIVE_HTTPS_BASELINE_INVALID; refusing candidate test.' >&2
  exit 5
fi
cat "$WORK/live-https-before.txt"
BASELINE_READY=1

mapfile -t NETWORKS < <(docker inspect "$NGINX_CID" --format '{{range $name,$value := .NetworkSettings.Networks}}{{println $name}}{{end}}' | sed '/^[[:space:]]*$/d')
[[ ${#NETWORKS[@]} -ge 1 ]] || { echo 'No network attachment found on live Nginx.' >&2; exit 6; }
STATIC_SOURCE=$(docker inspect "$NGINX_CID" --format '{{range .Mounts}}{{if eq .Destination "/srv/static"}}{{.Source}}{{end}}{{end}}')
[[ -d "$STATIC_SOURCE" ]] || { echo 'Live Nginx static mount source is unavailable.' >&2; exit 6; }

for attempt in $(seq 1 80); do
  candidate=$((20000 + RANDOM % 30000))
  candidate_https=$((candidate + 1))
  if python3 - "$candidate" "$candidate_https" <<'PY'
import socket,sys
held=[]
try:
    for port in map(int,sys.argv[1:]):
        s=socket.socket(); s.bind(("127.0.0.1",port)); held.append(s)
except OSError:
    raise SystemExit(1)
finally:
    for s in held: s.close()
PY
  then HTTP_PORT=$candidate; HTTPS_PORT=$candidate_https; break; fi
done
[[ -n "$HTTP_PORT" && -n "$HTTPS_PORT" ]] || { echo 'No free loopback test ports found.' >&2; exit 6; }

CANARY="phase5d-$PROJECT"
printf '%s\n' "$CANARY" >"$WEBROOT/.well-known/acme-challenge/$CANARY"
chmod 0755 "$WEBROOT" "$WEBROOT/.well-known" "$WEBROOT/.well-known/acme-challenge"
chmod 0644 "$WEBROOT/.well-known/acme-challenge/$CANARY"

python3 - "$COMPOSE" "$NGINX_IMAGE" "$HTTP_PORT" "$HTTPS_PORT" "$CONF" "$WEBROOT" "$STATIC_SOURCE" "${NETWORKS[@]}" <<'PY'
import json,pathlib,sys
out,image,http_port,https_port,conf,webroot,static_source,*networks=sys.argv[1:]
q=json.dumps
lines=["services:","  nginx-candidate:",f"    image: {q(image)}","    pull_policy: never",'    restart: "no"',"    ports:",f"      - {q('127.0.0.1:'+http_port+':8080')}",f"      - {q('127.0.0.1:'+https_port+':8443')}","    volumes:",f"      - type: bind\n        source: {q(conf)}\n        target: /etc/nginx/conf.d/default.conf\n        read_only: true","      - type: bind\n        source: \"/etc/letsencrypt\"\n        target: /etc/letsencrypt\n        read_only: true",f"      - type: bind\n        source: {q(webroot)}\n        target: /var/www/certbot\n        read_only: true",f"      - type: bind\n        source: {q(static_source)}\n        target: /srv/static\n        read_only: true","    networks:"]
for i in range(len(networks)): lines.append(f"      net{i}: {{}}")
lines.append("networks:")
for i,name in enumerate(networks): lines.extend([f"  net{i}:","    external: true",f"    name: {q(name)}"])
pathlib.Path(out).write_text("\n".join(lines)+"\n",encoding="utf-8")
PY

docker compose -p "$PROJECT" -f "$COMPOSE" config --quiet
docker compose up --help | grep -q -- '--pull' || { echo 'Compose cannot guarantee no image pull.' >&2; exit 6; }
docker image inspect "$LIVE_IMAGE_ID" --format '{{.Id}}' >/dev/null
START_ATTEMPTED=1
docker compose -p "$PROJECT" -f "$COMPOSE" up -d --no-build --pull never
CANDIDATE_CID=$(docker compose -p "$PROJECT" -f "$COMPOSE" ps -q nginx-candidate)
[[ -n "$CANDIDATE_CID" ]] || { echo 'Candidate container did not start.' >&2; exit 7; }

CANDIDATE_IMAGE_ID=$(docker inspect --format '{{.Image}}' "$CANDIDATE_CID")
[[ "$CANDIDATE_IMAGE_ID" == "$LIVE_IMAGE_ID" ]] || { echo 'Candidate Nginx image identity differs from live image.' >&2; exit 7; }
echo "CANDIDATE_IMAGE_ID_MATCH=$CANDIDATE_IMAGE_ID"

python3 - "$CANDIDATE_CID" "$HTTP_PORT" "$HTTPS_PORT" <<'PY'
import json,subprocess,sys
cid,http_port,https_port=sys.argv[1:]
d=json.loads(subprocess.check_output(["docker","inspect",cid],text=True))[0]
bindings=d["HostConfig"].get("PortBindings") or {}
expected={"8080/tcp":http_port,"8443/tcp":https_port}
for container_port,host_port in expected.items():
    entries=bindings.get(container_port) or []
    if len(entries)!=1 or entries[0].get("HostIp")!="127.0.0.1" or entries[0].get("HostPort")!=host_port:
        raise SystemExit("CANDIDATE_PORT_BINDING_NOT_LOOPBACK_ONLY: "+container_port+" "+repr(entries))
ports=d["NetworkSettings"].get("Ports") or {}
for container_port in expected:
    entries=ports.get(container_port) or []
    if len(entries)!=1 or entries[0].get("HostIp")!="127.0.0.1":
        raise SystemExit("CANDIDATE_ACTUAL_PORT_NOT_LOOPBACK_ONLY: "+container_port+" "+repr(entries))
for m in d.get("Mounts",[]):
    if m.get("Destination") in ("/etc/nginx/conf.d/default.conf","/etc/letsencrypt","/var/www/certbot","/srv/static") and m.get("RW") is not False:
        raise SystemExit("CANDIDATE_REQUIRED_MOUNT_NOT_READ_ONLY: "+repr(m))
destinations={m.get("Destination") for m in d.get("Mounts",[])}
required={"/etc/nginx/conf.d/default.conf","/etc/letsencrypt","/var/www/certbot","/srv/static"}
if not required.issubset(destinations):
    raise SystemExit("CANDIDATE_REQUIRED_MOUNT_MISSING: "+repr(sorted(required-destinations)))
print("CANDIDATE_ACTUAL_PORTS_LOOPBACK_ONLY_AND_REQUIRED_MOUNTS_READ_ONLY")
PY

MOUNT_SOURCE=$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/etc/nginx/conf.d/default.conf"}}{{.Source}}{{end}}{{end}}' "$CANDIDATE_CID")
[[ "$(readlink -f -- "$MOUNT_SOURCE")" == "$(readlink -f -- "$CONF")" ]] || { echo 'Candidate config mount source mismatch.' >&2; exit 7; }
EXPECTED_HASH=$(sha256sum "$CONF" | awk '{print $1}')
MOUNTED_HASH=$(docker exec "$CANDIDATE_CID" cat /etc/nginx/conf.d/default.conf | sha256sum | awk '{print $1}')
[[ "$EXPECTED_HASH" == "$MOUNTED_HASH" ]] || { echo 'Candidate mounted config checksum mismatch.' >&2; exit 7; }
docker exec "$CANDIDATE_CID" nginx -t
docker exec "$CANDIDATE_CID" nginx -T >"$WORK/candidate-nginx-T.txt" 2>&1
python3 - "$WORK/candidate-nginx-T.txt" "$CONF" <<'PY'
import hashlib,pathlib,sys
dump=pathlib.Path(sys.argv[1]).read_text().replace("\r\n","\n")
expected=pathlib.Path(sys.argv[2]).read_text().replace("\r\n","\n").strip("\n")
marker="# configuration file /etc/nginx/conf.d/default.conf:"
if marker not in dump: raise SystemExit("effective default.conf section missing")
section=dump.split(marker,1)[1]
if section.startswith("\n"): section=section[1:]
n=section.find("\n# configuration file ")
if n>=0: section=section[:n]
section=section.strip("\n")
if hashlib.sha256(section.encode()).hexdigest()!=hashlib.sha256(expected.encode()).hexdigest():
    raise SystemExit("effective Nginx config checksum mismatch")
print("CANDIDATE_MOUNT_AND_EFFECTIVE_NGINX_CONFIG_OK")
PY
if [[ -n "$(auth_basic_active "$WORK/candidate-nginx-T.txt")" ]]; then
  echo 'Candidate effective configuration contains active Basic Auth.' >&2
  exit 8
fi
echo 'CANDIDATE_ACTIVE_BASIC_AUTH=ABSENT'

READY=0
for attempt in $(seq 1 24); do
  set +e
  ready=$(curl --noproxy '*' --silent --show-error --connect-timeout 1 --max-time 2 \
    --resolve "ravancheck.ir:$HTTPS_PORT:127.0.0.1" -o /dev/null -w '%{http_code}' \
    "https://ravancheck.ir:$HTTPS_PORT/robots.txt" 2>/dev/null)
  ready_rc=$?
  set -e
  if [[ $ready_rc -eq 0 && "$ready" == 200 ]]; then READY=1; break; fi
  sleep 0.25
done
[[ $READY -eq 1 ]] || { echo 'Candidate HTTPS did not become ready.' >&2; exit 8; }

for item in '200|/' '200|/about' '200|/contact' '200|/pricing' '200|/admin/login/' \
            '200|/login' '200|/register' '200|/static/admin/css/base.css' \
            '200|/api/v1/health/' '200|/api/v1/auth/session/' \
            '200|/api/v1/public/content/' '200|/api/v1/public/about/' '200|/api/v1/public/contact/' \
            '401|/api/v1/dashboard/overview/' '403|/api/v1/clinic/overview/' \
            '404|/media/private/phase5d-validation-check' '404|/sitemap.xml'; do
  expected=${item%%|*}; path=${item#*|}
  probe_https "$expected" "$path"
done

# HTTP ACME آزمون جداگانه است؛ هدرهای HTTPS برای این پاسخ مطالبه نمی‌شوند.
ACME_BODY="$WORK/acme-body"
ACME_HEADERS="$WORK/acme-headers"
set +e
ACME_STATUS=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 \
  --resolve "ravancheck.ir:$HTTP_PORT:127.0.0.1" -D "$ACME_HEADERS" -o "$ACME_BODY" -w '%{http_code}' \
  "http://ravancheck.ir:$HTTP_PORT/.well-known/acme-challenge/$CANARY" 2>&1)
ACME_RC=$?
set -e
if [[ $ACME_RC -eq 0 && "$ACME_STATUS" == 200 && "$(cat "$ACME_BODY")" == "$CANARY" ]]; then
  echo 'PASS_HTTP_ACME_BODY_AND_STATUS'
else
  echo "FAIL_HTTP_ACME exit=$ACME_RC status=$ACME_STATUS" >&2
  FAIL=1
fi

REDIRECT_HEADERS="$WORK/http-redirect-headers"
set +e
REDIRECT=$(curl --noproxy '*' --silent --show-error --connect-timeout 3 --max-time 10 \
  --resolve "ravancheck.ir:$HTTP_PORT:127.0.0.1" -D "$REDIRECT_HEADERS" -o /dev/null \
  -w '%{http_code} %{redirect_url}' "http://ravancheck.ir:$HTTP_PORT/about" 2>&1)
REDIRECT_RC=$?
set -e
if [[ $REDIRECT_RC -eq 0 && "$REDIRECT" == 308* && "$REDIRECT" == *'https://ravancheck.ir/about'* ]]; then
  echo "PASS_HTTP_TO_HTTPS_REDIRECT $REDIRECT"
else
  echo "FAIL_HTTP_TO_HTTPS_REDIRECT exit=$REDIRECT_RC result=$REDIRECT" >&2
  FAIL=1
fi

echo 'CSRF_NOT_ASSERTED_BY_NGINX_METHOD_DENIAL; این آزمون فقط auth/session و دسترسی API را می‌سنجد.'
[[ $FAIL -eq 0 ]] || { echo 'Candidate assertions failed; diagnostics will be retained.' >&2; exit 1; }
echo 'CANDIDATE_ROUTE_TLS_AUTH_AND_MOUNT_CHECKS_PASSED'
