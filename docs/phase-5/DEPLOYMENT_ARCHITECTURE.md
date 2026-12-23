# Deployment Architecture

## Services

`compose.staging.yaml` defines four pinned services: Nginx `1.30.9-alpine`, Django/Gunicorn on Python `3.12.16-slim-bookworm`, PostgreSQL `16.16-bookworm`, and the TanStack Start Node SSR runtime on Node `26.15.1-bookworm-slim`. Frontend assets are built in a separate Bun `1.4.5` stage using the existing `bun.lock`; the lockfile is retained.

Compose declares Nginx as the sole host-mapped service at `127.0.0.1:18080`; PostgreSQL, backend, and frontend have no host port. All four services use an internal bridge network. On the deployed VPS, Docker did not create an effective host listener for that mapping on the internal-only bridge. The host can reach the Nginx container IP, so private browser access is provided by an SSH tunnel to the current Nginx bridge IP at port 8080. The Persian runbook resolves that IP dynamically. UFW permits inbound SSH 38222 only. Persistent volumes are separate for PostgreSQL, static files, public media, private assessment media and private patient media. Nginx only proxies `/media/public/`; `/media/` otherwise returns 404.

## Resource ceilings

Declared service caps total 1,152 MiB RAM and 0.95 CPU: database 384 MiB/0.35 CPU; backend 320 MiB/0.35 CPU; frontend 384 MiB/0.20 CPU; Nginx 64 MiB/0.05 CPU. PostgreSQL uses `max_connections=20`, `shared_buffers=96MB`, and `work_mem=4MB`. These are conservative starting limits, not measured performance results. They must be adjusted only after observing the actual VPS and workload.

## Request and privacy flow

- `/api/` and `/admin/` → Django/Gunicorn.
- `/media/public/` → Django's explicit public-asset view.
- `/static/` → read-only static volume.
- all other routes → TanStack Node SSR.
- private `/media/` paths are not served by Nginx.

Access logs omit request paths and query strings to avoid capturing runner tokens; runner/assessment error logging is suppressed at Nginx. Staging adds noindex headers; API and SSR responses are no-store. Preview flags are false in the frontend image build. Django staging settings require a secret key and PostgreSQL, and reject active SMS/payment providers. Clinical assessment versions are blocked even if a clinical flag is present; only an explicitly marked hidden synthetic acceptance fixture is eligible for the staging runner.

## Deployment status

Prepared Linux amd64 images were deployed to the live Ubuntu 24.04 VPS without rebuilding. PostgreSQL migrations, 175 static files, four-service health checks, Django API health, Persian RTL SSR, robots and private-media 404 were verified. Browser access over the private SSH tunnel was verified. Independent Liara host verification is deferred under the owner's staging-only exception and remains mandatory before production. DNS/TLS, public access, backup/restore acceptance, Admin/tenant/clinical acceptance, and the full PostgreSQL regression suite remain incomplete.
