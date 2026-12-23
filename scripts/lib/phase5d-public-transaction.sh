#!/usr/bin/env bash

# Shared filesystem primitives used by the Phase 5D publisher and local
# failure-injection tests. This file does not run privileged commands itself.

phase5d_install_signal_traps() {
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
}

phase5d_check_security_headers() {
  local headers_file=$1
  grep -Eqi '^Strict-Transport-Security:[[:space:]]*max-age=86400; includeSubDomains' "$headers_file" || return 1
  grep -Eqi '^X-Robots-Tag:.*noindex' "$headers_file" || return 1
  grep -Eqi '^Referrer-Policy:[[:space:]]*same-origin' "$headers_file" || return 1
  grep -Eqi '^X-Content-Type-Options:[[:space:]]*nosniff' "$headers_file" || return 1
  grep -Eqi '^X-Frame-Options:[[:space:]]*DENY' "$headers_file" || return 1
}

phase5d_python_command() {
  local cmd=${PHASE5D_PYTHON:-python3}
  if ! command -v "$cmd" >/dev/null 2>&1 && command -v python >/dev/null 2>&1; then cmd=python; fi
  command -v "$cmd" >/dev/null 2>&1 || return 1
  printf '%s\n' "$cmd"
}

phase5d_verify_nginx_config() {
  local container_id=$1 expected_conf=$2 auth_policy=${3:-public} mounted_source expected_real mounted_real expected_hash mounted_hash dump
  expected_real=$(readlink -f -- "$expected_conf") || return 1
  mounted_source=$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/etc/nginx/conf.d/default.conf"}}{{.Source}}{{end}}{{end}}' "$container_id") || return 1
  [[ -n "$mounted_source" && -f "$mounted_source" ]] || { echo 'Nginx default.conf bind source is missing.' >&2; return 1; }
  mounted_real=$(readlink -f -- "$mounted_source") || return 1
  [[ "$mounted_real" == "$expected_real" ]] || { echo "Nginx mounted config source mismatch: expected=$expected_real actual=$mounted_real" >&2; return 1; }
  expected_hash=$(sha256sum "$expected_conf" | awk '{print $1}') || return 1
  mounted_hash=$(docker exec "$container_id" cat /etc/nginx/conf.d/default.conf | sha256sum | awk '{print $1}') || return 1
  [[ "$mounted_hash" == "$expected_hash" ]] || { echo "Nginx mounted config checksum mismatch: expected=$expected_hash actual=$mounted_hash" >&2; return 1; }
  dump=$(docker exec "$container_id" nginx -T 2>&1) || { echo 'Effective nginx -T failed.' >&2; return 1; }
  if [[ "$auth_policy" == public ]] && grep -Eq '^[[:space:]]*auth_basic(_user_file)?[[:space:]]' <<<"$dump"; then echo 'Effective Nginx configuration contains Basic Auth.' >&2; return 1; fi
  phase5d_verify_nginx_dump "$dump" "$expected_conf"
}

phase5d_verify_nginx_dump() {
  local dump=$1 expected_conf=$2 dump_file expected_hash effective_hash python_cmd
  python_cmd=$(phase5d_python_command) || return 1
  expected_hash=$("$python_cmd" - "$expected_conf" <<'PY'
import hashlib, pathlib, sys
print(hashlib.sha256(pathlib.Path(sys.argv[1]).read_bytes().replace(b"\r\n", b"\n")).hexdigest())
PY
) || return 1
  dump_file=$(mktemp) || return 1
  printf '%s\n' "$dump" >"$dump_file"
  effective_hash=$("$python_cmd" - "$dump_file" <<'PY'
import hashlib, pathlib, sys
text = pathlib.Path(sys.argv[1]).read_text()
marker = "# configuration file /etc/nginx/conf.d/default.conf:"
if marker not in text:
    raise SystemExit("default.conf section missing from nginx -T")
section = text.split(marker, 1)[1]
section = section.replace("\r\n", "\n")
if section.startswith("\n"):
    section = section[1:]
next_file = section.find("\n# configuration file ")
if next_file >= 0:
    section = section[:next_file]
print(hashlib.sha256(section.encode()).hexdigest())
PY
) || { rm -f "$dump_file"; return 1; }
  rm -f "$dump_file"
  [[ "$effective_hash" == "$expected_hash" ]] || { echo "Effective nginx -T config checksum mismatch: expected=$expected_hash actual=$effective_hash" >&2; return 1; }
}

phase5d_acquire_lock() {
  local lock_dir=$1 owner boot start identity guard stale_name owner_record current_record
  identity=$(phase5d_process_identity "$$") || return 1
  if ! phase5d_publish_lock_dir "$lock_dir" "$identity"; then
    owner_record=$(cat "$lock_dir/owner" 2>/dev/null) || { echo "Lock has no complete owner record; refusing automatic recovery: $lock_dir" >&2; return 1; }
    read -r owner boot start <<<"$owner_record"
    [[ "$owner" =~ ^[0-9]+$ && -n "$boot" && -n "$start" ]] || { echo "Lock owner record is malformed; refusing automatic recovery: $lock_dir" >&2; return 1; }
    if phase5d_lock_owner_is_live "$owner" "$boot" "$start"; then
      echo "Phase 5D deployment lock belongs to a running process pid=$owner: $lock_dir" >&2
      return 1
    fi
    guard="${lock_dir}.reaper"
    phase5d_publish_lock_dir "$guard" "$identity" || { echo "Lock recovery guard already exists or could not be created; refusing stale recovery: $guard" >&2; return 1; }
    current_record=$(cat "$lock_dir/owner" 2>/dev/null) || { rm -f "$guard/owner"; rmdir -- "$guard"; echo 'Lock owner record disappeared during stale recovery.' >&2; return 1; }
    [[ "$current_record" == "$owner_record" ]] || { rm -f "$guard/owner"; rmdir -- "$guard"; echo 'Lock owner changed during stale recovery.' >&2; return 1; }
    read -r owner boot start <<<"$current_record"
    if phase5d_lock_owner_is_live "$owner" "$boot" "$start"; then
      rm -f "$guard/owner"; rmdir -- "$guard"
      echo "Lock became owned by a running process pid=$owner; refusing recovery." >&2
      return 1
    fi
    stale_name="${lock_dir}.stale-${owner}-$(date -u +%Y%m%dT%H%M%SZ)-$$"
    mv -T -- "$lock_dir" "$stale_name" || { rm -f "$guard/owner"; rmdir -- "$guard"; echo 'Could not atomically quarantine the stale lock.' >&2; return 1; }
    rm -f "$guard/owner"
    rmdir -- "$guard" || { echo "Stale lock quarantined but reaper guard remains: $guard" >&2; return 1; }
    echo "Quarantined stale Phase 5D lock without deleting it: $stale_name" >&2
    phase5d_publish_lock_dir "$lock_dir" "$identity" || { echo 'Another process acquired the lock during stale recovery.' >&2; return 1; }
  fi
  PHASE5D_LOCK_DIR=$lock_dir
}

phase5d_publish_lock_dir() {
  local lock_dir=$1 identity=$2 temp="${1}.new-$$-${RANDOM}"
  mkdir -- "$temp" 2>/dev/null || return 1
  if ! printf '%s\n' "$$ $identity" >"$temp/owner"; then
    rm -f -- "$temp/owner"
    rmdir -- "$temp" 2>/dev/null || true
    return 1
  fi
  mv -T -- "$temp" "$lock_dir" 2>/dev/null || { rm -f -- "$temp/owner"; rmdir -- "$temp" 2>/dev/null || true; return 1; }
}

phase5d_process_identity() {
  local pid=$1 python_cmd
  if [[ -r "/proc/$pid/stat" && -r /proc/sys/kernel/random/boot_id ]]; then
    python_cmd=$(phase5d_python_command) || return 1
    "$python_cmd" - "$pid" <<'PY'
import pathlib, sys
pid = sys.argv[1]
text = pathlib.Path(f"/proc/{pid}/stat").read_text()
tail = text[text.rfind(")") + 2:].split()
print(pathlib.Path("/proc/sys/kernel/random/boot_id").read_text().strip(), tail[19])
PY
  else
    printf 'nonlinux unknown\n'
  fi
}

phase5d_lock_owner_is_live() {
  local pid=$1 owner_boot=$2 owner_start=$3 identity current_boot current_start
  kill -0 "$pid" 2>/dev/null || return 1
  identity=$(phase5d_process_identity "$pid") || return 1
  read -r current_boot current_start <<<"$identity"
  [[ "$owner_boot" == "$current_boot" && "$owner_start" == "$current_start" ]]
}

phase5d_write_recovery_state() {
  local state_file=$1 phase=$2 snapshot_dir=$3 previous_release=$4 candidate_release=$5 database_id=${6:-none} database_mounts_sha256=${7:-none} tmp python_cmd
  case "$phase" in prepared|activation-started|candidate-active|rollback-started|rollback-verified) ;; *) echo "Invalid recovery phase: $phase" >&2; return 1 ;; esac
  python_cmd=$(phase5d_python_command) || return 1
  tmp="${state_file}.tmp.$$"
  "$python_cmd" - "$state_file" "$tmp" "$phase" "$snapshot_dir" "$previous_release" "$candidate_release" "$database_id" "$database_mounts_sha256" <<'PY'
import os, pathlib, sys
state, tmp, phase, snapshot, previous, candidate, database_id, mounts_hash = sys.argv[1:]
payload = ("version=3\nphase=" + phase + "\nsnapshot=" + snapshot + "\nprevious=" + previous + "\ncandidate=" + candidate + "\ndatabase_id=" + database_id + "\ndatabase_mounts_sha256=" + mounts_hash + "\n").encode()
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "wb") as f:
    f.write(payload)
    f.flush()
    os.fsync(f.fileno())
os.replace(tmp, state)
try:
    fd = os.open(str(pathlib.Path(state).parent), os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
except OSError:
    if os.name != "nt":
        raise
PY
}

phase5d_read_recovery_state() {
  local state_file=$1 python_cmd
  [[ -s "$state_file" ]] || return 1
  python_cmd=$(phase5d_python_command) || return 1
  "$python_cmd" - "$state_file" <<'PY'
import pathlib, sys
allowed = {"version", "phase", "snapshot", "previous", "candidate", "database_id", "database_mounts_sha256"}
data = {}
for line in pathlib.Path(sys.argv[1]).read_text().splitlines():
    if "=" not in line:
        raise SystemExit("malformed recovery journal")
    key, value = line.split("=", 1)
    if key not in allowed or key in data:
        raise SystemExit("unexpected recovery journal key")
    data[key] = value
if set(data) != allowed or data["version"] != "3":
    raise SystemExit("unsupported recovery journal")
if data["phase"] not in {"prepared", "activation-started", "candidate-active", "rollback-started", "rollback-verified"}:
    raise SystemExit("invalid recovery phase")
if any("\n" in data[key] for key in ("snapshot", "previous", "candidate")):
    raise SystemExit("invalid recovery path")
if data["database_id"] != "none" and (len(data["database_id"]) != 64 or any(c not in "0123456789abcdef" for c in data["database_id"])):
    raise SystemExit("invalid recovery database identity")
if data["database_mounts_sha256"] != "none" and (len(data["database_mounts_sha256"]) != 64 or any(c not in "0123456789abcdef" for c in data["database_mounts_sha256"])):
    raise SystemExit("invalid recovery database mount digest")
for key in ("version", "phase", "snapshot", "previous", "candidate", "database_id", "database_mounts_sha256"):
    print(data[key])
PY
}

phase5d_clear_recovery_state() {
  local state_file=$1 python_cmd
  python_cmd=$(phase5d_python_command) || return 1
  "$python_cmd" - "$state_file" <<'PY'
import os, pathlib, sys
path = pathlib.Path(sys.argv[1])
try:
    path.unlink()
except FileNotFoundError:
    pass
try:
    fd = os.open(str(path.parent), os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
except OSError:
    if os.name != "nt":
        raise
PY
}

phase5d_release_lock() {
  [[ -n ${PHASE5D_LOCK_DIR:-} ]] || return 0
  local owner boot start identity released_dir
  owner=$(cat "$PHASE5D_LOCK_DIR/owner" 2>/dev/null || true)
  read -r owner boot start <<<"$owner"
  identity=$(phase5d_process_identity "$$") || return 1
  if [[ "$owner" == "$$" && "$owner $boot $start" == "$$ $identity" ]]; then
    released_dir="${PHASE5D_LOCK_DIR}.released-$$-${RANDOM}"
    mv -T -- "$PHASE5D_LOCK_DIR" "$released_dir" || return 1
    rm -f -- "$released_dir/owner"
    rmdir -- "$released_dir" 2>/dev/null || return 1
  fi
  PHASE5D_LOCK_DIR=''
}

phase5d_atomic_switch_link() {
  local target=$1 link=$2 tmp python_cmd
  [[ -d "$target" ]] || { echo "Release target is missing: $target" >&2; return 1; }
  mkdir -p -- "$(dirname -- "$link")"
  tmp="${link}.new.$$"
  rm -f -- "$tmp"
  python_cmd=${PHASE5D_PYTHON:-python3}
  if ! command -v "$python_cmd" >/dev/null 2>&1 && command -v python >/dev/null 2>&1; then python_cmd=python; fi
  "$python_cmd" -c 'import os,sys; target,link,tmp=sys.argv[1:]; os.symlink(target,tmp,target_is_directory=True); os.replace(tmp,link)' "$target" "$link" "$tmp" || { rm -f -- "$tmp"; return 1; }
}

phase5d_restore_release_link() {
  local release_dir=$1 current_link=$2
  phase5d_verify_release "$release_dir" || { echo "Rollback release failed checksum verification: $release_dir" >&2; return 1; }
  phase5d_atomic_switch_link "$release_dir" "$current_link"
}

phase5d_database_guard() {
  local before_id=$1 after_id=$2 before_mounts=$3 after_mounts=$4
  [[ "$before_id" == "$after_id" && "$before_mounts" == "$after_mounts" ]]
}

phase5d_activate_release() {
  local candidate=$1 current_link=$2 previous=$3 validator=$4 activator=$5 journaler=${6:-}
  "$validator" "$candidate" || return 10
  phase5d_verify_release "$candidate" || return 11
  [[ -z "$journaler" ]] || "$journaler" "$candidate" || return 16
  ACTIVATED=1
  phase5d_atomic_switch_link "$candidate" "$current_link" || return 12
  if "$activator" "$candidate"; then return 0; fi
  phase5d_restore_release_link "$previous" "$current_link" || return 13
  "$activator" "$previous" || return 14
  return 15
}

phase5d_create_release() {
  local release_dir=$1 nginx_source=$2 compose_source=$3
  mkdir -- "$release_dir" || return 1
  install -m 0644 -- "$nginx_source" "$release_dir/staging-public-preview.conf" || return 1
  install -m 0644 -- "$compose_source" "$release_dir/compose.public-preview.yaml" || return 1
  (
    cd -- "$release_dir"
    sha256sum staging-public-preview.conf compose.public-preview.yaml >release.sha256
    chmod 0600 release.sha256
  )
}

phase5d_verify_release() {
  local release_dir=$1
  [[ -s "$release_dir/staging-public-preview.conf" && -s "$release_dir/compose.public-preview.yaml" && -s "$release_dir/release.sha256" ]] || return 1
  (cd -- "$release_dir" && sha256sum --status -c release.sha256)
}

phase5d_write_timer_snapshot() {
  local snapshot_dir=$1 active_state=$2 enabled_state=$3 enabled masked mask_scope
  [[ "$active_state" == active || "$active_state" == inactive ]] || { echo "Unsupported Certbot timer ActiveState: $active_state" >&2; return 1; }
  case "$enabled_state" in
    enabled) enabled=yes; mask_scope=none ;;
    enabled-runtime) enabled=yes; mask_scope=none ;;
    disabled) enabled=no; mask_scope=none ;;
    masked) enabled=no; mask_scope=persistent ;;
    masked-runtime) enabled=no; mask_scope=runtime ;;
    *) echo "Unsupported Certbot timer UnitFileState: $enabled_state" >&2; return 1 ;;
  esac
  [[ "$enabled_state" == masked || "$enabled_state" == masked-runtime ]] && masked=yes || masked=no
  [[ "$masked" != yes || "$active_state" == inactive ]] || { echo 'Certbot cannot be both active and masked in a rollback snapshot.' >&2; return 1; }
  printf '%s\n' 2 >"$snapshot_dir/snapshot-version" || return 1
  printf '%s\n' "$active_state" >"$snapshot_dir/certbot-timer-active-state" || return 1
  printf '%s\n' "$enabled" >"$snapshot_dir/certbot-timer-enabled" || return 1
  printf '%s\n' "$masked" >"$snapshot_dir/certbot-timer-masked" || return 1
  printf '%s\n' "$enabled_state" >"$snapshot_dir/certbot-timer-unit-file-state" || return 1
  printf '%s\n' "$mask_scope" >"$snapshot_dir/certbot-timer-mask-scope" || return 1
}

phase5d_restore_timer_state() {
  local snapshot_dir=$1 active active_state enabled masked unit_state mask_scope current_state
  if [[ ! -e "$snapshot_dir/snapshot-version" ]]; then
    [[ ${PHASE5D_ACCEPT_LEGACY_TIMER_SNAPSHOT:-NO} == YES ]] || { echo 'Legacy snapshot lacks enabled/masked timer state; explicit owner acknowledgement is required.' >&2; return 1; }
    active=$(cat "$snapshot_dir/certbot-timer-was-active" 2>/dev/null) || return 1
    [[ "$active" == 0 || "$active" == 1 ]] || return 1
    if [[ "$active" == 1 ]]; then systemctl start certbot.timer || return 1; active_state=active; else systemctl stop certbot.timer || return 1; active_state=inactive; fi
    [[ "$(systemctl show --property=ActiveState --value certbot.timer)" == "$active_state" ]] || { echo 'Legacy snapshot active timer state was not restored.' >&2; return 1; }
    echo 'WARNING: legacy snapshot restored timer active/inactive only; current enabled/masked state was retained because the snapshot never recorded it.' >&2
    return 0
  fi
  [[ $(cat "$snapshot_dir/snapshot-version" 2>/dev/null) == 2 ]] || { echo 'Timer state snapshot version is unsupported.' >&2; return 1; }
  active=$(cat "$snapshot_dir/certbot-timer-active-state") || return 1
  enabled=$(cat "$snapshot_dir/certbot-timer-enabled") || return 1
  masked=$(cat "$snapshot_dir/certbot-timer-masked") || return 1
  unit_state=$(cat "$snapshot_dir/certbot-timer-unit-file-state") || return 1
  mask_scope=$(cat "$snapshot_dir/certbot-timer-mask-scope") || return 1
  [[ "$active" == active || "$active" == inactive ]] || return 1
  [[ "$enabled" == yes || "$enabled" == no ]] || return 1
  [[ "$masked" == yes || "$masked" == no ]] || return 1
  current_state=$(systemctl is-enabled certbot.timer 2>/dev/null || true)
  if [[ "$masked" == yes ]]; then
    [[ "$active" == inactive && "$enabled" == no ]] || { echo 'Snapshot contains an impossible masked/active timer state.' >&2; return 1; }
    systemctl stop certbot.timer || return 1
    systemctl unmask certbot.timer >/dev/null 2>&1 || true
    systemctl unmask --runtime certbot.timer >/dev/null 2>&1 || true
    if [[ "$mask_scope" == runtime ]]; then systemctl mask --runtime certbot.timer || return 1; else systemctl mask certbot.timer || return 1; fi
  else
    if [[ "$current_state" == masked || "$current_state" == masked-runtime ]]; then
      systemctl unmask certbot.timer || return 1
      systemctl unmask --runtime certbot.timer >/dev/null 2>&1 || true
    fi
    case "$unit_state" in
      enabled)
        systemctl disable --runtime certbot.timer >/dev/null 2>&1 || true
        systemctl enable certbot.timer || return 1
        ;;
      enabled-runtime)
        systemctl disable certbot.timer >/dev/null 2>&1 || true
        systemctl enable --runtime certbot.timer || return 1
        ;;
      disabled)
        systemctl disable certbot.timer >/dev/null 2>&1 || true
        systemctl disable --runtime certbot.timer >/dev/null 2>&1 || true
        ;;
      *) echo "Snapshot timer state cannot be restored safely: $unit_state" >&2; return 1 ;;
    esac
    if [[ "$active" == active ]]; then systemctl start certbot.timer || return 1; else systemctl stop certbot.timer || return 1; fi
  fi
  [[ "$(systemctl show --property=ActiveState --value certbot.timer)" == "$active" ]] || { echo 'Restored Certbot timer ActiveState does not match snapshot.' >&2; return 1; }
  current_state=$(systemctl is-enabled certbot.timer 2>/dev/null || true)
  [[ "$current_state" == "$unit_state" ]] || { echo "Restored Certbot timer UnitFileState mismatch: expected=$unit_state actual=$current_state" >&2; return 1; }
}

phase5d_timer_restore_compatibility_check() {
  local snapshot_dir=$1
  if [[ -e "$snapshot_dir/snapshot-version" ]]; then
    [[ $(cat "$snapshot_dir/snapshot-version") == 2 ]] || { echo 'Unsupported timer snapshot version.' >&2; return 1; }
    return 0
  fi
  [[ -s "$snapshot_dir/certbot-timer-was-active" ]] || { echo 'Snapshot has no Certbot timer marker.' >&2; return 1; }
  [[ ${PHASE5D_ACCEPT_LEGACY_TIMER_SNAPSHOT:-NO} == YES ]] || { echo 'Legacy timer snapshot requires explicit owner acknowledgement before any rollback files change.' >&2; return 1; }
}

phase5d_create_snapshot() {
  local snapshot_dir=$1 release_dir=$2 renewal_file=$3 hook_file=$4 active_state=$5 enabled_state=$6 private_compose=$7 private_nginx=$8
  phase5d_verify_release "$release_dir" || { echo 'Previous public release failed checksum verification.' >&2; return 1; }
  install -m 0644 -- "$release_dir/staging-public-preview.conf" "$snapshot_dir/previous-public-preview.conf" || return 1
  install -m 0644 -- "$release_dir/compose.public-preview.yaml" "$snapshot_dir/previous-public-preview-compose.yaml" || return 1
  install -m 0600 -- "$renewal_file" "$snapshot_dir/ravancheck.ir.conf" || return 1
  install -m 0600 -- "$private_compose" "$snapshot_dir/compose.staging.yaml" || return 1
  install -m 0600 -- "$private_nginx" "$snapshot_dir/staging.conf" || return 1
  phase5d_write_timer_snapshot "$snapshot_dir" "$active_state" "$enabled_state" || return 1
  printf '%s\n' "$release_dir" >"$snapshot_dir/previous-release-target" || return 1
  if [[ -f "$hook_file" ]]; then
    install -m 0750 -- "$hook_file" "$snapshot_dir/previous-nginx-reload-hook" || return 1
    printf 'present\n' >"$snapshot_dir/nginx-reload-hook-state"
  else
    printf 'absent\n' >"$snapshot_dir/nginx-reload-hook-state"
  fi
  (
    cd -- "$snapshot_dir"
    files=(snapshot-version previous-public-preview.conf previous-public-preview-compose.yaml ravancheck.ir.conf compose.staging.yaml staging.conf certbot-timer-active-state certbot-timer-enabled certbot-timer-masked certbot-timer-unit-file-state certbot-timer-mask-scope previous-release-target nginx-reload-hook-state)
    [[ $(cat nginx-reload-hook-state) == absent ]] || files+=(previous-nginx-reload-hook)
    sha256sum "${files[@]}" >snapshot.sha256
    chmod 0600 snapshot.sha256
  )
}

phase5d_verify_snapshot() {
  local snapshot_dir=$1 hook_state active_state enabled_state masked_state unit_state mask_scope version
  [[ -s "$snapshot_dir/snapshot.sha256" ]] || return 1
  version=$(cat "$snapshot_dir/snapshot-version" 2>/dev/null || true)
  if [[ -z "$version" ]]; then
    [[ $(cat "$snapshot_dir/certbot-timer-was-active" 2>/dev/null) == 0 || $(cat "$snapshot_dir/certbot-timer-was-active" 2>/dev/null) == 1 ]] || { echo 'Snapshot format is unsupported; preserving it for manual recovery.' >&2; return 1; }
    (cd -- "$snapshot_dir" && sha256sum --status -c snapshot.sha256)
    return $?
  fi
  [[ "$version" == 2 ]] || { echo 'Snapshot format version is unsupported; preserving it for manual recovery.' >&2; return 1; }
  hook_state=$(cat "$snapshot_dir/nginx-reload-hook-state" 2>/dev/null) || return 1
  [[ "$hook_state" == present || "$hook_state" == absent ]] || return 1
  active_state=$(cat "$snapshot_dir/certbot-timer-active-state" 2>/dev/null) || return 1
  enabled_state=$(cat "$snapshot_dir/certbot-timer-enabled" 2>/dev/null) || return 1
  masked_state=$(cat "$snapshot_dir/certbot-timer-masked" 2>/dev/null) || return 1
  unit_state=$(cat "$snapshot_dir/certbot-timer-unit-file-state" 2>/dev/null) || return 1
  mask_scope=$(cat "$snapshot_dir/certbot-timer-mask-scope" 2>/dev/null) || return 1
  [[ "$active_state" == active || "$active_state" == inactive ]] || return 1
  [[ "$enabled_state" == yes || "$enabled_state" == no ]] || return 1
  [[ "$masked_state" == yes || "$masked_state" == no ]] || return 1
  case "$unit_state:$enabled_state:$masked_state:$mask_scope" in
    enabled:yes:no:none|enabled-runtime:yes:no:none|disabled:no:no:none|masked:no:yes:persistent|masked-runtime:no:yes:runtime) ;;
    *) echo 'Certbot timer markers are inconsistent.' >&2; return 1 ;;
  esac
  [[ "$hook_state" != present || -s "$snapshot_dir/previous-nginx-reload-hook" ]] || return 1
  (cd -- "$snapshot_dir" && sha256sum --status -c snapshot.sha256)
}

phase5d_atomic_install() {
  local source=$1 destination=$2 mode=$3 tmp
  tmp="${destination}.phase5d.$$"
  install -m "$mode" -- "$source" "$tmp" || { rm -f -- "$tmp"; return 1; }
  mv -fT -- "$tmp" "$destination" || { rm -f -- "$tmp"; return 1; }
}

phase5d_restore_snapshot_files() {
  local snapshot_dir=$1 renewal_file=$2 hook_file=$3 hook_state
  phase5d_verify_snapshot "$snapshot_dir" || { echo 'Rollback snapshot is missing, incomplete, or has a checksum mismatch.' >&2; return 1; }
  hook_state=$(cat "$snapshot_dir/nginx-reload-hook-state")
  phase5d_atomic_install "$snapshot_dir/ravancheck.ir.conf" "$renewal_file" 0600 || return 1
  if [[ "$hook_state" == present ]]; then
    phase5d_atomic_install "$snapshot_dir/previous-nginx-reload-hook" "$hook_file" 0750 || return 1
  else
    rm -f -- "$hook_file"
  fi
}
