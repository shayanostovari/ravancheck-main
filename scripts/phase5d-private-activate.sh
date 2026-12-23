#!/usr/bin/env bash
set -Eeuo pipefail

ROOT=/opt/ravancheck-staging
CANDIDATE="$ROOT/.phase5d-candidate"
cd "$ROOT"

for path in \
  "$CANDIDATE/compose.staging.yaml" \
  "$CANDIDATE/staging.conf" \
  .env.staging \
  .secrets/staging.htpasswd \
  .backups/ravancheck-staging-db-20261220T174411Z.tar.gz.age \
  .backups/phase5d-config-20261220T174411Z/SHA256SUMS; do
  [[ -s "$path" ]] || { echo "Required file missing or empty: $path" >&2; exit 2; }
done

docker image inspect ravancheck/backend:phase5d-domain >/dev/null
docker image inspect ravancheck/frontend:phase5d-domain-ssr-proxyfix >/dev/null

# The host certificate paths may be root-only symlinks. Check the read-only
# bind mount as the intended Nginx container instead of requiring deploy-user
# access to /etc/letsencrypt on the host. This temporary container publishes
# no ports and does not start or replace a service.
docker compose --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$CANDIDATE/compose.staging.yaml" \
  run --rm --no-deps --entrypoint /bin/sh nginx -ec \
  'test -r /etc/letsencrypt/live/ravancheck.ir/fullchain.pem && test -s /etc/letsencrypt/live/ravancheck.ir/fullchain.pem && test -r /etc/letsencrypt/live/ravancheck.ir/privkey.pem && test -s /etc/letsencrypt/live/ravancheck.ir/privkey.pem && echo "Nginx container can read the certificate and key through the existing read-only mount."'

db_cid="$(docker compose --env-file .env.staging -f compose.staging.yaml ps -q db)"
[[ -n "$db_cid" ]] || { echo 'Existing PostgreSQL container is missing; activation stopped.' >&2; exit 3; }
db_id_before="$(docker inspect --format '{{.Id}}' "$db_cid")"
db_volumes_before="$(docker inspect --format '{{range .Mounts}}{{if eq .Type "volume"}}{{println .Name .Destination}}{{end}}{{end}}' "$db_cid")"
[[ -n "$db_volumes_before" ]] || { echo 'PostgreSQL volume mount was not found; activation stopped.' >&2; exit 3; }

rollback_dir="$ROOT/.backups/phase5d-private-activation-$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 0700 "$rollback_dir"
cp -p compose.staging.yaml "$rollback_dir/compose.staging.yaml"
cp -p deploy/nginx/staging.conf "$rollback_dir/staging.conf"
cp -p .env.staging "$rollback_dir/.env.staging"
chmod 0600 "$rollback_dir"/*
(cd "$rollback_dir" && sha256sum compose.staging.yaml staging.conf .env.staging > SHA256SUMS)
chmod 0600 "$rollback_dir/SHA256SUMS"
echo "Rollback snapshot created: $rollback_dir"

activation_started=0
rollback_on_error() {
  rc=$?
  if [[ "$rc" -ne 0 && "$activation_started" -eq 1 ]]; then
    echo 'Activation failed; restoring the just-created configuration snapshot.' >&2
    cp -p "$rollback_dir/compose.staging.yaml" "$ROOT/compose.staging.yaml" || echo 'ROLLBACK ERROR: Compose restore failed.' >&2
    cp -p "$rollback_dir/staging.conf" "$ROOT/deploy/nginx/staging.conf" || echo 'ROLLBACK ERROR: Nginx restore failed.' >&2
    cp -p "$rollback_dir/.env.staging" "$ROOT/.env.staging" || echo 'ROLLBACK ERROR: environment restore failed.' >&2
    cd "$ROOT"
    docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-build --no-deps backend frontend nginx || echo 'ROLLBACK ERROR: previous app services did not start cleanly.' >&2
    echo "Rollback snapshot retained: $rollback_dir" >&2
  fi
  exit "$rc"
}
trap rollback_on_error EXIT

activation_started=1
cp -p "$CANDIDATE/compose.staging.yaml" compose.staging.yaml
cp -p "$CANDIDATE/staging.conf" deploy/nginx/staging.conf

docker compose --env-file .env.staging -f compose.staging.yaml config --quiet
docker compose --env-file .env.staging -f compose.staging.yaml config --format json |
python3 -c 'import json,sys; p=json.load(sys.stdin)["services"]["nginx"].get("ports",[]); expected={"18080","18081","18443"}; actual=set(); [(actual.add(str(x.get("published"))), x.get("host_ip") == "127.0.0.1" or sys.exit("Unsafe Nginx bind: "+str(x))) for x in p]; (actual == expected) or sys.exit("Unexpected loopback port set: "+str(sorted(actual))); print("Compose binds verified: loopback-only ports 18080, 18081, 18443.")'

docker compose --env-file .env.staging -f compose.staging.yaml run --rm --no-deps nginx nginx -t
docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-build --no-deps backend frontend nginx

for service in backend frontend nginx; do
  cid="$(docker compose --env-file .env.staging -f compose.staging.yaml ps -q "$service")"
  [[ -n "$cid" ]] || { echo "Missing activated service: $service" >&2; exit 4; }
  ready=0
  for _ in $(seq 1 45); do
    state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || true)"
    if [[ "$state" == healthy ]]; then ready=1; break; fi
    sleep 2
  done
  [[ "$ready" -eq 1 ]] || { echo "$service did not become healthy (last state: $state)." >&2; exit 4; }
done

frontend_cid="$(docker compose --env-file .env.staging -f compose.staging.yaml ps -q frontend)"
[[ -n "$frontend_cid" ]] || { echo 'Frontend container is missing.' >&2; exit 4; }
db_id_after="$(docker inspect --format '{{.Id}}' "$db_cid")"
db_volumes_after="$(docker inspect --format '{{range .Mounts}}{{if eq .Type "volume"}}{{println .Name .Destination}}{{end}}{{end}}' "$db_cid")"
[[ "$db_id_after" == "$db_id_before" && "$db_volumes_after" == "$db_volumes_before" ]] || { echo 'PostgreSQL container or volume mounts changed unexpectedly.' >&2; exit 5; }

nginx_cid="$(docker compose --env-file .env.staging -f compose.staging.yaml ps -q nginx)"
python3 - "$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$nginx_cid")" <<'PY'
import json, sys
bindings = json.loads(sys.argv[1])
expected = {'18080', '18081', '18443'}
actual = set()
for entries in bindings.values():
    for entry in entries:
        if entry.get('HostIp') != '127.0.0.1':
            raise SystemExit(f"Unsafe live Nginx bind: {entry}")
        actual.add(entry.get('HostPort'))
if actual != expected:
    raise SystemExit(f"Unexpected live Nginx ports: {sorted(actual)}")
print('Docker live binds verified: all Nginx ports are loopback-only.')
PY

probe() {
  expected="$1"
  url="$2"
  status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' --connect-timeout 5 --max-time 15 --resolve ravancheck.ir:18443:127.0.0.1 "$url")"
  [[ "$status" == "$expected" ]] || { echo "Unexpected status $status for $url; expected $expected." >&2; exit 6; }
  printf '%s %s\n' "$status" "$url"
}
for path in / /login /admin/login/ /api/v1/health/ /static/admin/css/base.css; do
  probe 401 "https://ravancheck.ir:18443$path"
done
for path in /media/private/phase5d-access-check /media/assessments/synthetic-test-fixture.png /media/patients/synthetic-test-fixture.png; do
  probe 404 "https://ravancheck.ir:18443$path"
done

http_status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' --connect-timeout 5 --max-time 15 --resolve ravancheck.ir:18081:127.0.0.1 http://ravancheck.ir:18081/)"
[[ "$http_status" == 308 ]] || { echo "Loopback HTTP did not redirect (status $http_status)." >&2; exit 6; }
printf 'HTTP loopback redirect: %s\n' "$http_status"

tls_cert="$(timeout 15 openssl s_client -connect 127.0.0.1:18443 -servername ravancheck.ir -verify_return_error -verify_hostname ravancheck.ir -CApath /etc/ssl/certs -showcerts </dev/null 2>/dev/null | openssl x509 -noout -subject -ext subjectAltName -enddate)"
grep -Fq 'DNS:ravancheck.ir' <<<"$tls_cert" || { echo 'Served certificate is missing the apex SAN.' >&2; exit 7; }
grep -Fq 'DNS:www.ravancheck.ir' <<<"$tls_cert" || { echo 'Served certificate is missing the www SAN.' >&2; exit 7; }
printf '%s\n' "$tls_cert"

docker compose --env-file .env.staging -f compose.staging.yaml ps
echo "Private activation passed. Database container and volume mounts are unchanged."
echo "Unauthenticated TLS requests returned 401; certificate validation used the system trust store (no -k)."
echo "Private media returned 404; the served TLS certificate chain and both domain SANs were verified over loopback."
echo "HTTP/HTTPS remain loopback-only. Public firewall rules were not changed."
echo "Rollback snapshot: $rollback_dir"
trap - EXIT
