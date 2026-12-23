#!/usr/bin/env bash
set -euo pipefail
if [[ "${EUID}" -ne 0 ]]; then echo "Run only in an authorized root shell; no sudo prompt is attempted." >&2; exit 2; fi

ROOT=/opt/ravancheck-staging
printf '%s\n' '=== ROOT / HOST ==='
id
hostname
printf '\n%s\n' '=== UFW STATUS (read-only) ==='
ufw status verbose || true
printf '\n%s\n' '=== UFW NUMBERED RULES (read-only) ==='
ufw status numbered || true
printf '\n%s\n' '=== ROOT LISTENERS (read-only) ==='
ss -ltnp
printf '\n%s\n' '=== CERTBOT / APACHE UTILS (read-only) ==='
dpkg-query -W -f='${binary:Package} ${Version}\n' certbot apache2-utils 2>/dev/null || true
systemctl is-enabled certbot.timer 2>&1 || true
systemctl is-active certbot.timer 2>&1 || true
printf '\n%s\n' '=== CURRENT PUBLIC PORT MAPPINGS (no environment/secrets) ==='
if [[ -d "$ROOT" ]]; then
  cd "$ROOT"
  docker compose --env-file .env.staging -f compose.staging.yaml ps
else
  echo "Project directory missing: $ROOT"
fi
printf '\n%s\n' '=== END ROOT PREFLIGHT; NO CHANGES MADE ==='
