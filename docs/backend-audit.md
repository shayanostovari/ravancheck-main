# Source and backend audit

## Product and frontend

MASTER_SPEC.md and CODEX_GOAL.md were read in full. The existing React 19, TypeScript, TanStack Start/Router/Query, Vite 8, Tailwind 4, Zod 4 and Vitest application remains in place. Historical Lovable documents were retained. The approved RTL/Persian UI was not redesigned.

## Implemented backend

The formerly empty backend is a modular Django 5.2.20 and DRF project with SQLite development/test settings and PostgreSQL production settings. Apps cover custom mobile accounts, CMS/editorial content, versioned assessments/importer, patients/private files, assignments/runner/submissions, subscriptions/clinics, support, notifications and core dashboard content. Migrations extend through organizations migration 0003. Authentication uses Django sessions and CSRF. Clinical publishing remains gated.

Every registered Django Admin model, including the built-in auth.Group permission editor, is platform-superuser-only. Regression tests verify fully permissioned staff receive 403 and platform superusers receive 200 on each model changelist. Support attachment downloads are limited to ticket owners or platform superusers.

## Assessment inventory and import

The 13 private source JSON files contain 13 forms, 510 questions and 2,088 options. Schema details and per-file counts are in assessment-json-schema-audit.md. A full command-line dry-run validated the corpus together; the SQLite DB hash remained unchanged. A read-only aggregate confirms all imported versions remain draft/non-executable. The importer binds Admin confirmation to a per-preview token and enforces shared aggregate resource caps. Source media schema was not present.

## Frontend integration

Django adapters cover authentication/account, public editorial content, assessment catalog, patients/documents, assignments, runner, honest unavailable-results list, subscription plans/quotes/transactions, support and scoped read-only clinic metadata. Sensitive clinic data and report/answer/PDF/comparison access remain disabled. The analysis engine is absent and untouched.

## Verification and limitations

Latest SQLite backend suite: 81 passed, 4 PostgreSQL-only tests skipped. Latest fresh PostgreSQL 18.4 suite: 85 passed with concurrency enabled and migrations applied. Frontend: 261 tests passed across 18 files, TypeScript and production client/SSR builds passed. A fresh 351-file production output scan found none of 17 checked synthetic/account/runner markers, source paths or Lovable telemetry markers. A broader phrase scan found generic Persian labels in development-only preview UI chunks; tests confirm preview is disabled in production and fixtures are dynamically imported only behind literal DEV guards. Django system checks, migration check and dependency check passed. Auth API error payloads now use runtime Zod validation; malformed field errors and retry hints fail closed.

The built worker was exercised in-process with synthetic Django-shaped responses; host-denied loopback browser/HTTP sockets still prevent live SSR verification. The owner's actual canonical origin, external WAF/proxy controls, hosted PostgreSQL/load, legal/privacy/licensing decisions and live providers remain unavailable or deferred. Whole-project ESLint reports 591 Prettier errors and 40 React Refresh warnings; changed frontend modules pass targeted checks.

Workspace root has no .git directory; Git status or commit evidence is unavailable.
