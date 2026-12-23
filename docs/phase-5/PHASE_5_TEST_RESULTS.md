# Phase 5 Test Results

## Phase 5C live staging update — 2026-12-19

| Check | Result | Evidence |
|---|---|---|
| Empty-home diagnosis | **Confirmed** | Live public API 200 with zero home sections/navigation/plans/categories and no site logo; SSR 200, 10,691 bytes RTL; live database counts confirm zero CMS/config rows |
| Encrypted DB backup / restore | **Pass after targeted hardening** | age v1.4.0 DB-only ciphertext; one initial `pg_restore` attempt saw PostgreSQL shutting down (trigger unknown); readiness/temporary ACL hardened; two subsequent isolated PostgreSQL 16 restores passed, 54 migrations each; active staging DB unchanged |
| Password auth and sessions | **Pass** | Three synthetic account password logins and session reads returned 200; three distinct session cookies |
| CSRF | **Pass** | Password login POST without CSRF token returned 403 |
| Dashboard and role isolation | **Pass** | Psychologist dashboard 200; clinic overview/member list 200; out-of-clinic detail 404; wrong-role dashboard/clinic APIs 403 |
| Live service health/resources | **Pass** | All four services healthy; ~243 MiB container RAM, 11 GiB free disk, ~1.0 GiB host RAM available |
| Approved website configuration import | **Blocked by source availability; no import attempted** | Local approved CMS/media/logo source absent; only review-required or hidden synthetic category/plan metadata was present |

The exact owner handoff and superuser command are in `PHASE_5C_REPORT.md`. Registration, SMS, payments, and analysis remain disabled/unconnected. Independent Liara host verification remains deferred.

| Check | Result | Evidence |
|---|---|---|
| Backend full regression (`manage.py test --settings=config.settings.test`) | **Pass:** 166 passed, 4 skipped | Latest run exit 0; Django system check clean; skips are PostgreSQL feature-dependent |
| Staging synthetic fixture gate + roundtrip | **Pass:** included in full suite | DEBUG=False; clinical executable flag is blocked; only marked `synthetic-acceptance-*` fixture allowed; assignment, runner submit and replay produce exactly one submission |
| Frontend Vitest | **Pass:** 267 tests, 18 files | `bun run test`, exit 0 |
| TypeScript | **Pass** | `bun x tsc --noEmit`, exit 0 |
| Django standard system check | **Pass** | test settings, no issues |
| Migration drift | **Pass** | `makemigrations --check --dry-run`, no changes |
| Django staging settings check | **Pass, config-only** | synthetic secret/URL; no PostgreSQL connection |
| Active SQLite preservation | **Pass** | Read-only `quick_check=ok` for active DB and pre-change backup; both have 54 tables and matching aggregate counts |
| Node-server frontend build | **Pass** | `RAVANCHECK_NITRO_PRESET=node-server`, previews false, `VITE_SITE_URL=http://localhost:18080`; Windows/Bun build passed |
| Django health/public-content HTTP | **Pass, local only** | Temporary read-only development server on `127.0.0.1`; health and public content returned 200 and queried existing SQLite |
| Linux deployment image build | **Pass, linux/amd64** | Both backend and Node SSR images built using pinned official-image mirrors; archive `.image-export/ravancheck-phase5-amd64.tar` created (SHA-256 `5E54C9B8A3FB53C3E0A3E4044C01BA52BFF1E79CCDFB75936955DDFBD8CD4D53`) |
| PostgreSQL migration / static collection | **Pass, isolated local stack** | All migrations applied to a new scratch PostgreSQL volume; 175 static files collected |
| Compose service health | **Pass, isolated local stack** | PostgreSQL, Django/Gunicorn, Node SSR, and Nginx all reached healthy; Nginx `-t` passed |
| TanStack SSR and Django API integration | **Pass, isolated local stack** | Homepage returned 200 HTML (`lang=fa`, `dir=rtl`); `/api/v1/health/` and `/api/v1/public/content/` returned 200 through Nginx |
| Sitemap / robots / static | **Pass, isolated local stack** | `/sitemap.xml`, `/robots.txt`, and `/static/admin/css/base.css` returned 200 |
| Nginx privacy boundaries | **Pass, isolated local stack** | Nginx publishes only `127.0.0.1:18081`; noindex header observed; `/media/patients/private-test.jpg` returned 404 |
| PostgreSQL concurrency regression | **Pass, targeted** | Six targeted tests passed, including OTP reservation, concurrent import, checkout idempotency, and runner single-submission locking |
| Full PostgreSQL regression | **Incomplete / failing** | With test profile and test/source mounts corrected, 166 tests ran and 3 ended with `connection is closed`. One confirmed root cause: explicit `response.close()` emits `request_finished`; Django closes the PostgreSQL connection during a `TestCase` atomic transaction, after which that test queries ORM. The class was changed to `TransactionTestCase`, but verification was interrupted. The other 2 errors remain undiagnosed. Six targeted PostgreSQL tests passed separately; the SQLite suite remains 166 passed/4 PostgreSQL-only skipped |
| Local smoke host loopback port probe | **Failed / isolated-stack limitation** | The Windows Docker Desktop host could not connect to its reported `127.0.0.1:18081` binding; the internal container probes passed |
| Live VPS container health | **Pass** | PostgreSQL, Django/Gunicorn, TanStack SSR, and Nginx all reached healthy after fresh-schema migrations and `collectstatic` copied 175 files |
| File-backed Django secrets | **Pass after correction** | Initial mode 0600 source files were unreadable by image UID 999. The backend files were restricted to UID/GID 999, backend container recreated, and migrations then succeeded. `generate-staging-secrets.sh` now uses an owner-only directory and container-readable files; updated remote script passed `bash -n` |
| Live VPS API / SSR integration | **Pass** | Nginx health and `/api/v1/health/` returned 200; homepage returned Persian RTL HTML with 200; robots returned 200 |
| Live VPS private media boundary | **Pass** | `/media/patients/private-test.jpg` returned 404 through Nginx |
| Live VPS host port forwarding | **Host mapping unavailable; SSH tunnel pass** | Compose records a loopback host binding, but Docker's internal-only bridge did not create an effective host listener. SSH forwarding directly to Nginx's current bridge IP returned the page in the browser at `http://127.0.0.1:18080/` |
| Live VPS resource sample | **Pass, point-in-time** | About 225 MiB container RAM / 1,152 MiB caps; 1.1 GiB host RAM available; 256 MiB swap used; 11 GiB disk free |
| Live VPS ingress policy | **Pass, private staging** | UFW allows SSH 38222 only; backend, frontend and database have no host ports; no public app URL/DNS/TLS was created |
| CSS and favicon delivery | **Pass, local Node server** | CSS and favicon returned 200 before Docker runtime validation |
| Referenced Lovable-managed logo asset | **Fail / source unavailable locally** | Homepage HTML points at the preview asset route `__l5e`; no source image bytes are present in workspace and that route returned 404 from Node. The approved visual design was not replaced; owner-provided asset or supported production asset URL is needed |
| Docker Compose parse | **Pass** | `docker compose config --quiet` using generated random smoke-test secret files; they were removed afterward |
| Deployment script parsing | **Pass** | Bash `-n` for all seven shell scripts; PowerShell AST parse for the host verification helper |
| Backup encryption / isolated restore (initial deployment checkpoint) | **Not run at that checkpoint; superseded by Phase 5C** | See Phase 5C live staging update above |
| Independent Liara host verification | **Deferred** | Owner explicitly authorized use of the existing pinned host fingerprint for private staging only. `StrictHostKeyChecking=yes` remained enabled and unexpected changes were not accepted; Liara verification is required before production |

Phase 5C verified deployed password authentication, session cookies, CSRF enforcement, dashboard APIs, clinic scoping, and database-only backup/isolated restore as listed above. Clinical workflow acceptance, public ingress, and production readiness are not claimed. No full code regression suite was rerun during Phase 5C. The full PostgreSQL regression still has three `connection is closed` errors; one cause is established and two remain unknown as described above.

After the smoke checks, only the task-created containers and network were stopped/removed. The five `ravancheck-phase5-smoke_*` volumes remain locally; no existing project or volume was touched. Temporary generated secret files and the scratch `.env` were removed.
