#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PLATFORM="${STAGING_TARGET_PLATFORM:?Set STAGING_TARGET_PLATFORM after the read-only VPS architecture audit (linux/amd64 or linux/arm64)}"
case "$PLATFORM" in linux/amd64|linux/arm64) ;; *) echo "Unsupported target platform: $PLATFORM" >&2; exit 2 ;; esac
docker info >/dev/null
docker buildx version >/dev/null
mkdir -p .image-export
chmod 0700 .image-export
ARCH="${PLATFORM##*/}"
ARCHIVE=".image-export/ravancheck-phase5-$ARCH.tar"
PYTHON_BASE_IMAGE="${PYTHON_BASE_IMAGE:-public.ecr.aws/docker/library/python:3.12.16-slim-bookworm}"
NODE_BASE_IMAGE="${NODE_BASE_IMAGE:-public.ecr.aws/docker/library/node:26.15.1-bookworm-slim}"
docker buildx build --platform "$PLATFORM" --build-arg "PYTHON_BASE_IMAGE=$PYTHON_BASE_IMAGE" --load --tag ravancheck/backend:phase5 ./backend
docker buildx build --platform "$PLATFORM" --build-arg "NODE_BASE_IMAGE=$NODE_BASE_IMAGE" --load --tag ravancheck/frontend:phase5 ./frontend
docker save --output "$ARCHIVE" ravancheck/backend:phase5 ravancheck/frontend:phase5
chmod 0600 "$ARCHIVE"
sha256sum "$ARCHIVE"
echo "Copy this image archive only after confirming the VPS architecture and host fingerprint."
