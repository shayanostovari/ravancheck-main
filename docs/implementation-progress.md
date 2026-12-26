# Implementation progress

## Master plan status

- Consolidated phase-by-phase evidence and blockers: `docs/RAVANCHECK_PRODUCT_COMPLETION_REPORT.md`.
- The report is local-only; B12 remains open for in-app API failure recovery, full keyboard/assistive-technology review and a repeatable performance baseline. Browser-wide offline/reload recovery and an iPad Mini 768×1024 responsive spot check were observed. No clinical scoring, live provider, deployment, or real-patient use was enabled.

### Phase 1 assessment metadata Admin completion — 2026-12-23

- Confirmed and fixed a Phase 1 Admin gap: the existing `scientific_metadata` model field was omitted from `AssessmentAdminForm` and the assessment fieldsets. Owner-only Admin now edits source references as a JSON list, licensing metadata as a JSON object and clinical-review metadata as a JSON object.
- Invalid JSON shapes fail validation. Saving these values preserves unrelated legacy metadata and leaves assessment publication and version execution state unchanged. No model or migration was needed.
- Verification: assessment/Admin backend suite **33 passed / 1 SQLite-only skip / 0 failed**, plus a public-metadata isolation test **1/1 passed**, using in-memory SQLite and temporary media roots; public/workspace catalog tests **20/20 passed**. The skip is PostgreSQL row-lock concurrency and is not represented as a pass. Internal license/review values were confirmed absent from the public DTO and response body.
- Full real assessment content and actual rights/clinical review remain owner-provided gates; this is metadata management only, not validation or authorization to execute assessments.

### Owner-reported local SSR restoration — 2026-12-23

- Owner reports the local Node SSR environment has been restored. The reported cause was a default build replacing the `node-server` artifact with a Cloudflare module artifact.
- Future local SSR build commands must explicitly use `NITRO_PRESET=node-server` and avoid replacing build artifacts used by running processes.
- No B12 runtime re-audit was performed. The remaining manual B12 acceptance criteria stay pending; the owner report does not count as a pass for those checks.

### Phase 1 Node SSR build protection — 2026-12-23

- `vite.config.ts` now recognizes standard `NITRO_PRESET` and preserves the earlier project-prefixed variable for compatibility. The default `build` and `build:dev` scripts use `scripts/build-node-server.mjs`, which sets `NITRO_PRESET=node-server`.
- Before building, the wrapper checks OS process listings for a Node process using the shared `.output/server/index.mjs`; it fails closed if inspection fails or an active process is found. Added portable Windows/Posix parser and match regression tests.
- Verification: full frontend suite **282/282**, new guard tests **5/5**, TypeScript pass and Node syntax checks pass. The non-writing `bun run build --preflight-only` refused to overwrite the active owner-restored SSR artifact (PID 7996); no production build was started.

### Phase 0 focused network recovery check and isolated production build — 2026-12-23

- Local browser loaded the login route and captured HTTP 200 for same-origin `public/content` and `auth/context` requests. A controlled offline reload produced Chrome `ERR_INTERNET_DISCONNECTED`; resetting online and opening a fresh localhost tab recovered the homepage.
- Browser Use blocked navigation from the original Chrome internal error page. Same-tab retry and application-level API error/recovery remain unverified; B12 remains open.
- A separate isolated workspace build completed with Nitro `node-server` and generated `.output/server/index.mjs`; the active owner `frontend/.output` was not replaced. This establishes build output only, not runtime smoke or owner-browser acceptance.
- Cleanup of `D:\RavanCheck\.local-build-isolated-phase1` was rejected by the execution policy; that temporary clone and its dependency junction remain. No VPS, DB, Docker, or persistent volume was touched.

### B12 broken local brand asset correction — 2026-12-23

- The observed local 404 was traced to the logo asset manifest pointing to a temporary `__l5e/assets-v1` URL. The manifest now points to the existing public `/favicon.png`; no external image or new brand claim was introduced.
- Runner header now has a neutral Persian-letter fallback on image error. Existing public CMS and dashboard fallbacks remain in place.
- Regression coverage verifies the local file exists and the runner fallback is present. Full frontend suite: 282/282 passed; TypeScript, production build, Django `check`, migration drift check and a live local GET to `/favicon.png` (200, 5802-byte PNG) passed.
- Backend source was unchanged, so the 170/170 disposable PostgreSQL backend result remains the latest backend suite evidence and was not rerun here. B12 remains open for full keyboard/assistive-technology review, app-level API failure recovery and repeatable latency baseline.
- Additional acceptance: authenticated synthetic patient search returned API 200 and rendered the empty state. A subsequent Offline attempt did not capture a failed API request. Building into the shared `.output` while the old Node SSR PID 18468 was live left that process with stale chunk references; browser reload then failed on chunks. The process restart was rejected by execution policy. The owner later reported restoring Node SSR; the subsequent build-safety preflight found PID 7996 referencing the output, but did not check HTTP/SSR health. The previous restart instruction is historical, not a current requirement. Django/proxy/PostgreSQL were not restarted by this work.

### B12 assessment catalog and homepage investigation — 2026-12-23

- Re-read the live local response from `GET http://127.0.0.1:8080/api/v1/public/content/`: HTTP 200; homepage sections, assessments, categories, plans, header navigation and footer navigation each contained zero items. A direct reload of `/dashboard` after restoring normal network conditions still rendered the synthetic psychologist dashboard with its one synthetic patient and active 90-day subscription.
- Traced the empty assessment bank end to end. `setup_local_acceptance` creates a published, development-executable fixture under `AssessmentCategory(visible=False)`. The public-content query excludes assessments whose category is hidden and additionally excludes all `is_development_fixture` rows when `DEBUG=False`. Frontend workspace assessment queries use this public catalog endpoint. The fixture therefore does not enter the UI catalog in the current production-like acceptance runtime. This is the intended fixture/privacy boundary, not a missing `published` status or an authorization failure. No protection was disabled and no visibility/API behavior was changed.
- Editorial CMS remains empty because the acceptance setup does not run an editorial seed and the disposable database has no approved public content records. Existing no-content SSR is expected; no invented copy/assets/prices/claims were added.
- A limited offline search attempt did not produce an attributable failed API request or visible app error state; in-app API failure handling remains unproven. The local browser was restored to normal network conditions and `/dashboard`, left open for owner testing.
- Documentation only; no application source changed and no tests/builds were rerun. B12 remains open for the outstanding full keyboard/assistive-technology and in-app API error/recovery checks. Existing 170/170 backend PostgreSQL and 282/282 frontend results remain historical latest suite evidence.

## Phase 5D private activation — targeted post-rollback fix

- Owner reported rollback restored all four healthy services, with PostgreSQL running and its volume preserved. Root-only certificate checks passed for the existing certificate/key pair; no permissions changed.
- Candidate Compose healthcheck now sends `Host: ravancheck.ir` and `X-Forwarded-Proto: https`; the backend image remains unchanged.
- SSR public-content requests to internal `DJANGO_ORIGIN` now send `X-Forwarded-Proto: https` only on the server side. This avoids Django HTTPS redirecting an internal HTTP request to a non-TLS Gunicorn port.
- Added a focused SSR test and frontend-only build/export plus transfer/load scripts under `scripts/phase5d-*ssr-proxyfix*`. New frontend tag is `ravancheck/frontend:phase5d-domain-ssr-proxyfix`.
- Local checks: public API test file 7/7 passed, Compose config parse passed, PowerShell script parse passed. Linux `bash -n` could not run in this Windows execution environment; the owner-side candidate command must run it before execution.
- At the first post-rollback checkpoint no VPS config was activated. The later owner-reported security-gate attempt rolled back automatically; no public ports opened and PostgreSQL/volume were reported preserved.
- Owner's subsequent private activation reached the security gate: backend healthy, TLS/Nginx checks passed, ports loopback-only, and five unauthenticated routes returned 401. Private-media probe returned 404 by design (`location ^~ /media/ { return 404; }`); activation rolled back. The activation assertion now expects 404 for private-media probes; it keeps the 401 checks unchanged.
- A later attempt passed those HTTP checks and rolled back only because deploy-user `openssl x509 -in /etc/letsencrypt/...` could not traverse the root-owned certificate path. This assertion was removed and replaced with `openssl s_client` against loopback HTTPS using system trust, hostname verification, and SAN checks. Activation health now requires backend, frontend and Nginx healthy. No key permissions changed.
- Owner reports the corrected private activation passed: all four services healthy; PostgreSQL container/volumes unchanged; served TLS chain and both SANs verified; unauthenticated routes 401; authenticated home 200; private media 404; HTTP redirect 308. Browser acceptance through SSH tunnel remains before public 80/443 and webroot renewal configuration.

## Public informational preview — local preparation only

- Prepared `deploy/nginx/staging-public-preview.conf`: explicit GET/HEAD allowlist for informational frontend pages, Vite assets, public media, and public CMS read endpoints. Server-level Basic Auth remains the default; login, registration, admin, dashboards, clinic, runner, write endpoints, and other APIs remain protected. `X-Robots-Tag: noindex` and robots disallow rules remain.
- Added `compose.public-preview.yaml` overlay for Nginx-only public 80/443. Merged Compose parse passed; DB/backend/frontend have no host port mappings.
- No SSH connection, firewall change, public port, service mutation, or renewal change was performed. Owner-required independent Liara verification of the ED25519 host fingerprint is still outstanding and blocks remote publication.

## Phase 5D domain and HTTPS — 2026-12-19 (blocked before changes)

- Rechecked DNS: apex A resolves to `62.60.191.124`; `www` CNAME targets the apex and resolves to the same address. No `.com` record or service was queried or changed.
- Used SSH with strict host checking and agent forwarding disabled. The pinned host entry was accepted, but both root and deployment-user authentication were rejected in this execution environment; the SSH agent itself was inaccessible. TCP checks to ports 80 and 443 failed.
- No VPS backup/configuration, firewall, Nginx, certificate, Django, Compose, database, account, volume, or application change was made. No build or test suite was rerun.
- Deployment is blocked until an authorized SSH session is available. See `docs/phase-5/PHASE_5D_DOMAIN_HTTPS_REPORT.md` for evidence, safe next step, and rollback boundary.
- Resume attempt after the owner confirmed the Windows agent/key: the execution environment still cannot access `ssh-agent` (`ssh-add -l`: permission denied; service not visible), and strict batch SSH as `ravancheck-deploy` still returns `Permission denied (publickey,password)`. No remote change was made.
- Owner supplied the read-only VPS output. Prepared local Django HTTPS env settings, domain-only Nginx vhosts, Compose edge/loopback staging ports, targeted image build and root/deploy scripts for backup, preflight, certificate, activation and rollback. Data volumes and DB service are excluded from recreate commands. No image was built or transferred. Compose config parse and synthetic Django settings import passed; shell syntax check could not start in sandbox Git Bash because Windows denied the MSYS named-object creation. Root firewall details were subsequently supplied by the owner.
- Owner supplied root preflight results and reported completed backups. Corrected both root scripts to match `.backups/phase5d-config-*/SHA256SUMS`; retained encrypted DB and config backup guards. Root auth preparation restricts `.secrets` to owner-only, stores htpasswd as root:root 0444, and tests readability as Nginx UID 101. The next owner command performs LF normalization and remote `bash -n` before execution. No firewall or port change yet.
- Owner's frontend image build hit Docker Hub 403. Replaced only the base-image registry with the exact Phase 5C ECR mirror; Node version remains 26.15.1. Split build/export from upload/load, added a success/hash marker guard, and reuse the successfully built Phase 5D backend image. Both scripts parse; no new build/archive/transfer was performed in this execution environment.

## Phase 5C staging CMS content — 2026-12-19

- Added `seed_staging_public_content`, guarded to write only with staging settings, `DEBUG=False`, and PostgreSQL. It creates missing site settings, an explicit staging announcement, header/footer navigation, HOME/ABOUT/PRICING/CONTACT page structures, and four staging FAQs; existing rows are preserved. Remote `--apply` created 18 records; a second `--apply` created none.
- Seed content uses preview structure and clearly labelled staging copy only. No unapproved plans/prices, contacts, statistics, testimonials, clinical claims, logo bytes, public images, assessment categories, patient data, or credentials were added. Zero plan/category/media rows remain.
- Created encrypted VPS DB backup before the seed. Local/backend image update includes safe empty-contact-form Admin handling and the missing contact `intro` API mapping. Frontend keeps empty catalog counters hidden and fixes mobile brand-header overflow without changing the design or mock-mode policy.
- Rebuilt only targeted backend/frontend runtime images from the existing Phase 5 images; transferred by strict SSH/SCP and matched local/remote SHA-256. Only backend and frontend containers were recreated; PostgreSQL and media volumes remained in place.
- Live checks: all Compose services healthy; homepage SSR/API 200; 5 homepage sections, 5 header/3 footer items, 4 FAQ, 5 About sections, no plan prices, no contact channels/form. Desktop navigation and mobile layout/menu were verified through the private browser tunnel. Contact API/schema issue was found and corrected.
- Targeted Django Admin/API tests: 3 passed; `manage.py check` clean; TypeScript passed; production Node SSR build passed. Full Vitest had one 5-second timeout in an unrelated existing test (266 passed); the timed-out test passed when rerun alone. Details in `docs/test-results.md` and `docs/phase-5/PHASE_5C_REPORT.md`.

## Phase 5C pre-seed baseline — 2026-12-19

- Diagnosed the empty homepage against the live public-content API, PostgreSQL model counts, and SSR code. The API/SSR return 200; homepage sections, navigation, plans, categories, and site logo are absent from staging DB. SSR maps the empty `homepage.sections` list, so it emits no home sections.
- Confirmed the local SQLite source has no approved public website configuration/media to import. Review-required category metadata, hidden synthetic plans/categories, and absent full-logo bytes were not published. No records were overwritten; no patient, login credentials, confidential assessment questions/source, or clinical materials were included in the config transfer.
- Added database-only encrypted staging backup with age v1.4.0 and local-only identity handling. Created a pre-change backup and verified decryption plus restore into disposable PostgreSQL 16 (`django_migrations=54`); active staging DB and media volumes remained untouched.
- Created three synthetic accounts (standalone psychologist, clinic manager, clinic-member psychologist) and one synthetic clinic. Live tunnel checks passed for password login, distinct sessions, CSRF denial, both dashboard APIs, clinic member scope, and role denials. Credentials are in a local age-encrypted, Git-ignored file.
- Live services remain private; registration is false, SMS/payment unavailable, and analysis unconnected. All four Compose services are healthy. Exact access, interactive `createsuperuser` command, blockers, and results: `docs/phase-5/PHASE_5C_REPORT.md`.
- No full regression rerun was performed. Prior 166/4 SQLite-profile results remain; the full PostgreSQL run still has three `connection is closed` errors (one cause known, two unresolved). Independent Liara host verification remains deferred and required before production.

## Phase 5 private VPS staging — 2026-12-19

- The owner approved a narrow staging-only exception to independent Liara host verification. SSH used the already pinned ED25519 fingerprint with `StrictHostKeyChecking=yes` and `ForwardAgent=no`; independent Liara verification is recorded as deferred and remains mandatory before production.
- Installed Docker Engine/Compose, UFW, Fail2ban and automatic security updates on Ubuntu 24.04. UFW allows inbound SSH on 38222 only. A separate SSH login and Docker access for `ravancheck-deploy` were confirmed; root SSH was preserved.
- Transferred the prebuilt amd64 images and deployment files only. The bundle hash matched after transfer; its contents were scanned for patient data, assessment sources, secrets and private keys. Generated staging secrets only on the VPS.
- Corrected a deployment-time secret permission issue for backend UID 999 and synchronized the fix. The refreshed local bundle hash is `7B9E813D08397FE76CFF4539221E929B729FA86358C931BF167091D1EC3A1ADA`; image contents are unchanged.
- Fresh PostgreSQL migrations and `collectstatic` passed (175 files). PostgreSQL, Django/Gunicorn, TanStack SSR and Nginx reached healthy. Health API and SSR returned HTTP 200; robots returned 200; private patient media returned 404. Browser rendering was confirmed through a private SSH tunnel at `http://127.0.0.1:18080/`.
- The Docker host port mapping is configured for loopback but did not create an effective host listener on the internal-only bridge. The verified tunnel therefore targets the current Nginx container IP; the runbook resolves that IP dynamically. Only SSH is allowed by UFW; no public app port is open.
- Current resource sample: about 225 MiB container memory of 1,152 MiB configured caps; 1.1 GiB host memory available, 256 MiB swap used, 11 GiB disk free. No load or peak test was run.
- Latest existing local regression results remain: backend 166 passed/4 PostgreSQL-only skipped; frontend 267 passed/18 files; TypeScript and Django/migration checks pass. The full PostgreSQL profile still has three `connection is closed` errors; only one cause is established. Tests were not rerun during the VPS deployment.
- At initial VPS deployment, encrypted backup/restore and synthetic accounts had not yet been configured. Phase 5C subsequently verified DB-only encrypted backup/isolated restore and synthetic account acceptance. No superuser, patient data, assessment source, SMS, payment or analysis connection was added. The missing approved full-logo source remains a visual parity issue.
- Updated deployment status and limitations are in `docs/phase-5/`; host verification is expressly deferred in `PHASE_5_SPEC.md`.

## Phase 4 checkpoint — 2026-12-18

- Completed structured assessment/category Admin metadata, per-form single/batch JSON import, preview/confirmation, legacy + v2 parser, stable source IDs, draft version handling, private assessment media and public catalog integration.
- Added and applied additive assessment migrations 0009–0010 after recording a private SQLite backup. Integrity is `ok`; prior table row counts and all 13 assessment source hashes are preserved.
- Verification: backend 162 passed/4 PostgreSQL-only skipped; frontend 267 passed/18 files; Django check and migration check pass; TypeScript and client/SSR build pass.
- PostgreSQL host and live browser acceptance were not verified. No legacy source JSON was re-imported. No analysis engine, scoring or clinical recommendations were inspected or connected.
- Detailed evidence and owner materials: `docs/phase-4/`.

## Phase 3 checkpoint — 2026-12-18

- Django now serves owner-scoped result detail, version-bound submitted answers, protected question/selected-option images, and actual per-patient submission history.
- Subscription rules are enforced server-side. Historical grace retains permitted result metadata only; answers require active entitlement. Clinic report/answer/comparison capabilities remain false and the direct clinic report route is capability-gated.
- The dashboard result adapter consumes real metadata and answers. The report UI says analysis is unavailable and renders no score or interpretation when the backend has none. Comparison rows are never marked compatible without approved evidence.
- Verification: backend 151 passed/4 skipped; frontend 267 passed/18 files; TypeScript/build/system checks/migration check pass. Private SQLite backup and active database match across 53 table row counts; all 13 source hashes match. Local service startup/stop and occupied-port protection were checked.
- Detailed evidence and limits: `docs/phase-3/`.

## Phase 1 — real integration and local acceptance — 2026-12-17

- Disabled `VITE_PREVIEW_MODE`, `VITE_USE_MOCK_DATA`, and all area-specific preview flags in `frontend/.env.development`. A running Vite process must be restarted to load changed env values. Existing frontend source and visual design were not changed.
- Created an ignored, private SQLite backup before acceptance setup. Its SHA-256 was recorded in the execution notes; `PRAGMA quick_check` returned `ok`.
- Ran the idempotent development-only `setup_local_acceptance` command after checking candidate account collisions. Read-only verification confirms one synthetic psychologist, one clinic manager, four synthetic clinic psychologists, one synthetic patient, two active hidden subscriptions, four active clinic memberships, and one hidden-category non-clinical executable assessment with three questions and six options. No password was set.
- The 13 imported assessments remain unchanged and draft/non-executable: 510 questions and 2,088 options. The synthetic assessment is separate: 3 questions and 6 options. No assignment/submission was written to the owner SQLite database.
- Targeted backend regression suite: 77 passed, 3 skipped (PostgreSQL-only); frontend target suite: 169 passed across 9 files. `bun x tsc --noEmit` and `bun run build` (client + SSR) passed with preview flags off.
- Browser evidence is limited: the in-app browser showed an authenticated Django Admin page, but the sandbox HTTP probe to loopback timed out and Chrome tab-state retrieval timed out. No live frontend-to-Django response or psychologist/clinic browser workflow is claimed.
- Automated test-database evidence covers OTP/session/registration, patient ownership, assignment token uniqueness, synthetic runner completion/persistence/replay rejection, clinic-manager read-only restrictions and isolation, subscription entitlement rules, and Admin CMS-to-public API flow. These are isolated tests, not owner DB browser acceptance.
- Full evidence, limitations and owner manual steps: `docs/PHASE_1_INTEGRATION_ACCEPTANCE.md`.

## Admin CSRF correction — 2026-12-17

Root cause was global Django `SECURE_REFERRER_POLICY="no-referrer"`, which can make a native HTML form POST carry `Origin: null`. Added an Admin-path-only same-origin referrer middleware before `SecurityMiddleware`; global no-referrer remains active elsewhere. Added regression coverage for accepted same-origin login, missing token, null origin, untrusted origin, Admin/runner headers and cookie/middleware settings. Seven targeted tests passed. No trusted-origin, CSRF, production-cookie, database or account weakening/change. After owner restart, browser GET returned 200 but still served `no-referrer`, while test client from this checkout returns `same-origin`; the live process/checkout or an upstream header must be reconciled before claiming a live fix or successful login. Details: `docs/admin-login-csrf-fix.md`.

## Local startup check — 2026-12-17

Added Windows PowerShell launch/stop scripts and troubleshooting instructions. Django read-only `SELECT 1` passed against the existing SQLite database. Both servers responded to health/home/Admin requests from within the script's single sandbox invocation; Admin CSRF rejected a POST without token as HTTP 403. The owner browser could not reach those detached services after invocation ended (`ERR_CONNECTION_REFUSED`), and the sandbox uses a different isolated temp/process context per command. No application source changes, database migrations, or record changes were made. See `docs/local-startup-troubleshooting.md` and `docs/test-results.md`.

## Independent evidence checkpoint — 2026-12-17

Current independent criteria and phase assessment is documented in `docs/audit/12_MASTER_AUDIT_REPORT.md` and `docs/audit/02_FEATURE_COMPLETION_MATRIX.md`. It supersedes historical completion counts where they differ. Current score: 28/40 verified (with evidence limitations), 10 implemented but unverified, 2 partial. Fresh tests: backend 116 passed/4 PostgreSQL-only skipped; frontend 262 passed; typecheck/build/checks pass; lint fails with 580 Prettier errors and 40 warnings. PostgreSQL and HTTP/browser were not verified in this run. No source or existing DB records were changed.

Status vocabulary is defined in `CODEX_GOAL.md`. A passing compile is not proof of runtime behavior. This checkpoint is local development only; no production or clinical readiness is claimed.

| # | Acceptance criterion | Status | Evidence / limitation |
|---:|---|---|---|
| 1 | Django starts with reproducible settings | verified | `backend/config/settings/`; 2026-12-23 `manage.py check --settings=config.settings.test` passed with no database URL configured; local test DB startup/migrations are separately recorded |
| 2 | Data model and constraints | verified | Custom user and domain apps; model validation and DB constraints; `pytest -q` |
| 3 | Local migrations | verified | Latest local SQLite graph includes assessments 0007 and organizations 0004–0005; additive migrations applied to the populated DB, importer aggregates preserved; 2026-12-23 `makemigrations --check --dry-run` reported no changes with database URL variables empty. PostgreSQL proof for these newest migrations is unavailable |
| 4 | Django Admin | verified (test client) | All registered admins, including built-in `auth.Group`, require platform superuser. Import, assessment-version clone, draft question/option formsets, owner-only permissions and Admin renewal action are exercised through Django test client; manual browser review remains unverified |
| 5 | Mobile registration/login/recovery/logout | verified (local synthetic browser + API) | Registration, password login, OTP verification in local development, session persistence and logout were exercised with synthetic accounts. Multipart registration now parses JSON-encoded `acceptedDocuments`; required current legal document versions remain strict. SMS provider remains development/test only; no real SMS is connected. |
| 6 | Roles, ownership and capabilities | verified | Server-side role and owner scopes; negative permission tests across patient/assignment/profile flows |
| 7 | Supported public editorial content in Admin | implemented; local SSR/API verified, Admin browser review pending | CMS models/admin and published APIs; published assessment metadata and its optional Admin-managed public cover/alt text appear in the public catalog while clinical execution remains disabled; public cover delivery is exercised through `/media/public/assessment-covers/` and is separate from private runner-version covers. Contact form validates Admin fields and values; Blog controls page size, Article admin curates related links, and API returns only published/visible items. Legal Admin accepts validated PDF attachments; published versions are immutable. Public media is restricted to `MEDIA_ROOT/public`, allowlisted and traversal-tested. B11 real Django-backed local SSR/public route checks passed with synthetic CMS rows; interactive Admin browser review remains pending |
| 8 | Assessment importer via Admin and command | verified | Shared parser/import workflow; Admin supports multi-file preview/confirm, binds confirmation to a per-preview token to reject stale tabs, and imports whole batches atomically; shared Admin/command caps limit a batch to 20 files/25 MiB/500 forms/10,000 questions/100,000 options; dry-run, invalid-file rejection and PostgreSQL concurrent duplicate import pass |
| 9 | Supplied assessment forms imported as drafts | verified | 13 forms, 510 questions, 2,088 options; full 13-file CLI dry-run passed; read-only SQLite aggregate confirms 13 completed imports, all draft/non-executable, with zero executable versions after content migration 0006; no clinical publication; production frontend output scan found no source filenames, exact files or source question text |
| 10 | Version/source mapping | verified | Immutable version/question/option IDs and source positions/checksum/import history; tests pass |
| 11 | Questions/options/images and new-version workflow | verified | In addition to image validation and immutable history, Admin regression clones a published version into a new draft while preserving source IDs/positions, then creates a draft question and option with generated next positions; previous published content stays unchanged. Source JSON remains image-free and importer rejects unsupported image fields |
| 12 | Patient create/list/edit/history | verified (local synthetic browser + ownership) | Browser created and edited synthetic patient records. A direct cross-owner detail request returned not-found; owner-scoped list and history are covered by API tests. |
| 13 | Patient ownership | verified | Patient list, detail, update, document listing and download use owner-scoped querysets; negative cross-owner tests verify hidden records return 404 |
| 14 | Private file upload/retrieval | verified | Authenticated owner-only private document API, content checks and no-store retrieval; backend tests pass |
| 15 | Assignments in synthetic testing | verified | Explicit local-acceptance command prepares a separate harmless assessment; automated test runs create → absolute link → account-free runner → persisted final responses → duplicate submit without a second submission. Imported assessment gate remains closed |
| 16 | Secure account-free links and completion notice | verified (API tests) | Absolute URL uses trusted local origin/config; DB stores only hash; listing never reconstructs raw link; existing link remains usable after owner subscription expiry. Shared DB throttles and deduplicated outbox remain tested; browser delivery and real SMS are not |
| 17 | Expiry/revocation | verified | Server-authoritative expiry/revocation states and tested runner behavior |
| 18 | Validated final submission | verified | Exact question/option, required and multi-selection validation; atomic submission tests pass |
| 19 | Structured version-aware responses | verified | Stable question/option IDs and source order stored; no score fields |
| 20 | Atomic one-time/race protection | verified | PostgreSQL concurrent submission test proves exactly one structured submission and completion notice; database one-to-one constraint is exercised |
| 21 | Honest analysis-unavailable state | verified | Owner-scoped `/api/v1/results/` lists structured submissions as unavailable; API tests assert no score/report/answer leakage |
| 22 | Plans, entitlement and renewal | verified (SQLite API regression) | Central effective entitlement covers individual plan, unambiguous active clinic membership/subscription, member/clinic expiry, manager separation and pending checkouts. Admin and development checkout early renewal start after paid time. Discount management, signed quote snapshots and one-time atomic redemption are included. PostgreSQL race verification remains open |
| 23 | Expiry/history and existing links | verified (SQLite API regression) | Future-dated subscription cannot enter historical grace; grace is three calendar months and result-only, clinic grace is covered; early renewal preserves paid time and pre-issued patient links continue after subscription expiry |
| 24 | Admin-managed clinic/membership/seats | verified | Separate manager, membership and four-seat model constraints; model tests pass |
| 25 | Clinic lifecycle owner-only, no self-purchase | verified | No clinic payment/session endpoint; administrative lifecycle only |
| 26 | Manager read-only and sensitive boundaries | verified (API + local browser role boundary) | Clinic API role regression remains forbidden for authenticated disallowed psychologists; synthetic browser confirmed independent psychologist is denied. Cross-owner patient/result reads were not-found and assignment list excluded another user's synthetic assignment. Manager mutation is absent, sensitive fields are redacted and cross-clinic records denied. |
| 27 | Individual development checkout/history | verified | Signed owner-bound quotes, current-terms validation, dev-only POST simulation, CSRF, quote replay idempotency, duplicate completion; PostgreSQL concurrency test confirms one order for simultaneous uses of the same quote |
| 28 | Support tickets/replies/ownership | verified (local synthetic browser + API) | Browser created a synthetic ticket and reply; owner scoping and support authorization remain covered by backend tests. |
| 29 | Account/profile/security/personal logo | verified (local synthetic browser + API) | Browser edited and saved profile fields; authentication/session boundaries and CSRF remain covered by tests. Private media stays owner-scoped; no real user media was used. |
| 30 | In-scope frontend routes use Django | verified (local synthetic browser + APIs) | Workspace/content, auth/account, patient, assignment/runner, results, subscription, support, clinic and dashboard routes use Django. Browser completed registration, login/logout, profile, patient, non-clinical assignment/submission/result and support flows. Cross-owner patient/result access was denied and assignment list remained owner-scoped. Clinical scoring, interpretation, PDF and restricted clinic capabilities remain unavailable. |
| 31 | Public content in initial SSR HTML | verified locally (B11 runtime) | Real local Django-backed Node SSR used synthetic CMS data. Public home/about/contact/pricing/assessment routes returned 200 and initial HTML contained published public content; unpublished legal pages remained 404. Authenticated dashboard SSR did not include patient data; the no-content state in the owner DB is separately explained by absent CMS rows |
| 32 | Dynamic SSR metadata | verified locally (B11 runtime) | Raw HTTP HTML checks verified route-specific title, description, canonical and Open Graph metadata from synthetic published CMS data. The local canonical origin was configured for the test only; a production-origin build/launch is not claimed |
| 33 | Sitemap/canonical/robots/private restrictions | verified locally (B11 runtime; production origin pending) | HTTP checks verified noindex metadata, `robots.txt` disallowing crawl, preview `/sitemap.xml` returning deliberate 404, unpublished privacy/terms returning 404, and authenticated routes remaining no-store/noindex. Sitemap and canonical behavior with the future approved production origin remains a release-time check |
| 34 | Independent build/typecheck | verified, guarded wrapper build pending | `bun x tsc --noEmit` passes and an explicit Node-server production build passed before the new wrapper. The new build wrapper's non-writing preflight correctly refused to overwrite the active SSR output; no build was started after the wrapper change |
| 35 | No production preview/fixtures | verified | Latest public/server bundle scan found no preview API payloads, scenario IDs, fixture phone, source-path or Lovable telemetry markers; generic Persian explanatory labels remain in development-only preview UI chunks and the 6-test preview-mode suite asserts production flags stay disabled; production settings `check --deploy` passes |
| 36 | Backend tests | verified (SQLite + disposable PostgreSQL) | Latest full disposable PostgreSQL run: **170 passed, 0 failed**. The subsequent isolated in-memory SQLite run: **166 passed, 4 PostgreSQL-only skipped**. No persistent development database or VPS database was used for that SQLite suite |
| 37 | Frontend tests | verified | Latest recorded Vitest suite: **282 passed, 0 failed across 19 files**; TypeScript check and client/SSR production builds passed. A later source-only brand fallback correction was included in this count |
| 38 | Security and negative permissions | verified (backend + local browser) | CSRF/session/ownership/token/file/payment controls, PostgreSQL locking and concurrency cases pass. Browser cross-owner patient and result reads returned 404; owner assignment listing excluded another user's synthetic assignment. Anonymous clinic APIs in the corrected local version return JSON 401; authenticated disallowed roles return 403. The older live VPS version returned 403 anonymously, so future deployment checks must be version-aware. Support attachment downloads are owner/superuser-scoped, public assets are traversal-tested, private media remains blocked, and noindex remains enabled. Edge flood throttling, malware scanning and manual privacy review remain out of B10 scope. |
| 39 | Reproducible local setup | verified | `docs/development-setup.md`; tested local SQLite and frontend build/test commands |
| 40 | Gaps and exclusions recorded | verified | `docs/known-issues.md`, `docs/unresolved-decisions.md`, this table |

## Explicitly deferred by scope

Separate psychological analysis engine, scoring, diagnosis, thresholds, clinical interpretation, result generation and clinical PDFs; production clinical execution and publication; live SMS/payment, deployment, real patient data, clinic self-service payment, and unapproved legal/scientific claims. The engine is not inspected or modified.
## Phase 2 delivery — 2026-12-18

- Structured Django Admin content forms cover homepage/about sections, contact configuration, navigation/announcements, article blocks/SEO, dashboard and auth editorial, site settings/business hours, legal sections and plan features. Safe destinations and existing Django permissions remain enforced.
- Public API contracts and RTL visual design were preserved. Two additive migrations add site support phone/business hours and article cover alt; SQLite integrity passed, shared table row counts did not change, and source assessment hashes match.
- Admin→API integration coverage includes public content and owner-scoped dashboard/auth flows. Public media management and safe one-level navigation groups are included. Backend 145 passed/4 PostgreSQL-only skipped; frontend 265 passed/18 files; Django checks, migration check, TypeScript and build pass.
- Private SQLite backup is integrity-checked. PostgreSQL host and browser/SSR HTTP remain unverified due environment access limits. Remaining infrastructure/editorial limitations are listed in `docs/phase-2/REMAINING_LIMITATIONS.md`.
- Final report and required Phase 2 documents are in `docs/phase-2/`.
## Phase 5D public preview — prepared for owner execution

- Owner reports the pinned ED25519 fingerprint was independently checked in the authenticated Liara console and matched. This records the owner's report; Codex did not access the console.
- Local preparation includes the Nginx allowlist for informational pages and read-only CMS, the Compose overlay for ports 80/443, a root script with snapshots, preflight, health/security probes, webroot renewal and Nginx reload hook, and a rollback script.
- Docker Compose merged configuration parsed successfully with the existing backend/frontend images and volumes. Local `bash.exe` execution was denied by the sandbox; run LF normalization and `bash -n` on the VPS before authorized root execution.
- No public deployment, firewall change, database write, image build/upload, SSL issuance, or live verification was performed here. Owner execution and external tests remain pending.

## Phase 5D publication timeout investigation

- Owner reports the public homepage returned 200; the exact next script URL was `https://ravancheck.ir/about`, which timed out at the existing 10-second curl limit. Automatic rollback completed to the owner-reported snapshot `/opt/ravancheck-staging/.backups/phase5d-public-preview-20261221T011133Z`.
- Added `compose.public-preview-private-test.yaml` and `scripts/phase5d-root-private-preview-check.sh` for an isolated loopback-only Nginx candidate. The script checks rollback health/firewall/ports first, then all informational and public CMS routes, discovered JS/CSS assets, protected routes, private media, redirect and ACME webroot. Failures report upstream logs/resources and clean up only the candidate.
- Public publication probes now log URL, start time, connect time, time-to-first-byte and total time; failure logs are captured before rollback. No timeout limit was increased and no security assertion was removed.
- Private test Compose parse passed locally. Bash syntax and remote test execution are pending the owner because local Windows `bash.exe` remains unavailable in the sandbox. Timeout cause remains unestablished until private probe output and logs are returned.

## Private candidate readiness correction

- Owner reported curl exit 7/HTTP 000 on the first candidate HTTPS probe immediately after `docker compose up`; the `/about` route has not yet been retested.
- Private-check script now verifies the candidate's declared/runtime port bindings and loopback mapping, logs `ss` listener state, and uses a bounded `/robots.txt` readiness loop (20 attempts, 1-second request cap, 250 ms interval). It then probes `/about` first using the unchanged 10-second per-route cap.
- Candidate Compose still parses locally. Cause of the original `/about` timeout remains unestablished. Do not republish until private routes pass.

## Private candidate Docker network correction

- Owner-reported candidate inspection: HostConfig declared loopback mappings for ports 18082/18444, but NetworkSettings.Ports was null; the first curl failed before any HTTP request.
- The prior private-test overlay attached only to the internal `ravancheck-staging_private` network. The existing Nginx service is attached to both `ravancheck-staging_private` and `ravancheck-staging_edge`. Updated the isolated overlay to attach to both existing networks while keeping published host ports bound to 127.0.0.1 only.
- The check now logs actual working/candidate network attachments and requires `docker port` mappings before its bounded readiness loop. Compose parse passed locally.
- The corrected block also runs `/about` via the existing protected loopback HTTPS endpoint (18443) with a private interactive Basic Auth prompt. No credentials are embedded or logged. Public deployment remains blocked pending these diagnostics and full private test success.

## Editorial SSR protocol correction

- Root cause in source/config: staging enables Django `SECURE_SSL_REDIRECT` and trusts `X-Forwarded-Proto`; internal Node SSR requests target `http://backend:8000`. Homepage public-content fetch sent `X-Forwarded-Proto: https`, but all editorial `djangoRequest` calls and sitemap SSR fetch omitted it. Django could redirect to `https://backend:8000`; default Node fetch follows redirects, while that address uses the HTTP-only backend listener, causing SSR to remain pending. No public-domain request is used by these reads.
- Fixed `djangoRequest` to add the trusted scheme only on internal SSR requests and reject unexpected redirects; sitemap SSR fetch applies the same behavior on HTTPS site origin. Browser requests do not receive the proxy header. Existing public content fetch was already correct.
- Verification: TypeScript no-emit passed; targeted tests passed (3 files, 34 tests); node-server production SSR build passed; candidate container's Node server entry syntax check passed.
- ECR TLS timed out during normal Docker build. Reused the existing local Linux/amd64 frontend runtime as base and layered in the successfully built `.output` to create only frontend candidate image `ravancheck/frontend:phase5d-ssr-https-forwarded-proto`. Archive and hash are recorded in `docs/test-results.md` and the current-task note. VPS was not touched.
- Live VPS route verification remains pending owner-executed private activation of the frontend candidate; public publication must wait until the owner reports all private allowlisted routes and protected-route assertions pass.

## Staging CMS allowlist and aggregate route test

- Source inspection found staging seed creates only Home, About, Pricing and Contact PublicPage records; it does not create Blog or LegalDocument rows. Django returns 404 for absent/unpublished legal docs; the owner also reported actual `/privacy` 404.
- Public Nginx allowlist now includes the seeded public page paths and public content/about/contact/sitemap APIs. Blog, articles, privacy and terms paths/API endpoints now inherit Basic Auth until their content is available and approved.
- Private test script collects route and method failures instead of stopping at the first response mismatch. It checks 200 public paths/assets, 401 protected/unavailable routes, intended 404s, public write-method 403, HTTP redirect and ACME webroot in one run.
- Compose test config parse passed locally. No image, existing frontend container, database, volume, firewall or public listener changed. Owner execution remains pending.

### 2026-12-21 — Public preview route corrections

Updated the candidate Nginx allowlist to return 404 for `/sitemap.xml` and keep the sitemap API protected. Updated both private-test and publication scripts to verify the `/assessments/` 307 Location and the canonical `/assessments` 200. ACME checks now verify 0755 webroot directories, a 0644 challenge file, and read access as Nginx UID 101. Local shell syntax validation was unavailable because the Windows bash launcher could not start; remote `bash -n` is included before the private test. No remote action or publication has occurred.

### 2026-12-21 — Database guard diagnostics

Updated the publication script to pin Compose project resolution to `ravancheck-staging`, normalize the inspected database container ID, verify the Compose project label, and compare sorted mount signature fields. A mismatch retains rollback and now prints both complete snapshots. The prior failure did not preserve before/after values, so its exact differing operand cannot be proven from the post-rollback inspection alone. No database or volume was touched during this correction.

### 2026-12-21 — Public preview Basic Auth popup

Identified the router preloading risk: TanStack Router uses `intent` preloading by default when `defaultPreload` is unset, and CMS navigation can point to Nginx-protected routes. Disabled automatic preload globally in the router; explicit navigation still loads routes normally. This preserves Nginx Basic Auth and keeps session/auth APIs protected. Targeted routing test passed 4/4, production build passed, and a new frontend image was built from the existing Node 26.15.1 runtime image without overwriting prior tags. Live owner-browser Network verification remains pending because this execution environment cannot reach the public domain and Chrome capture timed out.

### Local sync after owner-reported public activation

- Synchronized the public Nginx config with owner-reported VPS changes: removed edge Basic Auth and set Referrer-Policy through `proxy_hide_header` plus `add_header ... same-origin`.
- Removed the unused htpasswd mount from both public Compose configurations. The private base Compose and private Nginx config keep htpasswd for explicit fail-closed rollback.
- Updated route assertions for public/Admin login access, anonymous health/session responses, app-level dashboard API 401, no `WWW-Authenticate`, unpublished content 404, and private-media 404. Standalone rollback now requires `RESTORE_PRIVATE_BASIC_AUTH=YES`.
- No VPS deployment, database, image, volume, or running service was touched. Owner-reported live validation is recorded as reported, not independently verified here.

### Public rollback safety review

- Changed publication from a first-publication/private-rollback flow into a guarded updater for an already active public preview. Existing and candidate public config are checked for Basic Auth directives and htpasswd mounts.
- Automatic failure rollback restores the pre-change public Nginx config/Compose overlay and renewal state, then activates Nginx through the public overlay. It does not remove public files, invoke the private Compose stack, or touch UFW rules.
- Manual private rollback is interactive and requires both `RESTORE_PRIVATE_BASIC_AUTH=YES` and the exact typed emergency phrase. Candidate route checks verify the active public port state and reject `WWW-Authenticate` headers.
- Added `scripts/tests/test_public_rollback_policy.py`; 7/7 tests, three `bash -n` checks, and three Compose render checks pass. No remote action or mutable service was run.

### Phase 5D local deployment safety corrections

- Added `scripts/lib/phase5d-public-transaction.sh` for signal traps, exclusive lock handling, checksummed release/snapshot creation, atomic Linux release pointer replacement, database identity/mount comparison, and required HTTPS security-header checks.
- Updated the public publisher to validate the effective candidate Nginx config before pointer activation, inspect current Compose/Nginx mounts and public ports, pin the Compose project, enforce database identity/mount continuity, and atomically restore and verify the previous public release after errors. Its success marker is emitted only after Nginx health and an actual HTTPS response pass with no Basic Auth challenge and all required headers.
- Updated emergency private rollback to require explicit interactive owner approval, serialize against publication, validate the snapshot, check Nginx health and an actual private Basic Auth challenge, and preserve all current firewall rules.
- Expanded route checker and regression coverage. Corrected grep handling for port strings whose regular expression begins with `-`.
- No VPS, real Docker engine state, databases, volumes, images, firewall, or public deployment was touched.

### Phase 5D transaction recovery and isolated validation preparation

- Nginx-only activation and rollback now force recreation without building or starting dependencies. The new container ID, host bind-source real path, in-container mounted-file checksum, effective `nginx -T` configuration checksum, health, TLS headers, public pages, private API denials and private-media 404 are checked.
- Snapshots use format v2 and separately record timer active, enabled, masked, unit-file and mask-scope states. Unsupported states fail before activation. Old snapshots are preserved and require a second manual acknowledgement for their incomplete timer history.
- The public transaction journal uses format v3, atomic replacement plus file/directory fsync, and stores snapshot/release references and database ID/mount digest. Interrupted recovery runs before a new deployment and can be invoked in recovery-only mode.
- Lock publication is atomic and records PID plus Linux boot/start identity. Dead locks are quarantined instead of deleted; live locks and incomplete recovery guards are left untouched. The isolated candidate checker has HUP and SIGKILL recovery markers.
- Added a copy-paste isolated VPS validation procedure and documented indefinite retention/no automatic deletion for snapshots and releases.
- Recovery-only mode now rejects a missing journal before reporting success. The regression suite has 30 passing tests; four Bash files pass syntax checks and all three Compose models pass parse-only validation. No VPS/runtime test was performed.

### Isolated VPS runner final review

- Added a unique-project validation runner with a single before/after HTTPS capture function and a final live-state comparison after isolated Compose cleanup.
- Startup is marked attempted before Compose `up`, so partial startup enters cleanup. Cleanup is restricted to the unique validation project and retains logs and the temporary directory when cleanup/assertions fail.
- Candidate image identity, loopback bindings, required read-only mounts, normalized `nginx -T` config fingerprint and active Basic Auth are checked. ACME body and HTTP redirect checks are separate from HTTPS header checks. The runner does not claim CSRF validation through Nginx method denial.
- Local regression and mocked failure-injection suite: 37/37 pass; runner `bash -n` passes. VPS validation is still pending.

### Phase 5D isolated VPS milestone — owner-reported complete

- The owner reports `PHASE5D_ISOLATED_VALIDATION_PASSED`, 37/37 local tests and 17/17 candidate HTTPS route checks passed.
- Candidate Nginx image/configuration, loopback-only ports, read-only mounts, no active Basic Auth, ACME body and HTTPS redirect passed. Live service IDs/health, database identity/mounts, volumes, firewall and public HTTPS responses remained unchanged; isolated candidate cleanup completed.
- Existing live configuration remains distinct and unchanged. The local candidate was validated but not deployed. Full application security/authenticated browser workflows and Django CSRF runtime testing are not claimed.
- Isolated validation milestone closed. B10 local API work is now substantially complete; remaining acceptance is the full authenticated browser journey and PostgreSQL-only test cases. The next phase after B10 is B11; see `docs/backend-roadmap.md`.
## B10 — API Integration and Defect Resolution (local milestone)

- Reconciled all current route files with the actual Django API families in `docs/api-integration-plan.md`.
- Fixed anonymous access behavior on all seven read-only clinic endpoints: JSON 401 for anonymous callers, 403 retained for authenticated callers without the clinic-manager capability. Added a per-route regression test; clinic scoping/redaction behavior remains unchanged.
- Existing synthetic Django workflow tests cover registration/login/session, account/profile/security, patient CRUD, assignment creation and runner submission, real available result metadata, dashboard, support, subscriptions, clinic isolation and CSRF. No clinical scoring or reports were introduced.
- Local evidence: backend 164 passed/4 SQLite-inapplicable PostgreSQL skips; frontend 278 passed; TypeScript, production SSR build, Django checks, migration check and local HTTP smoke passed. Full browser-authenticated workflow and PostgreSQL-only tests remain pending.

## B11 — SSR، SEO و ساخت تولیدی — ۲۰۲۶-۱۲-۲۳

- Hard refresh داشبورد روی `127.0.0.1:8081` بررسی و اصلاح شد. query داشبورد `gcTime: 0` داشت؛ دادهٔ loader پیش از hydration حذف و همان endpointها دوباره fetch می‌شدند. تنظیم حذف شد تا cache hydration باقی بماند. Browser hard refresh بعد از اصلاح نشست روان‌شناس را حفظ کرد و dashboard با دادهٔ Django رندر شد.
- برای Django API، public content و sitemap محدودیت زمانی AbortSignal افزوده شد؛ تست جداگانه abort واقعی signal در timeout کوتاه را تأیید می‌کند. مسیرهای خطا بدون fixture fallback باقی می‌مانند.
- SSR واقعی با Django و PostgreSQL دورریختنی روی origin موقت 8081 صفحات عمومی را از محتوای staging DB رندر کرد؛ header `X-Forwarded-Proto: https` در درخواست‌های SSR آزموده شد. HTML اولیهٔ dashboard دادهٔ خصوصی را شامل نمی‌شود.
- SEO preview: canonical/title/description/noindex روی public pages تأیید شد؛ مسیر ارزیابی trailing slash canonical redirect می‌دهد؛ robots همهٔ crawl را می‌بندد؛ sitemap 404 است؛ صفحات حقوقی منتشرنشده 404 می‌مانند.
- frontend suite 282/282 در 19 فایل؛ آزمون متمرکز B11 46/46؛ TypeScript pass. دو اجرای مستقل build با mock flags خاموش: default client+SSR و Node server SSR هر دو موفق؛ اسکن خروجی compile شده رشته‌های fixture منتخب را پیدا نکرد.
- یک smoke جداگانهٔ Node SSR بعد از build به علت ناپایداری/خاتمهٔ listener Django در محیط اجرای طولانی ناموفق/نامعتبر ماند؛ این محدودیت به‌عنوان runtime artifact تست‌نشده ثبت شده، نه موفقیت. هیچ انتشار یا اتصال VPS انجام نشد.
- B11 محلی بسته شد. برای B12، قبل از هر deployment، Node SSR artifact باید دوباره روی listener Django پایدار به‌صورت runtime probe شود.

## B12 — اعتبارسنجی نهایی یکپارچه‌سازی، امنیت و دسترس‌پذیری

- PostgreSQL دورریختنی 170/170 پاس شد؛ آزمون تازهٔ انقضای session تأیید کرد session منقضی‌شده anonymous می‌شود و endpoint پروفایل 401 می‌دهد.
- Vitest 282/282، TypeScript، build مستقل client+SSR، `manage.py check`، migration check و `check --deploy` با تنظیم production محلی همگی موفق شدند. آزمون source fixture اسکن کل سورس را انجام می‌دهد؛ timeout آن از 5s به 30s افزایش یافت و test متمرکز 6/6 بود.
- HTTP واقعی با حساب روان‌شناس مصنوعی تازه‌ساخته‌شده: دریافت CSRF، password login، session/profile/patient list/dashboard، logout و anonymous شدن نشست پس از logout موفق. seed command عمداً password نمی‌گذارد؛ تنها همان ردیف تازه synthetic در PostgreSQL tmpfs برای تست رمز محلی password گرفت.
- build مستقل preset `node-server` موفق شد و همان artifact با Django پایدار و CMS مصنوعی routeهای اصلی را پاسخ داد؛ noindex/robots و عدم حضور patient payload در HTML اولیهٔ dashboard تأیید شد. دو session synthetic جداگانه با `Cache-Control: no-store` dashboard گرفتند؛ مالک یک patient و حساب روان‌شناس دیگر صفر patient دید. آزمون‌های PostgreSQL تمام boundaryهای مالکیت، clinic، private media و Admin را اجرا کردند.
- محدودیت مهم در checkpoint اولیه این بود که ابزار مرورگر attach نشده بود. follow-up دستی تاریخ‌دار پایین‌تر اکنون login/error labels، focus، دوحسابی، logout و نقش کلینیک را پوشش می‌دهد؛ تبلت، keyboard order کامل، browser network error و p95 هنوز بازند. آخرین recheck روز ۲۳ دسامبر نشان داد Node قدیمی هنوز فعال است و chunkهای build تازه را با HTTP 500 پاسخ می‌دهد؛ هیچ restartای انجام نشد و مالک باید فقط Node را با artifact تازه بالا بیاورد.
- B12 remains open for manual browser acceptance and a repeatable latency baseline. The 2026-12-23 PID 18468/chunk failures are historical and predate the owner's subsequent restoration report. The later Phase 1 build-safety preflight only detected PID 7996 referencing `.output`; it did not test runtime health. Do not treat either process observation as a B12 acceptance result. Remaining keyboard/assistive-technology, in-app API error/recovery, session/cache acceptance and p95 baseline stay pending. Django, proxy and PostgreSQL were not restarted by this work.

### پیگیری مرورگر دستی، ۲۲ دسامبر ۲۰۲۶

- اجرای همان محیط synthetic مالک روی `127.0.0.1:8080` تأیید کرد: ورود، داشبورد مالک (یک بیمار مصنوعی، ۹۰ روز اشتراک)، خروج، redirect پس از خروج، حساب دوم با فهرست بیمار خالی، refresh نشست دوم، ورود مدیر کلینیک، فهرست بیمار کلینیک خالی، و صفحهٔ forbidden روان‌شناس برای `/clinic`.
- در صفحه‌کلید، Tab یک outline واضح داشت؛ در فرم ورود labelهای موبایل/رمز و دو خطای اعتبارسنجی برای فیلدهای خالی دیده شد.
- قطع واقعی مرورگر با DevTools Offline روی `/dashboard` به `ERR_INTERNET_DISCONNECTED` منتهی شد. بعد از برگشت به No throttling و reload، داشبورد authenticated با یک بیمار synthetic و اشتراک فعال دوباره نمایش داده شد و session باقی ماند. این آزمایش خطای browser document را نشان می‌دهد، نه پیام خطای API در خود برنامه.
- یک بارگذاری مجدد ثبت‌شده در DevTools: DOMContentLoaded 28.78s، Load 29.18s، Finish 31.11s، 83 request و 1,473,033 bytes. این یک نمونه است و p95 یا علت قطعی برای کندی محسوب نمی‌شود.
- پاسخ واقعی CMS خالی بود. `setup_local_acceptance` محتوای editorial را seed نمی‌کند؛ صفحهٔ اصلی خالی بودنش ناشی از دادهٔ seed نشده است. ارزیابی synthetic در دستهٔ نامرئی است و API در staging غیر-DEBUG fixtureها را عمداً کنار می‌گذارد. هیچ fallback یا اجازهٔ fixture تغییری نکرد.
- تبلت اندازه‌گیری‌شده، گردش کامل Tab برای همهٔ صفحات، API failure/recovery درون‌برنامه‌ای بدون reload و آزمون رسمی p95 هنوز انجام نشده‌اند؛ بنابراین B12 بسته نشده است. هیچ کد محصول، DB پایدار، image/container/volume، VPS یا Git تغییر نکرد.

### پیگیری مرورگر دستی، ۲۳ دسامبر ۲۰۲۶

- Chrome iPad Mini روی ۷۶۸×۱۰۲۴ پیکسل: داشبورد و فهرست مراجع RTL در visual spot check قابل استفاده بودند و overflow آشکار دیده نشد. مسیر مستقیم `/dashboard/patients` دادهٔ synthetic همان حساب را نشان داد؛ پس از بازیابی `No throttling`، hard refresh داشبورد نشست را حفظ کرد.
- آزمون محدود Offline با جست‌وجوی `xyz` ردیف قبلی را تا hard refresh نگه داشت؛ پس از اتصال، حالت خالی درست آمد. درخواست ناموفق API در DevTools پیدا نشد و تنها 404 مشاهده‌شده مربوط به دارایی محلی `__l5e/assets-v1/.../ravancheck-logo.jpg` بود. پس نقص API یا موفقیت error-state اثبات نشده است.
- شبکهٔ مرورگر به حالت عادی برگشت، شبیه‌سازی دستگاه خاموش شد و صفحه به `/dashboard` برگشت. پیمایش کامل صفحه‌کلید، error/recovery قابل‌انتساب به API، assistive technology و baseline p95 همچنان بازند؛ کد محصول و آزمون‌های خودکار تغییر نکردند.
- تلاش برای آزمون منوی حساب با Tab/جهت به‌علت باقی‌ماندن focus ابزار روی نوار آدرس، traversal برنامه را اعتبارسنجی نکرد؛ منو بسته و داشبورد حفظ شد.

## Release a65751a backup recovery — 2026-12-23

- Official age v1.4.0 was installed locally. A new owner-local `age-pq` identity was generated outside the repository and temporary directories with a restricted Windows ACL; local round-trip encryption/decryption passed. The private identity stayed local.
- The new public recipient was installed on the VPS and a unique encrypted backup was created. It contains eight archives (database, four volumes, configuration/secrets, TLS, and rollback images); SHA256 checks passed. Previous backups were preserved.
- The PowerShell 5.1 restore script reads Docker labels from JSON, checks `NetworkMode=none`, validates restricted tmpfs, and rejects persistent volume or bind mounts. Disposable PostgreSQL 16 restore passed (`django_migrations=54`, invalid indexes `0`); plaintext and the labeled container were removed, with no restore volume left behind.
- Existing VPS services and database volume remained unchanged; release activation did not occur. The older ciphertext remains preserved but still needs its original identity for restore.

## Successful VPS release activation — 2026-12-26

- Activated only Backend and Frontend from approved commit `a65751add1e0f1d317af2ec97a228c9c8b99d152` using the existing Compose files and the release image override. Active IDs: backend `sha256:a7c593dbc1e62f19f991161baf53fb5b84effaf23cdbdb7e4e8bf4dfda152351`; frontend `sha256:a82771263d7e87bf382a6d3008c50417863bf9954af6fd1a37ac4118310724c4`.
- Before activation, the fresh encrypted backup passed all 11 SHA256 entries, disposable PostgreSQL 16 restore, migration-registry comparison (54 rows), physical backup verification, and encrypted archive listing checks. No real migration ran. The database container, five named persistent volumes, Nginx container, firewall, TLS and existing configuration were preserved.
- `collectstatic --noinput` completed. All four services ended healthy. Public routes, Admin login/CSS, health endpoint, private API denial, private-media denial, HTTPS redirect, security headers, `noindex` and lack of Basic Auth challenge passed.
- One intermediate automatic rollback was caused by nondeterministic Docker mount-array ordering in an exact JSON string comparison, not a mount change. A normalized, sorted field comparison was used for the successful activation. Public probing observed short interruptions during recreation and rollback; zero downtime is not claimed.
- Local backup ciphertext remains in the owner’s local restore-copies location; decrypted test artifacts and disposable PostgreSQL were cleaned up. The owner’s age identity stayed local. No production credentials were logged.

