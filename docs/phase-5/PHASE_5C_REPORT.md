# Phase 5C Private Staging Report

**Date:** 2026-12-19  
**Status:** The initial Phase 5C checkpoint found an empty public-content database. A later targeted staging-content update is recorded below; its seed copy is explicitly labelled staging and is not approved for public release.

## Staging content setup update — 2026-12-19

- Added `backend/content/management/commands/seed_staging_public_content.py`, a create-only, idempotent management command. Writes require `config.settings.staging`, `DEBUG=False`, and PostgreSQL; default mode is read-only dry-run. Existing rows are preserved, never updated or deleted.
- Before the first write, created the encrypted DB-only backup `/opt/ravancheck-staging/.backups/ravancheck-staging-db-20261219T225353Z.tar.gz.age`. It contains no media, secrets or deployment files. The prior isolated restore procedure had passed; this new artifact itself was not restored during this content task.
- Dry-run predicted 18 create operations. First `--apply` created 18 rows: one SiteSettings, one staging Announcement, eight NavigationItems, four PublicPages (HOME/ABOUT/PRICING/CONTACT), and four FAQs. Second `--apply` created zero and preserved every seed group. No account, patient, assessment, subscription, media, or clinic row was changed.
- The live DB now has 1 SiteSettings, 1 Announcement, 8 NavigationItems, 4 PublicPages, 4 FAQs, 0 PublicMediaAssets, and 0 SubscriptionPlans. A read-only count found 4 pre-existing accounts and 0 patients. Assessment category metadata was not seeded because no approved metadata was available.
- All copy is explicitly staging and noindex. No unapproved price, plan, contact channel, testimonial, credential, statistic, clinical claim, source assessment material, or public image was added. The missing full logo and unavailable images use existing text/media placeholders; no favicon is represented as the full logo.
- Targeted CMS/Admin tests passed (3); Django check passed; TypeScript passed; production Node SSR build passed. Full Vitest reported 266 passed and one existing test exceeded the 5-second timeout; that same test passed when run alone (1 passed, 6 skipped). No timeout was hidden or waived.
- Deployed only targeted backend/frontend images derived from the prepared Phase 5 images. Transfer used strict SSH/SCP; both image archives matched local and remote SHA-256. Only backend and frontend containers were recreated. PostgreSQL and media volumes remained in place.
- Through the private SSH tunnel, the public content/about/contact APIs returned 200; homepage had 5 sections, 5 header/3 footer links, pricing had 4 FAQs and 0 plans, About had 5 sections, Contact had 0 emails/phones and no form. SSR homepage returned 200 (32,474 bytes). Desktop navigation, placeholders, pricing FAQ, contact unavailable-state and mobile menu were observed in the real browser.
- At 390×844, the home document had 375px scroll width (no horizontal overflow). The desktop view retained its established RTL design. All four Compose services were healthy; a point-in-time sample showed about 172 MiB total container memory and 10 GiB free disk.
- The deployed Contact endpoint had returned HTTP 200 without the required `intro` object, causing TanStack Contact SSR to show an error. `backend/content/views.py` now maps the CMS page title, eyebrow and description to the documented `intro` shape; a targeted Admin→API test and the live Contact page both pass.

The earlier empty-homepage diagnosis and “no content transferred” notes below describe the state before this update, not the current VPS state.

## Homepage diagnosis at initial checkpoint

- Through the private SSH tunnel, `GET /api/v1/public/content/` returned HTTP 200. Its current payload has zero homepage sections, header navigation items, footer navigation items, plans, and categories; the site logo field is absent.
- The live PostgreSQL query confirmed zero rows in `content.SiteSettings`, `PublicMediaAsset`, `NavigationItem`, `PublicPage`, `FAQ`, `BlogCategory`, and `Article`, and zero `SubscriptionPlan` and `AssessmentCategory` rows.
- TanStack SSR returned HTTP 200 with 10,691 bytes of Persian RTL HTML. `frontend/src/routes/index.tsx` renders `HomeSections`; `frontend/src/features/content/home-sections.tsx` maps `content.homepage.sections`. With an empty list, it emits no homepage section markup. This confirms an empty content database, not an API or SSR failure.

## Content transfer decision at initial checkpoint

- The local SQLite source has no populated approved site settings, public pages, navigation, homepage sections, or public media to transfer. The binary for the referenced approved full logo is absent from the workspace; the favicon is not a substitute.
- Its category and plan rows are review-required or hidden synthetic placeholders, not approved public configuration. None were copied or made visible.
- No patient records, account credentials, assessment questions/source JSON, private assessment media, or unapproved clinical materials were transferred. Existing staging rows were preserved. Since no approved rows existed, no overwrite or database reset was performed.
- The owner must provide/approve the public-site configuration and full logo source before the homepage can be populated.

## Encrypted database backup and restore

- Installed age v1.4.0 for the staging backup operation. Official Windows and Linux release archives were SHA-256 verified before use. The backup recipient is on the VPS; the age private identity remained local under an ACL limited to the owner account, SYSTEM, and local Administrators.
- Before creating acceptance accounts or importing any content, the VPS generated `/opt/ravancheck-staging/.backups/ravancheck-staging-db-20261219T214748Z.tar.gz.age`. It contains only a PostgreSQL custom-format database dump inside a tarball. It excludes media volumes, deployment files, environment files, and secrets.
- The ciphertext was copied over SSH with `StrictHostKeyChecking=yes` and `ForwardAgent=no`, decrypted locally, and restored into a disposable PostgreSQL 16 container/volume. The restore check found 54 migration rows. The disposable container and volume were removed. Active staging PostgreSQL and media volumes were not changed by the restore.
- The first restore attempt saw PostgreSQL report `the database system is shutting down` during `pg_restore`; its underlying trigger was not established. The local restore script was hardened to require five consecutive successful readiness checks and to protect its temporary plaintext workspace ACL. Two subsequent restores, including the final run after these changes, passed with 54 migration rows each.
- Local encrypted copy: `.local-private-backups/phase5c/ravancheck-staging-db-20261219T214748Z.tar.gz.age` (ignored by Git). Local identity: `.local-private-backups/phase5c/age-identity.txt`; it must never be copied to the VPS.
- Reusable scripts: `scripts/backup-staging.sh` and `scripts/restore-staging-isolated.ps1`. The POSIX isolated restore counterpart is `scripts/restore-staging-isolated.sh`.

## Synthetic accounts and deployed checks

Created three isolated synthetic users: one standalone psychologist, one clinic manager, and one psychologist member of a synthetic clinic. The clinic has one member. Passwords are random and stored only in local age-encrypted form at `.local-private-backups/phase5c/staging-test-credentials.json.age`; no password was printed or committed. No superuser, patient, subscription, assessment, or assignment was created.

| Deployed check through the private tunnel | Result |
|---|---|
| Password login for all three synthetic users | HTTP 200 for each |
| Session endpoint after login | HTTP 200; three distinct session cookies |
| Password POST without CSRF token | HTTP 403 |
| Psychologist dashboard overview | HTTP 200; zero patients |
| Clinic overview and member list | HTTP 200; exactly one member |
| Clinic manager reading a psychologist outside that clinic | HTTP 404 |
| Manager requesting psychologist dashboard / psychologist requesting clinic overview | HTTP 403 / HTTP 403 |
| Public registration / SMS / payment | `false` / `unavailable` / `unavailable` |
| Health API and database | `ok` / `ok` |
| SSR homepage | HTTP 200; Persian RTL |

At the latest VPS sample, all four Compose services (`db`, `backend`, `frontend`, `nginx`) were healthy. Container memory was about 243 MiB combined; the CPU sample ranged from 0% to 4.81%; filesystem free space was 11 GiB; the host reported about 1.0 GiB available memory. This is a point-in-time sample, not a load test.

## Owner access and superuser command

Keep the private SSH tunnel open and browse to `http://127.0.0.1:18080/`. Use the dynamic tunnel command in `docs/phase-5/DEPLOYMENT_RUNBOOK_FA.md`; it resolves the current Nginx container address. The application remains private and is not published to a public port or DNS name.

The owner may create the Django superuser interactively on the VPS and choose the password privately:

```bash
cd /opt/ravancheck-staging
docker compose --env-file .env.staging -f compose.staging.yaml exec -it backend python manage.py createsuperuser
```

No superuser was created during Phase 5C.

The synthetic account credentials can be read locally when needed by decrypting the encrypted credentials file with the local identity, for example:

```powershell
& 'D:\RavanCheck\.local-private-backups\phase5c\age-win\age\age.exe' -d -i 'D:\RavanCheck\.local-private-backups\phase5c\age-identity.txt' 'D:\RavanCheck\.local-private-backups\phase5c\staging-test-credentials.json.age'
```

## Remaining blockers and safeguards

- Populating the public homepage is blocked by the absence of owner-approved public content and the missing full-logo binary. No placeholder copy or unapproved source material was invented or promoted.
- The full PostgreSQL regression profile still has three `connection is closed` errors; one cause is established and two remain undiagnosed. The suite was not rerun for this targeted deployment work. Existing results remain 166 backend tests passed/4 PostgreSQL-only skipped under the test profile and 267 frontend tests passed across 18 files.
- Independent Liara host verification remains **deferred, not completed**, and is mandatory before production, public access, or sensitive data transfer. Staging SSH continued to use the pinned host fingerprint with `StrictHostKeyChecking=yes` and `ForwardAgent=no`.
- Public registration, SMS, payments, and the psychological analysis engine remain disabled or disconnected. No real patient or production data was used.
