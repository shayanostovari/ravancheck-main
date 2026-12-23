# Frontend API integration status

All UI calls remain behind existing TypeScript service interfaces. Django is authoritative for identity, ownership, amounts, statuses and entitlements. JSON response boundaries use Zod or domain adapters; session writes use centralized `djangoRequest` and CSRF.

| Service/domain | Current Django mapping | Remaining gap |
|---|---|---|
| Authentication/account | `/api/v1/auth/*` including `/profile/*`, `/security/*`, and `/branding/*` | No live SMS; full browser journey unverified. Anonymous protected reads return JSON 401 (not an HTML login redirect). OTP resend/hourly reservation is DB-serialized globally by canonical mobile through an HMAC window shared across login/registration/recovery; PostgreSQL 18.4 concurrency tests pass |
| Public editorial/content | `/api/v1/public/content/*`, legal/editorial/contact APIs | Blog page size is Admin-configured (1–100, default 12); article details return only selected published/visible related entries; published legal versions may include a same-site PDF validated for extension/signature/size. Raw SSR HTML not observed over HTTP |
| Workspace catalog | `/api/v1/public/content/` | Filter/page currently adapted client-side from published list |
| Dashboard overview | `/api/v1/dashboard/overview/` via `dashboard-api.ts` | Patient, completion, pending, seven-day activity and latest-assignment fields now derive from owner-scoped Django queries; existing links are not reconstructed or returned because raw tokens are hash-only |
| Patients/documents | `/api/v1/patients/*` | No browser E2E; existing approved UI preserved |
| Assignments | `/api/v1/assignments/*` | Cannot issue clinical link for draft/non-executable imported forms |
| Patient runner | `/api/v1/runner/<token>/*` | Known links use shared-database fixed-window limits; image URLs are same-origin, 24-hour signed grants bound to the pending assignment and exact version/question/option, and the existing runner adapter accepts only safe same-origin/HTTPS media URLs; invalid-token floods require edge throttling; synthetic workflow only |
| Subscription/plans/transactions | `/api/v1/subscriptions/*`, `/api/v1/transactions/*` | Discounts deliberately unavailable; no live provider |
| Support | `/api/v1/support/*` | Manual admin/browser workflow unverified |
| Clinic read-only | `/api/v1/clinic/{overview,psychologists,patients,assignments,results}/` | Manager sees scoped names, operational counts, patient records with contact/demographics redacted, and assignment/result metadata without tokens or analysis |
| Clinic sensitive data | `clinicApi` returns denied/unavailable | Patient contact, demographics, files, answers, reports, PDF and comparison remain disabled by explicit capabilities |
| Results list/detail | `/api/v1/results/`, `/api/v1/results/{assignment_id}/` | Owner-scoped submitted assignments show actual assessment/version/submission metadata; analysis remains unavailable |
| Answers | `/api/v1/results/{assignment_id}/answers/` and protected media paths | Actual immutable-version answers; active subscription required; media remains private and selected-option scoped |
| Comparison | `/api/v1/patients/{patient_id}/results/comparison/` | Owner-scoped history; no version is treated as compatible and no score values are invented |
| PDF / clinical analysis | `resultsApi` keeps PDF unavailable; analysis is `null` | No engine integration, scoring or clinical content is added |

Comparison preview labeling follows the same explicit development-only preview configuration as the synthetic comparison adapter. The demo badge is absent when that adapter is disabled; the real-result path never labels returned data as a sample.

Runner requests omit session credentials and referrers; private endpoints are no-store. Public pages use server loaders and canonical metadata code. Clinic and result adapters never substitute fixtures in production. Preview APIs load only in explicit dev preview mode.

Payment initiation is JSON POST with session cookie and CSRF. The development simulator has a separate CSRF-protected POST and is disabled unless both Django `DEBUG` and `PAYMENT_PROVIDER=development`. Production settings reject test/development payment providers. The browser never supplies amount/status as authority.

CMS images and legal PDFs use same-origin `/media/public/` URLs. Public content may include an Admin-managed assessment catalog cover and alt text; the workspace adapter validates and maps only safe same-origin/HTTPS media URLs. The Django route resolves under `MEDIA_ROOT/public`, allows raster image types plus PDF, rejects path/symlink escapes and cannot serve private assessment media, patient files or support attachments. Assessment-version runner cover/question/option media stays private and is delivered only by the signed runner-media route after assignment/version/state checks. Current assessment JSON sources have no image schema; the importer rejects unsupported image fields and never copies source media.

The route-by-route local request/response, methods, permission boundaries, error behavior, cache rules, and deliberate exclusions are recorded in [api-contract.md](api-contract.md). Protected authenticated API reads return a JSON 401 envelope for anonymous callers; `/auth/session/` and `/auth/context/` intentionally stay anonymous-readable.

## Frontend adapter map

| Adapter module | Django operations |
|---|---|
| `frontend/src/services/auth-api.ts` | `/auth/context/`, session, login/register/recovery OTP and password flows, logout |
| `frontend/src/services/account-api.ts` | `/auth/profile/*`, `/auth/security/*`, `/auth/branding/*` |
| `frontend/src/services/public-api.ts` | Published `/public/content/` for public routes and SSR |
| `frontend/src/services/editorial-api.ts` | About/contact/blog/articles/legal and contact submission |
| `frontend/src/services/dashboard-api.ts` | `/dashboard/overview/` |
| `frontend/src/services/workspace-api.ts` | Published assessment catalog, patients/documents, assignments |
| `frontend/src/services/runner-api.ts` | Token-only runner open/status/submit; omits session credentials and referrer |
| `frontend/src/services/results-api.ts` | Owner-scoped result list/detail, answers and history connect to Django; analysis and PDF remain unavailable |
| `frontend/src/services/subscription-api.ts` | Plans, server quotes, payment session/status, transaction list/detail |
| `frontend/src/services/clinic-api.ts` | Read-only scoped clinic operations plus clinic account/support adapter composition |
| `frontend/src/services/support-api.ts` | Support configuration, tickets, messages and attachments |

Responses are parsed at adapter boundaries using Zod schemas or explicit domain mapping. Auth error envelopes are specifically validated with `safeParse`; an invalid response shape does not become a field error or retry delay.

## B10 route-to-endpoint reconciliation

The following inventory covers the current file routes in `frontend/src/routes`. Routes share the listed adapter and endpoint family; dynamic IDs/slugs/tokens are path parameters. Route rendering still requires the Django session/role guard where stated. An unavailable row means the UI must show its disabled/unavailable state and must not manufacture data.

| Frontend route(s) | Adapter / actual Django endpoint(s) | Access and state contract |
|---|---|---|
| `/`, `/pricing`, `/assessments`, `/assessments/$id`, `/robots.txt`, `/sitemap.xml` | `public-api.ts`: `GET /api/v1/public/content/`; sitemap route reads `GET /api/v1/public/sitemap/` | Public published CMS/catalog only; empty/unpublished content stays empty/not-found; robots and sitemap remain noindex-aware. |
| `/about`, `/contact`, `/blog`, `/blog/$slug`, `/privacy`, `/terms` | `editorial-api.ts`: `GET /public/about/`, `/public/contact/`, `/public/blog/`, `/public/articles/`, `/public/articles/{slug}/`, `/public/legal/{kind}/`; contact submission `POST /public/contact/submit/` | Public published content. Unpublished page/article is 404; contact writes use CSRF and server validation. |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | `auth-api.ts`: `/auth/context/`, `/auth/session/`, password/OTP login and registration, recovery OTP/verify/reset endpoints | Django owns authentication. SMS provider is not live; test provider is local-only. Session is Django cookie based; state changes use CSRF. |
| `/dashboard/settings`, `/dashboard/settings/profile`, `/clinic/settings`, `/clinic/settings/profile` | `account-api.ts`: `GET/PATCH /auth/profile/` and `/auth/profile/update/` | Authenticated account owner; profile fields validated by Django. Settings index shells route to the supported account sections. |
| `/dashboard/settings/security`, `/clinic/settings/security` | `account-api.ts`: `GET /auth/security/`, `POST /auth/security/password/` | Authenticated account owner; CSRF required; no credential fixture fallback. |
| `/dashboard/settings/branding` | `account-api.ts`: `GET /auth/branding/`, `POST /auth/branding/logo/upload/`, `/auth/branding/logo/remove/` | Psychologist owner only; private upload validation and CSRF. Clinic branding remains unavailable. |
| `/dashboard`, `/dashboard/assessments`, `/dashboard/assessments/$id` | `dashboard-api.ts` `GET /dashboard/overview/`; catalog from `GET /public/content/`; detail/assignment data via `workspace-api.ts` | Psychologist role and owner scope. Dashboard summaries derive from real records; no assignments means an honest empty state. |
| `/dashboard/patients`, `/dashboard/patients/$id`, `/dashboard/patients/$id/compare` | `workspace-api.ts`: `GET/POST /patients/`, `GET/PATCH /patients/{id}/`; documents list/upload endpoints. `results-api.ts`: `GET /patients/{id}/results/comparison/` | Owner-only patient records, CSRF for writes. Comparison is metadata-only and unavailable as clinical scoring; private files stay protected. |
| `/dashboard/assignments`, `/dashboard/assignments/new` | `workspace-api.ts`: `GET/POST /assignments/` and `/assignments/create/`; published catalog via `/public/content/` | Psychologist owner, subscription/assessment executable gates enforced by Django; imported drafts cannot be assigned. |
| `/assessment/$token` | `runner-api.ts`: token-scoped `GET /runner/{token}/`, status/questions and `POST /runner/{token}/submit/` | Bearer token only; no session fallback. Submission accepts only supported immutable version data; no generated scoring/report. |
| `/dashboard/results`, `/dashboard/results/$id` | `results-api.ts`: `GET /results/`, `/results/{assignment_id}/`; answers via `/results/{id}/answers/` | Psychologist owner. Only real completed submission metadata/answers are exposed when authorized; report/PDF/analysis remains unavailable. |
| `/dashboard/subscription`, `/dashboard/subscription/plans`, `/dashboard/payment/result`, `/dashboard/transactions` | `subscription-api.ts`: `/subscriptions/overview/`, `/plans/`, `/quotes/{plan}/`, `/discounts/apply/`, payment session/result, development completion, and `/transactions/` | Django owns prices, quotes, status and entitlements. Real payment provider is disabled; development completion is debug-only. |
| `/dashboard/support`, `/dashboard/support/new`, `/dashboard/support/$id`; same paths under `/clinic/support` | `support-api.ts`: `GET /support/configuration/`, `/support/tickets/`, `/support/tickets/{id}/`; `POST /support/tickets/create/`, `/support/tickets/{id}/messages/` | Authenticated owner-scoped tickets; writes use CSRF; no fixture fallback outside explicit dev preview. |
| `/clinic`, `/clinic/psychologists`, `/clinic/psychologists/$id`, `/clinic/patients`, `/clinic/patients/$id`, `/clinic/assignments`, `/clinic/results` | `clinic-api.ts`: `GET /clinic/overview/`, `/clinic/psychologists/`, `/clinic/psychologists/{id}/`, `/clinic/patients/`, `/clinic/patients/{id}/`, `/clinic/assignments/`, `/clinic/results/` | Active clinic manager only; summaries scoped to active members. Contact, documents, answers, reports, PDF and comparison remain denied/unavailable. Anonymous requests return JSON 401; authenticated role/capability denial returns 403. |
| `/clinic/patients/$id/compare`, `/clinic/results/$id` | No detail/comparison endpoint is exposed to clinic managers; the closest read endpoint is the redacted `GET /clinic/results/` list. | Explicitly unavailable/denied. No details, answer payload, report, PDF or comparison is synthesized in the frontend. |
| `/clinic/subscription` | `subscription-api.ts` read-only clinic subscription overview | Clinic manager sees Django-supplied state only; no clinic checkout/renewal controls. |
| `/clinic/settings`, clinic account/support routes | `account-api.ts` profile/security and `support-api.ts` ticket endpoints, composed by `clinic-api.ts` | Account owner scope plus clinic manager permissions; unsupported clinic branding is unavailable. |

`/__root` and the public layout route files are shells, not data APIs. Direct URLs are guarded by the same route loaders/session checks as in-app navigation; refresh re-reads the Django session rather than trusting local storage. Production provider selection is verified in frontend tests to use Django adapters, with preview modules dynamically loaded only under explicit development preview configuration.

### B10 verified defect and behavior

All read-only clinic endpoints now apply the shared API authentication decorator before role/capability evaluation. In the corrected local candidate, anonymous requests get `401 {"error":{"kind":"unauthenticated"}}`; an authenticated psychologist or a manager without an active clinic gets `403`. The owner reported that the older live VPS version returns 403 to anonymous clinic requests. Deployment checks must identify the deployed version and accept its documented anonymous denial status; they must never treat either status as authorization. Clinic manager data remains read-only and redacted. Regression coverage exercises all seven local clinic routes anonymously and retains authenticated cross-role denial tests.
