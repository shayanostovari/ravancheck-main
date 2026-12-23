# Phase 5 Final Report

**Status: private staging is deployed and verified through an SSH tunnel. Phase 5 acceptance remains incomplete.** Independent host verification is deferred, and the PostgreSQL regression suite still has three unresolved failures.

## Phase 5C update — 2026-12-19

The targeted staging work is complete except for the source-dependent website-content import. The live homepage API returns 200 with no homepage sections, navigation, plans, categories, or site logo; SSR returns 200 and correctly renders no section markup because its configured section list is empty. VPS PostgreSQL contains no CMS rows. The local SQLite source has no approved public CMS/media content; review-required category metadata and hidden synthetic plan/category placeholders were not transferred. The full approved logo bytes are absent. No existing content was overwritten.

A database-only age v1.4.0 encrypted backup was created on the VPS before adding synthetic acceptance records. One initial restore attempt saw PostgreSQL shutting down during `pg_restore` (trigger not established); after hardening stable readiness and temporary ACL handling, two subsequent disposable PostgreSQL 16 restores passed (`django_migrations=54` each). The active VPS database and media were not changed by restore. The private age identity stayed local with a restricted ACL. The backup is at `/opt/ravancheck-staging/.backups/ravancheck-staging-db-20261219T214748Z.tar.gz.age`.

Three synthetic users (standalone psychologist, clinic manager, clinic-member psychologist) and one synthetic clinic were created. Live private-tunnel checks passed: all three password logins and session reads returned 200, each session cookie was distinct, missing CSRF returned 403, psychologist and clinic dashboards returned 200, wrong-role endpoints returned 403, and a manager's attempt to read an out-of-clinic psychologist returned 404. No patient, subscription, assessment, assignment, or superuser was created. Synthetic passwords exist only in the Git-ignored local age-encrypted file `.local-private-backups/phase5c/staging-test-credentials.json.age`.

Current live health: db/backend/frontend/nginx all healthy; health and database report `ok`; the homepage remains private at `http://127.0.0.1:18080/` through the SSH tunnel. Registration is false; SMS/payment are unavailable; analysis is not connected. A point-in-time sample showed about 243 MiB container RAM, 11 GiB disk free, and about 1.0 GiB host RAM available.

The owner may set the Django superuser password privately by running, in an interactive SSH session:

```bash
cd /opt/ravancheck-staging
docker compose --env-file .env.staging -f compose.staging.yaml exec -it backend python manage.py createsuperuser
```

Full Phase 5C details are in `PHASE_5C_REPORT.md`. The remaining content blocker is an owner-approved source for site settings, navigation, homepage/page content, public images, plans, and category metadata. Independent Liara host verification is **deferred, not completed**, and remains required before production/public exposure or sensitive-data transfer. Existing full PostgreSQL regression results remain three `connection is closed` errors; Phase 5C did not rerun or conceal them.

## Scope and safeguards

- The complete specification is saved at the project root as `PHASE_5_SPEC.md`. Its owner-approved exception allows the already pinned ED25519 fingerprint only for private staging. Independent Liara verification is recorded as deferred, not completed, and remains mandatory before production launch or public access.
- SSH/SCP used `StrictHostKeyChecking=yes` and `ForwardAgent=no`. The host key was not changed or bypassed. The host identity came from the existing local pin and the owner's explicit limited authorization; Liara did not independently verify it.
- The transferred deployment archive contained the prepared amd64 application images, Compose/Nginx files, operational scripts, and a public key. The archive SHA-256 matched on the VPS: `CC22C502CF460961E435EA2C1746AD51A7A05E8541A86BB2DF7AEC52C236C260`. The image archive hash is `5E54C9B8A3FB53C3E0A3E4044C01BA52BFF1E79CCDFB75936955DDFBD8CD4D53`.
- After correcting the secret generator, the local deployment bundle was refreshed with the same prebuilt images and updated script; its current SHA-256 is `7B9E813D08397FE76CFF4539221E929B729FA86358C931BF167091D1EC3A1ADA`. The corrected script was separately synchronized to the VPS; the images were not rebuilt or retransferred.
- The archive was scanned for patient data, assessment-source files, secrets, database files and private keys; none were present. Fresh random staging secrets were generated on the VPS and were not printed. No real patient records, production secrets, assessment source JSON, or active SQLite database were transferred or mounted.
- At initial VPS launch, public registration was disabled; SMS/payment providers were `unavailable`; no analysis engine was connected; and no admin or synthetic patient record was created. Phase 5C later added three synthetic authentication accounts and one clinic only; it imported no patient or content records. See the Phase 5C update above.
- PostgreSQL, static files and separate public/private media volumes are configured. Nginx returns 404 for private patient media. UFW permits inbound SSH port 38222 only.

## Live VPS deployment

- The VPS was observed as Ubuntu 24.04, x86_64, 1 vCPU, 1.9 GiB RAM, 2 GiB swap and 18 GiB root filesystem. Docker Engine 29.1.3 and Compose 2.40.3 were installed, along with UFW, Fail2ban and automatic security updates. Root SSH and port 38222 were preserved. The separate `ravancheck-deploy` SSH login succeeded and has Docker access.
- The prepared images were loaded without rebuilding. PostgreSQL migrations completed against a new volume and `collectstatic` copied 175 files.
- The first Django migration attempt exposed that file-backed secrets at mode 0600 were unreadable by the image's non-root UID 999. The backend secret files were restricted to UID/GID 999, the container was recreated, and the same migration then completed. The local/remote secret generator now protects `.secrets/` with mode 0700 and creates files readable by the intended non-root container process; it was syntax-checked on the VPS.
- PostgreSQL, Django/Gunicorn, TanStack SSR and Nginx all reached healthy. Nginx health and Django health API returned 200; the homepage returned Persian RTL HTML with HTTP 200; robots returned 200; `/media/patients/private-test.jpg` returned 404.
- Browser rendering was verified over a private SSH tunnel at `http://127.0.0.1:18080/`.
- Compose declares Nginx loopback port 18080, but the Docker internal-only bridge did not create an effective host port listener on this VPS. The verified tunnel therefore connects to Nginx's current internal container IP (`172.18.0.5` at verification). The Persian runbook resolves the current IP before opening the tunnel. This address can change when the container/network is recreated.
- Only Nginx's configured container port is reachable through the private tunnel. PostgreSQL, backend and frontend have no host port bindings. The firewall has no inbound app or database rule.

## Resource sample

At the final sample, containers used about 225 MiB combined against 1,152 MiB of configured memory caps. Host memory available was 1.1 GiB, swap used was 256 MiB, and root disk free space was 11 GiB. Service-level CPU ranged from 0.00% to 1.95% in that point-in-time sample. This was not a load or startup-peak test.

## Tests and unresolved items

- Latest existing local regression results: backend 166 passed/4 PostgreSQL-only skipped; frontend 267 passed across 18 files; TypeScript, Django checks, migration drift and Compose parsing passed. These tests were not rerun during VPS deployment.
- Six targeted PostgreSQL tests passed. The full PostgreSQL run executed 166 tests and ended with three `connection is closed` errors. One cause is established: a test calls `response.close()`, which triggers Django's `request_finished` connection cleanup while inside a `TestCase` transaction, then the test queries the ORM. Its class was changed to `TransactionTestCase`, but the corrected run was not verified. The causes of the other two failures remain unknown; they are not hidden or skipped.
- At initial VPS launch, encrypted backup and isolated restore were not configured. Phase 5C has since verified a database-only backup/restore for staging. The backup does not include media and is not stored in an independent off-site repository; review those recovery requirements before production or real data.
- The homepage still references a Lovable-managed logo asset whose source bytes are absent from this workspace; that asset route returns 404. The existing RTL layout was preserved.
- This deployment does not claim production readiness, public ingress, DNS/TLS, full tenant-isolation acceptance beyond the synthetic clinic-scope checks, clinical workflow acceptance, or independent Liara host verification. Phase 5C did verify deployed Admin-facing session auth, CSRF, dashboard endpoints, role boundaries, and DB-only backup/restore.

## Access

Use the current SSH tunnel instructions in [the Persian deployment runbook](DEPLOYMENT_RUNBOOK_FA.md). Keep the SSH terminal open and browse to `http://127.0.0.1:18080/`. The page is not exposed as a public website.
