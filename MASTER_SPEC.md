# RavanCheck — Master Product and Engineering Specification

**Project:** RavanCheck (روانچک) | **Scope:** complete local, integrated SaaS foundation, excluding the existing analysis engine and live external services. This is the current authoritative product specification. Read `CODEX_GOAL.md` for the autonomous execution policy. The two files are designed to be used together. Previous instructions to stop after the audit are superseded: complete B00–B12 without routine approval. Never override actual environment permissions or the exclusions below.

## 1. Product and communication

RavanCheck is a premium Persian B2B SaaS for Iranian psychologists, independent practitioners and clinics: a professional assessment bank, patient records, unique assessment links, response collection, future scoring/interpretation/reporting, subscriptions, clinic oversight, and public editorial website. Public registration is open even without a professional licence; never imply verified professional status without a real verification process. Patients do not need accounts. The project owner manages the platform through Django Admin.

**All communication with the owner must be Persian (Farsi)**, including questions, progress, warnings, blockers, decisions, test summaries and completion reports, even when instructions are in English. Use English for source code, identifiers, API fields, commit messages and technical documentation. User-facing UI, including custom admin flows, must be Persian and RTL; use Persian-friendly dates, numerals and formatting appropriate to each field without changing source clinical wording. Keep canonical data formats internally. No redesign.

## 2. Workspace and inputs

Expected root:

```text
RavanCheck/
  frontend/                  # entire extracted Lovable ZIP, including hidden files
    .lovable/
    src/
    public/
    AGENTS.md
    README.md
    roadmap.md
    package.json
    vite.config.ts
    ...
  backend/                   # initially empty or existing work; inspect first
  assessment_sources/        # approximately 20 available JSON files; more later
  assessment_media/          # optional authorized source images
  docs/                      # create if absent
  MASTER_SPEC.md
  CODEX_GOAL.md
```

The original independent scoring/interpretation engine is intentionally not supplied; it needs separate refinement. Do not locate, request, inspect, recreate, modify or connect it. Do not require all planned assessments or images to be present. Keep the original assessment files unchanged, private, outside public assets and out of public repositories or bundles. Use synthetic patient data only. Do not read unrelated local files. Preserve existing work and user changes; no destructive resets or changes outside the authorized workspace.

## 3. Source audit and precedence

Read `MASTER_SPEC.md`, `CODEX_GOAL.md`, `frontend/AGENTS.md`, `README.md`, `roadmap.md`, all phase documentation under `frontend/.lovable/`, especially:

- `codex-project-handoff.md`
- `django-integration-master-contract.md`
- `django-admin-requirements.md`
- `production-readiness-audit.md`
- `django-dynamic-content-contract.md`

Inspect actual routes, components, services, TypeScript interfaces, validation schemas, fixtures, tests, lockfiles, runtime/build settings, assets and each available JSON. Historical frontend-only Lovable instructions do not prohibit creating Django in `backend/`; keep their design and security constraints. Current confirmed product decisions take precedence over conflicting historical project documents; record the conflict and resolve it. If actual files differ from assumptions, use the actual code and document the discrepancy. Do not invent schemas, final endpoints or unsupported functionality. Historical Lovable audit: 57 route files, 54 browser-tested addresses, 245 passing tests, no failures, typecheck/build passing; independently verify the exported workspace rather than treating those results as current proof. Audit before irreversible design decisions, then continue immediately to implementation.

## 4. Architecture and stack

Preserve existing React/TypeScript/TanStack Start/TanStack Router frontend and approved routes, Tailwind, Zod, charts and reusable UI; verify actual versions and dependencies. Backend: Python, supported Django and Django REST Framework, PostgreSQL, Django Admin, conventional modular monolith. Choose compatible supported versions and pin/lock them reproducibly. Custom mobile-number user model must exist before initial auth migrations. Prefer same-origin deployment with reverse proxy, secure session cookies and CSRF; establish a coherent local integration arrangement and document deployment choices. Use background tasks, Redis, private object storage, PDF tooling or schema tooling only where justified; defer engine-dependent pieces. Do not introduce Supabase, Firebase, Lovable Cloud backend, unrelated CMS, separate auth backend, unnecessary microservices or framework migration. Suggested Django apps (adapt after audit): accounts, core, cms, editorial, assessments, patients, assignments, results, subscriptions, payments, clinics, support, media_management, notifications, audit. Avoid both excessive fragmentation and an oversized unrelated application.

Prepare reproducible setup: Python dependencies, Node package manager/lockfile, environment examples without secrets, PostgreSQL configuration, migrations, initial admin setup, start/build/test commands, optional Compose if useful. Keep development/test/production settings separate. Do not deploy or connect live external services. If local PostgreSQL cannot run, continue independent work and label any alternate database tests as non-equivalent; verify PostgreSQL constraints and concurrency when available.

## 5. Approved design and existing functionality

Preserve approved logo, native RTL, Vazirmatn, layouts, components, routes, responsive behavior, accessibility, public website, psychologist dashboard, clinic dashboard, patient runner, and generic report presentation. Brand palette: Deep Ocean #123D4D; Primary Teal #217C7C; Soft Mint #85D9B6; Warm Ivory #F5F4F0; Soft Stone #E7EBE5; Pure White #FFFFFF; Dark Text #182F3B; Muted Text #71817D; Border #DCE4E0. Narrow contrast corrections allowed (audit reported muted text 3.71:1 on ivory vs 4.5:1 normal-text target). No redesign, no new images, no stock replacements; use approved assets or neutral placeholders until owner uploads actual media. Self-host approved/licensed Vazirmatn if available; avoid unnecessary external requests. Changes to frontend only for integration, functional defects, accessibility, security, SSR/SEO and independent build.

Review and preserve all current domains and states: home, catalog/detail, pricing, about/contact, blog/article, terms/privacy, login/register/recovery/reset; psychologist overview, assessments, patients/profile/history/documents, assignments, results/detail/answers/comparison/PDF availability, subscriptions/checkout/payment results/transactions, support and settings; clinic overview, member detail, patients, assignments, results/comparison, read-only subscription, account/security/support; patient intro/questions/final confirmation/completion/invalid/expired/revoked/completed/network states. Use existing route conventions and avoid duplicate pages. Verify direct URLs, refresh, loading, empty, error, success and permissions. Do not expose private content before confirmed session. Private area routes are not public. The patient route remains independent of account authentication.

## 6. Django Admin: central management requirement

All supported editable business and editorial content must be manageable without routine React edits, Codex or Lovable. Use Django Admin, suitable inlines, field groups, ordering, filters, search, preview, publication and safe bulk actions. Support adding/editing/hiding/showing/reordering/publishing/unpublishing/deactivating and safe removal where relevant. Allow optional fields, optional images, variable counts, missing content and long Persian text. Validate supported section types and rich content; do not allow arbitrary executable JS/HTML or CMS-controlled authorization. Entirely new UI component types may need future development. Functional labels, accessibility text, security rules, role handling, clinical safety and technical error mechanics remain code-defined where appropriate.

### 6.1 Site settings, navigation and footer

Manage Persian/English names, tagline, logos, favicon, phone/email/address, contact information, social links, copyright, announcements, default SEO title/description/share image; header/footer menus, links, columns, item order, visibility, safe destinations and footer contact details. Validate internal/external destinations and prevent menu settings from bypassing permissions.

### 6.2 Homepage and editorial sections

Manage supported section instances: hero, trust strip, features, how it works, categories, featured assessments, plans, clinic introduction, FAQ, testimonials, CTA, announcements and other supported existing registries. Fields as applicable: section type, title/subtitle/description, rich text, images/alt, buttons and safe destinations, child item collections, background variant, ordering, visibility. No fixed count of sections or items. Manage about page content, statistics, images and sections; contact details, hours, map link, social links and controlled contact form field types/order/required state. Backend validates forms, persists submissions and handles notification/anti-abuse. Preserve existing supported video/link behavior (e.g. click-to-load Aparat if implemented); no new unrelated embeds or newsletter requirement.

### 6.3 Blog, legal and public pages

Manage blog hero, categories, featured items, page size, visible sections, CTA, articles, authors, titles, slugs, covers, inline images, safe rich content, tags, publication/update dates, related articles, order, per-page SEO. Public API returns published content only, correct filtering/search/pagination and not-found for unknown/unpublished slugs. Manage terms/privacy titles, intros, ordered sections/subsections, versions, effective dates, attachments. Keep published legal versions available for acknowledgments. Never invent legal content, claims, clinical endorsements or testimonials. Owner supplies real text and media. Missing real content stays unpublished or clearly unavailable; synthetic seed content is development-only.

### 6.4 Authentication and dashboard editorial content

Manage per-page auth titles, descriptions, help, optional images, ordered notices, support links/contact guidance, legal links and onboarding editorial text. Do not expose auth steps, roles, password/OTP rules to arbitrary CMS edits. Manage dashboard introductions, announcements, informational sections and help. Dashboard statistics must derive from authorized backend queries, never fake CMS numbers. Manage support categories, support messages/status configuration as permitted. Provide safe missing-content states.

### 6.5 Assessment and commercial administration

Manage assessment categories (initial target nine, not hardcoded), stable codes, titles/English names, descriptions, instructions, cover images, scientific metadata when verified, featured state, availability/publication, questions/options/images, required flags, selection constraints, ordering, versioning and import history. Manage plans, prices, currency, durations, features, descriptions, promotions, badges, visibility, ordering, discount codes and restrictions, activation/expiration. Manage clinics, name/logo/contact, manager assignment, four initial psychologist seats (controlled capacity), membership lifecycle, subscriptions and renewals exclusively by owner. Manage public/private media with distinct permissions. Support safe administration of tickets and replies.

### 6.6 Historical integrity

Never destroy historical clinical records in ordinary operations. Protect referenced versions, assignments, responses, legal acknowledgments, subscriptions, transactions, reports and related media. Use protected deletion, immutable versions, deactivation or unpublishing as appropriate. Record significant administrative actions and actor/time; restrict clinical data exposure within admin itself. Legal retention/deletion obligations remain to be reviewed; do not promise permanent retention or compliance. No unapproved destructive deletion or migration.

## 7. Assessment sources: confirmed example and remaining files

Approximately 20 prepared assessment files now; planned about 50 across nine categories, with future expansion and no fixed count. The uploaded example (`New Text Document (28).json`) is a text-only questionnaire definition, not an engine or proof of clinical validity. The actual structure is:

```json
{
  "forms": [
    {
      "title": "عنوان آزمون",
      "questions": [
        {
          "question": "متن سؤال",
          "multi": false,
          "options": ["گزینه اول", "گزینه دوم"]
        }
      ]
    }
  ]
}
```

Map `forms` to one or more assessment definitions, `title` to title, `questions` to ordered items, `question` to exact text, `multi: false` to single choice, `multi: true` to multiple selections, `options` to exact ordered text options. Support variable counts; do not assume 80 questions, four options or that every file matches this sample. Inspect all source files and validate additional schemas before supporting them. This sample lacks explicit assessment/question/option IDs, category, version, cover, instructions, scoring keys and analysis metadata. Do not infer scoring weights from positions, reverse scoring, norms, clinical cutoffs, requiredness or selection constraints from `multi` alone. Set unresolved clinical administration fields in a draft review workflow. Preserve original Persian text, punctuation, duplicates, question order and option order exactly; no spelling correction, translation, deduplication, randomization or silent normalization of clinical text. Search normalization may be separate. Preserve any supplied scoring-related metadata privately without executing it or exposing it to patients. Do not invent scientific references or validation.

## 8. JSON importer (critical)

Create reusable import service shared by Persian Django Admin UI (suggested title «وارد کردن آزمون از فایل JSON») and a documented Django management command. User can import future compatible files without any code edits. Workflow: select one/multiple files; validate; discover all forms; preview title/questions/options/counts/types; report errors/warnings with file/form/question/option/field location; detect exact and possible duplicates; choose category and stable code/explicit target; confirm; transactionally import as draft; complete metadata; review; publish only when eligible. Support validation-only/dry run, bulk, multiple forms in one file, new assessment, explicit new version, safe retry. Preserve uploaded source securely if retention is appropriate. Never automatically publish/import clinical readiness.

Validate JSON syntax, UTF-8, root structure, title, question collection, text, strict boolean flags, option collection/values, supported types, supplied IDs, image references, size/count/depth/resource limits and malformed content. Never silently skip items. Warnings must not mutate source content. For future image schema, support only after actual samples are inspected; do not assume current text schema has image fields. Do not fetch arbitrary external image URLs or generate stimuli. Allow manual image management through admin.

Use transaction atomicity, database constraints, rollback on failure, checksums, import batch/history/status/timestamps/actor and idempotency. Exact re-imports do not create unintended duplicates, including concurrent imports. Changed files require explicit mapping to a stable assessment identity if ambiguous; title/filename alone is not identity. Never silently overwrite existing or referenced versions. Dry run does not mutate DB. Preview/confirm must refer to the same validated content. Report processed files, forms, created assessments/versions, duplicates, questions/options, warnings/failures and draft state. Tests must cover each. Import valid supplied files as drafts in authorized local dev; leave invalid files unchanged and report them. Do not require future missing files to proceed.

## 9. Assessment models, question types and immutable versioning

Design a reusable relational model, not one table/page per test. Suggested entities: AssessmentCategory, Assessment, AssessmentVersion, Question, QuestionOption, AssessmentMedia, ImportBatch/Record; adapt to code and actual source schemas. Stable assessment identity/code independent of display title, stable internal question/option IDs, supplied source IDs where present, immutable original question and option positions, source checksum/version mapping. Document zero- versus one-based positions and never treat position alone as stable across versions. Do not reuse IDs for changed clinical meaning without explicit mapping. Preserve metadata needed for future engine.

Support generic runner types: single-choice text (one selection, variable options), multiple-selection (explicit supported min/max and required flags), image single choice (question and/or option image, optional captions, authorized media, one selection). Requiredness and selection constraints must be explicitly confirmed, never derived from scoring assumptions. No separate frontend pages per assessment. All questions, options, images, order, instructions, and supported presentation configuration are server-driven.

Draft versions may be edited. Published/assigned versions must be protected and clinically meaningful changes require a new version: question/option text, order, additions/removals, required flags, selection types/constraints, administration instructions, stimuli, scoring config. Protect versioned media against replacement. Existing assignments always refer to exact issued version; preserve immutable content and identifiers. Historic responses remain interpretable against original definition. Reprocessing with another version requires explicit authorization and traceable mapping; never silently recalculate.

## 10. Analysis engine and clinical readiness — explicitly deferred

The owner has a separate engine undergoing refinement. Do not connect/request credentials/inspect/recreate/replace it; do not implement deterministic psychological scoring, reverse scoring, diagnoses, clinical classification, AI interpretations, norms, cutoffs, recommendations or fake report data. Do not send patient data to external AI/services. A syntactically valid assessment is not necessarily scientifically validated or licensed. Keep publication separate from clinical execution/analysis readiness, defaulting to draft and not clinically executable. Allow authorized dev/test collection using synthetic patients; real collection-only workflows require explicit owner approval and appropriate clinical/privacy review. Do not enable unrestricted real clinical use before the assessment version and analysis are approved.

Prepare replaceable future integration boundary without assuming language, API format, deployment or scoring model. Separate assessment identity/version, assignment, patient responses, completion and analysis states, future results. Persist stable question/option IDs, original positions and selected option IDs (multiple selections), immutable version, assessment code, assignment ID, submission timestamp and sufficient versioned metadata. No assumed option numerical values. Future engine schema and mapping must be verified with actual engine later. Do not automatically process old submissions when the engine connects; document controlled, authorized reprocessing with audit and version provenance.

Successful valid submission is independent of analysis. Distinguish not completed, submitted, analysis unavailable, and future queued/processing/completed/failed. Do not display endless processing or zeros for missing scores. Example: «پاسخ‌های آزمون ثبت شده‌اند، اما تحلیل تخصصی این آزمون هنوز در دسترس نیست.» Preserve responses securely; no fake analysis or patient-facing results.

## 11. Reports and PDF (foundation only)

Preserve the generic existing report renderer and documented `clinician_contract` where appropriate. Future reports may have one score, multidimensional profiles, personality type, raw vs corrected raw vs standardized scores, validity scales, scientific limitations, interpretation, interview suggestions/recommendations, answers and longitudinal comparison. Missing data is missing, never zero or invented totals/thresholds. Preserve analysis provenance, including AI-assisted source labeling when applicable. Do not implement separate report pages per test. Maintain authorized result/answer list, completion history and honest no-analysis states; future comparison capabilities restricted until actual validated data exists. The final engine contract remains provisional. PDF analysis-only (not a raw response export/full answer sheet) must be generated by Django or authorized server-side component, not React; future branding includes patient/psychologist identity, test/date and optional personal/clinic logo plus analysis and limitations. Defer real clinical PDF generation until valid analysis exists; no blank or fabricated clinical PDFs. Enforce access even for unavailable/download states.

## 12. Authentication and accounts

Mobile number is username. Custom user model before migrations; unique canonical Iranian mobile format, Persian/Arabic/English digits normalized and authoritatively validated in Django; frontend may send `09xxxxxxxxx` as provisional representation. Do not use email as required identity. Public registration: verify mobile by OTP, then first name, last name and read-only verified mobile; optional professional licence and profile image (only with approved upload policy). No required password, email, national ID, clinic, academic degree, professional documents or role selector. Licence optional and may be hidden through controlled settings. Terms/privacy acknowledgment only when required by authoritative policy; validate exact legal versions, do not accept when required documents unavailable. Account existence disclosure only after successful number verification where necessary. Users can later set password.

Support OTP login, mobile/password login, registration, password configuration/change, recovery via verified mobile OTP, reset and session/logout. Preserve `/login`, `/register`, `/forgot-password`, `/reset-password`; switching methods retains phone and clears secrets. Code step only after confirmed request; OTP length/resend rules backend-controlled, UI countdown informational. Direct reset/URL parameter cannot bypass recovery proof. Registration redirects only on confirmed session; reset does not auto-login unless authorized server response. No unapproved remember-me or role-switching. Already-authenticated login behavior may retain current implementation unless safe correction needed. Validate role-specific internal return routes, exclude patient tokens, prevent open redirects. Distinguish unauthenticated/expired/forbidden/restricted/network-check failure. Do not load private data before session confirmation. Logout invalidates session server-side, clears private caches after confirmed logout; uncertain failure must be honestly shown and private UI protected. No password/OTP/token persistence in browser storage.

Use secure password hashing, OTP expiry, one-time verification, resend/request/attempt throttles, account enumeration protection, recovery authorization, session invalidation, CSRF, secure cookies and safe error mapping. Implement isolated dev/test SMS provider; no fixed OTP or bypass in production. Real SMS credentials/provider deferred. Do not use real phone numbers in tests. Session transport decision documented, prefer same-origin Django sessions where appropriate; CORS only where necessary. Frontend guards are presentation, not security.

## 13. Account roles and capabilities

- Psychologist: independent account, own authorized patients/assignments/results, own profile/support, eligible individual subscription purchase, permitted clinical actions only.
- Clinic manager: separate account provisioned exclusively via Django Admin; authorized read-only clinic clinical view, own account/support settings; no role selection or self-registration.
- Platform owner/admin: Django Admin only, no unrequested frontend super-admin dashboard.
- Patient: no account, login, OTP or subscription; token-only runner, no clinical reports.

Roles/scopes/capabilities derive from authoritative Django session and object-level permissions, never URL, plan names, client flags, CMS or localStorage. Role-based destinations `/dashboard` and `/clinic`. Apply deny-by-default for ambiguous sensitive permissions and document. Ensure role and account isolation even on direct API/URL access and cache transitions.

## 14. Patient management

Create/list/search/filter/detail/edit patients, protected documents, history and authorized assessment/results access. Required first name, last name, mobile; optional demographics from actual contract. No automatic merging across psychologists, even same number/name. Psychologist sees only their authorized own records. No ordinary delete/archive/ownership transfer; no appointments, sessions, therapy notes, prescriptions or treatment-plan system. Restrict clinical actions by backend capabilities/subscription policy; if unresolved choose restrictive safe default and document. Private documents require explicit authorized retrieval, upload and safe validation.

## 15. Assignments and secure patient runner

Psychologist selects one authorized patient and available assessment, backend checks subscription and permissions, creates assignment bound to exact version/responsible psychologist, generates cryptographically secure unique access link `/assessment/:token`. Initial default 24h, controlled backend configuration; authoritative expiry, revocation and completion. Manually copy/share link by psychologist, no direct email/WhatsApp/Telegram sending. Minimize raw token storage, protect allowed copy workflow, never expose to manager or logs; design token hashing or encrypted storage as appropriate to required retrieval. Previously valid issued links remain usable after subscription expiration until link expires. No patient account or login redirect. Prevent tokens from analytics, error reports, referrers, return URLs and shared caches.

Runner: intro/instructions, one question per screen, text single, multiple, image single; back/next/edit, progress, final confirmation, one final submit, completion. No autosave, draft persistence, resume or auto-advance. In-memory answers lost on refresh/leave; preserve leave warning. Backend validates link before delivering questions/media; explicit safe field allowlist, no scoring keys/internal config. Required images, missing/invalid/unsupported questions block rather than silently skip. Link states valid, expired, completed, invalid, revoked/unavailable, temporary/network errors. No unnecessary identity disclosure.

Final submission validates version, answer membership, requiredness, selection count, unknown/duplicate IDs, authoritative token state. Atomic persistence and completion, one-time enforcement, idempotency including concurrent requests, no duplicate responses or completion. Temporary failure preserves UI answers; uncertain outcome status check before resend, not silent auto-retry. Provide status retrieval compatible with consumed token without exposing answers. Successful submission independent of analysis and notification. Test link expiry, races, retries, subscription-expired existing links, no clinical content leakage. Private media no-store, no-referrer; rate-limit token endpoints.

## 16. Notifications

Prepare replaceable Django notification interface. Upon successful patient completion, responsible psychologist should get SMS, without sensitive answers or interpretations. Actual SMS provider deferred; development-only provider/outbox with deduplication and safe retry. Send only after committed completion; failed notification must not undo valid submission or create duplicates. No external delivery in current scope. Authentication OTP delivery also isolated from real provider. Contact notification boundaries follow same principles.

## 17. Individual subscriptions and access

Initial individual plans one, two, three and six months; same core access to all eligible assessments, unlimited usage, no per-test charges, credits, quotas, free trials, automatic billing or unconfirmed tiers. Initial clinic plan one month; capacity separately controlled. Dynamic plan names/prices/duration/order/visibility/features/discounts via admin, no hardcoded count or actual production price. Preserve purchased plan/price/duration snapshots and transaction history when plan changes. Money safe integer/decimal, explicit Rial/Toman conversion; no floating-point authoritative amounts. Backend calculates all entitlements.

After individual expiration: account/support access remains; no new assignments; valid earlier links remain usable and responses preserved, analysis later possible when authorized; available historical reports/PDFs accessible for three months after expiry. After this period restrict historical results until renewal, never delete just because expired. Renewal restores permitted historical access. Exact three-calendar-month rule vs fixed days remains to be agreed; use documented conservative interpretation for development, test boundaries and do not silently assume 90 days. Other actions (patient creation/editing, documents, comparisons) governed by explicit capabilities, restrictive defaults for unresolved scope. Clinic expiration/history policy not assumed identical; document and restrict until confirmed.

## 18. Individual checkout and payments

Implement provider-independent individual plan selection, server quotes, discount validation, authoritative amount, initiation/verification, status, transactions and subscription activation only on verified payment or authorized admin action. Historical price snapshots and idempotent callbacks; verify provider references/amount/currency/account and prevent duplicate activation. Never trust URL success hints or frontend calculation; do not directly collect bank card data. Future possible Bale Pay subject to confirmation. No live payment credentials or external payment calls. Development-only fake provider explicitly isolated; production fails closed. No unconfirmed refund/invoice policies. Clinic payment, checkout and transaction interfaces prohibited. Public clinic pricing may be informational with safe contact action, never working self-service checkout.

## 19. Clinic rules (confirmed owner-only)

Initial one-month clinic plan: four independent psychologist seats plus separate manager account (five accounts total). Capacity represented by controlled backend configuration, not hardcoded every UI. Only owner in Django Admin creates clinics, assigns manager and psychologists, changes membership, activates/creates/renews/deactivates subscriptions. No public manager registration, invitations, seat purchase, self-service membership changes, clinic payment or renewal by manager or psychologists. Correct conflicting historical UI including psychologist checkout.

Psychologists keep independent patient records. Manager authorized read-only clinic overview, statistics, member directory/details, patients, assignments, results and subscription status. No create/edit/delete patients, create assignments, copy links/tokens, change answers/reports, upload/delete patient documents, impersonate, change member settings or manage membership. Own profile/security/support allowed. Contact fields, answers, protected documents, PDF, comparisons require explicit Django capabilities; deny by default if unresolved. Never grant unrestricted access from clinic role alone. Enforce scope on querysets and every object operation; cross-clinic and cross-psychologist tests. No clinic transaction page. Historical clinic expiration/access rules are unresolved; safe restrictive defaults, document.

## 20. Account settings, branding and support

Manage first/last name, optional licence, profile picture, password set/change, personal psychologist logo for future PDF, not global branding. Mobile identity not freely editable; future change requires verified workflow. Clinic logo owner-managed unless approved otherwise. No custom report designer. Manager need not have professional licence.

Support dynamic categories, own ticket list/detail/create/messages, authorized attachments, admin reply, statuses and documented allowed transitions. No close/reopen control unless implemented with permissions; do not fabricate unconfirmed workflow. Clinic manager does not see psychologists' private tickets. Support not solely dependent on active subscription. No auto-attachment of patient records, answers, reports or credentials; no unnecessary real-time chat. Enforce ownership and file permissions.

## 21. Media and protected files

Public: approved brand/logo/favicon, homepage/about assets, public assessment covers, published article images. Private: patient documents, original assessment JSON/scoring metadata, protected stimuli/question/option images, reports, support attachments and other restricted files. Validate size, actual content type, safe filenames, paths, permitted formats; apply safe image rendering, malware-handling strategy appropriate to deployment, protected download checks, cache policies, no path traversal. No permanently public storage URLs for protected files, no external image optimization of private media, no arbitrary remote media fetch on import. File access is authorized per object/request, not just unguessable links. Preserve historical version media. Never bundle source JSON or private files into frontend.

## 22. API integration

Existing frontend service modules are the presentation reference (auth, accounts, public, dashboard, workspace/patients, runner, results, subscriptions, clinic, support, editorial; inspect actual names and signatures). Consolidated Lovable contract is provisional, not final endpoint transport. Define consistent DRF versioned API where appropriate; document every operation, method/path, request/response, required/optional fields, errors/status, permission, pagination/search/filter/sort, cache and adapter mapping. Consistent IDs/timestamps/enums/nulls/media/capabilities/money. Adapt authoritative responses at centralized service boundaries, not across unrelated components. Runtime validate untrusted responses; no unsafe TS assertions as sole validation. Distinct public, psychologist, clinic, runner and admin serializers; explicit safe allowlists. No frontend-only filtering of private data. Distinguish actual empty result vs failure/loading/forbidden/session-expired. Use real local Django APIs progressively for all in-scope routes, not just backend endpoints or mock-only demos. Keep clinical result endpoints honest when engine absent.

## 23. SSR and SEO

Preserve TanStack Start. Historical audit and source review indicate public SSR shells/static metadata with content fetched after hydration, and private routes client-rendered; verify actual configuration and output. Implement server-side fetching of published Django content and SEO into initial HTML for home, assessment catalog/detail, pricing, about/contact, blog/article, terms/privacy. Verify initial HTTP response without JavaScript, including content, title, description, canonical absolute URL, Open Graph metadata/images, favicon. Set canonical site URL correctly; sitemap published public routes only, robots/noindex for auth/private/patient routes, proper HTTP 404 for unknown/unpublished routes. No claim that client document.title equals SSR. Public caching safe, no personal data/token in shared HTML/cache. noindex is not authorization. Document render mode per route and deployment configuration.

## 24. Known frontend export issues to verify and fix

Preliminary findings are hypotheses until checked against actual workspace: missing original logo binary (Lovable asset descriptor), Lovable-specific Vite dependency, external Vazirmatn loading, Lovable telemetry/error reporting, remaining clinic purchase path, runtime response validation gaps, secondary lists showing empty on errors, muted-text contrast. Preserve logo placement and use neutral placeholder if binary unavailable; owner uploads actual logo. Verify independent build, understand config before replacing dependencies; no migration. Remove/disable unnecessary external telemetry, scrub URL/message/details of sensitive errors, including tokens. Audit unused dependencies/styles and repeated formatters conservatively. Preserve historical tests and actual working design. Check previously unverified real screen readers/browsers where available, responsive widths 320/390/768/1024/desktop, keyboard, dialogs, focus, tables/charts, file picker, long/reordered sections, report/assignment/checkout/runner flows. Report unavailable checks.

## 25. Security and privacy (throughout)

Sensitive mental-health data: secure auth, per-object authorization, scoped querysets, read-only manager, CSRF, cookies, CORS if necessary, secure transport, rate limits, OTP expiry/attempts, password hashing, session invalidation, account enumeration protection, safe redirects, file security, DB constraints, transactional writes, audit trails, data minimization, safe errors. No private records in persistent browser storage, logs, analytics, SSR cache or error reporting. Never log passwords, OTPs, raw patient tokens, responses, clinical reports, private API bodies or payment credentials. No secrets in VITE variables or commits. Separate public cache and protected responses; no-store and appropriate no-referrer on token/clinical routes; prevent browser/external leakage. Treat tokens as credentials. Verify actual permissions with negative tests. Secure dev providers, no production fallback. Document consent, data retention/deletion, assessment licensing, backup/restore, access auditing, privacy/legal/clinical obligations and final security review as unresolved where appropriate. Do not invent compliance certification or legal assurances. Real patient use and deployment remain unauthorized.

## 26. Preview and production isolation

Preserve useful explicitly enabled dev preview; production never includes or falls back to sample accounts/patients/reports/tokens/payments/OTP bypass or synthetic clinical results, private sources or dev admin secrets. Backend fixtures/test providers isolated, test-only payment/OTP credentials never accepted by production. Production fails closed if integrations missing. Verify actual bundle and server runtime, not labels alone; check flags cannot enable preview in production. Use synthetic data for local tests only; distinguish real local APIs from mock preview. No fake production success.
