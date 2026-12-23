# PostgreSQL Migration Report

## Configuration

Staging uses PostgreSQL 16.16 with a persistent named volume, no host port, a dedicated database/user, and a randomly generated staging password. Django reads the database URL from a mounted secret file. The Docker PostgreSQL health check uses `pg_isready`; Django readiness checks the database connection.

## Live staging migration

The VPS deployment started with a new empty PostgreSQL volume. All project migrations completed successfully on that database; Django collected 175 static files. PostgreSQL and Django health checks became healthy, and the Django health API returned HTTP 200 through Nginx.

The first Django process could not read file-backed secret files owned as mode 0600 by the deployment user. The backend image runs as UID/GID 999. Its two required secret files were restricted to that UID/GID, the backend container was recreated, and migrations then succeeded. `scripts/generate-staging-secrets.sh` was corrected to keep the host `.secrets/` directory at 0700 and create files readable by the intended non-root container process. The updated script was synchronized to the VPS and passed `bash -n`.

## Data preservation

The active SQLite database was not changed or mounted into containers. Its pre-change private backup and prior aggregate inventory remain local. The staging PostgreSQL volume contains only the schema/migration state; no user, patient, clinic membership, subscription, assignment, submission, token, or authentication data was copied or seeded. No assessment source JSON or production secret was transferred.

Assessment-bank transfer remains a separate reviewed operation. If later authorized, it must preserve assessment/version/question/option IDs and every historical version, while excluding source JSON, creator identities and private patient data. This transfer was not executed under the current synthetic-only staging scope; host-key verification was not the blocker.

## Test evidence and limitations

- Live staging: PostgreSQL `pg_isready` succeeded; all migrations and static collection succeeded; PostgreSQL and Django health checks were healthy.
- Latest existing local regression: backend 166 passed/4 PostgreSQL-only skipped; six targeted PostgreSQL tests passed, including concurrency checks. The full PostgreSQL test profile ran 166 tests and ended with three `connection is closed` errors. One is traced to `response.close()` firing Django's `request_finished` connection cleanup during a `TestCase` atomic transaction before a later ORM query. That test class was changed to `TransactionTestCase`, but the corrected run was not verified. The other two causes remain unknown.
- No live PostgreSQL concurrency/load test, schema diff against SQLite, encrypted backup, or restore was performed. The live staging DB has no patient/application records.
