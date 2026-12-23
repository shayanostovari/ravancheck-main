#!/usr/bin/env bash
# Root-only package and access-gate preparation. Does not change UFW or expose ports.
set -euo pipefail
[[ "$EUID" -eq 0 ]] || { echo "Run from an authorized root shell." >&2; exit 2; }
ROOT=/opt/ravancheck-staging
cd "$ROOT"

find .backups -maxdepth 1 -type f -name 'ravancheck-staging-db-*.tar.gz.age' -print -quit | grep -q . || {
  echo "No encrypted DB backup found. Stop before package changes." >&2; exit 3;
}
find .backups -mindepth 2 -maxdepth 2 -type f -path '.backups/phase5d-config-*/SHA256SUMS' -print -quit | grep -q . || {
  echo "No Phase 5D config backup found. Stop before package changes." >&2; exit 3;
}

ufw_status="$(ufw status verbose)"
grep -q '^Status: active$' <<<"$ufw_status" || { echo "UFW is not active; refusing to prepare public services." >&2; exit 4; }
grep -q 'Default: deny (incoming)' <<<"$ufw_status" || { echo "UFW inbound default is not deny; stop for review." >&2; exit 4; }
grep -Eq '38222/tcp.*ALLOW IN' <<<"$ufw_status" || { echo "SSH TCP/38222 allow rule missing; stop." >&2; exit 4; }
if grep -Eq '(^|[[:space:]])(80|443)/tcp[[:space:]]+(ALLOW|DENY|REJECT)' <<<"$ufw_status"; then
  echo "A pre-existing UFW rule for 80/443 exists; stop for manual review." >&2
  exit 4
fi
if ss -ltn | awk 'NR > 1 {print $4}' | grep -Eq '(^|[.:])(80|443)$'; then
  echo "A host process already listens on TCP/80 or 443; stop." >&2
  exit 4
fi
if docker ps --format '{{.Ports}}' | grep -Eq '(^|[,[:space:]])(0\.0\.0\.0|\[::\]):(80|443)->'; then
  echo "A container already publishes TCP/80 or 443; stop." >&2
  exit 4
fi

if ! command -v certbot >/dev/null 2>&1 || ! command -v htpasswd >/dev/null 2>&1; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y certbot apache2-utils
fi
systemctl disable --now certbot.timer >/dev/null 2>&1 || true

secret_dir="$ROOT/.secrets"
auth_file="$secret_dir/staging.htpasswd"
[[ -d "$secret_dir" ]] || { echo "Existing .secrets directory is missing; refusing to create it as root." >&2; exit 5; }
secret_owner="$(stat -c '%U' "$secret_dir")"
[[ "$secret_owner" == ravancheck-deploy ]] || { echo ".secrets is owned by $secret_owner, expected ravancheck-deploy; stop for review." >&2; exit 5; }
chmod 0700 "$secret_dir"
if [[ -e "$auth_file" ]]; then
  [[ -s "$auth_file" ]] || { echo "Basic Auth file exists but is empty; refusing to continue." >&2; exit 5; }
  echo 'Keeping existing non-empty staging Basic Auth file; it will not be overwritten.'
else
  read -r -p 'HTTP Basic Auth username [staging-owner]: ' auth_user
  auth_user="${auth_user:-staging-owner}"
  [[ "$auth_user" =~ ^[A-Za-z0-9._-]{3,48}$ ]] || { echo "Invalid username format." >&2; exit 5; }
  umask 077
  htpasswd -B -c "$auth_file" "$auth_user"
  printf 'Basic Auth file created for user %s. Save the password privately; only its hash remains on VPS.\n' "$auth_user"
fi
chown root:root "$auth_file"
chmod 0444 "$auth_file"
docker run --rm --user 101:101 -v "$auth_file:/tmp/staging.htpasswd:ro" \
  --entrypoint sh public.ecr.aws/docker/library/nginx:1.30.9-alpine \
  -c 'test -r /tmp/staging.htpasswd'
printf 'Nginx worker UID 101 can read the hash-only file through a read-only mount.\n'

certbot --version
stat -c 'staging_auth_parent_mode=%a owner=%U:%G' "$secret_dir"
stat -c 'staging_auth_file_mode=%a owner=%U:%G bytes=%s' "$auth_file"
ufw status verbose
echo 'Preparation complete: packages/auth are ready; UFW and public listeners were not changed.'
