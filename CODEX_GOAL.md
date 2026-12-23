# RavanCheck — Autonomous End-to-End Codex Execution Goal

## 1. Mission and instruction precedence

Read `MASTER_SPEC.md` in full. It is the authoritative current product specification; this document defines the execution policy and acceptance gates. Read existing source and all relevant Lovable handoff documents. Complete the authorized local development scope B00–B12 as far as technically possible in one persistent Goal. You are responsible for actual code, database migrations, Django Admin, frontend integration, tests, debugging, repairs, and reproducible documentation, not merely a plan. Previous instructions to stop after B00 or await routine approval are explicitly superseded. Do not stop after the audit, any ordinary phase, or an arbitrary percentage. Do not override environment permissions, user changes, confirmed business rules, or explicit exclusions.

**All communication with the owner is Persian (Farsi):** progress, questions, warnings, blockers, decisions, explanations and final reports. English source code, identifiers, API fields, commits and technical documentation are preferred. All end-user interfaces remain Persian RTL. Do not change approved design or generate images.

## 2. Initial execution and safe autonomy

Inspect root, frontend, backend, `assessment_sources/`, optional `assessment_media/`, actual toolchain, dependencies, lockfiles, environment, git status and relevant `AGENTS.md` files. Preserve existing work. Read all documents identified in MASTER_SPEC. Inspect every supplied JSON; no assumptions about missing files or schemas. Establish a baseline with actual frontend tests/typecheck/build when possible; record any failures and blockers. Create concise source-grounded audit/architecture plans, then immediately implement. No lengthy generic documentation instead of code. Use a prioritized backlog and small verified vertical slices; implement dependent infrastructure first, integrate each ready domain immediately, and use B10 to reconcile all remaining routes.

Normal workspace coding operations are authorized subject to actual sandbox/approval policies: create/edit project files, install necessary compatible dependencies, write models/migrations and apply them to clearly local development/test databases, run tests/builds/dev servers, use synthetic fixtures, review code, and create safe local version-control checkpoints where available. Do not deploy, push, publish private data, use production credentials or patient records, delete user work, reset history, access unrelated files, run destructive commands outside the workspace or change production databases. Never weaken permissions to avoid an approval. Do not insist on a specific machine setup if an available safe alternative allows useful progress. Label all unverified behavior accurately.

## 3. Continuous execution loop

For each task: inspect relevant requirements/code; establish measurable acceptance criteria; implement; add/update meaningful tests without weakening existing coverage; run actual checks; diagnose failures; repair root causes; verify integration; update persistent progress; continue to the next task. Avoid large speculative rewrites, unnecessary dependencies, excessive narration and repeated failing attempts without new evidence. If an issue is blocked, record exact command/error, affected criteria and required input; continue independent work. Revisit blockers after enabling work is completed. If the environment supports safe parallel subagents, delegate bounded independent audits/tests/modules using non-conflicting file ownership, then review and integrate their output. Do not trust unreviewed parallel code.

Use conventional secure reversible decisions independently. For unresolved minor choices choose a conservative documented default; for sensitive permissions default deny. Never invent business/clinical rules, scoring information, legal assurances, or real content. Missing provider credentials, missing remaining assessment files, missing approved logo/images and absent engine do not block unrelated work. For a genuine required approval, irreversible action, major unresolved product choice or security-sensitive decision with no conservative alternative, request the owner in Persian only when necessary. Do not stop the whole goal for a noncritical blocked task. No guarantee that the host provides unlimited execution time or context; persist state and continue within actual budgets.

## 4. Durable progress and project documents

Keep `MASTER_SPEC.md` and `CODEX_GOAL.md` intact as source instructions. Create root `AGENTS.md` reflecting current authorized scope, language, security and constraints; preserve frontend-specific instructions and historical `.lovable/` documents. Maintain these English technical files (concise, actual evidence, not generic filler):

- `docs/backend-audit.md`: actual stack, routes/services, build baseline, missing assets and risks.
- `docs/backend-roadmap.md`: phases, dependencies, deliverables, exclusions, tests, acceptance criteria.
- `docs/assessment-json-schema-audit.md`: file/form counts, valid/invalid files, titles/counts/types/options, multiple/image info, schemas, identifiers, duplicates, metadata, scoring fields if present; normalized mappings and limitations.
- `docs/assessment-importer-design.md`: upload/preview/confirmation, mapping, validation, bulk, transactions, idempotency, history and versioning.
- `docs/database-architecture.md`: applications, entities/relationships, constraints, ownership, retention and storage.
- `docs/django-admin-implementation-plan.md`: content configuration, administrative operations, immutable clinical records, permissions and verification.
- `docs/api-integration-plan.md`: actual frontend adapters mapped to backend operations, schema/transport decisions, auth, errors, pagination, validation, cache and remaining gaps.
- `docs/future-analysis-engine-integration.md`: provisional mapping of assessment code/version, stable question/option IDs, original positions, stored responses, statuses, future results/PDF and authorized reprocessing; no engine code or invented contract.
- `docs/security-architecture.md`: session/CSRF, roles/scopes, protected media, tokens, rate limits, privacy, audit, payment and production controls; outstanding governance.
- `docs/unresolved-decisions.md`: question, rationale, choices, recommendation, risk, whether blocking, safe default if used.
- `docs/implementation-progress.md`: acceptance checklist, completed/in-progress/blocked/deferred tasks with evidence.
- `docs/current-task.md`: current phase, last verified checkpoint, exact next task and pending failures.
- `docs/architectural-decisions.md`: significant decisions, alternatives and rationale.
- `docs/test-results.md`: actual commands, exit results, counts, environment, failures, fixes and unexecuted tests.
- `docs/known-issues.md`: severity, reproducibility, blockers, deferred work.
- `docs/development-setup.md`: reproducible Windows-friendly/local setup, environment examples, database, migrations, admin creation, frontend/backend startup, import commands, tests and builds.

Maintain these during implementation; do not make writing them a substitute for working software. Record changed files, migration/API status, next step and evidence at each milestone. If context is compacted, read these and actual git/source state, then resume without restarting verified work. Never falsely mark a task complete.

## 5. Implementation roadmap and acceptance gates

### B00 — Source audit and architecture

Inspect all source and JSON. Inventory actual routes, services, presentation contracts, framework, dependency/build state, SSR/CSR, preview, admin needs, schema conflicts, missing assets, security issues. Compare current source against historical Lovable audit (245 passing tests reported, not independently verified). Produce actual file/schema counts and normalized mapping design; identify ID/version requirements, user model, data ownership, clinic scope, subscription policy, media, API design, future engine boundary and unresolved decisions. Decide compatible modular Django stack, PostgreSQL, secure local/same-origin architecture and test plan. Create initial docs. **Proceed immediately to B01**, without approval.

### B01 — Foundation

Create/inspect Django project and DRF, reproducible environment, PostgreSQL configuration, custom mobile-number user model before initial auth migrations, app structure, settings separation, safe environment examples, migrations, test infrastructure and local startup. Verify system checks, backend startup, migrations in available local DB. Do not claim PostgreSQL concurrency verification with SQLite. Preserve existing frontend and its build. No live services.

### B02 — Authentication and account access

Implement real local backend mobile-number registration/OTP/password login/recovery/reset/session/logout/security/profile, optional professional licence/photo, correct role routing and capabilities. Secure normalization/unique identity, legal acknowledgments where required, verification proof, throttling/expiry/attempt limits, account enumeration safeguards, CSRF/session security, safe redirects. Use isolated dev/test SMS provider with no production bypass. Connect existing auth forms and protected guards, clear private caches safely. Verify end-to-end account flows and permissions, including direct reset/role/return URL restrictions and patient runner independence.

### B03 — Django Admin and dynamic content

Implement all supported CMS requirements in MASTER_SPEC: site settings/logo/favicon, header/footer/menus, homepage sections and child items, public/about/contact forms, FAQ, blog/categories/articles/authors, legal versions, SEO, announcements, auth and dashboard editorial content. Admin can add/edit/reorder/hide/publish and upload assets; no hardcoded production content or arbitrary executable CMS. Public APIs filter published content and support correct 404/search/filter/paging. Connect public UI and validate contact submission and anti-abuse. Verify admin changes appear in the actual frontend and persist. Do not invent legal content, claims, testimonials or production assets.

### B04 — Assessment bank and JSON importer

Implement dynamic category/assessment models, stable codes, versioned questions/options/images/constraints, protected source metadata and exact source order/IDs. Support all three question types and image management. Shared importer service + Persian Django Admin upload/preview/confirm UI + management command; single/multi file, multiple forms, strict validation, dry-run, duplicate handling, explicit identity mapping/new version, transaction rollback, idempotency, history and precise errors. Support confirmed `forms/title/questions/question/multi/options` plus only actually inspected additional schemas. Preserve exact Persian wording and original positions. Import supplied valid files as local drafts, report invalid files untouched. No automatic clinical publication, scoring or fake reports. Verify an owner can later import compatible files without any code changes; test actual admin workflow and source preservation.

### B05 — Subscription and clinic foundations

Implement dynamic individual/clinic plans, historical plan snapshots, entitlement and capability policy, activation/expiration/renewal, three-month historical access and existing valid link rules. Create clinics, separate manager and four initial psychologist seats, membership/seat constraints, owner-only admin subscription lifecycle and clinic manager scoped read-only access. No clinic checkout/payment/transactions or invitations; fix conflicting frontend controls. Enforce server-side and test cross-scope access; unresolved sensitive manager capabilities default deny. Document exact expiration policy choices; no invented clinic grace period.

### B06 — Patients

Implement patient registration, list/search/filter, details/edit, protected documents, history and ownership. Required first/last/mobile, optional confirmed demographics. No delete/archive/transfer or unrelated clinical features. No cross-owner deduplication. Connect psychologist UI and authorized clinic read-only views. Verify negative access tests, private file permissions and actual frontend create/edit/read workflows.

### B07 — Assignments, patient runner, submission and notifications

Implement authorized assignment creation, immutable assessment version binding, secure unique link with initial 24h validity, permitted copy/share, valid/invalid/expired/revoked/completed states, safe question/media delivery. Keep account-free runner and one-question flow, in-memory answers, back/edit, no autosave/resume. Implement server-side option/required/selection/version validation, atomic final submission, concurrency and idempotency, status check after uncertain response, one-time completion and structured version-aware storage. Issued valid links continue after subscription expiry. Separate completion from analysis; no engine dependency/fake scores. Prepare development-only deduplicated psychologist SMS notification after commit, failure independent of submission. Test full local workflow with synthetic data, including races and unauthorized access; real clinical execution remains restricted. Patient never receives clinical results.

### B08 — Individual checkout and transactions

Implement individual quotes, discount validation, authoritative amount/currency, provider-independent initiation/verification, transaction history and verified subscription activation, duplicate callback protection. Development-only payment provider; production cannot simulate success or trust URL status. No live payment gateway, bank-card capture, clinic self-service checkout/payment/transactions or unconfirmed refund policies. Connect existing UI and test successful/failed/pending/duplicate/invalid amount flows.

### B09 — Support and account settings

Implement support categories, own tickets, create/list/detail/replies, permitted status transitions, admin replies, protected attachments, profile/security/personal psychologist logo. Support available independent of active subscription where permitted. No automatic sharing of sensitive clinical data. Clinic manager sees own support, not all members' private tickets. Connect and test actual frontend and admin workflows.

### B10 — Complete API integration and defect correction

Review every route/service. Map all in-scope APIs to actual Django, reuse centralized adapters, validate runtime responses, improve loading/empty/error/forbidden/session handling, preserve approved design and RTL. Review report/answers/comparison/PDF availability honestly without analysis. No core feature left mock-only just because endpoint exists. Remove unsafe Lovable telemetry and clinic purchase remnants; address missing logo with neutral placeholder, private caching and accessibility contrast. Verify direct URLs, refresh, responsiveness, real API behavior and production fails closed. Keep useful dev preview isolated. Do not replace framework.

### B11 — SSR, SEO and independent build

Public Django content and SEO must be present in initial server HTML, not only after hydration. Verify actual route render mode and published page HTML without JS; dynamic title/description/canonical/Open Graph/favicon, correct 404, sitemap and robots/noindex, secure public caching, private no-store where required. Independent frontend build and local startup outside Lovable; inspect/replace unnecessary Lovable dependencies only when verified, self-host approved fonts where available. No private data/token in shared HTML or external requests. Preserve TanStack Start.

### B12 — Integration, accessibility, security, final repair

Run complete frontend/backend suites, actual local integration, browser E2E where available, DB migrations and security checks. Test representative journeys and negative permission cases. Review every acceptance criterion below and MASTER_SPEC; identify missing or partially implemented functionality, unverified checks and placeholder-only routes. Repair all safe in-scope issues and rerun affected tests plus full suites. Repeat review-and-fix until no further useful unblocked work. Document reproducible local startup and admin import instructions. Do not treat all phase attempts as completion.

## 6. Required verification matrix

Preserve existing frontend tests; never delete/weaken assertions to hide failure. Add automated Django/unit/API/integration and browser tests where feasible. Record exact commands and evidence, not just claims. Use real local Django APIs for integration checks, synthetic fixtures for clinical data, PostgreSQL for DB-specific constraints and concurrent submissions/duplicate imports when possible. Explicitly label skipped/unavailable checks and environment limits.

- Foundation: Django system checks, dependency reproducibility, migrations, backend startup, frontend typecheck/tests/build, independent production build, environment separation.
- Auth: normalization, duplicate identity, registration, optional fields, OTP expiry/retry/attempt limits, password login/recovery/reset proof, CSRF, session expiration/logout/cache clear, permission/return URL/role bypass, prod no test OTP.
- CMS: admin create/edit/reorder/hide/publish/unpublish, dynamic navigation, rich text safety, media, legal versions/acknowledgments, contact validation, public filtering/search/paging and initial HTML.
- Importer: UTF-8 Persian, valid/invalid JSON, variable counts, multiple forms/files, single/multi type, unsupported schema, absent fields, no silent omission, duplicate/concurrent imports, changed-source mapping, dry-run no mutation, rollback, exact wording/order/positions, immutable versions/media, admin workflow, private source exclusion.
- Patients/files: create/edit/search/history, owner-only scope, cross-psychologist/cross-clinic denial, manager read-only and restricted sensitive fields, upload/content checks/download authorization/path traversal.
- Assignments: subscription checks, exact version, secure token and no leakage, expiration/revocation, existing link after subscription expiry, valid and invalid options/required/multiple selection, atomic completion, concurrent duplicate submission and idempotency, uncertain status, no-analysis state, notification deduplication, no patient results/scoring metadata.
- Subscription/payment: dynamic plan/price snapshots, authoritative quotes, discounts, activation/expiry/grace/renewal, transaction history, invalid and duplicate callback, no clinic purchase, prod no mock payment.
- Clinic/support: seat/membership integrity, separate manager, owner-only clinic renewal, no patient mutations/token access, scope and sensitive capability checks, own ticket/attachments/status permissions.
- SSR/production: published dynamic content and metadata in raw HTML, canonical/sitemap/robots/404, private cache/noindex/no-referrer, no synthetic fixtures or sensitive JSON in production output, dev flags cannot bypass production.
- Accessibility/UI: RTL/LTR phone fields, labels/focus/keyboard/dialogs, reduced motion, chart alternatives/tables, contrast, long Persian strings, file picker, mobile 320/390/768/1024/desktop, no horizontal overflow, broken images, console errors, refresh/direct navigation, actual report/runner/checkout flows; screen readers/other browsers where available.
- Security: negative object-level permission tests, safe defaults, logging redaction, no credentials in browser storage/bundles, safe media/links/rich text, auth and token throttling, no hidden fallback, payment verification. Document residual deployment/security/privacy risks rather than promising certification.

## 7. Definition of done — evidence-based checklist

Mark each item `verified`, `implemented-unverified`, `blocked`, `deferred-by-scope`, or `not implemented`; include file/test/command evidence and blockers. Do not count unverified or blocked items as complete. A file existing, mock screen or typecheck alone does not prove functionality.

1. Django project starts with documented reproducible settings.
2. Database architecture and constraints implemented.
3. Local migrations succeed; PostgreSQL-specific verification identified.
4. Django Admin functional with safe admin authentication.
5. Mobile registration/login/recovery/logout functional using isolated dev providers.
6. Account roles, object ownership and backend capabilities enforced.
7. All supported public editorial content manageable from Django Admin.
8. Assessment JSON importer works via admin and management command.
9. Valid supplied forms imported as drafts; invalid/duplicate files reported.
10. Assessment versions, historical media and source mappings preserved.
11. Questions/options/images editable with safe new-version workflow.
12. Patient creation/list/edit/history functional.
13. Patient ownership verified across accounts.
14. Protected file upload and authorized retrieval work.
15. Assignments work in authorized synthetic testing.
16. Secure unique links work independently of patient login.
17. Link expiry/revocation enforced server-side.
18. Patient final submission validated and functional.
19. Structured version-aware responses persisted.
20. Atomic one-time completion and duplicate/concurrent protection verified.
21. Analysis-unavailable honest UI and independent completion.
22. Individual plans/subscription access/renewal implemented.
23. Expiry/historical access and pre-issued links tested.
24. Clinic membership admin-managed, separate manager and seats.
25. Clinic subscriptions owner-only; no self-service purchase.
26. Manager read-only and sensitive capability restrictions enforced.
27. Individual dev checkout, verification and transaction history work.
28. Support tickets/admin replies and ownership work.
29. Account/profile/security/personal logo settings work.
30. All in-scope frontend routes use appropriate real local Django APIs.
31. Published public content in initial server HTML.
32. Dynamic metadata in initial server HTML.
33. Sitemap, canonical, robots, private-route restrictions verified.
34. Independent frontend build and typecheck pass.
35. Production has no preview accounts/payments/clinical data/bypasses/private sources.
36. Relevant backend tests pass.
37. Relevant frontend tests pass.
38. Security-critical workflows and negative permissions verified; residual risks documented.
39. Local startup/admin/import instructions reproducible.
40. Missing/blocked/deferred integrations and limitations accurately recorded.

Completion is for the authorized local development scope only. Aim to satisfy all criteria; if the host stops due to budget or an unavoidable blocker, preserve checkpoint and remaining tasks. Do not falsely announce full completion. Continue independent work until the achievable criteria are actually verified or no safe useful work remains.

## 8. Explicitly excluded and deferred

Do not connect, inspect, modify or replace the separate analysis engine. No scoring, reverse scoring, clinical thresholds, norms, diagnoses, AI interpretation, fake reports, clinical recommendations or clinical PDF generation without valid future analysis. No live SMS/payment, no deployment, no real patient data, no production secrets, no unapproved publication or unrestricted real clinical assessment execution, no clinic self-service payment, no redesign, no image generation, no framework migration. Missing future JSONs, approved production images/content, final legal/scientific/clinical validation and deployment review do not block current foundations. Build safe boundaries only. Never claim commercial clinical readiness, legal compliance or absolute security. Actual engine integration/scientific validation, real providers, real content, production deployment and final security review require separately authorized work.

## 9. Final whole-project review and report

After implementation, compare actual source and verified behavior to every MASTER_SPEC requirement and checklist item. Inspect missing/incomplete functionality, disconnected routes, inconsistent contracts, placeholder-only data, unsafe permissions, inefficient queries/N+1/indexes, unvalidated responses, errors, historical versioning, SSR, production leakage, accessibility. Fix confirmed in-scope defects without redesign or weakening tests; rerun tests and repeat as needed. Do not report completion while substantial independent work remains.

Final report to owner **in Persian**: completed phases, architecture, implemented apps/models and migrations, Django Admin and import workflow, JSON files/forms valid/invalid/imported, auth/patient/runner/subscriptions/clinic/support/account status, actual frontend integration and SSR, security findings, exact tests/build/E2E results and environment limits, fixed defects, remaining issues/blockers, explicitly deferred items, local startup commands, admin access/create-superuser instructions (no published secrets), future imports and future engine integration instructions. Distinguish implemented-and-verified, implemented-but-unverified, blocked, deferred and not implemented. No invented percentages or statistics. Include paths to progress/evidence docs. If interrupted, leave a clear next action and resume from checkpoint when the Goal continues.

## 10. Begin now

Read both root specification files, inspect the actual workspace, perform B00, then immediately implement B01 through B12 autonomously. Build the Django backend, functional Django Admin and JSON importer, connect real local frontend APIs, execute migrations and tests, fix issues, verify integrations and repeat the final audit. Keep the approved design, Persian communication and all exclusions. Do not ask for routine permission between phases. Do not stop at an implementation plan. Work toward a complete locally operational, tested RavanCheck application within the authorized scope, not a prototype or fabricated completion. Stop only when the evidence-based goal is satisfied, the user or execution environment stops the run, or no further safe useful progress is possible.
