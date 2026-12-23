# Phase 2 Test Results

Run date: 2026-12-18

| Check | Result | Details |
|---|---|---|
| Full backend suite | Pass on SQLite | 145 passed; 4 PostgreSQL-only tests skipped; 6.6 seconds (latest rerun) |
| Django system check | Pass | `manage.py check --settings=config.settings.test`; no issues |
| Migration consistency | Pass | `makemigrations --check --dry-run`; no changes detected |
| Frontend Vitest | Pass | 265 tests across 18 files |
| TypeScript | Pass | `bun x tsc --noEmit` |
| Build | Pass | `bun run build`; informational `vite-tsconfig-paths` deprecation notice |
| Admin-to-API | Pass | Django test-client integration for public content and owner-scoped dashboard/auth flows |
| Destination validation | Pass | Unregistered routes and `javascript:` destinations rejected |
| Migration/data integrity | Pass on SQLite | Migrations through `content.0010` applied; integrity `ok`; assessment aggregates unchanged from backup; all 13 source hashes match |
| Admin JavaScript | Pass | Every editor script passed `node --check` |
| Host PostgreSQL | Not verified | Four PostgreSQL-only tests skipped on SQLite; local PostgreSQL could not bind in this host |
| Live browser/SSR HTTP | Not verified | Loopback/browser access timed out or was denied; test-client coverage is not equivalent |

An initial frontend regression run exposed incorrect use of `visibleSorted` for business hours, which do not have a visibility flag. The adapter now sorts those rows by `order`. The latest full regression run passes all 265 tests; TypeScript/build also pass. Navigation groups and parent-ID API behavior have a dedicated backend integration case.

The four skips require PostgreSQL; no tests were removed or weakened. See `DATA_MIGRATION_AND_BACKUP_REPORT.md` for backup details.
