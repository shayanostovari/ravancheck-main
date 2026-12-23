#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' '=== identity and OS ==='
id
uname -a
cat /etc/os-release
printf '%s\n' '=== CPU, memory, swap and disks ==='
nproc
free -h
swapon --show
df -hT
lsblk -o NAME,TYPE,SIZE,FSTYPE,MOUNTPOINTS
printf '%s\n' '=== listeners and firewall ==='
ss -lntup
if command -v ufw >/dev/null 2>&1; then ufw status verbose; fi
if command -v nft >/dev/null 2>&1; then nft list ruleset; fi
printf '%s\n' '=== SSH effective settings (non-secret) ==='
sshd -T -C user=root,host="$(hostname -f)",addr=127.0.0.1 | grep -E '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|authenticationmethods|allowusers|allowgroups) '
printf '%s\n' '=== services and time ==='
systemctl --failed --no-pager || true
timedatectl status || true
printf '%s\n' '=== Docker / Compose ==='
if command -v docker >/dev/null 2>&1; then docker --version; docker compose version; docker ps -a; else echo 'Docker not installed'; fi
printf '%s\n' '=== pending Ubuntu updates ==='
if command -v apt >/dev/null 2>&1; then apt list --upgradable 2>/dev/null | sed -n '1,80p'; fi
printf '%s\n' 'Audit complete; no configuration was changed.'
