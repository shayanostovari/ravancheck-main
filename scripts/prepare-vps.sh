#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then echo "Run as root over the already verified SSH session." >&2; exit 2; fi
[[ "${APPLY_SECURE_BASELINE:-}" == "YES" ]] || { echo "Set APPLY_SECURE_BASELINE=YES only after reviewing the read-only VPS audit." >&2; exit 2; }
[[ "${CONFIRM_NO_OTHER_PUBLIC_SERVICES:-}" == "YES" ]] || { echo "Confirm the audit found no other required public services." >&2; exit 2; }
[[ "${CONFIRM_SSH_RECOVERY:-}" == "YES" ]] || { echo "Confirm the current SSH recovery session will remain open." >&2; exit 2; }
PUBLIC_KEY_FILE="${1:?Usage: scripts/prepare-vps.sh /path/to/client.pub}"
test -r "$PUBLIC_KEY_FILE"
grep -q '^ssh-ed25519 ' "$PUBLIC_KEY_FILE" || { echo "Expected an ED25519 public key file." >&2; exit 2; }

. /etc/os-release
[[ "${ID:-}" == ubuntu && "${VERSION_ID:-}" == 24.04 ]] || { echo "Expected Ubuntu 24.04; stopping without changes." >&2; exit 3; }
ssh_port="$(sshd -T | awk '$1 == "port" {print $2; exit}')"
[[ "$ssh_port" == 38222 ]] || { echo "sshd is not configured for required port 38222; stopping." >&2; exit 3; }
free_kb="$(df -Pk / | awk 'NR == 2 {print $4}')"
(( free_kb >= 6000000 )) || { echo "Less than 6 GB free on root filesystem; stopping before package installation." >&2; exit 3; }

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ufw fail2ban unattended-upgrades
if ! command -v docker >/dev/null 2>&1; then
  apt-get install -y docker.io docker-compose-v2
elif ! docker compose version >/dev/null 2>&1; then
  apt-get install -y docker-compose-v2
fi
systemctl enable --now docker

if ! id -u ravancheck-deploy >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash --password '!' ravancheck-deploy
fi
install -d -o ravancheck-deploy -g ravancheck-deploy -m 0700 /home/ravancheck-deploy/.ssh
authorized_keys=/home/ravancheck-deploy/.ssh/authorized_keys
touch "$authorized_keys"
chown ravancheck-deploy:ravancheck-deploy "$authorized_keys"
chmod 0600 "$authorized_keys"
public_key="$(cat "$PUBLIC_KEY_FILE")"
if ! grep -qxF "$public_key" "$authorized_keys"; then
  printf '%s\n' "$public_key" >> "$authorized_keys"
fi
unset public_key
usermod -aG docker ravancheck-deploy

install -d -m 0755 /etc/fail2ban/jail.d
cat > /etc/fail2ban/jail.d/ravancheck-sshd.local <<'EOF'
[sshd]
enabled = true
port = 38222
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban
systemctl restart fail2ban
timedatectl set-ntp true
systemctl enable --now apt-daily-upgrade.timer || true

if ufw status | grep -q '^Status: active'; then
  ufw allow 38222/tcp comment 'RavanCheck SSH'
else
  ufw allow 38222/tcp comment 'RavanCheck SSH'
  ufw default deny incoming
  ufw default allow outgoing
  ufw --force enable
fi

echo 'Baseline applied. Root SSH and SSH port 38222 were preserved; no SSH configuration was edited.'
echo 'Verify ravancheck-deploy SSH login in a separate session before relying on it.'
echo 'Docker-group membership is root-equivalent; restrict access to the named deployment operator.'
