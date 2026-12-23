# RavanCheck local startup and troubleshooting (Windows)

## Current diagnosis

Checked from the Codex execution environment on 2026-12-17:

- Python 3.12.10, project virtualenv, Bun 1.4.5, Node 24.18.0, backend `.env`, SQLite DB and frontend `node_modules` are present. `manage.py check` passes.
- The effective development database is the existing SQLite file (`DATABASE_URL` is unset); no separate PostgreSQL service is required for local browsing. No database reset or migration was performed for this startup task.
- No HTTP proxy environment variables were configured. `localhost` resolves to `::1` and `127.0.0.1`.
- No listener was visible on ports 8000, 8080 or 5432 and no process conflict was observed. CIM process inventory was denied by the execution environment.
- Starting both services through `scripts/start-local.ps1` succeeded inside that single command invocation: it received successful HTTP responses for backend health, frontend home, frontend-proxied health, and Admin login; it also verified the Admin CSRF cookie and that a tokenless POST returned HTTP 403. This is command-scoped HTTP evidence only, not a browser-accessible service.
- Once that command ended, a separate PowerShell invocation could no longer connect (`HttpRequestException`/connection refused), `netstat` showed no listener, and the actual in-app browser reported `net::ERR_CONNECTION_REFUSED`. The sandbox assigns a different isolated `%TEMP%` directory to each command invocation; the PID/log directory from the startup invocation was no longer visible to the next invocation. Vite/direct shell sessions also could not be reached from the browser. The evidence confirms a sandbox process/loopback boundary; the service is **not running for the owner's browser** from this environment.
- A temporary ephemeral loopback bind from Python succeeded, so the exact limitation is not a blanket inability of Python to bind any socket. Do not infer that Windows itself or the fixed ports are blocked. The owner should run the supplied scripts in a regular interactive Windows PowerShell process outside the Codex sandbox. No Django source/config defect was identified by `manage.py check`.

No application source, DB record, imported assessment, or environment secret was changed. Do not treat this sandbox's timeout as proof that the same ports are blocked in a normal Windows PowerShell session.

## Start locally in normal Windows PowerShell

Open PowerShell in `D:\RavanCheck` and run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\start-local.ps1
```

The script checks that ports 8000 and 8080 are available, starts Django with `config.settings.development` bound to loopback, waits for its real health response, starts TanStack Start with `DJANGO_ORIGIN=http://127.0.0.1:8000`, then checks the homepage, proxied health, Admin login and CSRF rejection. It does **not** run migrations, create an administrator, alter records, install packages, or connect external services. In a normal interactive Windows session it leaves both servers running after the HTTP checks pass. This sandbox's process supervisor terminates or isolates detached children when its command ends, so the successful in-sandbox run did not leave services accessible to the separate browser. Logs and a PID record are stored in `%TEMP%\RavanCheck\local-dev\` for the same normal PowerShell session.

URLs after successful startup:

- Public homepage: <http://127.0.0.1:8080/>
- Django Admin: <http://127.0.0.1:8000/admin/>
- Psychologist dashboard: <http://127.0.0.1:8080/dashboard>
- Clinic manager dashboard: <http://127.0.0.1:8080/clinic>
- Backend health: <http://127.0.0.1:8000/api/v1/health/>
- Frontend-to-backend proxy health: <http://127.0.0.1:8080/api/v1/health/>

Role routes may redirect to login; sign in using an existing authorized development account. A read-only count in this workspace found two accounts, including one superuser/staff account, so use the existing administrator credentials; no duplicate administrator was created. If the owner changes databases and no administrator exists, confirm that database's account inventory before using the interactive `createsuperuser` instructions in `docs/development-setup.md`.

## Stop and restart

Stop only the processes recorded by the startup script:

```powershell
.\scripts\stop-local.ps1
```

Start again with `.\scripts\start-local.ps1`. If a port is already in use, the script stops before launching and identifies the PID/name when Windows exposes the listener through its network providers. In restricted sessions those providers may hide the owner; the script still rejects the collision and leaves the existing listener untouched. It never kills untracked processes. Review `%TEMP%\RavanCheck\local-dev\django-error.log` or `vite-error.log` if readiness fails.

## Admin and CSRF checks

Open `/admin/`; the startup script confirms that `/admin/login/` returns HTTP 200. CSRF middleware stays enabled. For a non-mutating check from PowerShell, GET the Admin login form and then submit an empty POST without its CSRF form token; Django should return HTTP 403. Never disable CSRF to work around a failed request. The allowed development origins are the exact loopback origins on ports 5173 and 8080; do not add wildcards. The app's current Vite port is 8080.

The startup script verifies proxy health from port 8080. It does not submit credentials, log into Admin, or change user accounts. Development OTP is available only under development settings and remains synthetic; no SMS is sent.

## If it still fails outside this sandbox

1. Read the script's exact port/log error.
2. Confirm no VPN/proxy or Windows policy intercepts `127.0.0.1`; do not change firewall/security settings without the device owner.
3. Keep `backend/.env` local and private. Leave `DATABASE_URL` blank for the existing SQLite configuration unless intentionally using a separately approved development database.
4. Do not run `flush`, delete `db.sqlite3`, reset the database, or activate imported clinical assessments.
5. Send the sanitized error text and HTTP status only; never send `.env`, passwords, OTPs, patient information or assessment source contents.
