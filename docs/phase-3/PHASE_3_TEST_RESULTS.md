# Phase 3 test results

**Executed:** 2026-12-18, local development workspace.

| Check | Result |
|---|---|
| Django full suite: `.venv\Scripts\python.exe manage.py test --settings=config.settings.test` | Pass: 151 tests, 4 skipped; system check reported no issues |
| Django targeted assignment and organization suite | Included in full run; result ownership, access windows, answers, media and comparison tests pass |
| Django `check` | Pass: no issues |
| Django `makemigrations --check --dry-run` | Pass: no changes detected |
| Frontend Vitest `bun run test` | Pass: 267 tests in 18 files |
| Frontend TypeScript `bun x tsc --noEmit` | Pass |
| Frontend production build `bun run build` | Pass; Vite/Nitro completed |
| Database integrity/preservation comparison | Pass: active/backup integrity `ok`; all 53 table row counts match; all 13 assessment source hashes match persisted import records |
| Local start/stop scripts | Pass in one invocation: Django health, frontend home, frontend proxy health and Admin login responded; CSRF cookie was set and tokenless POST returned 403; both recorded services stopped |
| Occupied-port protection | Pass: start script rejected occupied port 8000 and preserved the existing listener. The execution session denied CIM/netstat listener-owner visibility, so PID/name identification could not be verified here. |
| Live browser / host PostgreSQL | Not verified: browser surface unavailable in this session; four PostgreSQL-only tests skipped on SQLite |

Vitest emits expected development payment denial/conflict/not-found log lines in its isolated tests. Vite prints a non-blocking `vite-tsconfig-paths` migration notice. Neither changed the exit status.

No live browser, host PostgreSQL or deployed environment was tested. Four Django tests are skipped by the existing database feature guards. The build emitted a non-blocking `vite-tsconfig-paths` migration notice. The media inventory showed 8 PNG files; all were left untouched and no content was opened.
