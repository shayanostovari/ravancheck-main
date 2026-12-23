#!/usr/bin/env bash
set -euo pipefail

: "${STAGING_BACKUP_IDENTITY:?Set STAGING_BACKUP_IDENTITY to a protected LOCAL age identity path}"
ARCHIVE="${1:?Usage: STAGING_BACKUP_IDENTITY=/local/path/identity age restore-staging-isolated.sh backup.tar.gz.age}"
command -v age >/dev/null
command -v docker >/dev/null
[[ -r "$STAGING_BACKUP_IDENTITY" && -r "$ARCHIVE" ]] || { echo "Identity and archive must be readable locally." >&2; exit 2; }
WORK="$(mktemp -d "${TMPDIR:-/tmp}/ravancheck-restore.XXXXXXXX")"
chmod 0700 "$WORK"
SUFFIX="$RANDOM-$$"
CONTAINER="ravancheck-restore-$SUFFIX"
VOLUME="ravancheck-restore-db-$SUFFIX"
cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  docker volume rm "$VOLUME" >/dev/null 2>&1 || true
  rm -rf -- "$WORK"
}
trap cleanup EXIT INT TERM

age -d -i "$STAGING_BACKUP_IDENTITY" -o "$WORK/database.tar.gz" "$ARCHIVE"
if tar -tzf "$WORK/database.tar.gz" | grep -Eq '(^/|(^|/)\.\.(/|$))'; then
  echo "Backup archive contains an unsafe path; refusing to extract it." >&2
  exit 2
fi
mapfile -t MEMBERS < <(tar -tzf "$WORK/database.tar.gz")
[[ "${#MEMBERS[@]}" == 1 && "${MEMBERS[0]}" == database.dump ]] || { echo "Unexpected backup contents; expected database.dump only." >&2; exit 2; }
tar -C "$WORK" -xzf "$WORK/database.tar.gz"
docker volume create "$VOLUME" >/dev/null
docker run -d --name "$CONTAINER" -e POSTGRES_PASSWORD=restore-only -e POSTGRES_USER=restore \
  -e POSTGRES_DB=restore -v "$VOLUME:/var/lib/postgresql/data" public.ecr.aws/docker/library/postgres:16.16-bookworm >/dev/null
for _ in $(seq 1 60); do docker exec "$CONTAINER" pg_isready -U restore -d restore >/dev/null 2>&1 && break; sleep 2; done
docker cp "$WORK/database.dump" "$CONTAINER:/tmp/database.dump"
docker exec "$CONTAINER" pg_restore -U restore -d restore --no-owner --no-acl /tmp/database.dump
docker exec "$CONTAINER" psql -U restore -d restore -Atc "SELECT current_database() || ':' || count(*) FROM django_migrations;"
echo "Isolated database restore completed in a disposable local container; active staging and media were not changed."
