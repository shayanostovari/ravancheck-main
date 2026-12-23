# Backend roadmap and checkpoint

The cross-phase product status, owner/external blockers and local evidence are consolidated in `docs/RAVANCHECK_PRODUCT_COMPLETION_REPORT.md`.

| Phase | Deliverable | Current evidence/status |
|---|---|---|
| B00 | Source/spec/JSON audit and architecture | Done; 13 JSON files and source contracts recorded |
| B01 | Django, settings, custom user, migrations | Implemented; system checks pass; all migrations also applied to isolated PostgreSQL 18 |
| B02 | Sessions, mobile auth, OTP/password/recovery/account | Implemented with test/development providers; synthetic registration/login/logout and session flow exercised in local browser; no live SMS |
| B03 | Dynamic content and owner-only Django Admin | Implemented; Blog page size and related articles are editable in Admin and reflected by public API; legal PDF attachment upload/validation and public response tested. Published APIs and SSR loaders build; raw browser HTTP smoke unverified |
| B04 | Assessment bank and shared JSON importer | Implemented locally; upload/preview/confirm/command; 13 inputs imported as local drafts. Owner Admin edits source references, licensing and clinical-review metadata through validated structured JSON fields; public contract omits those internal fields. Targeted backend tests 34 passed/1 SQLite-only skip; frontend catalog integration 20/20. PostgreSQL-only concurrency is not established by this latest targeted run; no real catalog content or approval was fabricated. |
| B05 | Individual subscription and clinic foundations | Implemented; snapshots/capabilities/seat constraints; policy edge cases remain restrictive |
| B06 | Patients and private documents | Implemented and connected to Django APIs; synthetic browser create/edit and cross-owner denial verified; backend owner/file tests pass |
| B07 | Assignment, token runner, structured submission and notifications | Implemented for synthetic tests; known-token fixed-window limits, transactional notice outbox, PostgreSQL concurrent single-commit submission and signed private cover/question/option image delivery are verified. Imported drafts are not executable; invalid-token edge limiting remains |
| B08 | Individual checkout and transaction history | Dev-only provider implemented; signed current-terms quote, quote replay guard, CSRF POST, idempotent completion and PostgreSQL concurrent same-quote checkout are tested |
| B09 | Support, profile/security and private branding | Implemented and API-connected; synthetic profile and support browser workflows verified in B10 |
| B10 | API reconciliation and defect repair | **Closed locally.** Every in-scope route is mapped to Django endpoints; synthetic browser flows cover registration/login/logout, profile, patient CRUD, assignment/submission/result, dashboard, support, session refresh and direct URLs. Cross-owner patient/assignment/result isolation and clinic role denial verified. Registration multipart `acceptedDocuments` contract defect fixed. PostgreSQL full suite: 169 passed; SQLite: 165 passed/4 PostgreSQL-only skipped; frontend: 278 passed; TypeScript/build and earlier local HTTP checks pass. No deployment occurred. |
| B11 | SSR, SEO, independent build | **Closed locally (2026-12-23).** Real Django-backed SSR on local origin 8081, authenticated browser hydration and hard refresh, route/SEO/noindex/sitemap checks, bounded API failure behavior, client + default SSR and Node SSR production builds, compiled-output fixture scan and later stable Node artifact smoke passed. No VPS/DNS/indexing change. |
| B12 | Security/accessibility/integration/final repair | **Automated suites passed; milestone remains open.** Disposable PostgreSQL backend 170/170 (previous full PG run); current isolated SQLite rerun 166 passed/4 PostgreSQL-only skips; frontend 282/282; TypeScript, Django check and migration consistency pass. A fresh client+Node SSR production build passed in a separate temporary workspace with explicit `node-server`, leaving the active owner `.output` untouched; no runtime smoke was run. Latest browser check observed HTTP 200 on the public-content/auth-context API requests, an offline reload error (`ERR_INTERNET_DISCONNECTED`) and homepage rendering in a fresh tab after going online. Same-tab and in-app recovery remain unverified. The local brand 404 was fixed by replacing the temporary Lovable asset URL with `/favicon.png`; runner has a neutral fallback. Public CMS is empty because no editorial seed ran; staging assessment fixture is deliberately filtered. Full keyboard/assistive-technology review, in-app API failure recovery and repeatable performance baseline remain outstanding. |

## B11 acceptance evidence

See the 2026-12-23 B11 entry in `docs/test-results.md`. Public preview remains noindex; `/robots.txt` disallows crawling and `/sitemap.xml` is disabled. Local `/privacy` and `/terms` remain unpublished and return 404. Authenticated dashboard data is fetched after hydration, not serialized into the public SSR response.

## B12 remaining acceptance priorities

1. Complete full keyboard-order and assistive-technology review; owner confirmed desktop/mobile RTL, and the 768×1024 tablet spot check, visible focus, and login labels/errors were observed on 2026-12-22/23.
2. Browser-wide offline and recovery after reload passed on 2026-12-22. Still verify the UI's API error/recovery behavior without full-document failure/reload; automated loading/error coverage already passed.
3. If homepage content is desired for acceptance, run the approved editorial seed against the disposable DB only; do not make up public claims or prices. The 2026-12-23 read-only API check confirmed zero CMS sections and zero navigation, matching absent editorial seed data.
4. Establish a repeatable p95 timing baseline before a production-readiness claim. A prior check found an older Node process with chunk failures after `.output` changed; that state is historical and was followed by the owner's restoration report. No post-restoration HTTP/runtime check was made, and the later non-writing build preflight only confirmed a Node process referenced the output. Do not treat either as runtime acceptance; remaining owner browser acceptance is pending.
5. Preserve default-deny authorization and keep clinical scoring/interpretation/reports, real SMS, payments, public registration and restricted clinic capabilities disabled until separately validated and approved.

Assessment bank diagnosis (2026-12-23): local acceptance seed marks its synthetic version published and development-executable, but attaches it to a hidden category. Public catalog filtering excludes hidden categories and excludes development fixture rows whenever `DEBUG=False`; workspace catalog reads that public API. The empty bank in the production-like local acceptance runtime is therefore the expected fixture boundary. Do not remove either filter to make the fixture appear.

## Explicit exclusions

No analysis engine, scoring, diagnosis, interpretation, generated results or clinical PDFs. No live SMS/payment, production deployment, real patient data, clinic checkout, or unapproved public/legal/clinical claims. These exclusions remain intact.

## Phase 1 SSR build safety

Local `build` and `build:dev` now explicitly select `NITRO_PRESET=node-server` and refuse to replace `.output` while a Node SSR process is using that entry. Build-safety tests pass 5/5; full frontend tests pass 282/282 and TypeScript passes. The live non-writing preflight correctly refused the active owner-restored process; no build was started. Remaining B12 browser acceptance is separate and still pending.

## Local verification commands

From `backend`: `.venv\\Scripts\\python.exe -m pytest -q`, `manage.py check`, and `manage.py makemigrations --check --dry-run`. From `frontend`: `bun x tsc --noEmit`, `bun run test`, and `bun run build`. Current evidence is in `docs/test-results.md` and acceptance statuses in `docs/implementation-progress.md`.
