# Phase 6 — Independent clinic manager application

Frontend presentation only. Django owns authentication, the account role, clinic membership,
patient ownership, every aggregate, every capability and every file. Nothing in this phase is
authorization; backend security has not been (and cannot be) verified from the frontend.

## Routes (all under the client-only, noindex `/clinic` shell)

| Route | Screen | Required capability |
| --- | --- | --- |
| `/clinic` | Clinic dashboard overview | role = clinicManager |
| `/clinic/psychologists` | Psychologist directory | `canViewPsychologists` |
| `/clinic/psychologists/$id?tab=` | Read-only psychologist details (overview, patients, assignments, results) | `canViewPsychologists` + per-tab capability |
| `/clinic/patients` | Read-only clinic patient directory | `canViewPatients` |
| `/clinic/patients/$id?tab=` | Read-only patient profile (info, history, documents, compare) | `canViewPatients` |
| `/clinic/patients/$id/compare` | Longitudinal comparison | `canCompareResults` + record-level `canCompareResults` |
| `/clinic/assignments` | Read-only assignment directory | `canViewAssignments` |
| `/clinic/results` | Clinic results directory | `canViewResults` |
| `/clinic/results/$id?tab=` | Shared clinical report viewer | `canViewResults`; envelope decides report/answers/PDF |
| `/clinic/subscription` | Clinic subscription | `canViewSubscription` |
| `/clinic/settings/profile`, `/clinic/settings/security` | Manager's own account | — |
| `/clinic/support`, `/clinic/support/new`, `/clinic/support/$id` | Manager's own tickets | `canAccessSupport` |

List filters, sort, page and tabs live in URL search params (`src/features/clinic/search.ts`).

## Architecture

- `src/types/clinic.ts` — provisional presentation models (`ClinicIdentity`, `ClinicManagerProfile`,
  `ClinicMembership`, `ClinicPsychologistSummary`, `ClinicDashboardStatistics`, `ClinicActivity`,
  `ClinicPatientRecord`, `ClinicAssessmentAssignment`, `ClinicAssessmentResult`, `ClinicSubscription`,
  `ClinicCapabilities`) and the read-only `ClinicApi` interface (no mutation methods).
- `src/services/clinic-api.ts` — `clinicApi()`, `clinicAccountApi()`, `clinicSupportApi()`; production
  returns fail-closed adapters and never imports fixtures or the psychologist provider. All query keys
  start with `["clinic", …]`.
- `src/features/clinic/adapter.ts` — `normalizeClinicOverview`: validation, ordering/visibility,
  malformed-item and unsafe-media handling. It computes no statistic, seat number or capability.
- `src/config/clinic.ts` — `VITE_CLINIC_PREVIEW`, separate from the psychologist flag, dev-mode only.
- `src/mocks/clinic.ts`, `src/mocks/clinic-account.ts` — isolated in-memory fixtures.

### Role-aware presentation

Three contexts are separated: public website, psychologist application (`/dashboard`), clinic
manager application (`/clinic`).

- `src/features/shell/app-shell.tsx` — shared frame (sidebar, header, drawer); each role passes its
  own fixed navigation. The clinic navigation is filtered by backend capabilities; CMS content never
  adds private destinations.
- `src/features/shell/role.ts` — `roleAllowsShell(shell, suppliedRole)`: a shell renders only when the
  Django-supplied role matches. The clinic overview requires `account.role`; the psychologist overview
  accepts an optional `profile.role` (to become required once Django sends it).
- `src/features/shell/scope.tsx` — `AppScope` selects gate, paths and account/support providers for the
  shared settings and support screens (no duplicated pages).
- `src/features/results/host.tsx` — `ResultsHost` selects data provider, cache prefix and links for the
  single report renderer (`ReportScreen`), answers list, PDF action and `ComparisonView`.

The role is never read from the URL, storage, plan names or CMS content. There is no production
role switch; the "نمای مدیر کلینیک / نمای روان‌شناس (نمایشی)" links render only when both
development preview flags are on.

## Components

New: `ClinicLayout`, `AppShell`, `ClinicIdentityCard`, `ClinicOverviewStats`, `ClinicActivityChart`,
`ClinicActivityTimeline`, `PsychologistSummaryCard`, `PsychologistFilter`, `ReadOnlyPatientDirectory`,
`ReadOnlyPatientProfile`, `ClinicAssignmentsTable`, `ClinicResultsTable`, `ClinicSubscriptionCard`,
`ClinicGate`, `ClinicPermissionState`, `ClinicEmptyState`, `ClinicDashboardSkeleton`.

Reused unchanged or made role-aware: report renderer and all report parts, `ComparisonView`,
`PdfDownloadAction`, `AnalysisStatusIndicator`, settings shell/profile/security, support directory,
new ticket and ticket conversation, subscription status/date/restriction components, `Pagination`,
`Crumbs`, `PageHeading`, skeletons, `ContentImage`, `DashboardModal`.

## Read-only presentation

- Clinic screens import no patient form, assignment wizard, link-copy or upload component and use no
  mutation hook (covered by a test). The manager variants are separate components, not the
  psychologist components with hidden buttons.
- `ClinicAssessmentAssignment` has no access link, token or copy capability; Django must not send them.
- No invite, remove, role, seat, transfer, impersonation or password-reset control exists.
- Django must still reject every mutation and out-of-scope read from a manager account.

## Backend capabilities (`ClinicCapabilities`, all explicit booleans)

`canViewPsychologists`, `canViewPatients`, `canViewPatientContact`, `canViewAssignments`,
`canViewResults`, `canViewReports`, `canViewAnswers`, `canDownloadPdf`, `canViewDocuments`,
`canDownloadDocuments`, `canCompareResults`, `canViewSubscription`, `canAccessSupport`,
`canManageClinicLogo`. There is no purchase, renewal or transaction capability for the clinic; such
keys are stripped by the schema if sent.

Record-level values also apply: result rows (`canViewReport`, `canViewPatient`, `canDownloadPdf`,
`restrictionReason`), report envelope (`canViewReport`, `canViewAnswers`, `canDownloadPdf`,
`restriction`), patient record (`canViewDocuments`, `canCompareResults`, `mobile` null unless
authorized), documents (`canView`, `canDownload`).

## Data requirements for Django

- Membership: variable-length member list with status (`active|inactive|pending`), optional status
  label, role label, joined/ended dates; which historical members appear is Django's decision.
  `statuses` on the list response enables the status filter.
- Statistics and charts: all aggregates (counts, time series, category distribution, activity per
  psychologist, list summaries) are supplied by Django; the UI never derives them from loaded rows and
  never ranks psychologists. `statistics.additional[]` accepts extra ordered/hideable metrics.
- Patients: each record keeps its backend id and responsible psychologist; records are never merged.
  Filter options (psychologists, assessments, patients) arrive with each list.
- Reports: same `ReportEnvelope`/`clinician_contract` as Phase 3, plus `psychologist {id,name}`.
  PDFs are generated only by Django. Documents open only through short-lived authorized access.
- Subscription: plan name, status, dates, remaining days, progress, duration label, included and
  assigned seats (the clinic plan has at most 4 psychologist seats; the number is still read from
  Django), manager-account flag, benefits, notices, access message and `assignedPsychologists[]`
  (`id`, `name`, optional `membershipStatus`, optional `membershipLabel`). No duration or individual
  grace rule is assumed.
- **Confirmed business rule:** clinic subscriptions are activated, renewed and changed only by the
  RavanCheck platform owner in Django Admin. `/clinic/subscription` is a read-only information page:
  no purchase, payment, renewal, checkout or transaction UI exists for the clinic, and none may be
  added. When the status is not `active` (expired or missing) the page shows a fixed notice that
  activation and renewal are handled by RavanCheck administration, plus a link to the manager's own
  support page when `canAccessSupport` is granted; no contact details are invented. The psychologist
  subscription and payment screens (Phase 4) are unaffected.

## Data isolation

- Clinic data is requested only through `ClinicApi`, already scoped by Django; no client-side
  filtering stands in for membership.
- Caches are per role scope (`["clinic", …]` vs psychologist keys), in memory only, short retention.
  Logout clears the whole query cache in both shells. Django integration must also clear caches on
  account or authorization-context change (401/403, role or clinic change).
- Nothing clinical is written to browser storage or logs; no analytics on private pages; text is
  rendered as text, media URLs pass `safeMedia`.

## Preview fixtures (development only)

One fictional clinic, one manager, four psychologists (three more for the hypothetical larger plan),
separate patients per psychologist (including two same-name records under different owners),
assignments, completed results reusing the synthetic Phase 3 report structures, documents metadata,
manager account and manager tickets. Scenarios (preview bar → «حالت نمایش»): active subscription with
four psychologists, fewer than four psychologists, more members (layout tolerance only, not a real
plan), no psychologists, no patients, no results, long name without logo, expired subscription,
missing subscription,
restricted reports, PDF unavailable, missing optional statistics, denied, error, loading.

## Remaining Django decisions

- Authentication/session transport and the endpoint that returns role, clinic scope and capabilities.
- Whether the manager may see answers, documents, contact details, PDFs and comparisons by default.
- Whether the clinic logo can be managed by the manager (read-only until defined).
- Rules for inactive/historical members and their patients' visibility.
- Whether the manager needs additional account fields; licence field mode (`licenseField`).
- Pagination, sorting and filter parameter names; error format mapped to `WorkspaceApiError` kinds.
