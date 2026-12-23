# Dashboard functionality matrix

**Date:** 2026-12-18. This is a source and API inventory of every file route under `/dashboard` and `/clinic`. Status means source/API/test-client behavior, not browser acceptance.

## Psychologist dashboard route/action inventory

| Route | UI actions and states | Authoritative service / API | Status and limitations |
|---|---|---|---|
| `/dashboard` and `/dashboard/` | Overview statistics, seven-day chart, recent assignments/patients, announcements, empty/error/loading states, quick links | Django dashboard overview + subscription overview | Counts/charts derive from owner records and Django timezone; recent completed versioned submissions link to result detail only when `canViewResults` is true. Clinical analysis remains unavailable. |
| `/dashboard/assessments/` | Category/search/sort filters, pagination, featured/catalog labels | Workspace assessment list and public categories | Django catalog; frontend honors availability and entitlement. |
| `/dashboard/assessments/$id` | Assessment facts, current version, question count, availability, create-assignment action | Workspace assessment detail | Assignment action is capability-gated; backend independently checks published/executable version and entitlement. |
| `/dashboard/assignments/` | Status/search/assessment/date filters, sorting, pagination, counts, result/patient links, revoke pending links | `GET /assignments/`, `POST /assignments/{id}/revoke/` | Owner-scoped; result action appears only for an entitled version-matched submission. Existing tokens are not returned by list. A link can be copied immediately after creation only; hash-only storage makes later recovery unavailable. |
| `/dashboard/assignments/new` | Choose eligible assessment, choose or register patient, review, create, show/copy one-time URL, loading/error/success states | Assessment/patient lists, patient create, `POST /assignments/create/` | Backend enforces eligibility, owner, subscription and executable version. Issued valid patient links remain usable after the owner's subscription expires. |
| `/dashboard/patients/` | Search/filter, pagination, register, open profile | Patient list/create | Owner-scoped Django API; identical names remain separate records; no delete/archive control. |
| `/dashboard/patients/$id` | View/edit own record, history, upload/list/download documents, comparison tab | Patient detail/update/document endpoints; assignment list; result comparison | Django ownership and per-capability checks. No appointment or therapy-session actions. |
| `/dashboard/patients/$id/compare` | Select assessment and dates, clear selection, open results | `GET /patients/{id}/results/comparison/` | Owner + `canCompareResults` + `canViewResults`; all existing data remains non-comparable until compatibility and analyzed values are authoritative. |
| `/dashboard/results/` | Search/filter by assessment, patient, status and date; sort and paginate; open result | `GET /results/` | Returns completed submissions only when submission version matches assignment version; no answer or score leakage in list. |
| `/dashboard/results/$id` | Generic result view, metadata, summary/science tabs, answer search/pagination, patient link, honest denied/unavailable states | Result detail and answer APIs | Actual assignment/submission metadata; answers require active entitlement. Analysis is null/unavailable and score/interpretation/PDF are not fabricated. |
| `/dashboard/subscription` | View current plan, status, remaining days, history, renewal options | Subscription overview | Django entitlement/status is authoritative; pending checkout does not override valid active entitlement. |
| `/dashboard/subscription/plans` | View plans, quote, discount validation, continue to development checkout | Plans, quote, payment-session APIs | Amounts and capabilities come from Django. Development payment only; no live provider. |
| `/dashboard/payment/result` | Read transaction status, show development simulator actions only when backend allows | Payment result/development completion APIs | URL query is not proof of payment; provider-independent verified state wins. Live payment is not connected. |
| `/dashboard/transactions/` | Search/filter/sort/page, open transaction detail | Transaction list/detail APIs | Owner-scoped snapshots and private no-store responses. |
| `/dashboard/settings/` | Navigate between account settings | Shared settings shell | Supported children are listed below. |
| `/dashboard/settings/profile` | Edit name, optional licence, profile photo; preserve verified mobile; validation/unsaved/error states | Account profile GET/update | Django validation; mobile identity has no direct edit action. |
| `/dashboard/settings/security` | Set/change password and show requirements | Account security/password endpoint | CSRF-protected; no password or OTP value is persisted in browser state beyond component handling. |
| `/dashboard/settings/branding` | Upload/remove personal report logo | Branding endpoints | Psychologist-only; stored for future approved reports, not used to fabricate a current report. |
| `/dashboard/support/` | Ticket list, status/category/date filters, pagination, open ticket | Support configuration/ticket list | Django categories and owner-scoped tickets. |
| `/dashboard/support/new` | Create ticket with subject/message/category and allowed attachments | Ticket create API | Upload validation and explicit error/success states. |
| `/dashboard/support/$id` | View chronological thread, reply, attach allowed files | Ticket detail/reply/attachment APIs | Owner-scoped; foreign tickets/files return 404. |

## Clinic manager route/action inventory

| Route | UI actions and states | Authoritative service / API | Status and limitations |
|---|---|---|---|
| `/clinic` and `/clinic/` | Clinic overview, real counts/charts/activity, announcements, read-only shell | Clinic overview API | Requires active manager membership; Django provides scoped data and role. |
| `/clinic/psychologists/` | Search/filter/page psychologist directory | Clinic psychologist list | Only the manager's own active clinic. No membership mutations. |
| `/clinic/psychologists/$id` | View authorized member summary, patients, assignment/result summaries | Clinic psychologist detail and scoped list APIs | No patient tokens, documents, contact data or clinical answers. |
| `/clinic/patients/` | Search/filter/page clinic patient summaries | Clinic patient list | Only member-owned patient records in the authorized clinic; contact/demographics are redacted. |
| `/clinic/patients/$id` | View patient summary, assignment/result summaries and capability-gated documents/history | Clinic patient detail, assignment/result list | No record edits, document access, answer access or patient registration. |
| `/clinic/patients/$id/compare` | Direct route checks clinic-wide and per-record comparison capabilities | Clinic patient detail | Denied by current Django capabilities; direct URL cannot grant access. |
| `/clinic/assignments/` | Search/filter/page operational assignment summaries | Clinic assignment list | No create/revoke/copy-token controls. |
| `/clinic/results/` | Search/filter/page completion summaries | Clinic result list | `canViewResults` grants metadata only; per-row `canViewReport` is false. |
| `/clinic/results/$id` | Shared generic report screen behind route capability guard | Clinic result host + report capability | Denied because `canViewReports` is false; direct URL is guarded. Answers/PDF are also false. |
| `/clinic/subscription` | Read clinic plan, status, seat/member counts | Clinic subscription overview | Read-only. No checkout, renewal, transaction, or manager billing action. |
| `/clinic/settings/` | Navigate profile/security | Shared settings shell | Own manager account only; not a clinic or member administration surface. |
| `/clinic/settings/profile` | Edit manager's own name/photo and inspect verified mobile | Django account profile GET/update | Connected to the same owner-scoped Django account API; licence field is hidden for managers. |
| `/clinic/settings/security` | Set/change the manager's own password | Django account security/password endpoint | Connected, CSRF-protected, scoped to the logged-in manager. |
| `/clinic/support/` | Manager's own ticket list and filters | Django support APIs | Separate clinic cache/provider scope; does not expose psychologists' private tickets. |
| `/clinic/support/new` | Create manager's own support ticket | Django support API | Owner-scoped, validated attachments. |
| `/clinic/support/$id` | Read/reply to own ticket | Django support APIs | Other users' tickets/files remain inaccessible. |

## Cross-cutting action and state review

- No frontend fixture is used in production; area-specific preview imports remain behind development-only flags.
- List/search/pagination/filter state uses validated URL search state where implemented; API pages are bounded and error states do not fall back to mocks.
- Assignment-link copying is available only in the creation response while the raw token is in memory. Persisted records contain only a hash; the token is intentionally not recoverable or returned on later list requests.
- Result navigation presents stored response metadata, not an engine-generated clinical report. Missing analysis stays unavailable; null numeric values do not become zero. PDF controls remain unavailable.
- Clinic actions are read-only for clinical records; own account profile/security and own support ticket operations are the only manager writes in this route inventory.
- The dashboard's result quick link and completed assignment rows now use `canViewResults` and a version-matched stored submission. Clinical `canViewReports` remains false.

## Verification

Backend API tests cover ownership, version binding, capability windows, clinic isolation, support/profile behavior and runner completion. Frontend Vitest, TypeScript and build evidence are in `PHASE_3_TEST_RESULTS.md`. The local start/stop script pair was exercised separately. No complete authenticated browser route sweep was executed; manual steps are in `MANUAL_ACCEPTANCE_CHECKLIST_FA.md`.
