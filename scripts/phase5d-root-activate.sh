#!/usr/bin/env bash
set -euo pipefail
[[ "$EUID" -eq 0 ]] || { echo "Run from an authorized root shell." >&2; exit 2; }
ROOT=/opt/ravancheck-staging
STATE=/var/lib/ravancheck-phase5d
cd "$ROOT"
public_bind=0
rollback_local_bind_on_failure() {
  rc=$?
  if [[ "$rc" -ne 0 && "$public_bind" -eq 1 ]]; then
    sed -i 's/      - "443:8443"/      - "127.0.0.1:18443:8443"/' compose.staging.yaml || true
    docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-build --no-deps nginx || true
    echo "Activation failed; the HTTPS Docker bind was returned to loopback. Review the error before retrying." >&2
  fi
  exit "$rc"
}
trap rollback_local_bind_on_failure EXIT
test -s .secrets/staging.htpasswd || { echo "Staging Basic Auth file is missing." >&2; exit 3; }
test -s /etc/letsencrypt/live/ravancheck.ir/fullchain.pem || { echo "TLS certificate is missing." >&2; exit 3; }
test -s /etc/letsencrypt/live/ravancheck.ir/privkey.pem || { echo "TLS private key is missing." >&2; exit 3; }
grep -qx '80' "$STATE/ufw-added-ports" || { echo "Phase 5D port 80 marker is missing; review firewall state." >&2; exit 3; }

COMPOSE=(docker compose --env-file .env.staging -f compose.staging.yaml)
"${COMPOSE[@]}" run --rm --no-deps nginx nginx -t
for service in db backend frontend nginx; do
  cid="$("${COMPOSE[@]}" ps -q "$service")"
  [[ -n "$cid" ]] || { echo "Missing service: $service" >&2; exit 3; }
  status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid")"
  [[ "$status" == healthy ]] || { echo "Service is not healthy: $service ($status)" >&2; exit 3; }
done

http_status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' --connect-timeout 5 --max-time 10 --resolve ravancheck.ir:18443:127.0.0.1 https://ravancheck.ir:18443/)"
[[ "$http_status" == 401 ]] || { echo "Unauthenticated loopback HTTPS probe was $http_status, expected 401; no public 443 bind was applied." >&2; exit 4; }

ufw_status="$(ufw status verbose)"
grep -q '^Status: active$' <<<"$ufw_status" || { echo "UFW is not active; refusing to open 443." >&2; exit 5; }
grep -q 'Default: deny (incoming)' <<<"$ufw_status" || { echo "UFW inbound default changed; refusing to open 443." >&2; exit 5; }
grep -Eq '38222/tcp.*ALLOW IN' <<<"$ufw_status" || { echo "SSH allow rule is missing; refusing to open 443." >&2; exit 5; }
if grep -Eq '(^|[[:space:]])443/tcp[[:space:]]+(ALLOW|DENY|REJECT)' <<<"$ufw_status"; then
  echo "A pre-existing UFW rule for 443/tcp exists; stop for manual review." >&2
  exit 5
fi

install -d -m 0755 /etc/letsencrypt/renewal-hooks/pre /etc/letsencrypt/renewal-hooks/post /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/pre/50-ravancheck-staging-stop-nginx.sh <<'HOOK'
#!/bin/sh
set -eu
cd /opt/ravancheck-staging
docker compose --env-file .env.staging -f compose.staging.yaml stop nginx
HOOK
cat > /etc/letsencrypt/renewal-hooks/post/50-ravancheck-staging-start-nginx.sh <<'HOOK'
#!/bin/sh
set -eu
cd /opt/ravancheck-staging
docker compose --env-file .env.staging -f compose.staging.yaml up -d --no-deps nginx
HOOK
cat > /etc/letsencrypt/renewal-hooks/deploy/50-ravancheck-staging-reload-nginx.sh <<'HOOK'
#!/bin/sh
set -eu
cd /opt/ravancheck-staging
docker compose --env-file .env.staging -f compose.staging.yaml exec -T nginx nginx -s reload
HOOK
chmod 0755 /etc/letsencrypt/renewal-hooks/{pre,post,deploy}/50-ravancheck-staging-*.sh

certbot renew --dry-run
"${COMPOSE[@]}" up -d --no-build --no-deps nginx
nginx_cid="$("${COMPOSE[@]}" ps -q nginx)"
for _ in $(seq 1 30); do
  [[ "$(docker inspect --format '{{.State.Health.Status}}' "$nginx_cid" 2>/dev/null || true)" == healthy ]] && break
  sleep 2
done
[[ "$(docker inspect --format '{{.State.Health.Status}}' "$nginx_cid")" == healthy ]] || { echo "Nginx did not recover healthy after renewal dry-run." >&2; exit 6; }

# The pre-existing 443 rule was rejected above. Switch Docker's 443 mapping to
# a public bind only after the local TLS vhost already returned Basic Auth 401.
grep -Fqx '      - "127.0.0.1:18443:8443"' compose.staging.yaml || { echo "Expected loopback-only HTTPS port mapping was not found." >&2; exit 7; }
sed -i 's/      - "127.0.0.1:18443:8443"/      - "443:8443"/' compose.staging.yaml
public_bind=1
"${COMPOSE[@]}" config --quiet
"${COMPOSE[@]}" up -d --no-build --no-deps nginx
http_status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' --connect-timeout 5 --max-time 10 --resolve ravancheck.ir:443:127.0.0.1 https://ravancheck.ir/)"
[[ "$http_status" == 401 ]] || { echo "Public-bind local HTTPS probe was $http_status, expected 401; rollback will restore loopback mapping." >&2; exit 8; }

ufw allow 443/tcp comment 'ravancheck-phase5d'
printf '443\n' >> "$STATE/ufw-added-ports"
chmod 0600 "$STATE/ufw-added-ports"
systemctl enable --now certbot.timer
systemctl is-active --quiet certbot.timer
ufw status verbose
systemctl list-timers certbot.timer --no-pager
echo 'Port 443 was opened only after Nginx returned 401 to an unauthenticated HTTPS request.'
trap - EXIT
