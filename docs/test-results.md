# Test results

The current master-plan phase summary and outstanding acceptance checks are consolidated in `docs/RAVANCHECK_PRODUCT_COMPLETION_REPORT.md`.

## Phase 1 assessment Admin metadata — 2026-12-23

| Check | Result | Environment / evidence |
|---|---:|---|
| Backend assessment/Admin/import tests | **33 passed, 1 skipped, 0 failed** | `DiscoverRunner.run_tests(['assessments'])`; SQLite `:memory:` shared test DB and unique temporary `MEDIA_ROOT`. The single skip is the row-lock concurrency test because SQLite does not support `select_for_update`; PostgreSQL-specific concurrency is not claimed by this run. Django system checks passed. |
| Public metadata isolation test | **1/1 passed** | A published synthetic catalog entry exposed only the existing public `references` field. Source-reference IDs, license details and clinical-review notes were absent from both the public DTO and response body. Test used the same in-memory DB pattern and temporary media root. |
| Frontend catalog integration | **20/20 passed** | `bun x vitest run src/test/workspace.test.ts src/test/dynamic-content.test.ts`; two files. |
| Metadata persistence and clinical boundary | Pass | Admin POST persisted source-reference list, licensing object and clinical-validation object while preserving an unknown legacy metadata key. An associated draft remained draft and `is_clinically_executable=False`. |
| Metadata shape validation | Pass | Admin rejected an object for source references and arrays for licensing/clinical metadata; no row update occurred. |
| Persistence safety | Pass | Backend test database was SQLite in-memory; media used a temporary directory cleaned by the command. No persistent database, owner fixture, image, volume or live service was used. No model/migration changes were made. |

Combined targeted backend result: **34 passed / 1 skipped / 0 failed** (33/1 from the assessment suite plus one public-metadata isolation test). Assessment content itself remains owner-supplied. The new metadata fields only store administrative records; they do not prove licensing or clinical validity and do not enable publication or execution.

During the first run, one new test incorrectly expected JSON `null` to be rejected even though the optional field treats it like an empty value. The assertion was changed to use an array, which is an invalid shape for that field. The final rerun above passed; no product defect was established by the first assertion failure.

## Phase 1 foundation verification — 2026-12-23

| Check | Result | Command / safety boundary |
|---|---|---|
| Django system check | Pass | `backend/.venv/Scripts/python.exe manage.py check`, `DJANGO_SETTINGS_MODULE=config.settings.test`, `DATABASE_URL` and `DATABASE_URL_FILE` empty; no issues |
| Migration drift | Pass | `manage.py makemigrations --check --dry-run`: no changes detected. No migrations were applied and no database URL was configured |
| Scope | Foundation commands read-only | The checks applied no migrations and wrote no DB data; the separately recorded build-safety source change did not touch or re-audit the B12 runtime |

## Phase 1 SSR build safety — 2026-12-23

| Check | Result | Command / evidence |
|---|---|---|
| Build safety unit tests | Pass | `bun run test:build-safety`: 5/5; Windows CIM and Posix process parsers, absolute/relative Node SSR entry detection, and unrelated-process rejection |
| Full frontend regression | Pass | `bun run test`: Vitest 282/282 across 19 files, then build-safety 5/5 |
| TypeScript and script syntax | Pass | `bun x tsc --noEmit`; `node --check` on the wrapper, helper and tests |
| Active artifact preflight | Expected refusal / safety pass | `bun run build --preflight-only` found active Node SSR PID 7996 and stopped before Vite/build writes. No artifact was changed |
| Production build | Not run | The owner-restored Node process was using `.output`; building would overwrite its artifact. Existing B11/B12 production-build evidence remains historical, not re-run by this change |

## Phase 0 network interruption and isolated release build — 2026-12-23

| Check | Result | Actual evidence / boundary |
|---|---|---|
| Local application baseline | Pass, narrow scope | The real browser loaded `http://127.0.0.1:8080/login`; captured same-origin `GET /api/v1/public/content/` and `GET /api/v1/auth/context/` both returned HTTP 200. This is not an authenticated workflow test. |
| Network interruption | Pass, browser-level only | CDP network emulation was set offline for the local tab and a reload produced Chrome's `ERR_INTERNET_DISCONNECTED` page for `127.0.0.1:8080`. This is a browser navigation failure, not an application-level API error state. |
| Network restoration / recovery | Partial; acceptance remains pending | Network emulation was reset to online and a fresh local tab loaded the homepage. Browser Use blocked navigation from the original Chrome internal `data:` error page, so same-tab retry/recovery and in-app API error recovery were not verified. No session or database data was changed. |
| Production client + Node SSR build | Pass, isolated workspace | `bun run build` succeeded in `D:\RavanCheck\.local-build-isolated-phase1`; output included `.output/server/index.mjs`, and build output reported Nitro preset `node-server`. The owner's active `frontend/.output` was not written. This is build evidence only, not a server runtime smoke test. |
| Temporary build cleanup | Blocked by command policy | The environment rejected the explicit PowerShell `Remove-Item` cleanup command. The isolated clone and its `node_modules` junction remain at the path above; the junction targets the existing `frontend/node_modules`. No existing service or database was changed. |

The Phase 0 network acceptance is still incomplete: the observed browser-level outage and fresh-tab recovery do not prove application-level retry behavior or recovery in the affected session. Do not close B12 on this evidence.

## B12 local brand asset correction — 2026-12-23

| Check | Result | Actual observation |
|---|---|---|
| Asset regression test | Pass | Targeted `phase10.test.ts`: 19/19. It verifies the configured brand placeholder is `/favicon.png`, that the file exists under `public/`, and that shell/runner image fallbacks are present. |
| Full frontend regression | Pass | `npm test`: 282/282 across 19 files. |
| TypeScript | Pass | `node_modules/.bin/tsc.exe --noEmit`: exit 0. An initial `npx tsc` attempt invoked an unrelated package and failed; it was not counted as the project TypeScript check. |
| Production client + SSR build | Pass | `npm run build`: Vite/Nitro completed both client and server output. |
| ESLint | Changed files pass with warning; full repository fails | Targeted lint on `runner/layout.tsx` and `phase10.test.ts`: 0 errors, 1 existing `react-refresh/only-export-components` warning. Full `npm run lint` reports 674 formatting errors and 40 warnings across the existing frontend; this unrelated repository-wide formatting debt was not mass-reformatted. |
| Django configuration and migration checks | Pass | With database URL env vars explicitly empty to avoid loading a configured DB URL, `manage.py check --settings=config.settings.test` found 0 issues and `makemigrations --check --dry-run` reported no changes. |
| Local served favicon | Pass | Read-only GET `http://127.0.0.1:8080/favicon.png`: HTTP 200, `image/png`, 5802 bytes. The existing listener was not restarted. |
| Backend regression suite | Pass on isolated SQLite; 4 skips | Full pytest suite ran with `DATABASE_URL` and `DATABASE_URL_FILE` empty and Django's default DB set to `:memory:`: 166 passed, 4 skipped because they require PostgreSQL-only behavior. The four tests passed in the previously recorded disposable PostgreSQL run (170/170); no persistent DB was touched. |
| Owner browser acceptance | Partial | On the existing owner session, focusing patient search then pressing Tab visibly focused the sort select. Earlier Tab sequence also showed the create-assessment button focus. This is representative evidence, not complete keyboard-order or assistive-technology acceptance. The listener was not restarted. |

### Browser public empty state and interrupted local artifact — 2026-12-23

| Check | Result | Actual observation |
|---|---|---|
| Authenticated patient search / empty state | Pass | A synthetic query `nonexistent-b12-check` sent `GET /api/v1/patients/?page=1&sort=recent&search=nonexistent-b12-check`, received HTTP 200 and rendered the Persian empty-result message. No patient data was changed. |
| In-app API failure behavior | Not established | DevTools Offline was selected, but the attempted controlled input update did not produce a new patient API request; no failed response or app error was observed. Network conditions were restored and verified as `No throttling`. This remains incomplete. |
| Existing Node SSR runtime after build | Failed / owner recovery needed | `npm run build` replaced `frontend/.output` while the Node SSR process on loopback 8082 remained alive with its earlier manifest. Chrome then showed script chunk failures; a direct GET to one previous chunk returned 404. Django 8000 and the 8080 proxy remained listening. No database or container was changed. |
| Runtime recovery attempt | Blocked at that historical check | The execution tool rejected a narrowly scoped restart of only PID 18468 before it ran, so the PID was not stopped by that attempt. The owner later reported that local Node SSR was restored. The later Phase 1 non-writing build preflight found PID 7996 referencing the current Node entry, but did not check HTTP/SSR health; no B12 runtime recheck was performed. |

At the time of this historical check, the production build output contained `/favicon.png` while the running Node process was stale relative to it. The owner subsequently reported restoring Node SSR. Do not interpret either the historical build pass or the later process preflight as runtime acceptance of the restored artifact.

### Latest B12 runtime and empty-content recheck — 2026-12-23

| Check | Result | Actual observation |
|---|---|---|
| Local listener/process state | Pass, read-only | Django remained on `127.0.0.1:8000`, proxy on `127.0.0.1:8080`, and Node PID 18468 on `127.0.0.1:8082`. The Node command line points to `frontend/.output/server/index.mjs`; it was not restarted. |
| Current client chunks vs live SSR manifest | Runtime failure confirmed | Current build directory contains differently hashed asset chunks. A chunk URL retained by the live page returned HTTP 500 through both the proxy and direct Node origin. Chrome DevTools shows multiple old JS/CSS chunk failures and the page remains at “loading account”. |
| Public CMS API | Pass, empty data | `GET http://127.0.0.1:8080/api/v1/public/content/` returned HTTP 200 with 0 homepage sections, assessments, categories, plans, header links, and footer links. This is consistent with absent editorial seed rows. |
| Local development DB record check | Pass, read-only | Without migrations or writes, Django ORM against `backend/db.sqlite3` found 0 `SiteSettings`, 0 `PublicPage` rows (0 published), 0 visible navigation items and 0 visible FAQs. It found 14 assessments total (1 published) and 2 categories (1 visible), consistent with 13 imported drafts plus one hidden-category synthetic acceptance fixture. |
| Empty assessment bank cause | Expected exclusion; no defect confirmed | `setup_local_acceptance` publishes a marked synthetic assessment/version but places it in an invisible category. The public catalog excludes invisible categories and, with `DEBUG=False`, excludes marked development fixtures. Workspace catalog consumers use this public endpoint. Neither publication status nor user authorization is the cause. |
| Recovery/cleanup | Not performed | No service restart, data migration, DB write, or process termination was performed. The owner’s local B12 environment remains running; only the stale frontend runtime prevents current browser hydration. |

At the time of this runtime check, the owner handoff requested a Node SSR restart. The owner later reported restoration; this older runtime observation remains historical and was not rechecked after that report.

### Owner-reported Node SSR restoration — 2026-12-23

| Check | Result | Evidence boundary |
|---|---|---|
| Node SSR restore | Owner-reported pass | Owner reports the local environment was restored after identifying that the default build replaced the Node server artifact with a Cloudflare module artifact. This execution did not recheck or restart the process. |
| Future build command | Corrective instruction recorded | Use `NITRO_PRESET=node-server` explicitly and do not overwrite artifacts currently used by running processes. |
| Remaining B12 browser acceptance | Pending | Full keyboard order/assistive technology, in-app API failure and recovery, account/session/cache isolation after restoration, and repeatable performance baseline remain untested/pending. The owner-reported restoration does not establish these results. |

The broken `__l5e/assets-v1/.../ravancheck-logo.jpg` reference was corrected to the existing local favicon. CMS and assessment emptiness remain expected for the current synthetic setup. B12 is still open for full keyboard/assistive-technology review, in-app API error/recovery, and a repeatable performance baseline.

## B12 final integration/security validation — local synthetic environment

### Owner-assisted browser follow-up — 2026-12-22

| Check | Result | Actual observation |
|---|---|---|
| Password login and role landing | Pass | Synthetic psychologist and clinic-manager sessions reached `/dashboard` and `/clinic`. |
| Psychologist own dashboard | Pass | Owner dashboard showed one synthetic patient and active 90-day synthetic subscription. |
| Logout and unauthenticated direct route | Pass | Logout returned to login; owner had previously confirmed direct `/dashboard` redirects after logout. |
| Cross-account patient/cache isolation | Pass, sequential same-browser check | After logout and login as the second synthetic psychologist, dashboard and refresh showed zero patients; no first-account patient appeared. This was not a concurrent two-browser-session check. |
| Clinic role boundary | Pass | Manager opened clinic dashboard/patient list; independent psychologist opened `/clinic` directly and received the app's forbidden page. Clinic patient list was empty because the only synthetic patient belongs to the standalone owner. |
| Keyboard focus and login form validation | Partial pass | Tab focus had a visible outline; Persian field labels were visible; submitting empty login fields showed field-specific validation errors. Full-page keyboard-order and assistive-technology review remain open. |
| Tablet responsive viewport | Not tested | Owner confirmed desktop and mobile; this run did not set a measured tablet viewport. |
| Network error/timeout UI in browser | Not tested manually | Automated loading/error tests remain the available evidence. |
| Public CMS content | Empty by setup | Actual `GET /api/v1/public/content/` returned HTTP 200 with zero homepage sections, categories, assessments, plans, and header/footer navigation. The disposable acceptance setup did not run an editorial CMS seed command; SSR returned the expected empty state. |
| Synthetic assessment catalog | Empty by deliberate filters | Acceptance command creates a published synthetic version under an invisible category. The staging public-content view excludes development fixtures when `DEBUG=False`; no fixture-protection change was made. |

### Browser network interruption and recovery — 2026-12-22

| Check | Result | Actual observation |
|---|---|---|
| Browser offline failure | Pass, browser-level | Chrome DevTools Network conditions was set to Offline and `/dashboard` was reloaded. Chrome displayed `ERR_INTERNET_DISCONNECTED`; no application document was received, so this does not prove an in-app API error message. |
| Network restoration and dashboard recovery | Pass after reload | DevTools was restored to No throttling; reloading the same local origin returned the authenticated synthetic psychologist dashboard with the same one synthetic patient and active 90-day subscription. Network requests completed and the local session remained valid. |
| Single reload timing | Observation only | DevTools recorded DOMContentLoaded 28.78s, Load 29.18s, Finish 31.11s, 83 requests and 1,473,033 bytes transferred. This is one browser sample, not a p95 benchmark and does not establish an application defect or its cause. |

### Tablet viewport and direct route — 2026-12-23

| Check | Result | Actual observation |
|---|---|---|
| Measured tablet dashboard | Pass, visual spot check | Chrome iPad Mini emulation at 768×1024 showed the RTL dashboard with its navigation/header, statistic cards, activity section and recent assessments. No obvious clipping or horizontal overflow was visible in the viewport. This was not a full-page or assistive-technology audit. |
| Direct patient URL and refresh | Pass | Direct navigation to `/dashboard/patients` rendered the current synthetic psychologist's patient. After restoring `No throttling`, hard refresh of `/dashboard` rendered the dashboard again and retained the session. Device emulation was turned off and the browser returned to `/dashboard`. |
| In-app API failure/recovery | Not established | With DevTools Offline, entering synthetic search text `xyz` left the previous patient row visible; after restoring network and hard-refreshing, the expected empty search state appeared. No failed API request attributable to the endpoint or visible error/recovery message was identified, so this is not a pass and does not prove a defect. Console showed a 404 for a local `__l5e/assets-v1/.../ravancheck-logo.jpg` resource, not linked to the API. Network was restored to `No throttling`. |
| Complete keyboard traversal | Not tested in this follow-up | The native UI tool opened the account menu, but Tab/arrow events remained directed at Chrome's address bar. The menu was closed; this attempt is not application keyboard evidence. Earlier visible-focus observation remains partial evidence only. |

### Public catalog and CMS diagnosis — 2026-12-23

| Check | Result | Actual observation |
|---|---|---|
| Live local public-content API | Pass, read-only HTTP | `GET http://127.0.0.1:8080/api/v1/public/content/` returned HTTP 200. Counts were 0 homepage sections, 0 assessments, 0 categories, 0 plans, 0 header items and 0 footer items. |
| Synthetic assessment visibility | Expected exclusion; no security change | `setup_local_acceptance` creates `published=True`, `catalog_visible=True` (model default), a published development-executable version, and attaches it to the hidden `synthetic-acceptance` category. The public API filters hidden categories and, when `DEBUG=False`, filters `is_development_fixture=True`. Frontend assessment-bank and assignment selectors read this public catalog, so the synthetic record is intentionally absent in the current runtime. Publication status was not the cause; no permission defect was found. Fixture protection was not weakened. |
| Empty public homepage | Expected missing content | The acceptance command does not create editorial CMS records. The API's 200 response with zero sections/navigation is consistent with the disposable DB having no CMS seed. No unapproved public copy or placeholder facts were invented. |
| Dashboard restoration | Pass, browser | After restoring DevTools `No throttling`, direct `/dashboard` rendered the synthetic psychologist dashboard and the same one synthetic patient/active 90-day subscription. Browser environment remains open for the owner. |
| In-app offline query error state | Not established | Offline search did not yield an attributable failed API request or app error UI. This does not pass or fail the API error/recovery requirement. |
| New code regression tests/builds | Not run | No application source changed in this continuation; documentation-only evidence update. Latest historical suites remain PostgreSQL backend 170 passed/0 failed and frontend 282 passed/0 failed, with prior TypeScript, migration, Django checks and production builds passed. |

Browser-wide offline interruption/reload recovery and a measured 768×1024 tablet spot check are complete. In-app API failure/recovery without a full reload, complete keyboard traversal/assistive-technology review, and a repeatable performance baseline remain open. No application code was changed; prior suite counts below were not rerun.

| Check | Result | Evidence / limitation |
|---|---:|---|
| Full backend suite, disposable PostgreSQL | **170 passed, 0 failed** | PostgreSQL 18 local container with tmpfs only; pytest used/dropped its isolated test database. Includes an added expired-Django-session regression. No persistent development database or VPS connection. |
| Session-expiry regression | **1 passed** | Forced a local Django session expiry, then verified `/api/v1/auth/session/` becomes unauthenticated and private profile returns 401. |
| Authenticated local HTTP flow | Pass | Synthetic psychologist over the real local Django listener: context/CSRF, password login, session, profile, patient list, dashboard, logout, and anonymous post-logout session. Synthetic user had no password from the idempotent seed command; a temporary password was set only on that newly created synthetic row in the disposable DB. |
| Authorization and private-data suite | Pass | Full backend suite includes owner/cross-owner patient and result denial, assignment scoping, clinic role boundaries, anonymous API, private media, and admin permissions. This is Django runtime/test-client evidence, not a manual browser walk-through. |
| Frontend Vitest | **282 passed, 0 failed** | 19 files, sequential run. The fixture-isolation scan timeout was raised from 5 to 30 seconds; focused test passed 6/6 and full suite passed. |
| TypeScript | Pass | `bun x tsc --noEmit`. |
| Production client + SSR build | Pass | Sequential `bun run build`; client and SSR artifacts both generated. |
| Django checks and migrations | Pass | `manage.py check` clean; `makemigrations --check --dry-run` reported no changes. |
| Production security checks | Pass | `manage.py check --deploy --settings=config.settings.production` with temporary, strong local-only secret, local allowed hosts, and SMS/payment providers unavailable; no warnings. Secure redirect, secure/HttpOnly session cookie, secure CSRF cookie, HSTS and proxy HTTPS settings were verified. |
| Node SSR artifact runtime | Pass | Independent `RAVANCHECK_NITRO_PRESET=node-server bun run build` then fresh Node server with stable local Django + disposable PostgreSQL synthetic CMS. Home/about/contact/pricing/assessments/login/dashboard returned 200; robots disallowed crawl, sitemap remained disabled, noindex remained set. Two distinct synthetic sessions got dashboard 200 with `Cache-Control: no-store`; the owner account saw one synthetic patient and the second psychologist saw zero; neither response HTML contained the patient name/mobile or account mobile. `/privacy` and `/terms` remain unpublished/404. |
| Manual browser accessibility/responsive acceptance | **Partial; B12 remains open** | Follow-up tables record actual login, visible focus, labels/errors, session isolation, clinic boundary and a 768×1024 tablet spot check. Browser-level Offline error and reload recovery passed; complete keyboard order, app-level API failure recovery, assistive-technology review and formal p95 remain unverified. |
| External services, production/VPS, indexing | Not used | No live SMS/payment, analysis engine, real patient data, VPS, DNS or public indexing. |

### B12 execution notes

- An earlier full backend invocation overrode `pytest.ini` with development settings and produced 12 OTP-related failures; the supported pytest settings invocation later passed in full (169/169), then the new expiry test was added and the final full run passed 170/170. The override run is retained as a failed, non-canonical invocation, not hidden.
- An early Vitest run was launched concurrently with TypeScript/build and hit worker startup timeouts before tests ran. The sequential run reached 281/282 because the source fixture scan exceeded its hard-coded 5-second timeout; after the scoped timeout adjustment, focused and full frontend suites passed.
- The first listener run showed long gaps while the old Node process referenced chunks being replaced in `.output`; after stopping it, rebuilding the `node-server` artifact and starting a fresh listener, the route smoke and two-account authenticated SSR flow passed (the whole two-account flow took about 4 seconds). Django in-process checks returned the same APIs in 8–226 ms. No persistent delay was reproduced; a formal p95 performance benchmark remains unrun.
- A stale Node process initially returned 500/`ENOENT` after the build replaced `.output` while it still referenced old chunks. That process was stopped, a fresh `node-server` build was completed, and the final smoke used only the fresh matching artifact.
- B12 remains open because complete keyboard traversal, app-level API failure recovery, assistive-technology review and a repeatable performance baseline are still incomplete. The 768×1024 tablet spot check and browser-wide Offline/reload recovery passed, but they do not substitute for the remaining checks.

## B11 SSR, SEO and production build — 2026-12-23

| Check | Result | Evidence / limitation |
|---|---:|---|
| Focused B11 Vitest | **46 passed, 0 failed** | `dashboard-api`, `django-api`, `public-api`, and `phase10`; includes hydration cache retention, no-mock error propagation, HTTPS proxy header, bounded signal and abort behavior, noindex/robots/sitemap policies. |
| Full frontend Vitest | **282 passed, 0 failed** | 19 test files after B11 changes. |
| TypeScript | Pass | `bun x tsc --noEmit`. |
| Local Django-backed HTTP SSR | Pass | Real local Django + disposable PostgreSQL synthetic CMS data via `127.0.0.1:8081`; public homepage/about/contact/pricing/assessments returned 200. `/assessments/` returned 307 to canonical `/assessments`, which returned 200. |
| Raw HTML and SEO | Pass | Public title, CMS description, canonical, `noindex,nofollow,noarchive`; `/robots.txt` disallows all crawlers; `/sitemap.xml` returns deliberate 404 during noindex preview. `/privacy` and `/terms` are unpublished and return 404. |
| Authenticated browser/hydration | Pass | Synthetic psychologist login, direct `/dashboard`, hard refresh and session persistence; Django session/dashboard/subscription APIs returned 200 and dashboard hydrated with synthetic data. No patient information appeared in unauthenticated SSR HTML. |
| Loading/API error/timeout | Pass in UI and unit coverage | Dashboard transient loading resolves after successful API; 503/no-mock fallback tests remain failing closed. Django request signal aborts at configured timeout (short 20 ms regression test). |
| HTTPS proxy contract | Pass in unit + real-route boundary | Internal SSR requests preserve `X-Forwarded-Proto: https` and fail closed on redirects. No external HTTPS/VPS request was made. |
| Default production build | Pass | Independent `bun run build`, client output under `.output/public`, SSR output under `.output/server`; preview/mock flags set false. |
| Node SSR production build | Pass | Independent `RAVANCHECK_NITRO_PRESET=node-server bun run build`; `.output/nitro.json` identifies `node-server`, server entry exists. |
| Compiled fixture scan | Pass | JS/MJS output scan found none of `publicPreview`, `dashboardPreview`, synthetic psychologist mobile, or synthetic patient label. Build still contains false-valued VITE flag constants and generic preview-policy code; no fixture payload. |
| Node SSR artifact HTTP smoke | Pass in B12 | Re-run with a stable local Django listener and disposable PostgreSQL synthetic CMS. B12 table above records route, noindex and private-HTML results. |
| Public indexing / live infrastructure | Not changed | No live DNS, VPS, public indexing, certificate or deployment changes. |

The dashboard refresh defect was caused by `gcTime: 0` on the overview query. TanStack Router's loader populated the QueryClient, but the result was immediately garbage-collected before the dashboard consumer hydrated, causing duplicate requests and a prolonged pending state. Removing the override lets the loader's result survive into hydration; refresh then completed with the real local session and API responses.

## B10 final acceptance update — 2026-12-22

| Check | Result | Evidence / limitation |
|---|---:|---|
| Backend full suite, disposable local PostgreSQL | **169 passed, 0 failed** | `cd backend; $env:DATABASE_URL=<loopback disposable PG>; .\\.venv\\Scripts\\python.exe -m pytest -q --tb=short`; pytest created/dropped its test DB. Temporary PostgreSQL container had tmpfs storage and no Docker volume. No VPS or persistent development DB was used. |
| Backend full suite, SQLite | **165 passed, 4 skipped** | `cd backend; .\\.venv\\Scripts\\python.exe -m pytest -q --tb=short`; skips are PostgreSQL-only concurrency/locking tests run in the PostgreSQL suite above. Persistent `backend/db.sqlite3` was not used as the test DB. |
| Authentication/registration targeted suite | **16 passed, 1 PostgreSQL-only skipped** | Includes actual multipart registration payload shape, registration with no required documents, and exact current-version legal acknowledgements. |
| Browser registration after fix | Pass | Real local Django + Vite, synthetic account, OTP from local development-only outbox. Registration completed without accepting any legal document because none was required. No real SMS. |
| Browser sign-in/dashboard/session | Pass for initial authenticated flow | Synthetic password login succeeded; dashboard and APIs returned 200. Refresh/session persistence had passed earlier on standard local origin. In the later alternate-port isolation attempt, APIs returned 200 but the page remained on its loading view after hard refresh; this alternate-port behavior is recorded as an environment caveat, not claimed as a new pass. |
| Browser profile, patient, assignment, result, support | Pass | Synthetic profile edit, patient create/edit, non-clinical assignment, answer submission, available result display without score/interpretation, and support ticket/reply were completed in the earlier B10 local browser flow. |
| Cross-owner browser checks | Pass | Account A received 404 for account B's synthetic patient and result; A's assignment list excluded B's synthetic assignment. No patient/result data was exposed. |
| Clinic role boundary | Pass | Independent psychologist request to clinic overview was forbidden; backend tests cover allowed manager/member scopes and denial behavior. |
| CSRF | Pass in local security checks | Django tests continue to exercise CSRF-protected state changes; previous standard-origin browser smoke confirmed tokenless admin POST=403. CSRF remains enabled. |
| Backend security/integrity | Pass | Analysis/scoring, interpretation, PDF, SMS and payments remained disabled/unconnected. Synthetic technical assessment fixture only; no fabricated clinical result. |
| Registration defect fixed | Pass | Multipart `acceptedDocuments` JSON string is decoded server-side. Invalid format and mismatched or unaccepted current legal versions still return validation errors. |

The local candidate clinic API currently returns JSON **401** for anonymous requests; the older live VPS version returned **403** for the same requests. Any future deployment check must identify the deployed version before asserting the expected anonymous status.

Earlier in the PostgreSQL retry sequence, one full run had 166 passes and 2 failures. Both failures were cascading `connection is closed` errors after a public media test closed a psycopg connection while its class used `TestCase` transaction wrapping. The class was changed to `TransactionTestCase`; targeted content tests passed 39/39, then the full suite passed 168/168 and, after adding the registration multipart regression, the final suite passed 169/169. The failed run is retained here for transparency and is superseded by the successful reruns. The browser's first registration completion also failed with the multipart parsing mismatch; the fix was followed by a successful UI registration.

## B10 local API integration milestone

| Check | Result | Evidence / limitation |
|---|---:|---|
| Django backend suite | Pass | 164 passed, 4 skipped because they require PostgreSQL-specific behavior; run from `backend` with `.venv\\Scripts\\python.exe -m pytest -q`. |
| Clinic anonymous/authenticated boundary | Pass | Seven clinic GET routes each return the shared JSON 401 envelope anonymously; psychologist-to-clinic access remains 403. Targeted `backend\\organizations\\tests.py`: 25 passed, 1 PostgreSQL-only skip. |
| Frontend unit/integration suite | Pass | Vitest: 278 passed across 19 files. |
| TypeScript | Pass | `bun x tsc --noEmit`. |
| Production client + SSR build | Pass | `bun run build`; client and SSR bundles completed. |
| Django system and migration checks | Pass | `manage.py check` clean; `makemigrations --check --dry-run` reports no changes. |
| Local HTTP smoke | Pass | 9 probes: health/session/Admin=200; anonymous clinic/dashboard APIs=401; homepage/login/direct dashboard/direct clinic=200. Startup script also confirmed Admin GET CSRF cookie and tokenless POST=403; managed processes stopped after checks. |
| Synthetic end-to-end backend workflows | Pass in test runtime | Covered by the backend suite using temporary test DB records; no persistent local or VPS data was seeded. |
| Authenticated browser journey / PostgreSQL-specific suite | Superseded by final update above | Final B10 acceptance results are recorded in the 2026-12-22 section; historical pending status below is retained for audit chronology only. |

## Phase 5D targeted post-rollback checks

| Check | Result | Evidence / limitation |
|---|---|---|
| Frontend public API SSR header regression | Pass | `bun run test src/test/public-api.test.ts`: 7 tests passed; server-side internal request asserts `X-Forwarded-Proto: https` |
| Compose parse | Pass | `docker compose -f compose.staging.yaml config --quiet` |
| Frontend-only build/export PowerShell parser | Pass | AST parse passed for `phase5d-build-ssr-proxyfix.ps1` and `phase5d-upload-ssr-proxyfix.ps1` |
| VPS candidate health/SSR integration | Pending | No remote candidate command has run after rollback; do not treat as verified |
| VPS existing services after rollback | Owner-reported pass | Four services healthy; PostgreSQL and volume preserved; no failed candidate container retained |
| `bash -n` in local execution environment | Not run | Windows bash launcher was inaccessible; owner-side command must validate LF-normalized script before execution |

## Phase 5D private-media security gate — owner report

| Check | Result | Evidence / limitation |
|---|---|---|
| Backend health / Nginx TLS / loopback bindings | Owner-reported pass | Candidate reached security gate; all Nginx ports remained loopback-only |
| Unauthenticated app/Admin/API/static gate | Owner-reported pass | `/`, `/login`, `/admin/login/`, `/api/v1/health/`, and `/static/admin/css/base.css` returned 401 |
| Private-media response | Owner-reported 404; intentional | Nginx has a private `/media/` deny route; authentication must not make private assets reachable |
| Corrected activation assertion | Prepared | Requires 401 on the other routes and 404 only on private-media routes; post-rollback service health still needs owner-side read-only verification |
| Served certificate check | Prepared | Replaced host-file read with loopback `openssl s_client -verify_return_error -verify_hostname`; requires apex and www SANs |
| Corrected private activation | Owner-reported pass | Four services healthy; DB/volumes unchanged; TLS SANs verified; unauthenticated 401; authenticated homepage 200; private media 404; HTTP redirect 308; public ports not reported open |

## Public preview allowlist preparation

| Check | Result | Evidence / limitation |
|---|---|---|
| Merged public-preview Compose config | Pass | `docker compose -f compose.staging.yaml -f compose.public-preview.yaml config`; public 80/443 only on Nginx, no host ports on DB/backend/frontend |
| Nginx public allowlist | Prepared, not server-tested | Explicit public informational/static/media/CMS GET/HEAD paths; all unmatched routes inherit Basic Auth; requires owner-side `nginx -t` before apply |
| Public VPS reachability / renewal | Blocked | No remote changes while independent host identity confirmation required by owner is outstanding |

## Phase 5D domain and HTTPS readiness — 2026-12-19

| Check | Result | Evidence / limitation |
|---|---|---|
| Resume SSH test from this execution environment | Blocked | Windows OpenSSH with `BatchMode=yes`, `StrictHostKeyChecking=yes`, `ForwardAgent=no` still returns `Permission denied (publickey,password)`; `ssh-add -l` says agent access is denied and `Get-Service ssh-agent` finds no service in this environment |
| Phase 5D pre-change backup | Owner-reported pass | Encrypted DB: `/opt/ravancheck-staging/.backups/ravancheck-staging-db-20261220T174411Z.tar.gz.age`; config: `/opt/ravancheck-staging/.backups/phase5d-config-20261220T174411Z`; no independent hash/restore from this environment |
| Phase 5D root preflight / UFW | Owner-reported pass, read-only | UFW active/default inbound deny; only SSH 38222 v4/v6; no 80/443 rule/listener; empty DOCKER-USER chains; Certbot absent. No firewall change |
| Phase 5D root-script guards | Prepared, not run | Correct `.backups/phase5d-config-*/SHA256SUMS` path; htpasswd parent/file permission checks and Nginx UID 101 read test are enforced by the script. Owner command will normalize LF and run remote `bash -n` before root execution |
| Phase 5D root preparation | Owner-reported pass | Remote `bash -n`, Certbot 2.9.0 installation, staging Basic Auth, parent mode 0700, hash-file mode 0444, UID 101 read-only mount check. Firewall unchanged; no reboot or Docker restart |
| Phase 5D certificate issuance | Owner-reported pass | SAN `ravancheck.ir`, `www.ravancheck.ir`; expires 2027-03-20; temporary TCP/80 rule removed; UFW/SSH 38222 preserved; 80/443 closed |
| Phase 5D split build/export and upload/load scripts | Pass, parse only | PowerShell parser passed for both; Compose parse passed. Backend reuse enforced; frontend uses Phase 5C ECR Node mirror, same version. Actual frontend rebuild not run here because Docker Desktop pipe is permission denied |
| Owner-provided VPS infrastructure inspection | Pass, read-only | Four services healthy; app/DB ports not published; known five volume names recorded; no host 80/443 listener; Certbot absent. UFW not readable by deploy user (`sudo: a password is required`) |
| Candidate Compose configuration | Pass, parse only | `docker compose -f compose.staging.yaml config --quiet`; no remote deployment was performed |
| Candidate Django staging settings | Pass, import only | Synthetic env confirmed allowed hosts, trusted HTTPS origins, SSL redirect, secure cookies, proxy header and 86400-second HSTS; no database connection |
| Owner PowerShell build script | Pass, parser only | PowerShell AST parse succeeded |
| Bash script syntax | Not verified | Git Bash could not initialize in the sandbox (`NtCreateDirectoryObject ... 0xC0000022`) before parsing; scripts were not run on VPS |
| Image build / transfer / live HTTPS | Not run | Waiting for encrypted config+DB backup and authorized root firewall preflight |
| Apex DNS | Pass | `ravancheck.ir` A resolves to `62.60.191.124` |
| WWW DNS | Pass | `www.ravancheck.ir` CNAME targets the apex; its A resolution is `62.60.191.124` |
| SSH host verification | Pass for pinned key | SSH proceeded to user authentication under `StrictHostKeyChecking=yes`; independent Liara verification remains deferred |
| SSH user authentication | Blocked | Root and `ravancheck-deploy` both returned `Permission denied (publickey,password)`; `ssh-add -l` reports agent access denied in this execution environment |
| Public HTTP/HTTPS reachability | Blocked / not open | TCP tests to VPS ports 80 and 443 failed; no inbound rules or listeners were changed |
| Let’s Encrypt issuance / renewal | Not run | Cannot safely back up or configure VPS/Nginx/firewall without authorized SSH access |
| Live web, Admin, login, dashboards, API, static and media | Not run | No claim is made for either new domain; prior SSH-tunnel results do not verify HTTPS |
| Data and deployment preservation | Pass by no-op | No remote command that mutates state was executed; database, users, Compose services, and volumes were not changed |

No regression suite or image build was run. Exact handoff and rollback boundary: `docs/phase-5/PHASE_5D_DOMAIN_HTTPS_REPORT.md`.

## Phase 5C content seed and live-site verification — 2026-12-19

| Check | Result | Evidence |
|---|---|---|
| Django CMS/Admin integration | Pass, 3 targeted tests | Homepage Admin→public API, About Admin→API, and Contact Admin with disabled form + `intro` contract all passed (`manage.py test ...`, isolated test DB) |
| Django system check | Pass | `manage.py check --settings=config.settings.test`; no issues |
| Seed dry-run | Pass, read-only | VPS PostgreSQL staging settings predicted 18 create operations and wrote nothing |
| Seed apply / idempotence | Pass | First apply created 18 rows; second apply created 0 and preserved all existing content groups. No update/delete behavior |
| API payloads via private tunnel | Pass | content/about/contact all HTTP 200; 5 home sections; 5 header/3 footer nav items; 4 FAQs; 5 About sections; 0 plans, 0 contact channels and no contact form |
| Real VPS SSR and browser | Pass, targeted | Home SSR HTTP 200 (32,474 bytes); private desktop page renders all home sections and nav. Pricing FAQs and Contact staging empty state render in browser |
| Responsive viewport | Pass, targeted | At 390×844, document width 375px (no horizontal overflow), staging placeholder and menu work; returned browser to default desktop viewport |
| Backend image deployment | Pass | Prepared `linux/amd64` Phase 5 backend image extended with CMS command/admin/API fix; strict SSH/SCP; local/remote SHA-256 matched |
| Frontend image deployment | Pass | Production Node SSR bundle built with mock flags false and placed in prepared runtime image; strict SSH/SCP; local/remote SHA-256 matched |
| TypeScript / production SSR build | Pass | `bun x tsc --noEmit`; `bun run build` using Node server preset and preview flags false |
| Frontend full Vitest | Incomplete: 266 passed, 1 timed out | Existing `never offers purchase, payment, renewal or transactions in any subscription state` exceeded the 5,000ms test timeout during full run. The same test passed alone (1 passed, 6 skipped); another earlier full run also had a different unrelated 5s timeout, with its test passing alone. Neither timeout was hidden or waived |
| PostgreSQL / resource health | Pass, point-in-time | DB/backend/frontend/nginx healthy; containers used about 172 MiB combined at sample; disk 10 GiB free. No load test |
| Data preservation check | Pass, read-only | 4 accounts retained; 0 patient rows; seed touched no account/patient/assessment records. Backup made before content write |

No analysis engine, SMS, payments, public registration, clinical assessment source, real patient data, credentials, or public exposure was enabled. Full Phase 5C details: `docs/phase-5/PHASE_5C_REPORT.md`.

## Phase 5C live staging baseline before content seed — 2026-12-19

| Check | Result | Evidence |
|---|---|---|
| Live public-content API / SSR | Pass, private SSH tunnel | API HTTP 200; zero homepage sections, header/footer navigation, plans, categories; no site logo. SSR HTTP 200, 10,691-byte Persian RTL HTML; `HomeSections` maps an empty section list |
| Current staging content DB | Pass, read-only | Zero SiteSettings, PublicMediaAsset, NavigationItem, PublicPage, FAQ, BlogCategory, Article, SubscriptionPlan and AssessmentCategory rows |
| Approved local website content transfer | Not applicable / blocked by source | No populated approved site CMS/media rows; local category/plans are review-required or hidden synthetic placeholders; full-logo binary absent. No content was transferred or overwritten |
| Encrypted DB backup | Pass | age v1.4.0; VPS artifact `ravancheck-staging-db-20261219T214748Z.tar.gz.age`, DB dump only; created before acceptance records |
| Isolated restore | Pass after targeted hardening | One initial attempt reported `the database system is shutting down`; the trigger remains unestablished. Restore readiness and temp-workspace ACL were hardened; two subsequent restores passed with 54 migrations, and disposable resources were removed |
| Synthetic account password login / sessions | Pass, deployed HTTP | Three logins HTTP 200; session endpoint HTTP 200; three distinct session cookies |
| CSRF / dashboard / role isolation | Pass, deployed HTTP | Missing CSRF token HTTP 403; psychologist dashboard 200; clinic overview 200 with one member; cross-role endpoints 403/403; non-member psychologist detail 404 |
| Service health / resource sample | Pass, VPS | db/backend/frontend/nginx healthy; about 243 MiB container RAM, 11 GiB disk free, about 1.0 GiB available host RAM |
| Registration / SMS / payments | Pass, disabled | Registration false; SMS and payment providers unavailable |
| Full PostgreSQL regression suite | Still failing / not rerun in Phase 5C | Existing run has three `connection is closed` errors; one cause established, two unknown. No errors were hidden or skipped in this targeted work |

Detailed evidence and owner instructions: `docs/phase-5/PHASE_5C_REPORT.md`.

## Phase 5 local preparation and private VPS staging — 2026-12-19

| Check | Result | Evidence / limitation |
|---|---|---|
| Backend full suite (`manage.py test --settings=config.settings.test`) | 166 passed, 4 skipped | Latest run exit 0; four skips require PostgreSQL features; uses isolated test DB |
| Staging nonclinical fixture | 2 targeted tests passed | DEBUG=False; only flagged `synthetic-acceptance-*` version; assignment/completion/replay leaves one submission |
| Frontend Vitest | 267 passed, 18 files | `bun run test`, exit 0 |
| TypeScript | Pass | `bun x tsc --noEmit`, exit 0 |
| Django checks / migration drift | Pass / no changes | Standard test settings; `makemigrations --check --dry-run` |
| Staging settings check | Pass, config-only | Synthetic secret and PostgreSQL URL; no database connection |
| Active SQLite preservation | Pass | Read-only `quick_check=ok`; 54 tables; aggregate counts match the private pre-change backup |
| Node-server build | Pass | Vite/Nitro Node preset, preview off, loopback canonical origin; build host Windows x64, not Linux |
| Linux deployment image build | Pass, `linux/amd64` | Backend + Node SSR images built; archive at `.image-export/ravancheck-phase5-amd64.tar` |
| Local PostgreSQL + Compose smoke | Pass, isolated | Fresh scratch DB migrations passed; 175 static files collected; all four services healthy; Nginx config test passed |
| SSR/API/content integration | Pass, Docker network | Persian RTL homepage 200; health, public content, sitemap, robots, and static CSS 200 through Nginx; private media 404 |
| PostgreSQL concurrency | Pass, targeted | Six tests passed, including OTP reservation, concurrent import, checkout idempotency, and single runner submission |
| Full PostgreSQL suite | Incomplete | Correct test-profile run executed 166 tests and ended with 3 `connection is closed` errors. One confirmed cause: `response.close()` emitted `request_finished`, Django closed the connection inside a `TestCase` transaction, then the test queried ORM; that class was changed to `TransactionTestCase` but not rerun. Causes of the other 2 errors are unconfirmed. Separate earlier source-mount/staging-profile attempts are not counted. Existing SQLite test-settings suite remains 166 passed/4 PostgreSQL-only skipped |
| Live VPS container health | Pass | PostgreSQL, Django/Gunicorn, TanStack SSR and Nginx all healthy after migrations and 175 static files collected |
| Live VPS API / SSR / privacy | Pass | Health API and Persian RTL homepage returned 200; robots 200; private patient media 404 |
| Private browser via SSH tunnel | Pass | Browser rendered `ارزیابی روان‌شناختی حرفه‌ای | روانچک` at `http://127.0.0.1:18080/`; tunnel targets current Nginx container IP because the internal bridge did not realize the declared host port mapping |
| VPS network exposure | Pass, staging scope | UFW allows inbound SSH 38222 only; DB/backend/frontend have no host port; Nginx is reachable only through SSH tunnel |
| VPS resource sample | Pass, point-in-time | Container memory about 225 MiB total / 1,152 MiB caps; 1.1 GiB host memory available; swap 256 MiB used; 11 GiB disk free |
| Static CSS / favicon | Pass | Both returned 200 in local Node server and Nginx smoke |
| Lovable-managed logo asset | Fail / unavailable | Referenced `__l5e` asset is not present as binary in workspace and returned 404; original visual design was not replaced |
| Compose parse | Pass | `docker compose config --quiet` with generated temporary smoke-test secrets; removed after verification |
| Deployment script parsing | Pass | `bash -n` on all 7 shell scripts; PowerShell AST parse for host-key verifier |
| Independent Liara host verification | Deferred | Owner explicitly allowed the pinned host key for private staging only; independent support verification remains mandatory before production |
| Backup/restore (initial deployment checkpoint) | Not run at that checkpoint; superseded by Phase 5C | The Phase 5C encrypted DB backup and disposable PostgreSQL restore both passed; see table above |

The full PostgreSQL suite remains failing/incomplete as described above. No code regression suite was rerun during the VPS work; Phase 5C did run the targeted deployed HTTP checks listed above. Full Phase 5 details: `docs/phase-5/PHASE_5_TEST_RESULTS.md` and `docs/phase-5/PHASE_5_FINAL_REPORT.md`.

## Phase 4 verification — 2026-12-18

| Check | Result |
|---|---|
| Django full suite (`manage.py test --settings=config.settings.test`) | 162 passed, 4 PostgreSQL-only skipped; no system-check issues |
| Targeted assessment/import/catalogue suite | 47 passed, 1 skipped |
| Django `check` / `makemigrations --check --dry-run` | pass / no changes detected |
| Frontend Vitest (`bun run test`) | 267 passed across 18 files |
| TypeScript (`bun x tsc --noEmit`) | pass |
| Client + SSR build (`bun run build`) | pass |
| Local additive migrations `assessments.0009` and `.0010` | applied; SQLite quick check `ok`; prior table counts and 13 source hashes preserved |
| PostgreSQL / live browser | not verified in this run |

Full Phase 4 evidence: `docs/phase-4/PHASE_4_TEST_RESULTS.md`.

## Phase 3 verification — 2026-12-18

| Check | Result |
|---|---|
| Django full suite (`manage.py test --settings=config.settings.test`) | 151 passed, 4 skipped; no system-check issues |
| Frontend Vitest (`bun run test`) | 267 passed across 18 files |
| Frontend TypeScript (`bun x tsc --noEmit`) | Passed |
| Frontend production build (`bun run build`) | Passed |
| Django system check | Passed, no issues |
| Migration drift (`makemigrations --check --dry-run`) | No changes detected |
| SQLite data preservation | Active and private backup integrity `ok`; all 53 table row counts match |

The 4 Django skips are existing database-feature-dependent tests. Live browser and host PostgreSQL acceptance were not run. Start/stop and occupied-port checks are recorded in `docs/phase-3/PHASE_3_TEST_RESULTS.md`.

## Phase 1 integration acceptance — 2026-12-17

| Check | Result | Evidence / limitation |
|---|---|---|
| Backend integration regressions | pass, exit 0 | `.venv/Scripts/python.exe -m pytest accounts/tests.py patients/tests.py assignments/tests.py organizations/tests.py content/tests.py -q --tb=short`: 77 passed, 3 skipped in 7.21s; standard pytest test settings, isolated test DB |
| Backend Django system check | pass | `manage.py check`: no issues |
| Initial backend run with development settings | failed, superseded | 10 OTP-dependent tests returned 503 because the development command intentionally uses `SMS_PROVIDER=development`, while tests must use `config.settings.test`/pytest configuration (`SMS_PROVIDER=test`). A correctly configured test run immediately after passed; no production provider was connected and this was not treated as an application regression. |
| Frontend targeted integration suite | pass, exit 0 | Vitest: 9 files, 169 tests passed, including preview mode, auth, runner, clinic, dashboard API, public API, dynamic content and subscription contracts |
| Frontend typecheck | pass, exit 0 | `bun x tsc --noEmit` |
| Frontend client and SSR build | pass, exit 0 | `bun run build` with all development preview flags set false; only an informational `vite-tsconfig-paths` notice |
| Existing SQLite consistency | pass | Read-only `PRAGMA quick_check=ok`; no migration, reset, flush or assessment-source write during this phase |
| Current imported assessment inventory | unchanged | 13 completed import records, 13 source assessments/versions, 510 questions, 2,088 options; all source versions remain draft/non-executable |
| Development acceptance fixtures | pass, DB inspection | One non-clinical assessment (3 questions/6 options), one patient, one psychologist, one clinic manager, four clinic psychologists, two active hidden subscriptions, four memberships; zero local assignment/submission rows |
| Full runner flow | pass in isolated backend test DB | Test covers idempotent fixture setup, assignment creation/unique secret return, completion, persisted answers and one-time submission rejection; owner SQLite is not changed by this test |
| Admin CMS to public API | pass in isolated backend test DB | Admin edit/publish → API test verifies CMS flow. No live HTTP or frontend/browser end-to-end assertion was possible from this sandbox |
| PostgreSQL migration/concurrency suite | not run in this phase | Three PostgreSQL-only tests skipped on SQLite. Prior audit confirms local host cannot bind PostgreSQL loopback; no repeated start attempt was made. Historical PG results predate current phase and are not current verification. |
| Live frontend ↔ Django HTTP / owner browser workflows | partially observed, not verified | CUA displayed an authenticated Django Admin page. The sandbox Python HTTP probe timed out on `127.0.0.1:8000`; Chrome tab state timed out. No real API payload or psychologist/clinic action is claimed. |

The frontend env file must be reloaded by restarting Vite; these checks do not prove an already-running process has loaded the new flags. See `docs/PHASE_1_INTEGRATION_ACCEPTANCE.md` for owner-side checks.

## Django Admin CSRF regression fix — 2026-12-17

| Check | Result | Evidence |
|---|---|---|
| Targeted Admin/CSRF tests + runner regression | pass, exit 0 | `manage.py test core.tests.AdminLoginCsrfSecurityTests assignments.tests.AssignmentRunnerTests.test_runner_is_account_free_private_and_returns_only_versioned_content --verbosity 2`: 7 tests passed in 0.374s |
| Positive Admin form login | pass in Django test client | Same-origin `Origin: http://testserver`, valid CSRF token and valid test superuser credentials returned redirect and authenticated session |
| Negative CSRF cases | pass | Missing token, literal `Origin: null`, and untrusted cross-origin each returned 403 with valid test credentials/token where applicable |
| Security headers | pass | Admin login response uses `same-origin`; runner remains `no-referrer`; global `SECURE_REFERRER_POLICY` remains `no-referrer` |
| Cookie/middleware configuration | pass | `CsrfViewMiddleware` retained; SameSite remains `Lax`; successful login sets the session cookie |
| Real browser after owner restart | partial/blocking discrepancy | Fresh uncached GET `/admin/login/` returned HTTP 200 and rendered the login form, but live header remained `Referrer-Policy: no-referrer`; no referrer meta tag or service worker was involved. Test client from the edited checkout returns `same-origin`, so live process/checkout or an upstream response header differs. No credentials were submitted; login after fix remains unverified. |
| Owner Windows PowerShell live HTTP probe | discrepancy confirmed | Owner reports `Invoke-WebRequest http://127.0.0.1:8000/admin/login/` returns 200, `Referrer-Policy: no-referrer`, `Server: WSGIServer/0.2 CPython/3.12.10`; listener PID was 20656. Same shell's separate Django test client returns `same-origin`. The actual serving process/worker still needs identification/restart; no credentials were sent. |
| Listener identity | root cause identified | PID 20656 uses global Python at `C:\Users\ostsh\AppData\Local\Programs\Python\Python312\python.exe`, started at 16:36, rather than the project venv. This stale process serves the `no-referrer` response; stop it gracefully, confirm port 8000 is free, and start the project venv server. |

See [Admin CSRF fix](admin-login-csrf-fix.md) for root cause and restart commands. Test DB was isolated/in-memory; no existing accounts or database records were changed.

## Local startup troubleshooting — 2026-12-17

| Check | Result | Evidence / limitation |
|---|---|---|
| Existing config and dependency presence | pass | Python 3.12.10, backend venv, Bun 1.4.5, Node 24.18.0, frontend `node_modules`, backend `.env`, SQLite present; `manage.py check` clean; `DATABASE_URL` unset so development uses existing SQLite |
| Django database connectivity | pass, read-only | `connection.ensure_connection()` and `SELECT 1` returned 1; engine `sqlite` |
| Existing account inventory | pass, read-only | 2 accounts; 1 superuser/staff. No administrator was created. |
| Ports/processes/proxy | no conflict observed | No listener on 8000/8080/5432, no HTTP proxy env vars; CIM inventory denied; localhost resolves to `::1` and `127.0.0.1` |
| `scripts/start-local.ps1` internal HTTP checks | pass inside one sandbox invocation | Backend health, Vite home, Vite-proxied health and Admin login returned successful responses |
| Admin CSRF | pass inside same invocation | Admin login GET set `csrftoken`; tokenless POST returned HTTP 403; CSRF remained enabled |
| Persistent service/browser access | blocked by sandbox boundary | After invocation, separate PowerShell got connection refused and actual in-app browser got `net::ERR_CONNECTION_REFUSED`; `netstat` showed no listener. Per-invocation `%TEMP%` directories differ, so detached process state is not shared. Services are not running now. |
| Startup scripts | created | `scripts/start-local.ps1` and `scripts/stop-local.ps1`; documented for execution in normal interactive PowerShell outside sandbox |

No migrations were run and no account, database row, clinical assessment, secret, or source file was changed.

## Independent audit run — 2026-12-17 (current evidence)

This section supersedes earlier claims when results conflict. No app source, assessment source JSON, or existing database record was modified during this audit.

| Check | Current result | Limitation |
|---|---|---|
| Django `manage.py check` | pass, exit 0 | Does not prove live HTTP |
| `makemigrations --check --dry-run` / `migrate --check` | pass, exit 0 | No migration was applied in this audit |
| Backend pytest | 116 passed, 4 skipped, exit 0 | Four PostgreSQL-only tests skipped; SQLite test database |
| Frontend Vitest | 262 passed across 18 files, exit 0 | No browser E2E |
| `bun x tsc --noEmit` | pass, exit 0 | — |
| `bun run build` | pass, exit 0 | Client/SSR build; generated `.output` and `.wrangler` |
| `bun run lint` | fail, exit 1 | 580 Prettier errors + 40 React Refresh warnings across 275 files |
| `pip check` | pass | Advisory scan not performed; `pip-audit` unavailable |
| SQLite read-only `PRAGMA quick_check` | `ok` | Does not verify PostgreSQL |
| Production Django check with temporary synthetic environment | pass, exit 0 | Database was not connected |
| PostgreSQL / browser E2E / live HTTP | not verified | PostgreSQL tests skipped; loopback health and Vite GET timed out |

See [independent audit test report](audit/08_TEST_EXECUTION_REPORT.md) for exact interpretation. Historical PostgreSQL 100-pass results predate current corrections and are not current verification.

Environment: Windows, workspace `D:\RavanCheck`, Python 3.12.10 via `backend/.venv`, Django 5.2.20, Bun 1.4.5. The successful PostgreSQL 18 test suite used a disposable cluster that was stopped and deleted. During later owner-acceptance setup, another new cluster at `backend/.local-postgres-dev` initialized but could not bind to loopback; it was left intact and contains no application data. No pre-existing, durable or production database was reset, flushed or deleted.

| Check | Result | Evidence / limitation |
|---|---|---|
| SQLite `.venv/Scripts/python.exe -m pytest -q --tb=short` | pass | Latest full run after public assessment cover integration: 96 passed, 4 PostgreSQL-only concurrency cases skipped by DB feature guard. |
| PostgreSQL `.venv/Scripts/python.exe -m pytest -q --tb=short` | historical pass, before audit corrections | Fresh disposable UTF-8 PostgreSQL 18.4 cluster: 100 passed with concurrency enabled before the latest entitlement, discount and development fixture changes. This result is not verification of the new corrections. The current host cannot bind the PostgreSQL server to loopback (`Permission denied`); no retry was made. |
| PostgreSQL and populated local SQLite migrations | pass | Fresh PostgreSQL 18.4 test DB applied the full graph, including accounts 0004–0005, content 0004–0006, assessments 0004–0006 and assignments 0003. Populated local SQLite has the same latest app migrations applied; aggregate shows 13 imports, 13 forms/versions, 510 questions, 2,088 options and zero executable versions. |
| Complete assessment corpus dry-run | pass | The CLI validated all 13 private JSON files together without printing titles, filenames or source hashes: 13 forms, 510 questions and 2,088 options. SQLite database SHA-256 was unchanged by `--dry-run`. A read-only ORM aggregate then confirmed 13 completed import records, 13 draft/non-executable versions, 510 draft questions, 2,088 draft options and zero executable versions |
| Django Admin assessment JSON importer | pass | Test-client upload → preview → bound confirmation created a draft; tampering after preview and stale preview confirmation are rejected. Targeted command: `pytest assessments/tests.py -q --tb=short -k "admin_json_import_preview_and_confirmation or admin_rejects_content_changed_after_preview or management_command_dry_run_does_not_mutate_database"` passed 3 tests. Current source directory contains 13 JSON files; local aggregate has 13 completed import records, 13 draft versions, 510 questions, 2,088 options and zero executable versions. No source names or question text were emitted. |
| Public assessment cover Admin/API/frontend adapter | pass | `content.tests.PublicAssessmentCoverTests::test_public_assessment_cover_is_admin_managed_and_separate_from_private_runner_cover` verifies Admin fields, required alt, public same-origin asset delivery with `nosniff`, private runner cover not exposed in the public catalog and no clinical executability. `workspace.test.ts` verifies safe relative URL mapping and rejects unsafe protocols. |
| Default local database configuration | pass | With `DATABASE_URL` blank, Django selects SQLite (`database_engine=sqlite`); local SQLite database/migrations are already applied. No DB daemon is required for basic local startup. |
| `python -m pip check` | pass | No broken requirements found in the backend virtual environment |
| `manage.py check` / `check --deploy` | pass | Local Django check reports 0 issues; production deploy check reports 0 issues using synthetic-only secret, localhost hosts and unused placeholder PostgreSQL URL without connecting to a database. |
| `manage.py makemigrations --check --dry-run` | pass | No changes detected; populated SQLite has the latest content, assessment and assignment migrations applied, and the fresh PostgreSQL 18.4 test database exercised the full migration graph. |
| Private assessment image upload and runner delivery | pass | `assessments/tests.py::AssessmentImageValidationTests` covers decoded PNG, unsupported/mismatched format, size, alt-text and image-only question behavior plus the Admin image-choice publication gate. `assignments/tests.py::AssignmentRunnerTests::test_runner_delivers_only_signed_private_images_for_a_pending_assignment` verifies cover/question/option media URLs and bytes, MIME and no-store/no-referrer/nosniff headers, no raw runner token, signature tampering denial and expired-assignment denial. Image fields remain unsupported by the source JSON importer because no source image schema exists. |
| Django HTTP bearer-path log redaction | pass | `core/tests.py::RunnerCredentialLogRedactionTests` uses Django’s actual 404 request logger to verify runner tokens and signed media grants are removed before output, and asserts the filter is installed on `django.request`, `django.server` and built-in console/admin-email handlers. |
| Frontend runner compatibility after private-media integration | pass | `bun run test -- src/test/runner.test.tsx`: 42 passed; `bun x tsc --noEmit`: pass. Existing runner validates/filters safe media URLs, renders question/option imagery, and rejects unsafe protocols. |
| Frontend-to-Django live HTTP integration | blocked | Backend Django test-client routes and frontend adapters are each covered by passing suites, but the host previously timed out on loopback HTTP/browser access. A temporary synthetic bridge attempt was not executed because the tool's automatic-review service returned HTTP 404 before starting the command; no files were created and no alternate route was used. |
| Clinic psychologist list query-count regression | pass | `organizations/tests.py::ClinicReadOnlyApiTests::test_psychologist_directory_query_count_does_not_grow_per_member`: adding three members leaves request SQL count unchanged; patient/assignment/completed counts remain accurate |
| Patient history summary | pass | `patients/tests.py::PatientApiTests::test_patient_list_and_detail_include_owned_assignment_history_counts` verifies total/completed assignments and latest completion time in list/detail using synthetic records |
| Patient document-list ownership | pass | The private-document API test confirms another psychologist receives 404 for both the patient document list and a document download; the owner is constrained in the database queryset |
| OTP resend/hourly quota and cleanup | pass | Tests confirm immediate resend is rejected, a shared hourly quota cannot be bypassed by switching among login/registration/recovery, the window resets after an hour, five incorrect guesses lock a challenge, throttle keys contain no raw mobile, and cleanup removes windows older than 25 hours |
| Support attachment ownership | pass | A synthetic private PDF is downloadable by its ticket owner; an unrelated staff account receives 404. Staff status no longer grants cross-ticket file access. `support/tests.py::SupportApiTests::test_staff_cannot_download_another_users_attachment`. |
| Django Admin owner-only permissions | pass | The regression iterates every model in `admin.site._registry`, including Django built-in `auth.Group` role editor: staff with every model permission receives 403 on each changelist; platform superuser receives 200. `core/tests.py::PlatformOwnerAdminPermissionTests`. |
| Assessment importer preview/confirm binding | pass | A stale token from an older Admin tab is rejected after a newer multi-file preview; it creates no rows. The current token then imports both files transactionally as drafts. `assessments/tests.py::AssessmentImporterConcurrencyTests::test_admin_multi_file_confirmation_is_bound_to_the_latest_preview`. |
| Assessment importer batch resource limits | pass | Shared service rejects more than 20 files or more than 25 MiB aggregate input before JSON parsing; Admin and management command use the same validator. Per-batch forms/questions/options are capped at 500/10,000/100,000. |
| Static backend danger-pattern review | pass | Searched backend Python for `mark_safe`, dynamic `eval`/`exec`, `shell=True`, raw SQL execution helpers and wildcard CORS configuration; no occurrences. Remaining CSRF exemptions are limited to read-only GETs and the public bearer-token runner endpoints; state-changing authenticated endpoints are CSRF-protected. |
| Temporary auth-data retention | pass | `prune_expired_auth_data` deletes OTP challenges and auth contexts once expired or consumed for more than 24 hours, while tests confirm fresh challenges/contexts remain |
| Concurrent first OTP requests | pass | The PostgreSQL 18.4 full suite passed `OtpRequestConcurrencyTests::test_simultaneous_first_requests_reserve_only_one_otp_slot`; two simultaneous first requests produced one accepted request and one throttled response. |
| `manage.py check --deploy` under production settings | pass | Re-run after the assessment media change with a synthetic-only long secret, local placeholder PostgreSQL URL and localhost allowlist; 0 issues, no database connection attempted |
| `bun x tsc --noEmit` | pass | Re-run after backend clinic integration; no TypeScript diagnostics |
| `bun run test` | pass | Final sequential run after public assessment cover integration: 261 passed across 18 files; `bun x tsc --noEmit` and production client/SSR build also passed. |
| Auth API error response validation | pass | `auth-api-errors.test.ts`: malformed field error types and negative retry hints fail closed; valid error kinds, messages and retry hints are preserved. `auth-api.ts` uses Zod `safeParse` instead of casting the untrusted response body |
| Anonymous protected API behavior | pass | `backend/core/tests.py::ApiAuthenticationBoundaryTests`: seven protected API reads return JSON 401 plus private no-store headers; CSRF-valid unauthenticated write is stopped at the JSON boundary; `/auth/session/` remains JSON 200 anonymous and clinic role denial remains JSON 403. Full suite counts include these eight tests. |
| Preview-mode production boundary | pass | `preview-mode.test.ts`: 6 tests confirm all area preview flags stay false outside development and every fixture import is dynamic behind a literal DEV guard |
| Comparison preview-label isolation | pass | `comparison-preview.test.tsx` verifies the explicit demo label appears for preview data and is absent for real-data mode; `dashboardConfig.preview` is disabled outside development |
| Published assessment catalog visibility | pass | Backend tests confirm explicit Admin publication exposes descriptive catalog metadata while the assessment version remains non-executable and assignment creation stays denied |
| CMS blog page size and related entries | pass | `content/tests.py::PublicContentTests::test_blog_page_size_is_configurable_and_bounded` confirms configurable pagination and the 100-item cap. `test_article_detail_returns_only_selected_published_related_articles` confirms selected links are filtered to published/visible items. Migration `content.0004_article_related_articles` applied in SQLite and fresh PostgreSQL 18.4 full suites. |
| CMS Django Admin-to-public API integration | pass | `content/tests.py::PublicContentTests::test_blog_configuration_and_related_articles_flow_from_admin_to_public_api` edits the Blog page settings and Article relation through Django Admin test-client forms, then verifies persisted values through the published article APIs. |
| Public legal attachment workflow | pass | Django Admin uploads a synthetic PDF and the public legal API returns its label/same-site URL. Model validation rejects a wrong PDF signature and files over 10 MiB; published document edits are rejected. Test media uses a temporary directory that is removed after each test. |
| Public media delivery boundary | pass | The Admin-uploaded PDF URL is fetched through `/media/public/`; response is an attachment with PDF MIME, `nosniff`, no-referrer and public cache controls. A traversal attempt toward a synthetic `patients/private/` file returns 404; the resolver only serves allowlisted extensions within the resolved public media root. |
| Dashboard owner-scoped aggregates | pass | `core/tests.py::PsychologistOverviewTests::test_overview_uses_owned_assignment_counts_and_unavailable_analysis` verifies real completed/pending totals, the patient's assignment count, seven-day activity, recent owned assignments, cross-owner exclusion and no share-token disclosure. `dashboard-api.test.ts` validates the frontend contract; targeted dashboard/auth API tests pass 10/10 and TypeScript check passes. |
| Public contact anti-abuse and validation | pass | Tests cover configured contact persistence with trimming, email/phone/select validation, malformed Admin configuration fail-closed behavior, safe fallback for malformed optional CMS JSON, and rate-limiting repeated invalid attempts |
| Muted text contrast | pass | Automated Oklch-to-sRGB WCAG check confirms the adjusted muted foreground is at least 4.5:1 on background/card/secondary/surface-mint; calculated minimum is 4.64:1 |
| `bun run build` | pass | Fresh production client and SSR build completed; Vite emitted only the known informational tsconfig-paths deprecation hint |
| `bun x eslint` on modified frontend modules/tests | pass | Previously verified changed frontend adapters/tests pass targeted lint; a broader clinic-subtree attempt in this turn found 36 existing Prettier formatting errors in layout/overview/subscription and five React Refresh warnings. Frontend source was not changed in this turn. |
| Full `bun x eslint . --format json` | fail | 631 findings: 591 errors, all `prettier/prettier` across 88 legacy files, and 40 `react-refresh/only-export-components` warnings. Four non-format errors were repaired; no broad formatting rewrite was applied. |
| Production bundle privacy scan | pass | After fresh build, scanned 351 generated public/server files for demo IDs, synthetic account/payment markers and Lovable secret/telemetry markers; zero hits. The broader corpus/source scan remains as recorded above. |
| Post-comparison production marker scan | pass | Re-scanned the current 351 public/server output files after the preview-label change; none of `DEMO-VALID`, `RC-DEMO-PAY-`, `09120000000`, `آزمون نمونه نمایشی` or `DEMO-C` appeared |
| Frontend typecheck | pass | `bun x tsc --noEmit` passed after fixing index-signature access in the dynamic-content test draft fixture and adding SSR error-redaction coverage |
| Sitemap helper tests | pass | `phase10.test.ts` covers missing configuration, upstream failure without internal detail leakage, same-origin/protocol filtering, XML escaping and development HTTP support.
| Built-handler SSR integration probe | pass | A temporary Django `public_content` response was rendered by the built worker. Direct-worker probes with synthetic Django-shaped responses confirmed route-specific initial HTML/head metadata on the eight primary public routes before hydration. A published blog article rendered 200 and unpublished slug 404; a published assessment detail rendered 200 with SEO/public metadata and no question/answer content, while an unpublished assessment ID rendered 404. No socket was used; actual HTTP delivery remains unverified. |
| SSR statuses/privacy headers | partial | In-process worker checks remain valid, but an additional direct HTTP preview attempt to 127.0.0.1:4179 timed out on all seven routes (home, dashboard, clinic, runner, robots, sitemap and unknown route); preview process was stopped. Host loopback HTTP/browser verification remains unavailable. |
| Live SSR HTTP smoke | blocked | Host denied local socket access to `127.0.0.1:8000`; Chrome and the in-app browser both timed out connecting to the built preview on `127.0.0.1:4179`. Direct built-handler rendering does not verify socket/proxy delivery |
| Owner acceptance service start — Django | blocked | `manage.py runserver 127.0.0.1:8000` launched its watcher but the one health request to `/api/v1/health/` timed out. The session was stopped; no responsive listener was confirmed. |
| Owner acceptance service start — Vite | blocked | Vite announced `http://127.0.0.1:8080/`, but the one GET timed out. The session was stopped; no responsive listener was confirmed. |
| Owner acceptance PostgreSQL service | blocked | PostgreSQL 18.4 is installed, but `pg_ctl start` could not bind `127.0.0.1:5432` (`Permission denied`). The new local cluster contains only initialized system files, no application data; no running server/listener remains. Existing SQLite was not reset or deleted. |
| Browser end-to-end acceptance | blocked | No browser E2E was run in this turn. Prior Chrome/in-app-browser attempts to reach loopback timed out; do not treat in-process SSR probes or adapter tests as browser evidence. |
| PostgreSQL migration/race checks | pass | Fresh temporary UTF-8 PostgreSQL 18.4 cluster: migrations applied and all 100 tests passed, including threaded concurrency cases, public/private assessment cover separation, signed private-image delivery and Django log redaction. This does not substitute for testing the eventual hosted PostgreSQL configuration or load profile. |
| Manual browser/accessibility/responsive review | blocked | A temporary Chrome window and the in-app browser could not reach the local preview (`ERR_CONNECTION_TIMED_OUT` for loopback); screen-reader and viewport reviews therefore remain unperformed |
| Known-assignment runner rate limits | pass locally | Database-backed windows enforce 30/min open, 60/min status, 10/min submit; raw token and IP are not persisted. PostgreSQL lock behavior is exercised during simultaneous submissions; edge rate limits for unknown tokens remain unverified. |
| Completion-notice outbox | pass locally | One queue row per assignment/event, created with submission transaction, rollback and replay tested. No external SMS is sent. |
| Overlapping Vitest invocations | unstable once | Two exited test sessions reported one failure in `workspace.test.ts` (247/248); an isolated file run and a subsequent clean sequential full run passed. Root cause was not proven; avoid concurrent frontend test/build processes and retain this as a reproducibility note. |

Earlier baseline errors (Python launcher and Bun temp directory) were bypassed using the installed project virtual environment and existing workspace dependencies. Do not treat those historical startup issues as current test failures.

## Independent audit correction run — 2026-12-10

| Check | Result | Evidence / limitation |
|---|---|---|
| Full backend suite after corrections | pass | `cd backend; .\.venv\Scripts\python.exe -m pytest -q --tb=short`: **116 passed, 4 skipped**. Skips are PostgreSQL-only concurrency checks. |
| Django model/system checks | pass | `manage.py check`: 0 issues; `manage.py makemigrations --check --dry-run`: `No changes detected`. |
| Local SQLite migrations | pass | `manage.py migrate --noinput` applied `assessments.0007` and `organizations.0004–0005` additively. No reset, flush, delete or database replacement occurred. |
| Current SQLite assessment data | pass, read-only aggregate | 13 import records/assessments/versions, 510 questions, 2,088 options; zero clinical executable versions and zero synthetic development executable versions. No assessment source JSON was modified. |
| New clinic entitlement/lifecycle regressions | pass | Four clinic psychologists receive only one unambiguous active clinic entitlement; ambiguous/inactive/expired membership and expired clinic subscription fail closed; clinic history grace retains results only; individual and clinic pending records do not hide active access. |
| Early renewal regressions | pass | Development payment renewal starts after existing paid time; failed new checkout leaves active access; Admin renewal action starts at current paid-through date. PostgreSQL concurrency semantics remain unverified. |
| Discount API/model/Admin/frontend | pass on SQLite/test adapter | Percent discount, signed owner-bound quote, base/discount/final snapshot, one-time redemption, duplicate completion and ineligible plan cases pass. Frontend adapter test confirms POST path and Zod-validated quote. PostgreSQL concurrent usage-cap race remains unverified. |
| Synthetic acceptance command/runner | pass in isolated test DB | Command is DEBUG/setting gated, idempotent for marked fixtures, refuses to repurpose ordinary existing accounts, and rejects production execution. Test runs assignment creation, account-free runner, persisted final response and duplicate-submit behavior. Command was not run against owner SQLite because no fresh synthetic mobile was supplied. |
| Admin question/option/version workflow | pass via Django test client/formsets | Published version clone creates a draft; source IDs and positions remain; published original is unchanged; newly added draft question and option receive next positions. No browser review was possible. |
| Link and CSRF regression | pass via Django test client | Link is absolute with only a trusted local Origin, raw token is hashed, pre-issued link remains valid after owner expiry. Enforced CSRF accepts `127.0.0.1:8080` with a valid token and rejects untrusted `:5173`. |
| Frontend tests | pass | Latest sequential `bun run test`: **262 passed in 18 files**. |
| TypeScript | pass | `bun x tsc --noEmit`; no diagnostics. |
| Production frontend build | pass | Client and SSR `bun run build` completed after runtime frontend edits. The only frontend edit after that build was a test-only assertion/mock. |
| Preview/production isolation | pass in automated suite; runtime scan historical | The complete Vitest run includes six preview-mode boundary tests. No frontend fixture code was added for this correction. Current build does not include backend fixture data. |
| Vite public-media proxy | implemented, HTTP-unverified | Proxy now forwards `/media/public` only; no `/media/` private-root proxy exists. Actual browser image delivery through Vite remains blocked by prior loopback timeout and was not retried. |
| Django development `check --deploy` | warning, expected for dev settings | Current development settings produce five Django security warnings for `DEBUG=True`, insecure development cookies/HTTP/HSTS. This is not a production readiness check. Production remains separate and undeployed. |
| PostgreSQL after correction migrations | blocked | Existing host restriction prevented `pg_ctl` loopback bind (`Permission denied`). The historical PostgreSQL 100-pass result above predates these fixes; current PG results are explicitly unverified. |
| Local HTTP/browser E2E | blocked | Earlier Django health/Vite GET/Chrome loopback attempts timed out. No additional attempt was made; configured/previously announced URLs are not reported as responding services. |

## Local handoff

Use the reproducible Windows PowerShell instructions in [development-setup.md](development-setup.md). The default setup uses SQLite and no database daemon; an optional disposable PostgreSQL 18 setup is documented there. Create the first administrator interactively with `python manage.py createsuperuser` from `backend/` so the password is not placed in shell history. Keep development services on `127.0.0.1`, use only synthetic patient data, and do not treat local readiness as production readiness.
## Phase 2 delivery — 2026-12-18

| Check | Result | Evidence |
|---|---|---|
| Full backend suite | pass on SQLite | 145 passed, 4 PostgreSQL-only skipped |
| Django system check | pass | No issues |
| Migration consistency | pass | `makemigrations --check --dry-run`: no changes detected |
| Frontend tests | pass | 265 tests in 18 files |
| TypeScript | pass | `bun x tsc --noEmit` |
| Client/SSR build | pass | `bun run build`; informational `vite-tsconfig-paths` deprecation only |
| Admin → APIs | pass | Django test-client integration across structured content forms |
| PostgreSQL / live browser | not verified | Host PostgreSQL/browser loopback remains inaccessible |
| Data protection | pass | Migrations through content.0010 applied; SQLite integrity ok; assessment aggregates stable; 13/13 source hashes match |

Full Phase 2 report: `docs/phase-2/PHASE_2_FINAL_REPORT.md`.
| Phase 5D public preview preparation | Local pass / VPS pending | Docker Compose merged configuration parsed with existing image references and service volumes. Bash syntax check could not run locally because Windows `bash.exe` process access was denied; owner script requires remote LF normalization and `bash -n` before authorized root execution. No public deployment or live claim. |
| Public allowlist, rollback and renewal scripts | Prepared, not remotely executed | Nginx public routes are GET/HEAD only; default Basic Auth covers remaining routes; private media returns 404; noindex remains. Script snapshots configuration, checks UFW/SSH/containers, preserves DB identity/mounts, configures Certbot webroot and Nginx reload hook; rollback script is included. |
| Independent SSH host identity | Owner-reported pass | Owner says the ED25519 fingerprint was independently verified in authenticated Liara console and matches the pinned key. Codex did not independently access the console. |
| Public VPS verification | Pending owner execution | Public ports/firewall, external DNS/HTTPS, route allowlist, protected routes, private media and Certbot dry-run remain unverified until owner runs the prepared command. |

| Public publication timeout | Owner-reported failure | Homepage probe returned 200; next URL in the script is `https://ravancheck.ir/about`, which timed out at 10 seconds. Automatic rollback was reported complete. No root cause asserted. |
| Isolated public-preview Nginx candidate | Compose parse pass / VPS pending | Candidate binds only 127.0.0.1:18082 and 127.0.0.1:18444, attaches to the existing private network and mounts static volume read-only. Planned checks include all public routes, public CMS, discovered JS/CSS assets, protected routes, private media, redirect and ACME. |
| Probe diagnostics | Prepared / VPS pending | Probes log URL/timestamp/connection/TTFB/total at the existing 10-second limit; failed checks print Nginx/frontend/backend logs and resource snapshot before candidate cleanup. |

| Private candidate connection readiness | Owner-reported initial failure; correction prepared | First curl failed immediately with exit 7 / HTTP 000 on port 18444. Added port-binding and listener diagnostics plus bounded `/robots.txt` readiness before HTTP route probes. |
| `/about` timeout diagnosis | Pending | Updated isolated script probes `/about` immediately after readiness with the original 10-second cap and reports timing plus Nginx/frontend/backend logs on failure. No cause asserted until results arrive. |
| Corrected private candidate Compose | Local pass | `docker compose -f compose.public-preview-private-test.yaml config --quiet` passed; candidate port mappings remain loopback-only. |

| Candidate port publication | Owner-reported failure / local correction | `HostConfig.PortBindings` had loopback mappings while `NetworkSettings.Ports` was null. Candidate was configured only on private network; it now declares the same private + edge network attachments as the working Nginx. Compose parse passed; VPS result pending. |
| Existing protected `/about` endpoint | Pending owner execution | Prepared timing probe to `https://ravancheck.ir:18443/about`, authenticated interactively with Basic Auth; password is neither stored nor included in command text. |
| Corrected private candidate routes | Pending owner execution | Script verifies both network attachments and actual `docker port` mappings before bounded readiness and route testing. No public port or service changes expected. |

| Django SSR redirect diagnosis | Source/config root cause confirmed | `DJANGO_SECURE_SSL_REDIRECT=true`, forwarded-proto trust enabled, `DJANGO_ORIGIN=http://backend:8000`; homepage API sends X-Forwarded-Proto but editorial/sitemap SSR requests did not. Corrected internal SSR headers and disabled following unexpected redirects. |
| Affected frontend unit tests | Pass | TypeScript no-emit passed; `django-api.test.ts`, `public-api.test.ts`, and `phase10.test.ts`: 3 files, 34 tests passed. |
| Frontend production SSR build | Pass | `bun run build` with `RAVANCHECK_NITRO_PRESET=node-server` succeeded. |
| Candidate frontend image | Pass, local only | ECR TLS metadata request timed out. Built candidate from existing local runtime image plus the SSR output; Linux/amd64, image ID `sha256:94efaf713cd0774701508b8435151328f2dd45ca0e7e73fdffb22c84a3afdb1c`; Node server syntax check passed. Archive `.image-export/ravancheck-phase5d-ssr-https-forwarded-proto.tar`, SHA256 `3e4a356dde2b1142bc3c48987e96f4f7e963348fdea690fbdc15668f4443d5a1`. |
| Private VPS public-route verification | Pending | No candidate image was transferred or activated; no live claim. Keep publication closed until owner tests all intended public routes and protected paths with the corrected frontend. |

| Staging legal/blog CMS availability | Source + owner result | Seed creates home/about/pricing/contact only; no Blog PublicPage or LegalDocument rows. Owner-reported `/privacy` was 404. Missing/unapproved frontend and API routes are removed from public allowlist and are expected to require Basic Auth (401). |
| Public preview Nginx route allowlist | Local source check | Removed blog/article/legal public locations; seeded page/API allowlist remains. Existing default Basic Auth and GET/HEAD-only rules remain. |
| Aggregate private route test | Prepared / VPS pending | Continues after route mismatches and reports all expected-status failures once. Covers public pages/APIs/assets, unavailable or protected blog/legal paths, private media, POST restrictions, redirect and ACME. |
| Private Compose test configuration | Local pass | Existing isolated candidate uses loopback-only ports; `docker compose -f compose.public-preview-private-test.yaml config --quiet` passed. No public activation occurred. |

### 2026-12-21 — Public preview targeted checks prepared

- Candidate Nginx: sitemap disabled; default Basic Auth protection remains for sitemap API, unpublished pages, and private routes.
- Private check: captures assessment canonical Location, checks canonical 200, expects sitemap 404, and aggregates the rest of route assertions.
- ACME: worker UID 101 read check and HTTP challenge probe are present in private and publication scripts.
- Status: local `bash -n` unavailable (Windows bash launcher could not start); no remote test has been run. Owner block will upload only the changed Nginx config and two scripts, run remote `bash -n`, then execute the private test. No public deployment until that test passes.

### 2026-12-21 — Publication database guard

| Check | Result | Notes |
|---|---|---|
| Local Bash syntax | Not run | Windows bash launcher inaccessible in this environment; remote `bash -n` must pass before publication command proceeds. |
| DB guard logic review | Prepared | Explicit Compose project, canonical full container IDs, project label validation, deterministic sorted mount signature, and before/after mismatch output. |
| Remote publication | Pending | The supplied owner block uploads only the corrected publication script and executes it only after remote syntax validation. |

### 2026-12-21 — Public prefetch fix

| Check | Result | Notes |
|---|---|---|
| TanStack effective preload default | Confirmed from installed router-core 1.170.42 | Default is `intent`; CMS links can prefetch protected loaders/API calls on hover or focus. |
| Targeted app-routing test | Pass, 4/4 | Asserts router default preload is disabled; existing route assertions pass. |
| Production frontend build | Pass | Bun 1.4.5, production environment flags, existing local dependencies. |
| New frontend image/export | Pass | `ravancheck/frontend:phase5d-public-prefetchfix`; uses exact existing Node 26.15.1 runtime image. Prior image tags untouched. |
| Live unauthenticated Chrome Network test | Pending | External requests time out and Chrome accessibility capture is unavailable in this execution environment. Do not claim a specific observed 401 URL until owner browser verification.

### Local sync with owner-reported live public Nginx configuration

| Check | Result | Notes |
|---|---|---|
| Public and private Compose rendering | Pass | Public overlays replace inherited Nginx volume lists, so public preview no longer depends on htpasswd; private base Compose retains it for rollback mode. |
| Bash syntax for modified owner scripts | Pass | `bash -n` passed for private preview check, public publisher, and explicit private rollback scripts. |
| Public Nginx policy source checks | Pass | No Basic Auth directives or public htpasswd mount; same-origin Referrer-Policy, noindex, private media 404, and disabled sitemap routes are present. |
| Route test expectations | Updated, not run against VPS | Admin/login entry is public; Django dashboard APIs retain application-level 401; all tested responses must omit `WWW-Authenticate`; private media and unpublished pages remain 404. |
| Rollback safety | Updated | Explicit `RESTORE_PRIVATE_BASIC_AUTH=YES` is required because rollback reinstates the private Basic Auth Nginx config. |
| Owner-reported live browser result | Reported pass | Owner says public website and Django Admin login were verified. This execution did not independently browse the VPS. |
| VPS/deployment/database | Not touched | No remote commands, deployment, image changes, database edits, or volume changes were performed. |

### Public rollback safety regression checks

| Check | Result | Notes |
|---|---|---|
| `scripts/tests/test_public_rollback_policy.py` | Pass, 7/7 | Public Nginx/Compose, security headers, Django routing and CSRF, public-only automatic rollback, emergency private rollback gate, and candidate auth-popup assertions. |
| Bash syntax | Pass | `bash -n` passed for publisher, manual rollback, and route-check scripts. |
| Compose render | Pass | `compose.staging.yaml` alone, staging plus public overlay, and isolated candidate Compose all render with `config --quiet`. |
| Live route/runtime test | Not run | No deployment or VPS access was requested/performed. The updated route script is prepared for owner-run live validation. |
| Data and services | Unchanged | No database, volume, image, firewall, or running service was modified. |

### Phase 5D deployment safety failure-injection checks (local)

| Check | Result | Notes |
|---|---|---|
| `scripts/tests/test_public_rollback_policy.py` | Pass, 21/21 | Covers public Basic Auth policy, Django CSRF/auth boundaries, effective Nginx inspection gates, HTTPS headers, snapshot checksum rejection, HUP/SSH interruption cleanup, candidate validation failure, Compose mismatch, reload failure, rollback failure, frontend health failure, database ID/mount mismatch, concurrency, and emergency firewall policy. State assertions inspect on-disk pointers, snapshot files, simulated runtime state, and lock ownership. |
| `bash -n` | Pass, 4/4 | Publisher, emergency rollback, private preview checker, and shared transaction helper. |
| Compose `config --quiet` | Pass, 3/3 | Staging, staging plus public preview, and isolated private candidate. Uses `.env.staging.example`; no containers or images were created or changed. |
| Candidate `nginx -T` using the deployed Nginx image | Not run | Requires a Docker container/image execution; deliberately excluded by the no-Docker-mutation constraint. Publisher performs this check before activation on the authorized host. |
| Real Nginx reload, HTTPS response/security headers, Docker mount identity, UFW and live rollback | Not run | Requires actual VPS services and is outside this local-only task. No live state is claimed. |
| Public deployment, VPS, database, volumes, images, services, firewall | Not touched | No SSH connection or remote command was made. |

### Phase 5D transaction hardening (local simulation)

| Check | Result | Notes |
|---|---|---|
| `scripts/tests/test_public_rollback_policy.py` | Pass, 30/30 | Includes candidate/config mismatch, reload/rollback failure, HUP, simulated SIGKILL with journal recovery, stale/live lock behavior, timer persistent/runtime/masked restoration, legacy snapshot acknowledgement, checksum mismatch, recovery-only no-journal rejection, security headers, CSRF/private routes, and DB guard logic. Windows uses a test-only pointer adapter; production Linux uses symlink `os.replace`. |
| `bash -n` | Pass, 4/4 | Public publisher, emergency rollback, isolated private checker and shared transaction helper. |
| Compose `config --quiet` | Pass, 3/3 | Staging, staging plus public overlay, and isolated candidate using `.env.staging.example`; parse-only validation, no Docker runtime commands. |
| Nginx container mount and `nginx -T` checksum | Simulated parser pass; real runtime not run | Synthetic dump checksum and mismatch are injected locally. Actual mount source comparison requires the isolated VPS candidate. |
| Certbot timer restoration | Pass, simulated | Fake `systemctl` verifies active/enabled-runtime and inactive/masked-runtime state transitions. No host timer was inspected or changed. |
| Database/container/firewall runtime preservation | Not run | Static/local guard tests only. Requires the later isolated VPS procedure; this turn did not connect or deploy. |
| Backup retention | Verified by source review | No pruning command is present; old snapshots remain. Legacy timer state is explicitly incomplete and is not guessed silently. |
| VPS validation procedure | Prepared | `docs/phase-5/PHASE_5D_ISOLATED_VPS_VALIDATION.md` includes stop conditions, read-only state checks, local candidate validation and recovery-only guidance. Public publication is excluded. |

### Isolated VPS validation runner final review

| Check | Result | Notes |
|---|---|---|
| `scripts/tests/test_public_rollback_policy.py` | Pass, 37/37 | Adds mocked success cleanup, partial startup failure, cleanup failure with preserved diagnostics, changed-live-state detection, one-function HTTPS snapshot ordering, and active-vs-off Basic Auth checks. No VPS or Docker daemon was used. |
| Isolated runner Bash syntax | Pass | `bash -n scripts/phase5d-root-isolated-validation.sh`. |
| Candidate HTTPS/Compose runtime | Not run | Requires owner-run isolated VPS validation. No claim is made about live Nginx, DNS, API responses, or cleanup outcome. |
| VPS, live services, database, volumes, firewall | Not touched | No SSH connection or remote command was made. |

### Phase 5D isolated VPS validation — owner-reported actual result

| Check | Result | Evidence / boundary |
|---|---|---|
| Local regression tests | Pass, 37/37 | Owner-reported result; these remain local tests, not VPS application tests. |
| Candidate HTTPS route checks | Pass, 17/17 | Owner-reported actual isolated candidate results. |
| Candidate Nginx image/configuration | Pass | Image identity and effective configuration verified in the isolated candidate. Candidate was not deployed. |
| Candidate exposure and mounts | Pass | Loopback-only ports and read-only mounts verified. No active Basic Auth; ACME body and HTTP-to-HTTPS redirect passed. |
| Existing live state | Unchanged | Owner reports live service identities/health, database identity/mounts, volumes, firewall and public HTTPS responses remained unchanged. |
| Candidate cleanup | Pass | Unique isolated candidate project cleanup completed. |
| Full application security / authenticated workflows / Django CSRF runtime | Not verified | The route checks do not establish complete browser session, authorization or Django CSRF behavior. No such claim is made. |
| Deployment | Not performed | Live public configuration remains the pre-existing configuration. The validated local candidate was not deployed. |

### Release a65751a encrypted backup restore — 2026-12-23

| Check | Result | Evidence |
|---|---|---|
| Recipient/key recovery | Blocked for old recipient; resolved for new backups | Existing `age-pq` recipient had no matching local identity. Official age v1.4.0 generated a new local identity; local harmless round-trip passed. Private identity was not transferred. |
| New full backup | Pass | `/opt/ravancheck-staging/.backups/ravancheck-release-a65751a-new-recipient-20261223T194322Z`; eight encrypted archives, including database, public/private media volumes, static files, configuration/secrets, TLS, and rollback images. |
| SHA256 | Pass | All 10 entries in the downloaded backup manifest matched. The older backup directory and its checksums remain intact. |
| Archive verification | Pass | Database tar contains only `database.dump`; all four volume archives, configuration, and TLS tar listings passed. Image archive contains both existing backend/frontend rollback tags. |
| PowerShell 5.1 parser | Pass | Windows PowerShell 5.1 parsed the corrected restore script successfully. |
| Isolated PostgreSQL restore | Pass | Disposable PostgreSQL 16 used `NetworkMode=none`, restricted tmpfs, and no volume/bind mount. Restore completed with 54 `django_migrations` rows and 0 invalid indexes. |
| Plaintext and test-resource cleanup | Pass | ACL-protected plaintext workspace removed; labeled disposable container removed; no restore volume created. |
| Live state preservation | Pass | All four existing VPS service IDs remained identical and healthy; database volume remained `ravancheck-staging_pgdata`; HTTPS home returned 200. No firewall, SSL, database, service, or release activation command was performed. |
| Historical backup recovery | Still blocked | The earlier encrypted backup is preserved, but its original private identity was not recovered. It is not claimed to be restorable with the new key. |

### انتشار VPS نسخهٔ `a65751a` — ۲۰۲۶-۱۲-۲۶

| بررسی | نتیجه | شواهد / مرز ادعا |
|---|---|---|
| تأیید imageها | Pass | Backend `sha256:a7c593dbc1e62f19f991161baf53fb5b84effaf23cdbdb7e4e8bf4dfda152351` و Frontend `sha256:a82771263d7e87bf382a6d3008c50417863bf9954af6fd1a37ac4118310724c4`؛ هر دو `linux/amd64` و revision مطابق commit تأییدشده. |
| بکاپ تازه و checksum | Pass | `/opt/ravancheck-staging/.backups/ravancheck-release-a65751a-final-20261226T075947Z-cd036226e5a0`؛ ۱۱/۱۱ ورودی SHA256 معتبر؛ رمزگذاری با کلید عمومی مالک. |
| بازیابی و آرشیوها | Pass | dump در PostgreSQL 16 دورریختنی بازیابی شد؛ `django_migrations=54` و برابر snapshot. `pg_verifybackup` روی آرشیو فیزیکی موفق؛ آرشیوهای چهار volume، تنظیمات، TLS و imageهای قبلی قابل رمزگشایی و فهرست‌گیری بودند. هیچ volume پایدار استفاده نشد. |
| Migration | Pass | طرح candidate روی کپی دورریختنی هیچ عملیات معوقی نشان نداده بود؛ در انتشار هیچ migration واقعی اجرا نشد. |
| Static files | Pass | `collectstatic --noinput` اجرا شد؛ در اجرای موفق نهایی ۱۷۵ فایل بدون تغییر گزارش شد. Volume `staticfiles` حذف یا بازسازی نشد. |
| سلامت سرویس‌ها و داده | Pass | Backend، Frontend، Nginx و PostgreSQL healthy؛ شناسهٔ DB همان `efb7904ada9573d1a5ad820064e65ea8051d8e8be3afbdfc68180dbaa64f8c12`؛ پنج volume پایدار و mount دیتابیس حفظ شدند. |
| HTTP، احراز هویت و رسانه | Pass | خانه، دامنهٔ `www`، about، contact، pricing، login، dashboard، assessments، Admin login/CSS و health `200`; API خصوصی ناشناس `401`; private media `404`; HTTP redirect `308`. پاسخ public فاقد `WWW-Authenticate` بود. |
| TLS، headers و index | Pass | TLS با اعتبارسنجی عادی curl؛ HSTS، `X-Robots-Tag: noindex`, `Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`; `nginx -t` موفق. |
| Firewall | Pass | UFW پیش و پس از انتشار بدون تغییر؛ فقط وضعیت ثبت‌شدهٔ موجود حفظ شد. |
| Logها | Pass با رویداد گذرا | Backend و Frontend در بازهٔ بررسی خطای بحرانی نداشتند؛ دو `connect() failed` موقت Nginx هم‌زمان با recreate در ۳ دقیقهٔ اخیر ثبت شد، سپس سرویس‌ها سالم بودند. |
| Rollback و downtime | Pass / قطعی مشاهده شد | یک rollback میانی به false-positive ناشی از ترتیب JSON mountها انجام شد و پس از نرمال‌سازی، انتشار موفق شد. پایش عمومی در تلاش موفق دو بازهٔ ناموفق حدود ۵٫۹ و ۸٫۸ ثانیه و در rollback میانی حدود ۵٫۷ و ۱۲٫۵ ثانیه دید؛ downtime صفر ادعا نمی‌شود. |
| مرورگر احرازشدهٔ زنده | Not run | اعتبارنامهٔ واقعی استفاده نشد. پذیرش مرورگری candidate با حساب مصنوعی قبلاً انجام شده بود؛ این آزمون، تأیید مرورگر زنده با حساب واقعی نیست. |
| نتیجه | Pass | commit فعال VPS `a65751add1e0f1d317af2ec97a228c9c8b99d152`. تغییرات محلی مستندات و ابزارها جزو imageهای فعال نیستند. |
