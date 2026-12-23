# RavanCheck frontend

## Phase 1 — public foundation

- [x] Persian RTL design system and shared public navigation.
- [x] Homepage, searchable assessment catalog, assessment detail view and pricing presentation.
- [x] Sign-in form presentation without real authentication.
- [x] Isolated synthetic fixtures, configurable typed API boundary, states and checks.
- [x] Add the supplied approved logo unchanged and verify it on desktop and mobile.

## Psychologist dashboard — Phase 1

- [x] Review the master specification and preserve all public pages.
- [x] Client-only /dashboard shell with right sidebar, desktop collapse, mobile drawer and account menu.
- [x] Typed browser integration boundary and explicit synthetic dashboard preview mode.
- [x] Populated overview with KPIs, activity chart, recent assessments, patients and subscription.
- [x] Verify desktop/mobile interactions, exceptional states, fixtures isolation and private metadata.

## Psychologist dashboard — Phase 2

- [x] Assessment library and details, patient directory and profile (info, history, documents, comparison placeholder).
- [x] Register/edit patient dialog, four-step assignment workflow, assigned-assessments list.
- [x] Sidebar and overview actions linked; expired-subscription restrictions from capabilities.
- [x] Full preview flow verified on desktop, tablet and phone.

## Psychologist dashboard — Phase 3

- [x] Results directory, dynamic report renderer (5 tabs), answers, scientific info, PDF download states.
- [x] Longitudinal comparison page and profile tab; all «مشاهده تحلیل» links connected.
- [x] Synthetic report fixtures for every report type; tests and desktop/tablet/phone checks.

## Dashboard — Phase 4 complete

- [x] Subscription overview, five-plan selection and backend-capability presentation.
- [x] Checkout quote, isolated discount previews and honest payment-session boundary.
- [x] Four payment-result presentations and filterable transaction history/details.
- [x] Shared subscription state across navigation, overview, expiration and renewal actions.
- [x] Phase 4 tests, regression checks, responsive browser review and Django integration notes.

## Global dynamic content architecture

- [x] Audit public, dashboard, results, subscription, shared components, fixtures, DTOs and API services.
- [x] Add typed CMS-ready content models, safe media/navigation helpers and a fail-closed centralized content adapter.
- [x] Convert site settings, public header/footer, homepage sections and shared public content to ordered dynamic fixtures.
- [x] Unify dynamic assessments, categories, FAQs and public/authenticated subscription presentation without redesign.
- [x] Document Django integration, intentionally static content and unresolved assumptions.
- [x] Verify variable-length, reordered, hidden, missing and long-content fixtures plus all prior workflows.

## Dashboard — Phase 5 complete

- [x] Settings: profile, account security (set/change password states) and personal logo management.
- [x] Support: ticket directory, new ticket, conversation and reply, Django-managed categories and help content.
- [x] Public navigation fallback shell and approved internal content destinations.
- [x] Phase 5 tests, responsive browser review and `.lovable/dashboard-phase-5.md`.

## Clinic manager — Phase 6 complete

- [x] Independent `/clinic` shell with capability-aware navigation and shared app frame.
- [x] Overview (identity, statistics, charts, recent activity), psychologist directory and details.
- [x] Read-only patient directory/profile, assignments, results, shared report viewer and comparison.
- [x] Clinic subscription, role-aware settings and support, dynamic content and preview scenarios.
- [x] Phase 6 tests, regression and responsive browser review, `.lovable/clinic-phase-6.md`.

## Patient runner — Phase 7 complete

- [x] Independent `/assessment/$token` shell, loading and blocked-link states, introduction screen.
- [x] One-question runner for single-choice, multiple-selection and image-choice questions.
- [x] Memory-only answers, navigation, progress, final confirmation, submission and completion states.
- [x] Preview scenarios, example-runner link from the assignment workflow, tests and `.lovable/patient-runner-phase-7.md`.

## Public editorial pages — Phase 8 complete

- [x] Content models, adapter, fail-closed service and preview fixtures for editorial pages.
- [x] /about, /contact, /blog, /blog/$slug, /terms, /privacy and a consistent public 404.
- [x] Tests, responsive browser review, regression checks and `.lovable/phase-8-public-pages.md`.

## Sign-in and account access — Phase 9 complete

- [x] Typed sign-in service, response mapping, fail-closed production adapter and preview scenarios.
- [x] /login (SMS code and password), /register, /forgot-password and /reset-password on a shared layout.
- [x] Session check before the psychologist and clinic areas, role-aware navigation and confirmed logout.
- [x] Tests, responsive browser review, regression checks and `.lovable/phase-9-authentication.md`.

## Final audit and handoff — Phase 10 complete

- [x] Inventory, UI, dynamic content, clinical, runner, payment, clinic, sign-in and preview audits.
- [x] Defects fixed: fixtures removed from production bundles, token redaction, payment result address, fixed business values, canonical addresses, robots rules, file checks, accessibility items.
- [x] `.lovable/django-integration-master-contract.md`, `codex-project-handoff.md`, `django-admin-requirements.md`, `production-readiness-audit.md`.

## After the frontend — owner's work

- Django integration after the owner supplies API contracts, including server-rendered metadata for public pages.
