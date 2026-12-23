#!/usr/bin/env bash
# Root-only certificate step. The app is still unpublished; only Certbot's
# temporary HTTP-01 listener can answer while this script runs.
set -euo pipefail
[[ "$EUID" -eq 0 ]] || { echo "Run from an authorized root shell." >&2; exit 2; }
ROOT=/opt/ravancheck-staging
STATE=/var/lib/ravancheck-phase5d
cd "$ROOT"

test -s .secrets/staging.htpasswd || { echo "Staging Basic Auth must be prepared first." >&2; exit 3; }
command -v certbot >/dev/null 2>&1 || { echo "Certbot is not installed; run phase5d-root-prepare-auth.sh first." >&2; exit 3; }
find .backups -maxdepth 1 -type f -name 'ravancheck-staging-db-*.tar.gz.age' -print -quit | grep -q . || { echo "Encrypted DB backup missing." >&2; exit 3; }
find .backups -mindepth 2 -maxdepth 2 -type f -path '.backups/phase5d-config-*/SHA256SUMS' -print -quit | grep -q . || { echo "Phase 5D config backup missing." >&2; exit 3; }

ufw_status="$(ufw status verbose)"
grep -q '^Status: active$' <<<"$ufw_status" || { echo "UFW is not active; refusing to open HTTP." >&2; exit 4; }
grep -q 'Default: deny (incoming)' <<<"$ufw_status" || { echo "UFW inbound default is not deny; stop." >&2; exit 4; }
grep -Eq '38222/tcp.*ALLOW IN' <<<"$ufw_status" || { echo "SSH TCP/38222 allow rule missing; stop." >&2; exit 4; }
if grep -Eq '(^|[[:space:]])(80|443)/tcp[[:space:]]+(ALLOW|DENY|REJECT)' <<<"$ufw_status"; then
  echo "A pre-existing UFW rule for 80/443 exists; stop for manual review." >&2; exit 4
fi
if ss -ltn | awk 'NR > 1 {print $4}' | grep -Eq '(^|[.:])(80|443)$'; then
  echo "A host process already listens on TCP/80 or 443; stop." >&2; exit 4
fi
if docker ps --format '{{.Ports}}' | grep -Eq '(^|[,[:space:]])(0\.0\.0\.0|\[::\]):(80|443)->'; then
  echo "A Docker service already publishes TCP/80 or 443; stop." >&2; exit 4
fi
if [[ -e /etc/letsencrypt/live/ravancheck.ir ]]; then
  echo "Certificate path already exists; inspect it instead of replacing it." >&2; exit 4
fi

read -r -p 'Let us Encrypt renewal contact email: ' cert_email
[[ "$cert_email" == *@*.* ]] || { echo "A valid contact email is required." >&2; exit 5; }
install -d -m 0700 "$STATE"
port80_cleanup_required=0
cleanup_http_rule() {
  local original_rc="$?"
  local cleanup_failed=0
  local current_status final_status
  trap - EXIT

  if [[ "$port80_cleanup_required" -eq 1 ]]; then
    if current_status="$(ufw status verbose 2>&1)"; then
      if grep -Eq '(^|[[:space:]])80/tcp[[:space:]]+(ALLOW|DENY|REJECT)' <<<"$current_status"; then
        if ufw --force delete allow 80/tcp; then
          echo 'Temporary UFW rule for TCP/80 was removed.'
        else
          echo 'ERROR: failed to remove the temporary UFW TCP/80 rule.' >&2
          cleanup_failed=1
        fi
      else
        echo 'Temporary UFW TCP/80 rule is already absent.'
      fi
    else
      echo "ERROR: could not read UFW before cleanup: $current_status" >&2
      cleanup_failed=1
    fi
  fi

  if [[ "$cleanup_failed" -eq 0 && -f "$STATE/ufw-added-ports" ]]; then
    if ! sed -i '/^80$/d' "$STATE/ufw-added-ports"; then
      echo 'ERROR: could not clear the temporary TCP/80 marker.' >&2
      cleanup_failed=1
    fi
  fi

  if final_status="$(ufw status verbose 2>&1)"; then
    printf '\n%s\n' '=== FINAL UFW STATUS ==='
    printf '%s\n' "$final_status"
    grep -q '^Status: active$' <<<"$final_status" || { echo 'ERROR: UFW is not active after certificate step.' >&2; cleanup_failed=1; }
    grep -q 'Default: deny (incoming)' <<<"$final_status" || { echo 'ERROR: UFW inbound default is no longer deny.' >&2; cleanup_failed=1; }
    grep -Eq '38222/tcp[[:space:]]+ALLOW IN[[:space:]]+Anywhere' <<<"$final_status" || { echo 'ERROR: existing IPv4 SSH rule on TCP/38222 is missing.' >&2; cleanup_failed=1; }
    grep -Eq '38222/tcp \(v6\)[[:space:]]+ALLOW IN[[:space:]]+Anywhere \(v6\)' <<<"$final_status" || { echo 'ERROR: existing IPv6 SSH rule on TCP/38222 is missing.' >&2; cleanup_failed=1; }
    if grep -Eq '(^|[[:space:]])(80|443)/tcp[[:space:]]+(ALLOW|DENY|REJECT)' <<<"$final_status"; then
      echo 'ERROR: a UFW rule for TCP/80 or TCP/443 remains; manual firewall review is required.' >&2
      cleanup_failed=1
    fi
  else
    echo "ERROR: could not read final UFW status: $final_status" >&2
    cleanup_failed=1
  fi

  if ss -ltn | awk 'NR > 1 {print $4}' | grep -Eq '(^|[.:])443$'; then
    echo 'ERROR: a host listener remains on TCP/443; HTTPS must stay closed at this phase.' >&2
    cleanup_failed=1
  fi
  if docker ps --format '{{.Ports}}' | grep -Eq '(^|[,[:space:]])(0\.0\.0\.0|\[::\]):443->'; then
    echo 'ERROR: a Docker container publishes TCP/443; HTTPS must stay closed at this phase.' >&2
    cleanup_failed=1
  fi

  if [[ "$cleanup_failed" -ne 0 ]]; then
    echo 'ERROR: certificate-step firewall cleanup/verification failed; do not continue deployment.' >&2
    exit 90
  fi
  if [[ "$original_rc" -ne 0 ]]; then
    echo "Certificate issuance failed with exit code $original_rc; firewall cleanup passed." >&2
    exit "$original_rc"
  fi
  echo 'Certificate issuance and temporary firewall cleanup both succeeded; port 443 remains closed.'
  exit 0
}
trap cleanup_http_rule EXIT

ufw allow 80/tcp comment 'ravancheck-phase5d'
port80_cleanup_required=1
printf '80\n' >> "$STATE/ufw-added-ports"
chmod 0600 "$STATE/ufw-added-ports"

certbot certonly --standalone --preferred-challenges http --non-interactive \
  --agree-tos --no-eff-email --email "$cert_email" --cert-name ravancheck.ir \
  -d ravancheck.ir -d www.ravancheck.ir

test -s /etc/letsencrypt/live/ravancheck.ir/fullchain.pem
test -s /etc/letsencrypt/live/ravancheck.ir/privkey.pem
openssl x509 -in /etc/letsencrypt/live/ravancheck.ir/fullchain.pem -noout -subject -enddate -ext subjectAltName
echo 'Certificate issued; the application is still unpublished and temporary TCP/80 will now be removed.'
