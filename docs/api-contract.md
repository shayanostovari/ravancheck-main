# Django API contract (local implementation)

This reference reflects the URL configuration and view behavior in this workspace. The frontend integration map is in `api-integration-plan.md`; route implementation lives under `backend/<app>/urls.py` and views. JSON body fields are validated by the named view/service and frontend adapter; no endpoint here defines a clinical result contract.

## Shared transport and error behavior

- Base prefix: `/api/v1/`. JSON requests use `Content-Type: application/json`; multipart is used for private document/logo uploads. State-changing session-authenticated requests require Django CSRF (`X-CSRFToken`) and same-origin session cookies.
- Authenticated API views reject anonymous requests with `401 application/json`, body `{"error":{"kind":"unauthenticated"}}`, and `Cache-Control: private, no-store, no-cache, must-revalidate`; they do not redirect to HTML login. `/auth/session/` and `/auth/context/` are intentionally anonymous-readable. Role/capability denial is JSON `403`; owner-scoped missing objects generally return `404` to avoid disclosure.
- Error bodies use `{"error":{"kind":"...","fieldErrors":{},"retryAfterSeconds":0}}` where applicable. The frontend auth adapter runtime-validates error bodies with Zod; malformed error fields fail closed. Validation and domain-specific `kind` values are defined next to each Django view.
- Private profile, patient, assignment, result, clinic, support, transaction, logo, and runner responses are no-store. Public editorial GETs use public cache directives (normally 60 seconds with stale-while-revalidate 120 seconds); sitemap entries use a longer public cache. Runner bearer-token endpoints also set no-referrer, do not use session credentials, and apply fixed-window throttles to known assignment tokens.
- Public CMS media URLs under `/media/public/` are served from the resolved `MEDIA_ROOT/public` tree only, with an image/PDF extension allowlist; this includes optional Admin-managed assessment catalog covers with required alt text. Traversal/symlink escapes and all private media paths return 404. PDF responses are attachments with `nosniff` and no-referrer. Private assessment-version runner covers remain private and are not returned by the public catalog.
- Lists return the app's documented JSON collection envelope and accept only implemented query parameters. Pagination/filter support is endpoint-specific; do not assume DRF pagination. The current patient/assignment/result/clinic/support views return bounded lists or service-defined envelopes; the workspace catalog currently adapts the published content list client-side.

## Health and public content

| Method | Path | Access / request | Response and errors |
|---|---|---|---|
| GET | `/health/` | Public; no body | `{"status":"ok"}`, no-store. |
| GET | `/media/public/{path}` | Public; path within public media root | Allowlisted raster image or PDF. Traversal, symlink escape, private-root path, missing file and unsupported extension return 404. PDF is forced as attachment; response is public-cacheable with `nosniff` and no-referrer. |
| GET | `/public/content/` | Public; optional supported query filters | Published CMS/settings/catalog payload used by public SSR and workspace; public cache. `site.contact` includes `supportPhone` and ordered `businessHours`. Assessment categories include optional public `image: {url,alt}` and approved `icon` key; assessment covers use `/media/public/assessment-covers/...`. `seo.ogImage` is normalized to `{url,alt}`. Private version/runner cover media is never included. |
| GET | `/public/about/`, `/public/contact/`, `/public/blog/` | Public; no body | Published page payloads only; public cache. Blog config includes `hero`, `sections` visibility, optional safe `cta`, categories and featured published articles. |
| GET | `/public/articles/` | Public; `page` (1-based), `search`, `category`, and `featured=true` query parameters | `{"items":[...],"page":n,"pageCount":n,"total":n}`. Page size comes from the published Blog page's `settings.pageSize`, defaults to 12, and is bounded to 1–100. Search is limited to 100 characters; only published and visible articles are returned. Invalid page is 400; public cache. |
| GET | `/public/articles/{slug}/` | Public; slug path | Published article details and up to six editor-selected related articles; related entries are filtered to published and visible records. Unknown/unpublished slug is 404; public cache. |
| GET | `/public/legal/{kind}/` | Public; kind path | Current published legal document for kind or 404; public cache. Optional Admin-uploaded PDF appears as a same-site `attachment: {label,url}` and is delivered from the public-media allowlist as an attachment. Uploads require `.pdf`, a PDF signature, a nonempty label, and at most 10 MiB; published versions are immutable. |
| GET | `/public/sitemap/` | Public; no body | Published same-site URL entries; public cache. |
| POST | `/public/contact/submit/` | Public; configured form fields as JSON | Validated/persisted contact request; invalid, unavailable configuration, or throttled requests return safe JSON errors. No external notification is sent. |

## Authentication and account

All paths below are under `/auth/`. State-changing requests use POST, session cookies and CSRF. Request and response fields are defined in `backend/accounts/views.py`, `profile_views.py` and the matching `frontend/src/services/*` auth/account adapters.

| Method | Path | Access / request | Response and errors |
|---|---|---|---|
| GET | `context/`, `session/` | Anonymous or authenticated; no body | CSRF/auth context and authoritative session/user/role state. Session endpoint remains JSON for anonymous users. |
| POST | `login/otp/request/`, `login/otp/verify/`, `login/password/` | Public login flow; validated mobile/challenge/credential JSON | Generic anti-enumeration response, challenge/session or safe field/domain error. OTP throttles are shared across purposes. |
| POST | `register/otp/request/`, `register/otp/verify/`, `register/complete/` | Public registration flow; validated mobile/challenge/profile/legal acknowledgment JSON | Challenge/verification and created account/session or safe validation/conflict response. |
| POST | `recovery/otp/request/`, `recovery/otp/verify/`, `recovery/password/reset/` | Public recovery flow; validated challenge and new credential JSON | Generic anti-enumeration challenge flow or safe validation/expiry/attempt error. |
| POST | `logout/` | Authenticated session + CSRF | Session invalidated; JSON success. |
| GET | `dev/otp/{challenge_id}/` | Development-only isolated OTP outbox; unavailable in production | Synthetic test/development OTP delivery record; no live SMS. |
| GET | `profile/`, `security/`, `branding/` | Authenticated owner | Own profile/security/branding JSON; private no-store. |
| PUT/PATCH | `profile/update/` | Authenticated owner + CSRF; supported profile fields JSON | Updated own profile or field/domain errors. |
| GET | `profile/photo/`, `branding/logo/` | Authenticated owner | Own image response or safe not-found; private no-store. |
| POST | `security/password/` | Authenticated owner + CSRF; current/new password JSON | Password change and session/security response; invalid credentials/policy errors. |
| POST | `branding/logo/upload/` | Authenticated owner + CSRF; validated multipart image | Updated personal logo metadata; invalid type/size errors. |
| POST | `branding/logo/remove/` | Authenticated owner + CSRF | Removes own logo; JSON success. |

## Psychologist workspace: patients, assignments, results

All ordinary workspace routes require an authenticated psychologist with the relevant capability. Patient/object querysets are owner-scoped; private responses are no-store. Writes require CSRF.

| Method | Path | Request | Response / permission behavior |
|---|---|---|---|
| GET | `/patients/` | Supported list/search filters | Own patient collection including assignment-history summary. |
| POST | `/patients/create/` | Required name/mobile and supported optional demographics JSON | Created patient or validation/capability error. |
| GET | `/patients/{patient_id}/` | UUID | Own patient detail and history summary; foreign/missing ID returns 404. |
| PUT/PATCH | `/patients/{patient_id}/update/` | Supported patient fields JSON | Updated owner record; foreign/missing ID 404. |
| GET | `/patients/{patient_id}/documents/` | UUID | Own document metadata only. |
| POST | `/patients/{patient_id}/documents/upload/` | Multipart private file and supported metadata | Stored private document metadata or safe file-validation error. |
| GET | `/documents/{document_id}/` | UUID | Owner-authorized private file, no-store; other owner receives 404. |
| GET | `/assignments/` | Supported list filters | Own assignments and safe status metadata; no raw bearer token in list. |
| POST | `/assignments/create/` | Patient ID + assessment/version selection JSON | New exact-version assignment and one-time share URL if subscription/capability/executable-version gates pass. Imported draft versions cannot be assigned. |
| POST | `/assignments/{assignment_id}/revoke/` | UUID | Revokes own assignment; foreign/missing ID 404. |
| GET | `/results/` | Supported list filters | Own structured completion metadata with explicit `unavailable` analysis state; no scores, answers, reports or fabricated result. |

## Patient runner (bearer-token access)

These routes intentionally do not require a user session. Token is a credential: requests omit cookies/referrer; responses are private/no-store/no-referrer; known-token operations are throttled. The runner receives only safe assessment/question/option fields and never scoring fields. Where Admin-managed private media exists, runner-open returns same-origin signed references bound to the exact pending assignment/version/question/option; raw runner tokens are not copied into media URLs.

| Method | Path | Request | Response / errors |
|---|---|---|---|
| GET | `/runner/{token}/` | Token in path | Assignment status and safe runner data for a valid link; invalid/expired/revoked/completed states are explicit and contain no patient disclosure. |
| GET | `/runner/{token}/status/` | Token in path | Current usable/completed state, including safe outcome checking after uncertain submit. |
| GET | `/runner/media/{signed_ref}/` | Short-lived signed media capability returned by runner-open; no ambient session | Private raster image for a version cover, question or image-choice option only while its bound assignment is pending and still points at the signed immutable version/object. Grants expire after 24 hours; media requests use an assignment media bucket (240/min) and return private no-store, no-referrer, nosniff. Invalid, expired, changed, revoked, completed or missing media returns 404. |
| POST | `/runner/{token}/submit/` | Token path + validated version-aware answer JSON | Atomically stores one structured submission and marks assignment complete; rejects unknown/duplicate/out-of-version options, requiredness/selection violations, expiry and replay. No answer/result is returned. |

## Clinic, subscriptions, transactions, support

| Method | Path | Access / request | Response / permission behavior |
|---|---|---|---|
| GET | `/dashboard/overview/` | Authenticated psychologist | Role-appropriate private summary. Assignment totals and a seven-day assignment/completion series are derived from that owner's records; patient rows include actual owner-scoped assignment counts and the ten latest owned assignments carry no reusable token/URL. Completion analysis remains `unavailable`; other roles get JSON 403. |
| GET | `/clinic/overview/`, `/clinic/psychologists/`, `/clinic/psychologists/{numeric id}/`, `/clinic/patients/`, `/clinic/patients/{uuid}/`, `/clinic/assignments/`, `/clinic/results/` | Authenticated active clinic manager membership | Anonymous requests receive JSON 401; authenticated requests without the required role, active clinic or capability receive JSON 403. Scoped read-only operational summaries. Overview charts/timeline and editorial content come from Django records. Contact/demographic/license, documents, tokens, answers, reports, PDF and comparison are not exposed. |
| GET | `/subscriptions/overview/`, `/subscriptions/plans/`, `/subscriptions/quotes/{plan_id}/` | Authenticated individual account | Current entitlement, visible plans, or server-calculated quote; amounts/currency are backend-authoritative. |
| POST | `/subscriptions/payments/session/` | Authenticated + CSRF; quote/reference JSON | Starts configured provider-independent payment session; never accepts client amount/status as authority. |
| GET | `/subscriptions/payments/results/{reference}/` | Authenticated owner | Safe verified payment status; no activation from URL success hints. |
| POST | `/subscriptions/payments/development/{reference}/complete/` | Authenticated + CSRF; available only with DEBUG and explicit development provider | Local simulator completion only; production rejects it. |
| GET | `/transactions/`, `/transactions/{transaction_id}/` | Authenticated owner | Own transaction list/detail; foreign/missing ID 404. |
| GET | `/support/configuration/`, `/support/tickets/`, `/support/tickets/{ticket_id}/` | Authenticated owner | Public support configuration or own tickets/detail; private no-store. |
| POST | `/support/tickets/create/`, `/support/tickets/{ticket_id}/messages/` | Authenticated + CSRF; validated ticket/message JSON and optional supported attachment | Creates own ticket or reply; cross-owner ticket hidden as 404. |
| GET | `/support/attachments/{attachment_id}/` | Authenticated ticket owner or platform superuser | Private attachment; other staff gets 404. |

## Result detail, answers and history (Phase 3)

| Method | Path | Access / behavior |
|---|---|---|
| GET | `/results/{assignment_id}/` | Psychologist owner with `canViewResults`; returns assessment/version, assignment, patient and submission metadata. Analysis is `null` and status is `unavailable`. |
| GET | `/results/{assignment_id}/answers/` | Same owner and result capability plus active subscription; returns actual version-bound saved answers, selected options and bounded pagination/search. |
| GET | `/results/{assignment_id}/answers/media/question/{question_id}/` | Active entitlement and assigned-version ownership; private no-store image response. |
| GET | `/results/{assignment_id}/answers/media/option/{question_id}/{option_id}/` | Same controls; only serves an option image if that option was selected in the submission. |
| GET | `/patients/{patient_id}/results/comparison/` | Owner with `canCompareResults` and `canViewResults`; real completion history only. Versions remain incompatible and contain no score values until approved compatibility evidence exists. |

The result list at `/results/` filters out assignment/submission version mismatches. Clinic users cannot call these psychologist owner-scoped endpoints to obtain another role's data; clinic report/answer/comparison capabilities remain false. All result and answer responses are private no-store. See `docs/phase-3/RESULT_AND_ANSWER_API_CONTRACT.md` for the detailed contract.

## Deliberately unavailable

There is no API contract for psychological analysis, scoring, diagnosis, clinical recommendations or generated reports/PDFs. Do not infer one from stored structured submissions. Answer review serves submitted selections only; comparison history does not assert compatibility. Clinic sensitive result routes remain denied. Assessment publication metadata does not make an assessment executable. Clinic checkout/payment/transactions remain unavailable.

## Evidence and maintenance

Route and method source: `backend/config/urls.py` and each included app's `urls.py`; method, auth, cache and ownership behavior: corresponding views and tests. Frontend adapters and schema mapping: `docs/api-integration-plan.md`. On API changes, update both documents and the relevant adapter/contract tests.
# Note: public navigation rows may include `parentId` (string or null) for one-level header/footer grouping. Existing top-level rows remain unchanged.
