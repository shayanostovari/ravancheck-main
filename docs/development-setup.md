# Local development setup (Windows PowerShell)

## Requirements

- Python 3.12.10 (project venv is `backend/.venv`), Bun 1.4.5, and installed frontend lockfile dependencies.
- The default local database is SQLite; `manage.py migrate` creates it and no database service needs to be started. PostgreSQL is the deployment target. Four PostgreSQL-specific locking/concurrency tests require a local PostgreSQL connection; they are skipped on SQLite.

## Backend

```powershell
cd D:\RavanCheck\backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py createsuperuser
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

Keep `DATABASE_URL=` blank in `backend/.env` to use local SQLite. The local development SMS/payment providers are synthetic. Do not copy production credentials or patient data into this environment. Run `createsuperuser` interactively with the owner's authorized platform mobile number and a unique password; do not pass the password on the command line. Store the resulting credentials securely and keep the development server bound to loopback. The Django Admin is available at `http://127.0.0.1:8000/admin/`. Use only a disposable local database.

For Vite's current local port, the example file sets the exact CSRF trusted origins `http://localhost:8080,http://127.0.0.1:8080`. `config.settings.development` also adds these two exact loopback origins if the local env file has older entries. Keep CSRF middleware enabled; do not set wildcard origins. The frontend proxies `/api`, `/admin` and `/media/public/` to `DJANGO_ORIGIN`; it does not proxy private media.

For PostgreSQL-specific local verification, use a separately initialized disposable cluster and a least-privilege application role. Example PowerShell commands for an installed PostgreSQL 18 distribution (change `$pgBin` if installed elsewhere):

```powershell
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
$pgData = Join-Path $env:LOCALAPPDATA 'RavanCheck\postgres'
New-Item -ItemType Directory -Force (Split-Path $pgData) | Out-Null
& "$pgBin\initdb.exe" -D $pgData -U postgres --auth=scram-sha-256 -W --encoding=UTF8
& "$pgBin\pg_ctl.exe" -D $pgData -o '-h 127.0.0.1 -p 5432' -w start
& "$pgBin\createuser.exe" -h 127.0.0.1 -p 5432 -U postgres --pwprompt --no-superuser --no-createdb --no-createrole ravancheck_dev
& "$pgBin\createdb.exe" -h 127.0.0.1 -p 5432 -U postgres --owner=ravancheck_dev ravancheck_dev
```

Set `DATABASE_URL` only in the ignored local `backend/.env`, using the role password and URL-encoding special characters. Then run `manage.py migrate`. Stop this disposable server when done:

```powershell
& "$pgBin\pg_ctl.exe" -D $pgData -m fast -w stop
```

CMS public images and legal PDFs are served from `/media/public/` through a path-restricted Django view. Private patient/support files are available only from their authenticated owner-scoped API routes; do not expose the whole `MEDIA_ROOT` through a static server.

Assessment Admin records also support an optional public catalog cover with required alt text. It is stored separately from private version covers and runner question/option imagery. Imported assessments remain draft and non-executable; a cover does not publish or authorize a form.

Assessment source imports are drafts. Inspect first with:

```powershell
.\.venv\Scripts\python.exe manage.py import_assessments --help
.\.venv\Scripts\python.exe manage.py import_assessments --dry-run "..\assessment_sources\New Text Document (16).json"
```

For durable Admin workflow, sign in as the platform superuser and use «وارد کردن آزمون از فایل JSON» to upload one or more files, inspect the preview/errors and explicitly confirm draft import. Reconfirm after replacing an upload; an older preview token cannot confirm changed content. Never publish or make a form executable without approved review. Importer test evidence and current corpus counts are in `docs/test-results.md` and `docs/assessment-json-schema-audit.md`.

### Synthetic acceptance data (development only)

After migrations and before or after starting Django, choose a **new synthetic mobile number not already used by any account** and run:

```powershell
cd D:\RavanCheck\backend
$syntheticPsychologistMobile = Read-Host 'Synthetic development psychologist mobile'
.\.venv\Scripts\python.exe manage.py setup_local_acceptance --psychologist-mobile $syntheticPsychologistMobile
```

The command is idempotent for its own marked synthetic account only. It refuses to modify ordinary existing accounts, accounts with a different role, visible plans, expired fixture subscriptions, inactive memberships or conflicting assessment codes. It creates an unusable-password psychologist, one synthetic patient, a hidden active development subscription, a hidden category and a three-question non-clinical assessment. No imported assessment is edited. The synthetic version is executable only when `DEBUG` and `ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION` are both enabled and the assessment code/marker match. Never run this command with production settings or production account numbers.

Set a local password interactively; the command never creates a default password:

```powershell
.\.venv\Scripts\python.exe manage.py changepassword $syntheticPsychologistMobile
```

To prepare the optional manager and four clinic psychologists, supply fresh synthetic numbers using `--clinic-manager-mobile` and `--clinic-psychologist-mobiles $member1 $member2 $member3 $member4`; the command creates a separate read-only manager role, four active memberships and an admin-managed development clinic subscription. Run `changepassword` interactively for each login. `--include-support-category` creates a hidden/inactive development category; a superuser must explicitly show/activate it for local ticket testing. See the Persian workflow in `docs/MANUAL_ACCEPTANCE_TESTS.md`.

Known-assignment runner requests are limited in the database. Prune idle rate-limit rows periodically (for example, once per day):

```powershell
.\.venv\Scripts\python.exe manage.py prune_token_rate_windows
```

OTP request windows store only a mobile-scoped HMAC shared across login, registration and recovery, never the submitted mobile. Prune expired windows periodically as well:

```powershell
.\.venv\Scripts\python.exe manage.py prune_otp_request_windows
```

OTP challenges and authentication contexts expire quickly and retain mobile numbers. Purge expired or consumed auth artifacts after their 24-hour operational retention window:

```powershell
.\.venv\Scripts\python.exe manage.py prune_expired_auth_data
```

Unknown tokens are not stored in rate-limit buckets; a production reverse proxy/WAF must rate-limit `/api/v1/runner/` requests and public OTP/contact request traffic. Verify that trusted client IP handling is correct at the proxy. The OTP database quota serializes per-mobile requests, but is not a substitute for edge/IP throttling.

## Frontend

```powershell
cd D:\RavanCheck\frontend
bun install --frozen-lockfile
$env:DJANGO_ORIGIN = 'http://127.0.0.1:8000'
bun run dev -- --host 127.0.0.1
```

Open the Vite URL printed in that terminal. Use another terminal for checks:

```powershell
cd D:\RavanCheck\frontend
bun x tsc --noEmit
bun run test
bun run build
```

Run the backend and frontend commands in separate PowerShell windows. `DJANGO_ORIGIN` provides the backend origin to server-side Django loaders and Vite's `/api` and `/admin` proxy. Leave preview flags disabled unless intentionally using synthetic preview fixtures. Set `VITE_SITE_URL` only when the owner has approved the canonical public origin; it is not needed for local browsing. Production adapters fail closed. Local SSR HTTP verification requires a host that permits loopback sockets.

`bun run build` and `bun run build:dev` explicitly select `NITRO_PRESET=node-server` through the repository build wrapper. Before writing `.output`, the wrapper checks whether a Node SSR process is using `.output/server/index.mjs` and refuses to build if process inspection fails or the artifact is active. To run only this non-writing preflight, use `bun run build --preflight-only`. Do not invoke raw `vite build` for local SSR. Keep a running server's artifact unchanged; use a separately versioned output/release directory for any future side-by-side build workflow.

For a managed local start/stop from a normal interactive PowerShell window at `D:\RavanCheck`, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` only if local scripts are blocked, then `.\scripts\start-local.ps1`. It checks backend health, frontend home/proxy and Admin login, including that a tokenless Admin POST is rejected by CSRF. Stop only the recorded services with `.\scripts\stop-local.ps1`. The scripts do not run migrations, create accounts or stop unrecorded processes. Occupied ports prevent startup; the owner PID/name is reported when Windows exposes it through its network providers. See `local-startup-troubleshooting.md` for the execution-sandbox limitation and troubleshooting details.

When loopback HTTP is permitted, verify the local backend and Admin from a third terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health/
Invoke-WebRequest http://127.0.0.1:8000/admin/ -Method Get
```

Then open the Vite URL from the terminal and exercise public pages, sign-in, patient create/edit, assignment/runner with synthetic data, support and account screens. The current restricted host timed out on HTTP loopback; these live checks are documented for a host where sockets/browser access work and are not marked verified here.

## Production settings

Production requires `DJANGO_SECRET_KEY`, PostgreSQL `DATABASE_URL`, and `DJANGO_ALLOWED_HOSTS`; it enforces HTTPS/security cookie settings and rejects development/test SMS or payment providers. Run `manage.py check --deploy` with a synthetic local environment before deployment planning. This project has not been deployed or approved for real users.
