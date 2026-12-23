# Remaining Limitations

## Production and trust boundary

- Independent verification of the ED25519 fingerprint by Liara is deferred, not completed. The owner explicitly allowed the existing pinned fingerprint for private staging only. Independent verification remains mandatory before production, public access, DNS/TLS publication, transfer of confidential assessment materials, real patient data, or production secrets.
- The staging site is available only through SSH. UFW permits inbound TCP 38222 only. Public registration is disabled; SMS/payment providers are unavailable; no analysis service is connected.
- Docker's declared Nginx loopback host mapping was not an effective host listener on the internal-only bridge. Browser access was verified through SSH forwarding directly to the Nginx container's current bridge IP. The runbook resolves that IP dynamically; recreate the tunnel after a container/network recreation.
- No Django superuser was created. Three synthetic acceptance accounts and one isolated clinic were created; deployed password/session, dashboard, CSRF, and role-boundary HTTP checks passed. No patient, assignment, subscription, assessment, or clinical runner fixture was added. Owner may create the superuser interactively using the command in `PHASE_5C_REPORT.md`.

## Tests and operational readiness

- The latest local backend suite remains 166 passed/4 PostgreSQL-only skipped; frontend 267 passed across 18 files; TypeScript, Django checks, migration drift and Compose parse passed. Those suites were not rerun during the remote deployment.
- Six targeted PostgreSQL tests passed. The full PostgreSQL test profile ran 166 tests and ended with three `connection is closed` errors. One confirmed cause is a test closing a Django response, which emits `request_finished` and closes the DB connection during a `TestCase` atomic transaction before a subsequent ORM query. That test class was changed to `TransactionTestCase`, but the corrected run was not verified. The other two errors remain undiagnosed. These failures have not been suppressed or skipped.
- Database-only backup encryption and isolated restore are configured and verified for staging. The backup was taken before synthetic acceptance records; ciphertext restored to disposable PostgreSQL 16 with 54 migrations. The private identity remains local. This setup does not back up media and is not an off-site backup. Take and verify a fresh backup before future migrations or data imports.
- Approved public-site settings, homepage/page content, navigation, public images, plans, and category metadata were unavailable in the local source DB. No unapproved/hidden placeholders were imported. The approved full-logo binary is missing, so the public homepage remains empty until the owner supplies approved content and logo assets.
- Host memory/swap/disk and container usage were sampled after startup, but no load, startup-peak, recovery, or sustained resource test was run.
- The frontend still references a Lovable-managed logo asset whose source bytes are absent from this workspace; no replacement was invented. The RTL layout and existing design were preserved.
- Cookies are configured for HTTP-compatible local access through the encrypted SSH tunnel. A domain-based HTTPS environment needs separately reviewed secure-cookie/HSTS settings.

## Out of scope

No analysis engine, scoring, diagnosis, clinical recommendations, SMS, payment, public registration, public website, DNS, or TLS service was connected or enabled. No real patient or confidential assessment source data was transferred.
