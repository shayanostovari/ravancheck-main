# RavanCheck — Django integration master contract

Primary reference for implementing the Django / Django REST Framework backend against the
existing frontend. It consolidates every phase contract. Where this file and an older phase
document disagree, the **code** is the source of truth, then this file.

- Scope: what the frontend sends, what it expects back, and what it does with the answer.
- Not in scope: Django models, URL design, serializers, storage, SMS, payment gateway, scoring.
- Nothing here has been verified against a backend. No backend exists yet.

## 1. How to read this contract

### 1.1 Status words

| Word | Meaning |
| --- | --- |
| **Implemented in frontend** | The interface, its types and its screens exist and are tested with fixtures. |
| **Provisional** | Field names and shapes are the frontend's proposal. Django may change them; then only the named adapter changes. |
| **Confirmed** | A business rule stated by the project owner (not a wire format). |
| **Undecided** | A Django decision the frontend does not assume. Listed in section 6. |

Every wire schema in this document is **provisional**. No endpoint URL, HTTP method, status code,
authentication transport or error envelope is defined by the frontend, and none must be inferred
from operation names.

### 1.2 What "operation" means

Each area exposes a TypeScript interface (for example `AuthApi`). The owner writes one transport
implementation per interface that calls Django and returns the shapes in Part B. Today each
interface has exactly two implementations:

1. `unconnected…Api` — used by production builds; every call rejects with kind `unavailable`.
2. `preview…Api` in `src/mocks/` — synthetic, development only, removed from production bundles.

Two reads already use `fetch` with configured paths and need only environment variables:
public content (`VITE_API_BASE_URL` + `VITE_PUBLIC_CONTENT_PATH`) and the dashboard overview
(`VITE_API_BASE_URL` + `VITE_DASHBOARD_OVERVIEW_PATH`). Both send `Accept: application/json`,
no credentials option and no CSRF header — see section 6.

### 1.3 Error convention

Each area has an error class with a closed `kind` union (listed per area in Part B). The
transport must map Django errors to these kinds. Rules the screens rely on:

- `unavailable` / `network` / `server`: shown as outage; never as "signed out", never as "empty".
- `denied` (and session states `unauthorized`, `restricted`): permission screens.
- `validation`: `fieldErrors: Record<fieldName, message>` is shown as plain text next to fields.
  Field names are the request field names in Part B.
- `notFound`: not-found state of that record.
- Unreadable or unexpected responses are treated as `server` errors, never completed with guesses.
- Authentication messages shown to users are fixed per kind; server text is not rendered there.

### 1.4 Permissions

Every response that gates UI carries `capabilities` (or `can…` fields). The frontend only hides
or disables controls from them. **Django must authorize every request independently**; a hidden
button is not a permission check.

## 2. Operation index

Columns: operation (exact name in code) · purpose · who may call (Django must enforce) ·
frontend adapter / normaliser · Part B section. All schemas provisional.

### A. Authentication — `AuthApi`, `src/services/auth-api.ts`, `src/features/auth/adapter.ts` (B §1)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `getContext` | Editable sign-in page content + which methods are enabled | public |
| `requestLoginOtp` | Ask Django to send a sign-in code | public, rate limited |
| `verifyLoginOtp` | Check the code, create the session | public, attempt limited |
| `passwordLogin` | Mobile + password sign-in | public, rate limited |
| `requestRegistrationOtp` | Ask for a registration code | public, rate limited |
| `verifyRegistrationOtp` | Check the code; answer `verified` (with form options) or `existingAccount` | public |
| `completeRegistration` | Create an individual psychologist account | holder of `registrationContext` |
| `requestRecoveryOtp` | Ask for a password-recovery code (uniform answer) | public, rate limited |
| `verifyRecoveryOtp` | Check the code; return `recoveryContext` + password requirements | public |
| `resetPassword` | Set a new password | holder of `recoveryContext` |
| `getSession` | Who is signed in: state, role, capabilities | any (answers `unauthenticated`) |
| `logout` | End the session server-side | signed in |

Confirmed rules: mobile number is the username; no email; licence number and photo optional; no
password at registration; no public clinic-manager or administrator registration; role comes only
from `getSession`. Mobile is sent as `09xxxxxxxxx` (Latin digits) after usability normalisation.

### B. User and account — `AccountApi`, `src/services/account-api.ts` (B §2)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `getProfile` | Name, mobile (read-only), licence number, photo, guidance, capabilities | account owner |
| `updateProfile` | Change name, licence, photo (file or removal) | owner with `canEditProfile` |
| `getSecurity` | Whether a password is configured + requirements + capabilities | account owner |
| `setPassword` | First password (`currentPassword: null`) or change | owner |
| `getBranding` | Personal report logo + upload rules | psychologist only |
| `uploadLogo` / `removeLogo` | Manage that logo | psychologist with capability |

The clinic manager uses the same interface through a separate provider
(`clinicAccountApi`); branding is not offered to managers.

### C. Assessments — public content + `WorkspaceApi` (B §3)

| Operation | Purpose | Caller |
| --- | --- | --- |
| public content `assessments`, `categories` | Public catalogue and detail pages | public |
| `listCategories` | Categories for the signed-in library | psychologist |
| `listAssessments(query)` | Paged, searchable library | psychologist |
| `getAssessment(id)` | Library detail | psychologist |

Questions, options and question images are **not** part of the catalogue: they are delivered only
to the patient runner (section E, `open`). Counts of assessments, categories, questions and
options are never fixed in the frontend.

### D. Patients — `WorkspaceApi` (B §4, §12)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `listPatients(query)` | Own patients, paged, searchable | psychologist |
| `getPatient(id)` | One own patient | owner psychologist |
| `getPatientFields` | Django-defined optional demographic fields | psychologist |
| `createPatient` / `updatePatient` | Register / edit (required: first name, last name, mobile) | psychologist with capability |
| `listDocuments` / `uploadDocument` | Patient documents + upload policy | owner psychologist with capability |
| patient history | Delivered through `listAssignments` filtered by patient | owner psychologist |

There is no delete or archive operation for patients, by design.

### E. Assignments and patient runner — `WorkspaceApi`, `RunnerApi` (B §5, §6)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `createAssignment({assessmentId, patientId})` | Create an assignment; Django generates the unique link and its expiry | psychologist with active subscription |
| `listAssignments(query)` | Sent assessments, status, link, expiry | psychologist |
| `open(token)` | Open a link: returns a state (valid / invalid / expired / completed / revoked / unavailable / temporarily unavailable) and, when valid, the whole assessment | anyone holding the token, no account |
| `submit(token, submission)` | Submit all answers once | token holder |
| submission status | No separate operation: the "check status" action calls `open(token)` again and expects `completed` if the earlier submission was stored | token holder |

Confirmed rules, all enforced by Django only: link validity (default 24 hours, value supplied by
Django as `expiresAt`), single successful use, links stay valid if the psychologist's subscription
expires later, no resume after refresh. The frontend never decides validity or completion.

### F. Results and reports — `ResultsApi`, `src/features/results/adapter.ts` (B §7)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `listResults(query)` | Completed assessments | psychologist (own), manager via Clinic API |
| `getReport(id)` | Report envelope incl. `clinician_contract` analysis | owner psychologist / permitted manager |
| `listAnswers(id, query)` | Patient answers, paged | with `canViewAnswers` |
| `getComparison(patientId)` | Longitudinal comparison data | with capability |
| `downloadPdf(id)` | Django-generated PDF as a file | with `canDownloadPdf` |

The renderer shows supplied numbers only: no totals, thresholds, severity or diagnosis are
computed; `null` is "not available", never zero.

### G. Subscription and payment — `SubscriptionApi` (B §8)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `listPlans` | Plan catalogue (names, durations, prices, features, availability) | psychologist |
| `getOverview` | Current subscription, status, dates, capabilities, history | psychologist |
| `getCheckoutQuote(planId)` | Server-priced quote | psychologist with purchase/renew capability |
| `applyDiscount(planId, code)` | Validate a code; returns a new quote or a refusal reason | same |
| `requestPaymentSession(quoteId)` | Start payment; returns where to send the user | same |
| `getPaymentResult(reference)` | Verified outcome for Django's opaque reference | owner of the payment |
| `listTransactions` / `getTransaction` | Payment history | psychologist |

Payment verification itself has no frontend operation: Django verifies with the provider and the
frontend only reads `getPaymentResult`. The result page takes `?reference=` from the return
address purely as a lookup key. No amount is calculated in the browser. Clinic subscriptions have
**no** purchase, renewal or transaction operations: Django Admin only.

### H. Support — `SupportApi` (B §9)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `getConfiguration` | Categories, priorities, attachment rules, counts, help content | signed in |
| `listTickets(query)` / `getTicket(id)` | Own tickets and conversation | ticket owner |
| `createTicket` | New ticket with optional attachments | with `canCreateTicket` |
| `reply(id, request)` | Add a message | with `canReply` |

Ticket status is read-only in the frontend: `canClose` / `canReopen` exist as capability fields but
no close or reopen operation is defined (see section 5).

### I. Clinic — `ClinicApi` (read-only), `src/features/clinic/adapter.ts` (B §10)

| Operation | Purpose | Caller |
| --- | --- | --- |
| `getOverview` | Clinic identity, manager, subscription, statistics, capabilities, content | clinic manager |
| `listPsychologists` / `getPsychologist` | Member directory and detail | manager |
| `listPatients` / `getPatient` / `listDocuments` | Clinic-wide patients (contact details only with capability) | manager |
| `listAssignments` | Clinic assignments, without links or tokens | manager |
| `listResults` / `getReport` / `listAnswers` / `getComparison` / `downloadPdf` | Results, each behind its own capability | manager |

The interface has no mutation. Subscription information is part of `getOverview`.

### J. Editorial — public content + `EditorialApi`, `src/features/editorial/adapter.ts` (B §11)

| Operation | Purpose | Caller |
| --- | --- | --- |
| public content (single response) | Site settings, menus, announcements, homepage sections, page intros, public plans, FAQs, assessments, categories | public |
| `getAboutPage` / `getContactPage` | Page sections, contact details, contact form definition | public |
| `submitContact` | Contact form submission (Django validates, stores, notifies) | public, rate limited |
| `getBlog` / `listArticles(query)` / `getArticle(slug)` | Blog configuration, list, article | public |
| `getLegalDocument("terms" \| "privacy")` | Legal document with version and dates | public |

Every editorial model carries an optional `seo` object.

### K. Media (B §12)

Media is always a reference inside another response (`MediaAsset { url, alt, width?, height? }`),
never a separate frontend operation, except uploads (`updateProfile`, `uploadLogo`,
`uploadDocument`, ticket attachments, registration photo) and the PDF download. Accepted URL
forms: `https://…` or same-site paths starting with `/`. Protected clinical documents and PDFs
must be served only to authorized sessions; the frontend adds no token to media URLs.

## 3. Cross-cutting request and response rules

- Identifiers, contexts and references are opaque strings.
- Dates and timestamps are strings; the frontend formats them for Persian display. The exact
  format (ISO 8601 with offset is assumed by the formatters) is **undecided** — see section 6.
- Collections that are editable carry `order` (number) and `visible` (boolean); the frontend
  drops hidden items and sorts by `order`.
- Money values are rendered as supplied with their supplied unit; nothing is converted.
- Uploads are passed to the transport as browser `File` objects; the encoding is undecided.
- Private responses must not be cached by intermediaries.

## 4. Preview and production

Production builds cannot reach fixtures: every fixture import is behind a literal
`import.meta.env.DEV` check, so the bundler removes `src/mocks/*` from the output (verified by
searching the built files for fixture strings, and by a unit test on the source). Until a
transport is written, production shows "service not connected" states everywhere and no
sign-in, payment, patient link or report can succeed.

## 5. Known conflicts and gaps between existing contracts

These are documented, not resolved; Django should pick one side and the named adapter follows.

- Three assessment shapes (public, library, runner) and two question-kind vocabularies
  (`single_choice…` in the runner, `single…` in answer history).
- Three subscription shapes (dashboard overview, subscription area, clinic) with different status
  sets and date field names (`startsAt` vs `activatedAt`).
- Role is required in the session, optional in the dashboard profile, required in the clinic
  overview. The session should be the single source.
- Licence field may be `required` in account settings types but never in registration.
- Two pagination shapes: `Paged<T>` (`pageSize`) and `ArticleList` (`pageCount`).
- Upload progress callbacks use different units (`fraction` vs `percent`).
- Support has `canClose` / `canReopen` but no operation to close or reopen a ticket.
- Registration and password reset wire answers need `outcome: "created"` / `"reset"`.
- `pages.login` in public content is no longer read; sign-in copy comes from `getContext`.
- Most typed responses (account, workspace, results, subscription) are trusted as typed; only
  auth, clinic overview, runner, editorial, public content, dashboard overview and support
  configuration are validated at runtime. The transport should validate or the adapters be extended.

The full table with file references is at the end of Part B.

## 6. Undecided Django decisions (frontend assumes nothing)

1. Endpoint paths, HTTP methods, status codes and the error envelope.
2. Session transport (cookie vs token), cookie flags, CSRF mechanism, CORS and allowed origins.
   The two existing `fetch` calls send no credentials option; a cross-origin cookie session will
   need `credentials: "include"` and a CSRF header added in the transport.
3. How an expired session is signalled on ordinary calls (the transport should then invalidate the
   `["auth","session"]` query).
4. Date/time format and time zone; Jalali conversion is done in the browser for display only.
5. Upload encoding (multipart or pre-signed), size and type limits, virus scanning.
6. Whether registration and password reset also sign the user in.
7. Payment provider, return address format and the name of the reference parameter.
8. Media host (same origin vs CDN) and how protected documents and PDFs are authorized.
9. Whether public content stays one response or is split per page; whether it is server-rendered.
10. Rate-limit and lockout responses (`retryAfterSeconds` is display only).
11. Idempotency key or equivalent for `submit(token, …)`.

---

# Part B — Interface reference (taken from the code)

Field-level inventory of every interface, generated from `src/types`, `src/services` and the
adapters. Line numbers were correct when written and may drift by a few lines.

### Reading conventions

- Signatures below preserve operation/type names from code.
- In compact DTO listings, `a,b:string` means **each named field is required and has type `string`**.
- `?` means optional; `|null` means explicitly nullable.
- For Zod schemas:
  - `nullish` means optional **and** nullable.
  - `=value` denotes a parser default: the input may omit that field.
  - These input allowances are distinguished from normalized presentation DTOs.
- `File`, `Blob`, `AbortSignal`, and callbacks are browser-side interface values—not a specified multipart format or HTTP contract.
- Shared pagination:
  ```ts
  Paged<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
  }
  ```
  Source: `src/types/workspace.ts:94-99`.

---

## B §1. Authentication

### Operations and normalization

Every `AuthApi` operation returns **`Promise<unknown>`**, not the presentation result type. The service wrapper applies these normalizers.

Sources: `src/types/auth.ts:171-185`; `src/services/auth-api.ts:63-85`.

| Exact `AuthApi` signature | Normalized service result | `src/features/auth/adapter.ts` normalizer |
|---|---|---|
| `getContext(): Promise<unknown>` | `AuthenticationContext` | `normalizeAuthContext`, lines 88-109 |
| `requestLoginOtp(request: MobileVerificationRequest): Promise<unknown>` | `MobileVerificationResponse` | `normalizeChallenge`, lines 118-126 |
| `verifyLoginOtp(request: OtpVerificationRequest): Promise<unknown>` | `OtpVerificationResult` | `normalizeAuthResult`, lines 147-151 |
| `passwordLogin(request: PasswordLoginRequest): Promise<unknown>` | `OtpVerificationResult` | `normalizeAuthResult` |
| `requestRegistrationOtp(request: MobileVerificationRequest): Promise<unknown>` | `MobileVerificationResponse` | `normalizeChallenge` |
| `verifyRegistrationOtp(request: OtpVerificationRequest): Promise<unknown>` | `RegistrationVerificationResult` | `normalizeRegistrationVerification`, lines 181-208 |
| `completeRegistration(request: RegistrationRequest): Promise<unknown>` | `RegistrationResult` | `normalizeRegistrationResult`, lines 209-212 |
| `requestRecoveryOtp(request: PasswordRecoveryRequest): Promise<unknown>` | `MobileVerificationResponse` | `normalizeChallenge` |
| `verifyRecoveryOtp(request: OtpVerificationRequest): Promise<unknown>` | `RecoveryVerificationResult` | `normalizeRecoveryVerification`, lines 213-229 |
| `resetPassword(request: PasswordResetRequest): Promise<unknown>` | `PasswordResetResult` | `normalizePasswordReset`, lines 230-233 |
| `getSession(): Promise<unknown>` | `AccountSession` | `normalizeSession`, lines 140-145 |
| `logout(): Promise<unknown>` | `LogoutResult` | `normalizeLogout`, lines 234-236 |

Service wrapper renames `getContext` to `context` and `getSession` to `session`; other operation names remain as above. Source: `src/services/auth-api.ts:63-85`.

### Requests

Source: `src/types/auth.ts:30-99`.

```ts
MobileVerificationRequest { mobile: string }
OtpVerificationRequest { challengeId: string; code: string }
PasswordLoginRequest { mobile: string; password: string }

RegistrationRequest {
  registrationContext: string;
  firstName: string;
  lastName: string;
  licenseNumber: string | null;
  photo: File | null;
  acceptedDocuments: { kind: LegalKind; version: string | null }[];
}

PasswordRecoveryRequest = MobileVerificationRequest

PasswordResetRequest {
  recoveryContext: string;
  newPassword: string;
  confirmPassword: string;
}
```

The `mobile` comment specifies usability-normalized local form **`09xxxxxxxxx`**, with Django expected to validate again. `src/types/auth.ts:30-33`.

### Responses

Sources: `src/types/auth.ts:12-28,35-49,55-75,84-105,107-136`.

```ts
AuthenticatedAccount {
  displayName: string;
  role: AccountRole;
  capabilities: {
    canAccessDashboard: boolean;
    canAccessClinic: boolean;
  };
}
AccountRole = "psychologist" | "clinicManager"

AuthenticationState =
  "authenticated" | "unauthenticated" | "expired" |
  "unauthorized" | "restricted"

AccountSession {
  state: AuthenticationState;
  account: AuthenticatedAccount | null;
}

MobileVerificationResponse {
  challengeId: string;
  codeLength: number;
  resendAfterSeconds: number | null;
  destinationHint: string | null;
}

OtpVerificationResult { session: AccountSession }

RegistrationLegalDocument {
  kind: LegalKind;
  label: string;
  version: string | null;
}
RegistrationFormConfiguration {
  licenseField: "hidden" | "optional";
  photo: MediaUploadConfiguration | null;
  legal: {
    required: boolean;
    label: string | null;
    documents: RegistrationLegalDocument[];
  };
}

RegistrationVerificationResult =
  | {
      outcome: "verified";
      registrationContext: string;
      mobile: string;
      form: RegistrationFormConfiguration;
    }
  | { outcome: "existingAccount" }

RegistrationResult { session: AccountSession | null }
RecoveryVerificationResult {
  recoveryContext: string;
  requirements: PasswordRequirements;
}
PasswordResetResult { session: AccountSession | null }
LogoutResult { outcome: "loggedOut" }

AuthenticationCapabilities {
  otpLogin: boolean;
  passwordLogin: boolean;
  registration: boolean;
  passwordRecovery: boolean;
}
AuthNotice {
  id: string;
  tone: "info" | "warning";
  title: string | null;
  text: string;
}
AuthPageContent {
  title: string | null;
  description: string | null;
  helpText: string | null;
  notices: AuthNotice[];
}
AuthPageKey = "login" | "register" | "forgotPassword" | "resetPassword"

AuthenticationContent {
  pages: Record<AuthPageKey, AuthPageContent>;
  image: MediaAsset | null;
  sections: { id: string; title: string | null; text: string }[];
  supportLinks: (ContentLink & { id: string })[];
  contactNote: string | null;
}
AuthenticationContext {
  content: AuthenticationContent;
  capabilities: AuthenticationCapabilities;
}
LoginMethod = "otp" | "password"
```

`AccountRole` definition: `src/features/shell/role.ts:3`.

### Wire/parser requirements and rules

Source: `src/features/auth/adapter.ts`.

- Context:
  - `content` defaults to empty content; `pages` is a raw `Record<string,unknown>`.
  - Each authentication capability defaults to **`true`**, including when the whole capabilities object is absent.
  - Raw notices/sections/support links support `order=0`, `visible=true`.
  - Malformed individual editorial items are dropped; hidden items dropped; stable ordered output; unsafe links/media removed.
  - Missing/unreadable individual pages become empty pages.
  - Lines 20-109.
- Challenge:
  - `challengeId` nonempty.
  - `codeLength` integer **3–10**.
  - `resendAfterSeconds` optional/nullable nonnegative number.
  - `destinationHint` optional/nullable string.
  - Lines 111-126.
- Session:
  - Unknown role/state fails parsing.
  - `displayName=""`; account capabilities default **false**.
  - Raw `account` optional/nullable.
  - `"authenticated"` without an account throws.
  - Any nonauthenticated state normalizes account to `null`.
  - Login verification/password login requires a confirmed `"authenticated"` session.
  - Lines 128-153.
- Registration form:
  - `licenseField="optional"`.
  - `photo` optional/nullable; upload restrictions default `[]`; maximum size positive if supplied.
  - `legal` defaults to `{required:false,documents:[]}`.
  - Malformed legal-document entries are dropped independently.
  - Lines 155-208.
- **Registration success raw response must contain `outcome:"created"`**, although `RegistrationResult` does not expose it. Raw `session` optional; omitted/null becomes `null`. Lines 209-212.
- Recovery requires nonempty `recoveryContext`; requirements default to empty items; optional/nullable positive `minLength`. Lines 213-229.
- **Reset success raw response must contain `outcome:"reset"`**, although `PasswordResetResult` does not expose it. Lines 230-233.
- Logout requires exactly the recognized literal `"loggedOut"`. Lines 234-236.

### Errors / production / UI gates

```ts
AuthErrorKind =
  "unavailable" | "network" | "server" | "validation" |
  "invalidCredentials" | "invalidCode" | "expiredCode" |
  "tooManyAttempts" | "resendRestricted" | "restricted" |
  "accountUnavailable" | "existingAccount" | "registrationClosed" |
  "expiredContext" | "invalidContext"

AuthApiError {
  kind: AuthErrorKind;
  fieldErrors: Record<string,string>;
  retryAfterSeconds: number | null;
}
```

Constructor: `(kind, fieldErrors = {}, retryAfterSeconds = null)`. `src/types/auth.ts:138-168`.

- Production: all operations reject `AuthApiError("unavailable")`; no fetch, endpoint, token format, or session transport implemented. `src/services/auth-api.ts:24-44`.
- Wrapper preserves `AuthApiError`; other load failures become `"network"`; normalization failures become `"server"`. `src/services/auth-api.ts:48-60`.
- Preview: `VITE_AUTH_PREVIEW`, master `VITE_PREVIEW_MODE`, development-only.
- UI gates: `otpLogin/passwordLogin`, `registration`, `passwordRecovery`. Actual uses: `src/features/auth/login.tsx:58,115,172-173`; `register.tsx:289`; `recovery.tsx:68`.
- Role-shell check tolerates absent/null role for psychologist only, not clinic manager. `src/features/shell/role.ts:10-12`.

---

## B §2. Account

### Operations

Exact interface: `src/types/account.ts:66-76`.

```ts
type UploadProgress = (fraction: number) => void;

interface AccountApi {
  getProfile(): Promise<AccountProfile>;
  updateProfile(
    request: ProfileUpdateRequest,
    onProgress?: UploadProgress
  ): Promise<AccountProfile>;
  getSecurity(): Promise<AccountSecurityState>;
  setPassword(request: PasswordChangeRequest): Promise<AccountSecurityState>;
  getBranding(): Promise<PersonalBranding>;
  uploadLogo(file: File, onProgress?: UploadProgress): Promise<PersonalBranding>;
  removeLogo(): Promise<PersonalBranding>;
}
```

### Requests / responses

Source: `src/types/account.ts:5-55`.

```ts
ProfileUpdateRequest {
  firstName: string;
  lastName: string;
  licenseNumber: string | null;
  photo: File | null;
  removePhoto: boolean;
}
PasswordChangeRequest {
  currentPassword: string | null;
  newPassword: string;
  confirmPassword: string;
}

AccountProfile {
  firstName: string;
  lastName: string;
  mobile: string;
  licenseNumber: string | null;
  photo: MediaAsset | null;
  licenseField?: "hidden" | "optional" | "required";
  capabilities: {
    canEditProfile: boolean;
    canChangePhoto: boolean;
    canRemovePhoto: boolean;
  };
  guidance: string | null;
}
PasswordRequirements {
  items: { id: string; text: string }[];
  minLength: number | null;
}
AccountSecurityState {
  passwordConfigured: boolean;
  requirements: PasswordRequirements;
  verificationNotice: string | null;
  capabilities: {
    canSetPassword: boolean;
    canChangePassword: boolean;
  };
}
MediaUploadConfiguration {
  accept: string | null;
  restrictions: string[];
  maxSizeBytes: number | null;
}
PersonalBranding {
  logo: MediaAsset | null;
  upload: MediaUploadConfiguration;
  capabilities: { canUpload: boolean; canRemove: boolean };
  guidance: string | null;
}
```

`mobile` is documented read-only; photo removal uses `photo:null` with `removePhoto:true`. `src/types/account.ts:8-9,22-24`.

### Errors / validation / production / gates

- `AccountErrorKind = "unavailable" | "denied" | "validation" | "notFound"`.
- `AccountApiError(kind, message, fieldErrors:Record<string,string> = {})`; exposes `kind`, `fieldErrors`. `src/types/account.ts:56-64`.
- **No account response normalizer/validator is called by the service/query layer.** Queries directly return provider results. `src/services/account-api.ts:29-37`.
- Production: all seven operations reject `AccountApiError("unavailable",...)`. Preview uses dashboard preview configuration. `src/services/account-api.ts:5-25`.
- Gates:
  - `canEditProfile`, `canChangePhoto`, `canRemovePhoto`: `src/features/settings/profile.tsx:55,143,152`.
  - `passwordConfigured` selects `canChangePassword` vs `canSetPassword`: `security.tsx:44`.
  - `canUpload`, `canRemove`: `branding.tsx:46,105,121`.
- Clinic manager has the **same AccountApi**, but its own provider/cache scope; see Clinic.

---

## B §3. Assessments catalog — public + dashboard

### Operations

Sources: `src/types/workspace.ts:138-142`; `src/types/dashboard.ts:81-84`; `src/services/public-api.ts:5-8,27`.

```ts
WorkspaceApi.listCategories(): Promise<Category[]>
WorkspaceApi.listAssessments(query: AssessmentQuery): Promise<Paged<AssessmentSummary>>
WorkspaceApi.getAssessment(id: string): Promise<AssessmentDetail>

getPublicContent(signal?: AbortSignal): Promise<PublicContent>
requestPublicContent(config: ApiConfig, signal?: AbortSignal): Promise<PublicContent>

DashboardApi.getOverview(signal?: AbortSignal): Promise<DashboardOverview>
requestDashboardOverview(
  config: DashboardConfig,
  signal?: AbortSignal,
  transport: typeof fetch = fetch
): Promise<DashboardOverview>
```

### Authenticated catalog DTOs

Source: `src/types/workspace.ts:4-24,85-87,100-105`.

```ts
Category { id: string; name: string }

AssessmentQuery {
  search: string;
  category: string;
  sort: "title" | "questions" | "duration";
  page: number;
}
AssessmentSummary {
  id,title,code,categoryId,categoryName,description: string;
  englishTitle: string | null;
  questionCount,durationMinutes: number | null;
  targetPopulation,imageUrl: string | null;
  availability: "available" | "unavailable";
}
AssessmentDetail extends AssessmentSummary {
  application,instructions: string | null;
  references,limitations: string[];
}
```

`imageUrl` uses `z.string().url().nullable()`; remaining strings have no date/format validation here.

### Public catalog DTOs

Source: `src/types/public.ts:21-44,95-97`.

```ts
Assessment {
  id,code,title,categoryId,description,details: string;
  questionCount,durationMinutes: number | null;
  image?: MediaAsset | null;
  targetPopulation?: string | null;
  featured: boolean; // parser default false
  available: boolean; // parser default true
  order: number; // parser default 0
  visible: boolean; // parser default true
}
AssessmentCategory {
  id,name: string;
  description?: string | null;
  image?: MediaAsset | null;
  order: number; // default 0
  visible: boolean; // default true
}
```

### Dashboard overview response

Source: `src/types/dashboard.ts:4-69`.

```ts
DashboardOverview {
  content?: {
    welcomeText?: string | null;
    helpText?: string | null;
    announcements: unknown[]; // default []
  } | null;

  profile: {
    name: string;
    initials: string;
    accountLabel: string;
    role?: "psychologist" | "clinicManager";
  };

  capabilities: {
    canAssign: boolean;
    canViewPatients: boolean;
    canViewReports: boolean;
    canRegisterPatient: boolean;
    canEditPatient: boolean;
    canUploadDocuments: boolean;
  };

  statistics: {
    patients: number | null;
    completed: number | null;
    pending: number | null;
  };

  subscription: {
    name: string;
    status: "active" | "expired";
    remainingDays: number | null;
    startsAt: string;
    expiresAt: string;
    progressPercent: number; // 0..100
    accessMessage: string | null;
  };

  activity: { label: string; assigned: number; completed: number }[];

  assignments: {
    id,patientId,patientName,patientInitials,assessmentName,assessmentCode: string;
    assignedAt: string;
    completedAt: string | null;
    status: "pending" | "completed" | "expired";
    analysisStatus: "ready" | "processing" | "unavailable";
    capabilities: {
      canCopy: boolean;
      canViewPatient: boolean;
      canViewReport: boolean;
    };
    url: string | null; // URL schema
  }[];

  patients: {
    id,name,initials,code,registeredAt: string;
    assessmentCount: number;
  }[];
}
DashboardAssignment = DashboardOverview["assignments"][number]
```

### Validation / production / errors / gates

- Workspace:
  - Uses `WorkspaceApiError`; error vocabulary below under Patients.
  - Schemas exist, but service queries do **not** call them. `src/services/workspace-api.ts:39-58`.
  - Production is unconnected; dashboard preview controls mocks. `src/services/workspace-api.ts:11-36`.
- Public:
  - `normalizePublicContent` parses `publicContentSchema`, drops hidden/malformed assessment entries, drops unavailable assessments and assessments whose category is not among visible categories; sanitizes images.
  - Categories are parsed as a complete typed array: malformed category input can reject the whole envelope, unlike per-item assessment parsing.
  - `src/features/content/adapter.ts:203-212,268-272`; `src/types/public.ts:90-92`.
  - Real fetch if configured with **`VITE_API_BASE_URL` + `VITE_PUBLIC_CONTENT_PATH`**.
  - Base protocol restricted to HTTP/HTTPS; resolved path must remain same-origin with base.
  - Default GET, `Accept: application/json`, optional abort signal; **no explicit `credentials` or Authorization header**.
  - Missing configuration, non-OK response, or unreadable normalized body throws ordinary `Error`; no `kind` or `fieldErrors`.
  - `src/services/public-api.ts:5-32`.
- Dashboard:
  - Real fetch with **`VITE_API_BASE_URL` + `VITE_DASHBOARD_OVERVIEW_PATH`**.
  - Same protocol/origin checks; default GET, JSON Accept, optional signal; no explicit credentials/auth header.
  - Separate ordinary-`Error` branches for 401, 403, non-OK, invalid schema.
  - Response validated using `dashboardOverviewSchema.safeParse`; development fixture uses `.parse`.
  - `src/services/dashboard-api.ts:9-40`.
- UI assignment gate: dashboard `canAssign` **and** authenticated assessment `availability==="available"`. `src/features/workspace/assessments.tsx:35,264`.
- Public payload details, pricing, and editorial fields: Editorial/Public content below.

---

## B §4. Patients

### Operations

Source: `src/types/workspace.ts:142-146`.

```ts
listPatients(query: PatientQuery): Promise<Paged<Patient>>
getPatient(id: string): Promise<Patient>
getPatientFields(): Promise<PatientField[]>
createPatient(input: PatientInput): Promise<Patient>
updatePatient(id: string, input: PatientInput): Promise<Patient>
```

### Requests / responses

Source: `src/types/workspace.ts:25-43,106-110,121-126`.

```ts
PatientQuery {
  search: string;
  sort: "recent" | "name" | "activity";
  page: number;
}
PatientInput {
  firstName: string;
  lastName: string;
  mobile: string;
  demographics: Record<string,string>;
}
Patient {
  id,firstName,lastName,initials,mobile,code,registeredAt: string;
  assessmentCount,completedCount: number | null;
  lastActivityAt: string | null;
  demographics: Record<string,string>;
}
PatientField {
  key: string;
  label: string;
  type: "text" | "date" | "select";
  options: string[];
}
```

### Errors / validation / production / gates

Shared Workspace/Results/Clinic service error:

```ts
ApiErrorKind = "unavailable" | "denied" | "notFound" | "duplicate" | "validation"

WorkspaceApiError {
  kind: ApiErrorKind;
  fieldErrors: Record<string,string>;
}
constructor(kind, message, fieldErrors = {})
```

Source: `src/types/workspace.ts:127-136`.

- Workspace production operations reject `"unavailable"`; no fetch. `src/services/workspace-api.ts:11-36`.
- `patientSchema` and `patientFieldSchema` exist, but list/detail/field query functions return provider results directly; **not runtime-validated there**. `src/services/workspace-api.ts:59-76`.
- Gates supplied by dashboard: `canRegisterPatient`, `canEditPatient`, `canAssign`, `canUploadDocuments`.
  Actual patient uses: `src/features/workspace/patients.tsx:53,67-68,96,325,340,446`.
- Clinic patient DTO/operations differ; see Clinic.

---

## B §5. Assignments

### Operations / query

Source: `src/types/workspace.ts:111-120,147-150`.

```ts
listAssignments(
  query: AssignmentQuery
): Promise<Paged<Assignment> & { summary: AssignmentSummary }>

createAssignment(
  input: { assessmentId: string; patientId: string }
): Promise<Assignment>

AssignmentQuery {
  search: string;
  status: "all" | Assignment["status"];
  assessment: string;
  from: string;
  to: string;
  sort: "recent" | "oldest" | "expires";
  page: number;
  patientId?: string;
}
```

### Responses

Source: `src/types/workspace.ts:44-63,78-83`.

```ts
Assignment {
  id,patientId,patientName,patientInitials: string;
  assessmentId,assessmentName,assessmentCode: string;
  assignedAt,expiresAt: string;
  completedAt: string | null;
  status: "pending" | "completed" | "expired";
  analysisStatus: "ready" | "processing" | "unavailable";
  capabilities: {
    canCopy: boolean;
    canViewPatient: boolean;
    canViewReport: boolean;
  };
  url: string | null; // z.string().url()
}
AssignmentSummary {
  total,pending,completed,expired: number | null;
}
```

### Behavior / gates

- Shared Workspace error and production behavior above.
- Service does not invoke `assignmentSchema`; list query returns provider data directly. `src/services/workspace-api.ts:78-85`.
- Assignment creation gated by dashboard `canAssign`; patient-registration option by `canRegisterPatient`. `src/features/workspace/assignments.tsx:445,550`.
- Per-assignment actions: `canViewPatient`, `canViewReport`. `src/features/workspace/assignments.tsx:49,60`.
- Copy requires **both** `canCopy` and non-null `url`. `src/features/workspace/ui.tsx:334`.
- Clinic assignments intentionally expose **no access URL, token, or copy capability**. `src/types/clinic.ts:223-241`.

---

## B §6. Runner

### Operations

Sources: `src/types/runner.ts:168-172`; `src/services/runner-api.ts:26-29,41-45`.

```ts
interface RunnerApi {
  open(token: string): Promise<unknown>;
  submit(token: string, submission: RunnerSubmission): Promise<unknown>;
}

openAssessment(
  token: string,
  api?: RunnerApi
): Promise<AssessmentRunnerContext>

submitAssessment(
  token: string,
  submission: RunnerSubmission,
  api?: RunnerApi
): Promise<SubmissionResult>
```

### Request

Source: `src/types/runner.ts:131-141`.

```ts
RunnerAnswers = Readonly<Record<string, readonly string[]>>

RunnerAnswer {
  questionId: string;
  optionIds: string[];
}
RunnerSubmission {
  versionId: string;
  answers: RunnerAnswer[];
}
```

No scores, scoring keys, or client-calculated result fields.

### Raw response schemas

Source: `src/types/runner.ts:8-68`.

```ts
runnerEnvelope {
  state: string;
  assessment?: unknown;
  content?: runnerContent | null;
}
runnerContent {
  completionTitle?,completionBody?,help?,contactNote?: string | null;
}
runnerAssessment {
  versionId: string;
  titleFa: string;
  titleEn?,description?,instructions?: string | null;
  estimatedMinutes?: number | null; // positive
  questionCount?: number | null; // positive integer
  cover?: MediaAsset | null;
  notices: string[]; // default []
  psychologist?: { name: string; logo?: MediaAsset | null } | null;
  clinic?: { name: string; logo?: MediaAsset | null } | null;
  questions: unknown[];
}
runnerQuestion {
  id: string;
  type: string;
  text?,instructions?: string | null;
  image?: MediaAsset | null;
  options: {
    id: string;
    label?: string | null;
    image?: MediaAsset | null;
    order: number;
  }[];
  required: boolean;
  order: number;
  selectionMin?: number | null; // nonnegative integer
  selectionMax?: number | null; // positive integer
  presentation?: {
    optionColumns?: number | null; // positive integer
  } | null;
}
submissionEnvelope {
  outcome: string;
  message?: string | null;
  content?: runnerContent | null;
}
```

Raw text helper trims and requires nonempty strings when present. IDs are nonempty; `titleFa`, brand names are trimmed/nonempty.

### Normalized responses / unions

Source: `src/types/runner.ts:70-154`.

```ts
QuestionType = "single_choice" | "multiple_choice" | "image_choice"

AssessmentMediaAsset extends MediaAsset {}

AssessmentQuestionOption {
  id: string;
  label: string | null;
  image: AssessmentMediaAsset | null;
}
QuestionPresentation { optionColumns: number | null }
AssessmentQuestion {
  id: string;
  type: QuestionType;
  text,instructions: string | null;
  image: AssessmentMediaAsset | null;
  options: AssessmentQuestionOption[];
  required: boolean;
  selectionMin,selectionMax: number | null;
  presentation: QuestionPresentation;
}
RunnerBrand { name: string; logo: AssessmentMediaAsset | null }
AssessmentIntroduction {
  titleFa: string;
  titleEn,description,instructions: string | null;
  estimatedMinutes: number | null;
  cover: AssessmentMediaAsset | null;
  notices: string[];
  psychologist,clinic: RunnerBrand | null;
}
AssignedAssessmentVersion {
  versionId: string;
  introduction: AssessmentIntroduction;
  questions: AssessmentQuestion[];
}
RunnerContent {
  completionTitle,completionBody,help,contactNote: string | null;
}
BlockedAccessState =
  "invalid" | "expired" | "completed" | "revoked" |
  "unavailable" | "temporarily_unavailable" | "unsupported"
AssessmentAccessState = "valid" | BlockedAccessState
AssessmentRunnerContext =
  | {
      state: "valid";
      assessment: AssignedAssessmentVersion;
      content: RunnerContent;
    }
  | { state: BlockedAccessState; content: RunnerContent }

SubmissionOutcome =
  "accepted" | "validation_error" | "temporary_failure" |
  "invalid" | "expired" | "completed"
SubmissionResult {
  outcome: SubmissionOutcome;
  message: string | null;
  content: RunnerContent | null;
}
```

### Validation / errors / production

Normalizers: `src/features/runner/adapter.ts:148-176`.

- `normalizeRunnerAccess`:
  - Invalid envelope → blocked `"unavailable"`.
  - Unknown access state → `"unavailable"`.
  - `"unsupported"` is adapter-generated, not among accepted backend blocked-state literals.
  - Any malformed/unsupported question blocks the **entire** assessment as `"unsupported"`; questions are never silently dropped.
- `question` / `assessment`, lines 74-140:
  - Supported question types only.
  - Question must have text or safe image.
  - At least one option; unique option IDs.
  - `image_choice` requires safe option images; other types require labels.
  - Non-image-choice option images are discarded.
  - Selection limits only retained for multiple choice.
  - Maximum cannot exceed option count; minimum cannot exceed maximum/option count.
  - Questions nonempty; unique question IDs.
  - Declared `questionCount`, if present, must equal delivered count.
  - Stable backend ordering for questions/options.
  - Unsafe stimulus images invalidate question; unsafe cover/branding images become null.
- `normalizeSubmissionResult`:
  - Unknown outcome or malformed response → `null`, which caller converts to unknown-outcome error.

```ts
RunnerErrorKind = "unavailable" | "network" | "unknown"
RunnerApiError(kind: RunnerErrorKind)
```

No `fieldErrors`. `src/types/runner.ts:156-166`.

- Production unconnected `open` and `submit` reject `"unavailable"`. `src/services/runner-api.ts:11-20`.
- `openAssessment` converts non-Runner errors to `"unavailable"`.
- `submitAssessment` converts non-Runner send failures or unreadable responses to `"unknown"`; preserves existing `RunnerApiError`.
- No automatic resend/confirmed-success assumption. `src/services/runner-api.ts:22-55`.
- Preview flags: `VITE_RUNNER_PREVIEW`, `VITE_PREVIEW_MODE`; development only.
- No capability object: runnable/blocked state is the presentation gate.

---

## B §7. Results / Reports

### Operations

Source: `src/types/results.ts:99-107`.

```ts
listResults(query: ResultQuery): Promise<ResultList>
getReport(id: string): Promise<ReportEnvelope>
listAnswers(
  id: string,
  query: { search: string; page: number }
): Promise<AnswerPage>
getComparison(patientId: string): Promise<ComparisonData>
downloadPdf(id: string): Promise<{ blob: Blob; filename: string }>
```

### Requests / list response

Source: `src/types/results.ts:4-42`.

```ts
ResultStatus = "ready" | "processing" | "unavailable" | "failed"

ResultQuery {
  search,assessment,patient: string;
  status: "all" | ResultStatus;
  from,to: string;
  sort: "recent" | "oldest" | "patient";
  page: number;
}
ResultRow {
  id,patientId,patientName,patientInitials,patientCode: string;
  assessmentId,assessmentName,assessmentCode,completedAt: string;
  analysisStatus: ResultStatus;
  resultTypeLabel: string | null;
  capabilities: {
    canViewReport: boolean;
    canViewPatient: boolean;
    canDownloadPdf: boolean;
  };
  restrictionReason: string | null;
}
ResultSummary {
  completed,ready,processing,failed: number | null;
}
ResultList extends Paged<ResultRow> {
  summary: ResultSummary;
  filters: {
    assessments: { id: string; name: string }[];
    patients: { id: string; name: string }[];
  };
}
```

### Report / answers / comparison responses

Source: `src/types/results.ts:43-98`.

```ts
RawAnalysis = Record<string,unknown>

ReportEnvelope {
  id: string;
  assessmentId: string;
  patient: { id: string; name: string; code: string };
  psychologist?: { id: string; name: string } | null;
  completedAt: string;
  generatedAt: string | null;
  capabilities: {
    canViewReport: boolean;
    canDownloadPdf: boolean;
    canViewAnswers: boolean;
    canViewPatient: boolean;
  };
  restriction: {
    kind: "subscription" | "permission";
    message: string;
  } | null;
  analysis: RawAnalysis | null;
}

AnswerRow {
  number: number;
  question: string;
  kind: "single" | "multiple" | "image";
  answers: string[];
  imageUrl: string | null;
}
AnswerPage extends Paged<AnswerRow> {
  questionCount: number | null;
  answeredCount: number | null;
}

ComparisonResult {
  resultId,completedAt: string;
  formVersion: string | null;
  compatible: boolean;
  incompatibilityReason: string | null;
  values: Record<string, number | null>;
}
ComparisonInstrument {
  assessmentId,name,code: string;
  scoreKindLabel: string | null;
  comparable: boolean;
  unavailableReason: string | null;
  notes,limitations: string[];
  scales: { code: string; name: string }[];
  results: ComparisonResult[];
}
ComparisonData {
  patient: { id: string; name: string; code: string; initials: string };
  canCompare: boolean;
  restriction: string | null;
  instruments: ComparisonInstrument[];
}
```

### Analysis normalizer: raw fields actually read

**`RawAnalysis` is open-ended**, not a strict schema. The following are consumed by `normalizeReport`; they are not all required transport fields.

Source: `src/features/results/adapter.ts:175-359`.

```text
analysis
├─ clinician_contract: object
├─ result
│  ├─ clinician_contract: object
│  └─ responses
│     ├─ total: finite number
│     └─ breakdown[]: { label: string; value: finite number }
├─ scoring_status
├─ classification: string | { label }
├─ primary_score: score object
├─ interpretation_status
├─ analysis_status
├─ interpretation:
│    string |
│    { source; text; sections[]: { title; body } }
├─ deterministic_interpretation
├─ interpretation_message
├─ interpretation_error_code
├─ test_code
└─ canonical_test_code

clinician_contract
├─ contract_version
├─ scoring_status
├─ classification
├─ primary_score
├─ instrument:
│    name, english_name, code, form_version,
│    translation_version, scoring_key_version, norm_version
├─ presentation:
│    result_type,
│    groups[]: { id; title; chart },
│    notices[]
├─ scales[]: score object + group
├─ validity: { status; label; scales[]: score object }
├─ profile: { type_code; label; description }
├─ norms_applied
├─ cutoffs_applied
├─ scientific:
│    standardized_scoring_applied, diagnostic_use, review_required,
│    scoring_method_label, tier_label, review_status_label, score_type,
│    limitations[], references[]: { citation; doi }
├─ scientific_status
├─ limitations[]
├─ risk_flags[]
└─ ai_policy: { interpretation_source }

score object:
  code, name, label, value, score_kind, score_kind_label,
  range_label, classification_label, interpretation
```

Helpers accept nonblank strings, finite numbers, booleans, arrays, and plain nonarray objects; malformed values fall back to null/empty collections. `src/features/results/adapter.ts:13-23,122-135`.

### Normalized report presentation types

Source: `src/features/results/adapter.ts:25-87`.

```ts
InterpretationState =
  "ready" | "processing" | "unavailable" | "failed" | "restricted"

Score {
  code: string | null;
  name: string;
  value: number | null;
  kind: string | null;
  kindLabel: string;
  range,classification,interpretation: string | null;
}
ScaleGroup {
  id,title: string;
  kindLabel: string | null;
  chart: boolean;
  scales: Score[];
}
InterpretationSection {
  id: string;
  title: string | null;
  body: string;
}
ReportModel {
  id: string;
  patient: ReportEnvelope["patient"];
  psychologist: { id: string; name: string } | null;
  completedAt: string;
  generatedAt: string | null;
  capabilities: ReportEnvelope["capabilities"];
  restriction: ReportEnvelope["restriction"];
  contractSource: "top" | "nested" | "none";
  contractVersion: string | null;
  instrument: {
    name: string | null;
    englishName: string | null;
    code: string | null;
  };
  resultType: string | null;
  resultTypeLabel: string;
  scoringStatus: string | null;
  scoringLabel: string;
  interpretationState: InterpretationState;
  interpretationMessage: string | null;
  primary: Score | null;
  personality: {
    code: string | null;
    label: string | null;
    description: string | null;
  } | null;
  classification: string | null;
  groups: ScaleGroup[];
  validity: {
    status: "valid" | "invalid" | "undetermined" | "unavailable";
    label: string | null;
    scales: Score[];
  } | null;
  responses: {
    total: number | null;
    items: { label: string; value: number | null }[];
  } | null;
  notices: string[];
  limitations: string[];
  riskFlags: string[] | null;
  interpretation: {
    source: "ai" | "deterministic" | "unknown";
    sections: InterpretationSection[];
  } | null;
  scientific: { label: string; value: string }[];
  references: { citation: string; doi: string | null }[];
  technical: { label: string; value: string }[];
  conflicts: string[];
  unknownFields: string[];
}
```

Additional presentation block union:

```ts
Block =
  | { type: "p"; text: string }
  | { type: "ul" | "ol"; items: string[] }
```

`textBlocks` parses **plain text**, not HTML. `src/features/results/adapter.ts:154-173`.

### Normalization rules / vocabularies

- Contract preference: top-level `clinician_contract`, else `result.clinician_contract`, else empty.
- For `primary_score`, `classification`, `scoring_status`, contract value wins; differing top-level values recorded in `conflicts`.
- `interpretation_status` preferred over `analysis_status`; unknown values → `"unavailable"`.
- Interpretation source only `"ai"`/`"deterministic"` recognized; else `"unknown"`.
- Validity only `"valid"`/`"invalid"`/`"undetermined"` recognized; else `"unavailable"`.
- Group charts only when `chart==="bar"`.
- Missing scientific flags do not imply false; notices are driven by explicit values.
- No scoring, diagnosis, cutoffs, or validity calculation.
- Source: `src/features/results/adapter.ts:175-259,270-359`.

Label lookup keys—not closed DTO enums:

| Concept | Recognized keys |
|---|---|
| Score kind | `raw`, `k_corrected_raw`, `corrected`, `standard`, `t_score`, `percentile` |
| Result type | `single_score`, `multidimensional_profile`, `personality_type`, `subscales`, `text_only` |
| Scoring status | `COMPLETE`, `PROFILE`, `PARTIAL`, `PENDING`, `UNAVAILABLE` |

Unknown strings remain possible. `src/features/results/adapter.ts:88-109,120-121,315-319`.

### Service / errors / gates

- Production: `unconnectedResultsApi` rejects `WorkspaceApiError("unavailable",...)` for all five methods; no dedicated results error class. `src/services/results-api.ts:6-24`.
- Lists, report envelope, answers, comparison are **not runtime-validated by service queries**. `src/services/results-api.ts:28-55`.
- `normalizeReport` is called by report UI, not service: `src/features/results/report.tsx:80`.
- Gates:
  - Report: restriction object or false `canViewReport` blocks rendering.
  - `canViewAnswers` controls answer tab; `canDownloadPdf` controls PDF; `canViewPatient` controls patient action.
  - `src/features/results/report.tsx:105,115,120,183-184`.
  - Subscription `canViewResults`/`canCompareResults` gate areas: `src/features/workspace/ui.tsx:123-124`.
  - Comparison additionally checks returned `canCompare`: `src/features/results/compare.tsx:85,135`.
  - Row capabilities gate report/patient/PDF actions: `src/features/results/directory.tsx:31,42,263`.

---

## B §8. Subscription / Payment

### Operations

Source: `src/types/subscription.ts:145-156`.

```ts
getOverview(): Promise<SubscriptionOverview>
listPlans(): Promise<PlanCatalog>
getCheckoutQuote(planId: string): Promise<CheckoutQuote>
applyDiscount(planId: string, code: string): Promise<DiscountCodeResponse>
requestPaymentSession(quoteId: string): Promise<PaymentSession>
getPaymentResult(reference: string): Promise<PaymentResult>
listTransactions(query: TransactionQuery): Promise<TransactionList>
getTransaction(id: string): Promise<TransactionDetails>
```

### Requests / responses / unions

Source: `src/types/subscription.ts:4-134`.

```ts
CurrencyCode = "IRT" | "IRR"
Money { amount: number; currency: CurrencyCode }

SubscriptionStatus = "active" | "none" | "expired" | "expiredGrace" | "expiredClosed"
AccountType = "individual" | "clinic" | "clinicMember"

SubscriptionCapabilities {
  canCreateAssessment: boolean;
  canRegisterPatient: boolean;
  canEditPatient: boolean;
  canUploadDocuments: boolean;
  canViewResults: boolean;
  canDownloadAnalysisPdf: boolean;
  canCompareResults: boolean;
  canPurchaseSubscription: boolean;
  canRenewSubscription: boolean;
  canAccessSupport: boolean;
}
SubscriptionPlan {
  id,name,description,durationLabel: string;
  accountType: AccountType;
  price,originalPrice: Money | null;
  promotionalLabel: string | null;
  features: string[];
  available: boolean;
  displayOrder: number;
  recommended,current,discountEligible: boolean;
}
CurrentSubscription {
  plan: SubscriptionPlan | null;
  accountType: AccountType;
  accountTypeLabel: string;
  status: SubscriptionStatus;
  activatedAt,expiresAt,resultAccessEndsAt: string | null;
  remainingDays,progressPercent: number | null;
  accessMessage: string | null;
  features: string[];
  capabilities: SubscriptionCapabilities;
}
SubscriptionHistory {
  id,planName,activatedAt,expiresAt: string;
  status: "expired" | "active";
  transactionReference: string | null;
}
SubscriptionOverview {
  current: CurrentSubscription;
  history: SubscriptionHistory[];
}
PlanCatalog {
  plans: SubscriptionPlan[];
  individualFeatures,clinicFeatures: string[];
  comparison: { label: string; individual: boolean; clinic: boolean }[];
}
CheckoutQuote {
  id,planId: string;
  baseAmount: Money;
  discountAmount: Money | null;
  payableAmount: Money;
  discountCode: string | null;
  paymentAvailable: boolean;
  paymentUnavailableReason: string | null;
  notices: string[];
}
DiscountStatus =
  "applied" | "invalid" | "expired" | "notApplicable" | "usageLimit" | "unavailable"
DiscountCodeResponse {
  status: DiscountStatus;
  message: string;
  quote: CheckoutQuote | null;
}
PaymentSession {
  orderId: string;
  status: "ready" | "unavailable";
  destination: string | null;
  message: string | null;
}
PaymentStatus = "success" | "failed" | "pending" | "cancelled"
PaymentResult {
  reference: string;
  status: PaymentStatus;
  amount: Money | null;
  planName,paidAt,activationMessage,reason: string | null;
}
TransactionStatus = "success" | "failed" | "pending" | "cancelled"
Transaction {
  id,planId,planName: string;
  paidAt: string | null;
  originalAmount: Money;
  discountAmount,finalAmount: Money | null;
  status: TransactionStatus;
  paymentReference: string | null;
}
TransactionDetails extends Transaction {
  orderId: string;
  trackingNumber: string | null;
  verificationStatus: "verified" | "pending" | "failed" | "cancelled";
}
TransactionQuery {
  search: string;
  status: "all" | TransactionStatus;
  plan,from,to: string;
  sort: "recent" | "oldest" | "amountAsc" | "amountDesc";
  page: number;
}
TransactionList extends Paged<Transaction> {
  filters: { plans: { id: string; name: string }[] };
}
```

### Errors / production / gates

- `SubscriptionErrorKind = "unavailable" | "denied" | "notFound" | "quoteUnavailable" | "paymentUnavailable"`.
- `SubscriptionApiError(kind,message)` exposes `kind`; **no `fieldErrors`**. `src/types/subscription.ts:135-143`.
- Production: all eight operations reject `"unavailable"`; dashboard preview controls mocks. `src/services/subscription-api.ts:10-32`.
- No response adapter/runtime schema invoked by subscription queries. `src/services/subscription-api.ts:34-88`.
- Purchase/renew actions use `canPurchaseSubscription`/`canRenewSubscription`; checkout uses `quote.paymentAvailable`. `src/features/subscriptions/plans.tsx:62-63,312,482`; `overview.tsx:17-18`.
- Results/comparison/support area gates use subscription capabilities. `src/features/workspace/ui.tsx:123-125`.
- Public plans use a different model; see Editorial/Public content.
- Clinic subscription is administration-managed and has **no purchase/renewal/transaction capability**, by design. `src/types/clinic.ts:22-27`.

---

## B §9. Support

### Operations

Source: `src/types/support.ts:120-127`.

```ts
getConfiguration(): Promise<unknown>
listTickets(query: SupportTicketQuery): Promise<Paged<SupportTicket>>
getTicket(id: string): Promise<SupportTicketDetail>
createTicket(
  request: NewTicketRequest,
  onProgress?: (f: number) => void
): Promise<SupportTicket>
reply(
  id: string,
  request: ReplyRequest,
  onProgress?: (f: number) => void
): Promise<SupportTicketDetail>
```

### Requests / responses

Source: `src/types/support.ts:7-109`.

```ts
SupportTicketStatus = "open" | "awaitingSupport" | "awaitingUser" | "closed"

SupportTicketQuery {
  search: string;
  status: SupportTicketStatus | "all";
  category,from,to: string;
  sort: "recent" | "oldest" | "updated";
  page: number;
}
NewTicketRequest {
  subject,categoryId: string;
  priorityId: string | null;
  body: string;
  attachments: File[];
}
ReplyRequest { body: string; attachments: File[] }

SupportCategory {
  id,title: string;
  description: string | null;
  order: number;
  visible,available: boolean;
}
SupportPriority {
  id,label: string;
  order: number;
  visible: boolean;
}
SupportAttachment {
  id,name: string;
  sizeBytes: number | null;
  url: string | null;
}
SupportTicketMessage {
  id: string;
  author: {
    name: string;
    role: "user" | "support";
    roleLabel: string | null;
  };
  sentAt,body: string;
  attachments: SupportAttachment[];
}
SupportTicketCapabilities {
  canReply,canAttach,canClose,canReopen: boolean;
  replyRestrictionReason: string | null;
}
SupportTicket {
  id,reference,subject,categoryId,categoryTitle: string;
  status: SupportTicketStatus;
  statusLabel: string | null;
  createdAt,updatedAt: string;
  lastReplyAt: string | null;
}
SupportTicketDetail extends SupportTicket {
  participants: { name: string; role: "user" | "support" }[];
  messages: SupportTicketMessage[];
  capabilities: SupportTicketCapabilities;
}
SupportCapabilities {
  canCreateTicket,canAttach: boolean;
  createRestrictionReason: string | null;
}
SupportSummary {
  total,open,awaitingSupport,closed: number | null;
}
SupportContent {
  description,privacyNotice: string | null;
  instructions: string[];
  faqs: FAQItem[];
  contactMethods: NavigationItem[];
  workingHours: string | null;
  resources: NavigationItem[];
  announcements: Announcement[];
}
SupportConfiguration {
  categories: SupportCategory[];
  priorities: SupportPriority[];
  attachments: MediaUploadConfiguration & { maxFiles: number | null };
  capabilities: SupportCapabilities;
  summary: SupportSummary;
  content: SupportContent;
}
```

### Normalization / errors / production / gates

- `normalizeSupportConfiguration`: `src/features/support/adapter.ts:10-80`.
  - Required top-level capabilities object; `canCreateTicket` and `canAttach` required booleans.
  - Categories/priorities default empty; parsed individually; hidden dropped; stable sort.
  - Category `available=true` by default.
  - Attachment configuration/summary/content default empty objects; nullable text/count omissions normalize to `null`.
  - FAQ/navigation/announcement collections parsed independently.
  - Navigation destinations filtered; blank instructions removed.
- `selectableCategories` additionally filters `available`. `src/features/support/adapter.ts:81-83`.
- `safeAttachmentUrl`: only HTTPS or same-site root-relative, not `//`. `src/features/support/adapter.ts:84-93`.
- Only configuration gets service normalization; ticket list/detail are direct provider results. `src/services/support-api.ts:28-49`.
- `SupportErrorKind = "unavailable" | "denied" | "validation" | "notFound"`.
- `SupportApiError(kind,message,fieldErrors={})`, exposing `Record<string,string>`. `src/types/support.ts:110-119`.
- Production all operations reject `"unavailable"`; dashboard preview controls ordinary provider. `src/services/support-api.ts:6-24`.
- UI:
  - Creation: config `canCreateTicket`; attachment input: config `canAttach`. `src/features/support/new-ticket.tsx:82,142`.
  - Replies: ticket `canReply`; reply attachment input: ticket `canAttach`. `src/features/support/ticket.tsx:128,144`.
  - **`canClose` and `canReopen` exist in DTO, but SupportApi contains no close/reopen operation.** `src/types/support.ts:37-42,120-127`.
- Clinic provider reuses interface but isolates manager’s own tickets.

---

## B §10. Clinic

### Operations

Source: `src/types/clinic.ts:306-322`.

```ts
getOverview(): Promise<unknown>
listPsychologists(query: ClinicPsychologistQuery): Promise<ClinicPsychologistList>
getPsychologist(id: string): Promise<ClinicPsychologistDetail>
listPatients(query: ClinicPatientQuery): Promise<ClinicPatientList>
getPatient(id: string): Promise<ClinicPatientRecord>
listDocuments(patientId: string): Promise<ClinicPatientDocument[]>
listAssignments(query: ClinicAssignmentQuery): Promise<ClinicAssignmentList>
listResults(query: ClinicResultQuery): Promise<ClinicResultList>
getReport(id: string): Promise<ReportEnvelope>
listAnswers(
  id: string,
  query: { search: string; page: number }
): Promise<AnswerPage>
getComparison(patientId: string): Promise<ComparisonData>
downloadPdf(id: string): Promise<{ blob: Blob; filename: string }>
```

No clinic mutations.

### Queries / lists

Source: `src/types/clinic.ts:248-303`.

```ts
ClinicPsychologistQuery {
  search: string;
  status: "all" | MembershipStatus;
  page: number;
}
ClinicPatientQuery {
  search,psychologist,from,to: string;
  sort: "recent" | "name" | "activity";
  page: number;
}
ClinicAssignmentQuery {
  search,psychologist,assessment,patient: string;
  status: "all" | Assignment["status"];
  from,to: string;
  sort: "recent" | "oldest" | "expires";
  page: number;
}
ClinicResultQuery {
  search,psychologist,patient,assessment: string;
  status: "all" | ResultRow["analysisStatus"];
  from,to: string;
  sort: "recent" | "oldest" | "patient";
  page: number;
}
ClinicFilters {
  psychologists: PersonRef[];
  assessments: PersonRef[];
  patients: PersonRef[];
}
ClinicPsychologistList extends Paged<ClinicPsychologistSummary> {
  statuses: MembershipStatus[];
}
ClinicPatientList extends Paged<ClinicPatientRecord> {
  filters: Pick<ClinicFilters,"psychologists">;
}
ClinicAssignmentList extends Paged<ClinicAssessmentAssignment> {
  summary: AssignmentSummary;
  filters: ClinicFilters;
}
ClinicResultList extends Paged<ClinicAssessmentResult> {
  summary: ResultSummary;
  filters: ClinicFilters;
}
```

### Record responses

Source: `src/types/clinic.ts:175-246`.

```ts
MembershipStatus = "active" | "inactive" | "pending"
ClinicMembership {
  status: MembershipStatus;
  statusLabel,roleLabel,joinedAt,endedAt: string | null;
}
ClinicPsychologistSummary {
  id,firstName,lastName,initials: string;
  photo: MediaAsset | null;
  licenseNumber: string | null;
  membership: ClinicMembership;
  patientCount,assignedCount,completedCount: number | null;
  lastActivityAt: string | null;
}
ClinicPsychologistDetail extends ClinicPsychologistSummary {
  recentActivity: ClinicActivity[];
}
PersonRef { id: string; name: string }

ClinicPatientRecord {
  id,firstName,lastName,initials,code: string;
  psychologist: PersonRef;
  registeredAt: string;
  assessmentCount,completedCount: number | null;
  lastActivityAt: string | null;
  mobile: string | null;
  details: { label: string; value: string }[];
  capabilities: {
    canViewDocuments: boolean;
    canCompareResults: boolean;
  };
}
ClinicAssessmentAssignment {
  id,patientId,patientName,patientInitials: string;
  psychologist: PersonRef;
  assessmentId,assessmentName,assessmentCode: string;
  assignedAt,expiresAt: string;
  completedAt: string | null;
  status: Assignment["status"];
  analysisStatus: Assignment["analysisStatus"];
  resultId: string | null;
  capabilities: { canViewPatient: boolean; canViewReport: boolean };
}
ClinicAssessmentResult extends ResultRow { psychologist: PersonRef }
ClinicPatientDocument = PatientDocument
```

### Overview raw schema

Sources: `src/types/clinic.ts:19-172`.

```ts
ClinicCapabilities {
  canViewPsychologists,canViewPatients,canViewPatientContact: boolean;
  canViewAssignments,canViewResults,canViewReports,canViewAnswers: boolean;
  canDownloadPdf,canViewDocuments,canDownloadDocuments: boolean;
  canCompareResults,canViewSubscription,canAccessSupport,canManageClinicLogo: boolean;
}

ClinicIdentity {
  id,name: string;
  logo?: MediaAsset | null;
  contact?: {
    phones: string[]; // default []
    emails: string[]; // default []
    address?: string | null;
  } | null;
}
ClinicManagerProfile {
  displayName,initials,accountLabel: string;
  photo?: MediaAsset | null;
}

ClinicSubscription {
  planName?: string | null;
  status: "active" | "none" | "expired" | "expiredGrace" | "expiredClosed";
  durationLabel?,activatedAt?,expiresAt?: string | null;
  remainingDays: number | null;
  progressPercent: number | null; // 0..100
  includedSeats,assignedSeats: number | null;
  managerAccountIncluded: boolean | null;
  benefits,notices: string[]; // default []
  accessMessage?: string | null;
  assignedPsychologists: { // default []
    id: string;
    name: string; // nonempty
    membershipStatus?: "active" | "inactive" | "pending" | null;
    membershipLabel?: string | null;
  }[];
}

clinicStatistics {
  psychologists,patients,assigned,completed: number | null;
  additional: unknown[]; // default []
}
ClinicMetric {
  id: string;
  label: string; // nonempty
  value: number | null;
  caption?: string | null;
  order: number; // default 0
  visible: boolean; // default true
}

ClinicActivity {
  id: string;
  type:
    "patientRegistered" | "assignmentCreated" |
    "assessmentCompleted" | "reportReady";
  psychologistId,psychologistName: string;
  assessmentName?: string | null;
  occurredAt: string;
  target?: {
    kind: "result" | "patient" | "psychologist";
    id: string;
  } | null;
}

ClinicCharts {
  periodLabel?: string | null;
  activity: { label: string; assigned: number|null; completed: number|null }[]; // []
  categories: { id: string; name: string; count: number }[]; // []
  psychologists: {
    id: string; name: string;
    assigned: number|null; completed: number|null;
  }[]; // []
}

clinicContent {
  welcomeText?,helpText?: string | null;
  announcements: unknown[]; // []
  pageDescriptions: Record<string,string>; // {}
  sections: unknown[]; // []
}

ClinicOverviewInput {
  account: { role: "psychologist" | "clinicManager" };
  clinic: ClinicIdentity;
  manager: ClinicManagerProfile;
  capabilities: ClinicCapabilities;
  subscription: ClinicSubscription;
  statistics: clinicStatistics;
  charts: ClinicCharts; // defaults empty chart arrays
  activity: unknown[]; // []
  content?: clinicContent | null;
}
```

### Normalized overview / rules

Source: `src/features/clinic/adapter.ts:25-95`.

```ts
ClinicPageKey =
  "overview" | "psychologists" | "patients" |
  "assignments" | "results" | "subscription"

ClinicDashboardContent {
  welcomeText,helpText: string | null;
  announcements: Announcement[];
  pageDescriptions: Partial<Record<ClinicPageKey,string>>;
  sections: (ContentItem & { image: MediaAsset | null })[];
}
ClinicDashboardStatistics {
  psychologists,patients,assigned,completed: number | null;
  additional: ClinicMetric[];
}
ClinicOverview {
  role: AccountRole;
  clinic: Omit<ClinicIdentity,"logo"> & { logo: MediaAsset | null };
  manager: Omit<ClinicManagerProfile,"photo"> & { photo: MediaAsset | null };
  capabilities: ClinicCapabilities;
  subscription: ClinicSubscription;
  statistics: ClinicDashboardStatistics;
  charts: ClinicCharts;
  activity: ClinicActivity[];
  content: ClinicDashboardContent;
}
```

`normalizeClinicOverview`:

- Whole overview schema failure → `WorkspaceApiError("unavailable",...)`.
- `account.role` maps to top-level `role`.
- Safe logo/photo handling.
- Additional metrics, activities, announcements, sections parsed per item.
- Editable collections sorted/visibility-filtered.
- Page descriptions restricted to fixed `ClinicPageKey` values.
- Sections without title/text dropped.
- Does not infer statistics, seats, capabilities.
- Capabilities schema strips unknown keys, intentionally excluding purchasing flags.
- Sources: `src/features/clinic/adapter.ts:55-95`; `src/types/clinic.ts:22-43`.

**Only overview is normalized in clinic service queries**; other lists/details directly return provider DTOs. `src/services/clinic-api.ts:62-115`.

### Production, providers, gates

- Clinic production: every operation rejects `WorkspaceApiError("unavailable",...)`; no fetch. `src/services/clinic-api.ts:17-43`.
- `clinicAccountApi(preview = clinicConfig.preview): Promise<AccountApi>`:
  - Production returns `unconnectedAccountApi`.
  - Manager’s own account, not other members.
- `clinicSupportApi(preview = clinicConfig.preview): Promise<SupportApi>`:
  - Production returns `unconnectedSupportApi`.
  - Manager’s own tickets, not psychologists’ tickets.
- Cache roots `["clinic","account"]`, `["clinic","support"]`.
- `src/services/clinic-api.ts:45-56,117-123`.
- Preview controlled by `VITE_CLINIC_PREVIEW`, master `VITE_PREVIEW_MODE`, development-only.
- Gates include all `ClinicCapabilities`, plus per-record/report capabilities:
  - Contact requires overview `canViewPatientContact`: `src/features/clinic/patients.tsx:66,291`.
  - Comparison requires overview **and** patient `canCompareResults`: `patients.tsx:407`.
  - Documents require overview **and** patient `canViewDocuments`: `patients.tsx:452`.
  - Assignment report requires `canViewReport` **and** `resultId`: `src/features/clinic/assignments.tsx:63`.
  - Result actions use row capabilities: `src/features/clinic/results.tsx:49,60,68`.

---

## B §11. Editorial / Public content

### Editorial operations / normalizers

All interface methods return `Promise<unknown>`.

Sources: `src/types/editorial.ts:329-338`; `src/services/editorial-api.ts:54-105`.

| Exact signature | Presentation response | Normalizer in `src/features/editorial/adapter.ts` |
|---|---|---|
| `getAboutPage(): Promise<unknown>` | `AboutPage` | `normalizeAboutPage`, lines 68-90 |
| `getContactPage(): Promise<unknown>` | `ContactPage` | `normalizeContactPage`, lines 98-139 |
| `submitContact(request: ContactSubmission): Promise<unknown>` | `ContactResult` | `normalizeContactResult`, lines 141-146 |
| `getBlog(): Promise<unknown>` | `BlogConfig` | `normalizeBlogConfig`, lines 166-188 |
| `listArticles(query: BlogQuery): Promise<unknown>` | `ArticleList` | `normalizeArticleList`, lines 189-197 |
| `getArticle(slug: string): Promise<unknown>` | `ArticleDetail` | `normalizeArticle`, lines 198-219 |
| `getLegalDocument(kind: LegalKind): Promise<unknown>` | `LegalDocument` | `normalizeLegalDocument`, lines 221-248 |

Additional exported wrapper:

```ts
submitContact(
  request: ContactSubmission,
  api: () => Promise<EditorialApi> = () => editorialApi()
): Promise<ContactResult>
```

`src/services/editorial-api.ts:100-105`.

### Shared content DTOs

Source: `src/types/content.ts:18-48,80-90,110-121`.

```ts
Destination =
  | { type: "route"; route: string }
  | { type: "external"; url: string }

ContentLink { label: string; destination: Destination }

NavigationItem {
  id,label: string;
  destination: Destination;
  icon?: string | null;
  order: number; // default 0
  visible: boolean; // default true
}
Announcement {
  id: string;
  title?: string | null;
  text: string;
  tone: "info" | "notice"; // default info
  link?: ContentLink | null;
  order: number; // 0
  visible: boolean; // true
}
ContentItem {
  id: string;
  title?,text?,label?,icon?: string | null;
  image?: MediaAsset | null;
  order: number; // 0
  visible: boolean; // true
}
FAQItem {
  id,question,answer: string;
  group?: string | null;
  order: number; // 0
  visible: boolean; // true
}
PageIntro {
  eyebrow?: string | null;
  title: string;
  description?: string | null;
}
```

### Rich-text block interfaces

Raw schema and normalized union: `src/types/content.ts:123-179`.

```ts
InlineSegment { text: string; strong: boolean; url: string | null }

RichTextBlock =
  | { type:"heading"; text:string; level:2|3; id:string }
  | { type:"paragraph"; segments:InlineSegment[] }
  | { type:"quote"; text:string; cite:string|null }
  | { type:"list"; ordered:boolean; items:string[] }
  | { type:"image"; media:MediaAsset|null; caption:string|null }
  | { type:"table"; caption:string|null; headers:string[]; rows:string[][] }
  | { type:"callout"; tone:"info"|"note"|"warning"; title:string|null; text:string }
  | { type:"video"; provider:"aparat"; videoId:string; title:string|null }
```

Raw block differences:

- Heading: no `id`; `level=2`.
- Paragraph: `text=""`, `segments=[]`; each segment `strong=false`, `url` optional/nullable.
- Quote `cite`, image `media/caption`, table `caption`, callout/video `title`: optional/nullable.
- List `ordered=false`.
- Table `headers=[]`, `rows` required.
- Callout `tone="info"`.
- Video ID regex **`^[A-Za-z0-9]{3,32}$`**.
- Unknown/malformed blocks dropped individually.
- Headings receive generated unique IDs.
- Unsafe inline URLs removed while preserving text.
- Empty paragraph/list/table outputs dropped.
- Source: `src/features/content/adapter.ts:97-156`.

### SEO / About

Source: `src/types/editorial.ts:21-79`.

```ts
SeoMeta {
  title,description,canonicalUrl,ogTitle,ogDescription: string | null;
  ogImage: MediaAsset | null;
  robots: string | null;
}
AboutSection {
  id,type: string;
  eyebrow,title,subtitle,description: string | null;
  body: RichTextBlock[];
  image: MediaAsset | null;
  items: ContentItem[];
  primaryAction,secondaryAction: ContentLink | null;
  background: "plain" | "tint" | "card";
  decoration: "none" | "arc";
}
AboutPage { seo: SeoMeta; sections: AboutSection[] }
```

Raw:
- `seo` defaults `{}`; all SEO fields optional/nullable.
- About page requires `sections:unknown[]`.
- Section required `id,type`; optional/nullable editorial strings/media/actions.
- `body=[]`, `items=[]`, `order=0`, `visible=true`, `background="plain"`, `decoration="none"`.

SEO normalization:
- Canonical URL HTTPS-only.
- OG image absolute HTTPS-only, not root-relative.
- Robots restricted to comma-separated tokens:
  **`index`, `noindex`, `follow`, `nofollow`, `noarchive`, `nosnippet`**.
- `src/features/editorial/adapter.ts:42-65`.

### Contact

Source: `src/types/editorial.ts:82-157`.

```ts
ContactField {
  id: string;
  type: "text" | "phone" | "email" | "textarea" | "select";
  label: string;
  placeholder?,helpText?: string | null;
  required: boolean; // default false
  maxLength?: number | null; // positive integer
  options: { value:string; label:string }[]; // default []
  order: number; // 0
  visible: boolean; // true
}
LabelledValue { id:string; label:string|null; value:string }

ContactPage {
  seo: SeoMeta;
  intro: PageIntro;
  instructions: string | null;
  image: MediaAsset | null;
  phones,emails: LabelledValue[];
  address: string | null;
  workingHours: LabelledValue[];
  social: NavigationItem[];
  map: { label:string; url:string } | null;
  form: {
    title,description,submitLabel: string | null;
    fields: ContactField[];
  } | null;
}
ContactSubmission { values: Record<string,string> }

ContactResult =
  | { status:"accepted"; message:string|null }
  | {
      status:"rejected";
      message:string|null;
      fieldErrors:Record<string,string>;
    }
```

Raw contact collections default `[]`; image/instructions/address/map/form optional/nullable. Raw labelled values carry `order=0`, `visible=true`; `value` nonempty. Raw form requires `fields:unknown[]`; its texts optional/nullable.

Normalizer:
- Raw social uses labelled values (`value` URL), not NavigationItem.
- Social needs label + HTTPS URL; converted to external destination.
- Map HTTPS-only.
- Duplicate field IDs dropped; select without options dropped.
- No usable fields → `form:null`.
- Explicit `"accepted"` only success; rejected `fieldErrors` defaults `{}`.
- `src/features/editorial/adapter.ts:92-146`.

### Blog / articles

Source: `src/types/editorial.ts:160-275`.

```ts
BlogCategory {
  id,slug,name: string;
  description: string | null;
  image: MediaAsset | null;
}
ArticleSummary {
  id,slug,title: string;
  summary: string | null;
  cover: MediaAsset | null;
  category: { slug:string; name:string } | null;
  author: {
    name:string;
    role:string|null;
    avatar:MediaAsset|null;
  } | null;
  publishedAt: string | null;
  readingMinutes: number | null;
  featured: boolean;
}
BlogConfig {
  seo: SeoMeta;
  hero: PageIntro;
  categories: BlogCategory[];
  featured: ArticleSummary[];
  sections: {
    featured:boolean;
    search:boolean;
    categories:boolean;
    cta:boolean;
  };
  cta: {
    title:string;
    description:string|null;
    action:ContentLink|null;
  } | null;
}
BlogQuery {
  search:string;
  category:string;
  featured:boolean;
  page:number;
}
ArticleList {
  items:ArticleSummary[];
  page:number;
  pageCount:number;
  total:number;
}
ArticleDetail extends ArticleSummary {
  subtitle,updatedAt:string|null;
  body:RichTextBlock[];
  tags:string[];
  toc:{ id:string; text:string; level:2|3 }[];
  shareable:boolean;
  related:ArticleSummary[];
  previous,next:{ slug:string; title:string }|null;
  seo:SeoMeta;
}
```

Raw:
- Blog category `description/image` nullish, `order=0`, `visible=true`.
- Article summary optional/nullable summary, cover, category, author, publishedAt, readingMinutes; readingMinutes positive; `featured=false`, `order=0`, `visible=true`.
- Blog config `categories=[]`, `featured=[]`; section booleans all default true; CTA nullish.
- Article list `items:unknown[]` required; `page` positive integer; `pageCount,total` nonnegative integers.
- Detail `body=[]`, `tags=[]`, `tableOfContents?:boolean|null`, `shareable=true`, `related=[]`, neighbors nullish.
- Normalizer generates `toc`, using explicit `tableOfContents` when present, otherwise at least **three** headings.
- Collections parsed per item; hidden entries dropped/sorted; unsafe links/media removed.
- Sources: `src/types/editorial.ts:160-264`; `src/features/editorial/adapter.ts:148-219`.

### Legal

Source: `src/types/editorial.ts:278-318`.

```ts
LegalKind = "terms" | "privacy"
LegalSection {
  id,anchor,title:string;
  body:RichTextBlock[];
  subsections:{
    id:string;
    anchor:string;
    title:string;
    body:RichTextBlock[];
  }[];
}
LegalDocument {
  seo:SeoMeta;
  title:string;
  intro,version,effectiveDate,updatedAt:string|null;
  sections:LegalSection[];
  contactNote:string|null;
  attachment:{ label:string; url:string }|null;
}
```

Raw:
- Document `title` nonempty, `sections:unknown[]` required.
- Texts/attachment nullish; SEO default.
- Sections/subsections raw `id,title`, `body=[]`, `order=0`, `visible=true`; sections `subsections=[]`.
- Anchors generated by adapter; attachment retained only for HTTPS or safe root-relative path.
- `src/features/editorial/adapter.ts:221-249`.

### Public-content envelope

Sources: `src/types/public.ts:46-93,99-150`; `src/types/plan.ts:5-19`.

```ts
PlanPresentation {
  id,name:string;
  planType:"individual"|"clinic";
  durationLabel:string;
  price,originalPrice:Money|null;
  promotionalLabel:string|null;
  description:string;
  features:string[];
  available,recommended,discountEligible:boolean;
  order:number;
}
ResolvedSection {
  id,type:string;
  eyebrow,title,subtitle,description:string|null;
  image:MediaAsset|null;
  primaryAction,secondaryAction:ContentLink|null;
  items:ContentItem[];
  limit:number|null;
}
ComparisonTable {
  eyebrow:string|null;
  title:string;
  columns:{ id:string; label:string }[];
  rows:{
    id:string;
    label:string;
    values:Record<string,string|boolean|null>;
  }[];
}

PublicContent {
  site:{
    siteName,brandNameFa:string;
    brandNameEn,tagline,footerTagline,footerNote:string|null;
    logo:MediaAsset|null;
    contact:{ emails:string[]; phones:string[]; address:string|null };
    social:NavigationItem[];
    headerNavigation,footerNavigation:NavigationItem[];
    copyright:string|null;
    announcements:Announcement[];
  };
  homepage:{ sections:ResolvedSection[] };
  pages:{
    assessments:PageIntro;
    pricing:PageIntro & {
      note:string|null;
      comparison:ComparisonTable|null;
      faqEyebrow,faqTitle:string|null;
      faqs:FAQItem[];
    };
    login:PageIntro & { audienceNote:string|null };
  };
  categories:AssessmentCategory[];
  assessments:Assessment[];
  plans:PlanPresentation[];
}
```

Raw `publicContentSchema` requires `site`, `homepage.sections`, `pages.assessments/pricing/login`, `categories`, `assessments`, `plans`. `PublicContentInput = z.input<typeof publicContentSchema>`; public assessment/category/plan aliases use `z.infer`. `src/types/public.ts:76-97`.

Raw-only/different fields:

- `site.favicon?:MediaAsset|null`.
- `site.seo={}` with optional/nullable `titleSuffix`, `defaultDescription`, `shareImage`.
- Raw `site.social`: `{id,label,url,icon?,order=0,visible=true}[]`, default `[]`; normalized to `NavigationItem[]`.
- Site contact defaults `{emails:[],phones:[]}`; nav/announcements default `[]`.
- `site.favicon` and `site.seo` are **not included** in normalized `PublicContent.site`.
- Raw homepage section:
  `id,type`, `order=0`, `visible=true`, nullish eyebrow/title/subtitle/description/image/actions, `items=[]`, nullish positive integer `limit`.
- Raw public plan:
  required `id,name,planType,durationLabel,price,description,features,available`;
  nullish `originalPrice,promotionalLabel`;
  `recommended=false`, `discountEligible=false`, `order=0`, `visible=true`.
- Comparison rows raw include `order=0`, `visible=true`.
- Sources: `src/types/content.ts:50-107`; `src/types/public.ts:46-93`; `src/features/content/adapter.ts:165-274`.

### Shared safe destinations / collection behavior

Source: `src/features/content/adapter.ts:26-95`.

Approved route **keys**, not API endpoints:

```text
home, assessments, pricing, login, register, about, contact,
blog, terms, privacy, dashboard, subscription, support
```

- External links: `https:`, `mailto:`, `tel:` only.
- Media: HTTPS or root-relative path, excluding protocol-relative `//`.
- `visibleSorted`: hidden dropped, ascending order, stable ties.
- `parseEach`: malformed individual entries dropped.
- `safeLink`: rejects unknown route keys/unsafe external destinations.
- `SafeDestination`:
  ```ts
  {kind:"route";to:approved-route-path}
  | {kind:"external";href:string}
  ```

### Editorial errors / production / presentation flags

- `EditorialErrorKind = "unavailable" | "notFound" | "network" | "server"`.
- `EditorialApiError(kind,message)` exposes `kind`, **no `fieldErrors` property**.
- Contact rejection supports `fieldErrors` in its **response union**, not error class.
- `src/types/editorial.ts:147-157,320-327`.
- Production all seven editorial operations reject `"unavailable"`; no actual fetch despite public-content transport existing.
- Preview uses public `apiConfig.useMocks`.
- Malformed normalized response becomes `EditorialApiError("server",...)`; provider load errors are not remapped by `read`.
- `src/services/editorial-api.ts:21-51`.
- Presentation controls, not security permissions:
  - `visible/order`;
  - Blog `sections.featured/search/categories/cta`;
  - Article `shareable`, raw `tableOfContents`;
  - Contact field `required`, form presence;
  - Plan `available`, `discountEligible`;
  - Authentication capability fields are separate from CMS content.

---

## B §12. Media

### Media DTO

Source: `src/types/content.ts:9-15`.

```ts
MediaAsset {
  url:string;        // min length 1; safety checked separately
  alt:string;        // parser default ""
  width?:number|null;  // positive
  height?:number|null; // positive
}
```

`safeMedia` checks URL safety but does not itself parse dimensions or other fields. `src/features/content/adapter.ts:63-73`.

### Patient-document operations / DTOs

Source: `src/types/workspace.ts:64-77,151-159`.

```ts
listDocuments(
  patientId:string
): Promise<{policy:DocumentPolicy;items:PatientDocument[]}>

uploadDocument(
  patientId:string,
  file:File,
  onProgress:(percent:number)=>void
): Promise<PatientDocument>

PatientDocument {
  id,name,typeLabel:string;
  sizeBytes:number|null;
  uploadedAt:string;
  canView:boolean;
  canDownload:boolean;
}
DocumentPolicy {
  accept:string;
  acceptLabel:string;
  maxSizeBytes:number|null;
}
```

- No document URL, download-document operation, or delete-document operation in `WorkspaceApi`.
- Clinic `listDocuments` returns `PatientDocument[]` **without policy**.
- Production uses unavailable Workspace/Clinic providers.
- Existing document schemas are not called by service queries. `src/services/workspace-api.ts:86-90`; `src/services/clinic-api.ts:97-102`.
- Profile/logo upload operations use `File` and optional fraction progress; support uploads use `File[]`; no transport encoding specified.
- PDF response is `{blob:Blob;filename:string}` and explicitly backend-generated. `src/types/results.ts:105-106`; `src/types/clinic.ts:320-321`.

---

## Cross-cutting environment inventory

Also read: `VITE_SITE_URL` in `src/config/site.ts` (public site origin for absolute canonical and `og:url` addresses; optional).

All actual source reads found are in `src/config/*.ts`.

| Name | Read location | Purpose |
|---|---|---|
| `import.meta.env.DEV` | `src/config/api.ts:21`; `auth.ts:14`; `clinic.ts:14`; `dashboard.ts:21`; `runner.ts:14` | Required development-mode gate for fixtures |
| `VITE_USE_MOCK_DATA` | `src/config/api.ts:22` | Public-content and editorial preview selection |
| `VITE_API_BASE_URL` | `src/config/api.ts:23`; `dashboard.ts:23` | Base for the two actual fetch paths |
| `VITE_PUBLIC_CONTENT_PATH` | `src/config/api.ts:24` | Public-content fetch path |
| `VITE_PREVIEW_MODE` | `src/config/api.ts:25`; `auth.ts:16`; `clinic.ts:16`; `dashboard.ts:25`; `runner.ts:16` | Master preview fallback |
| `VITE_AUTH_PREVIEW` | `src/config/auth.ts:15` | Authentication fixtures |
| `VITE_CLINIC_PREVIEW` | `src/config/clinic.ts:15` | Clinic + clinic account/support fixtures |
| `VITE_DASHBOARD_PREVIEW` | `src/config/dashboard.ts:22` | Dashboard + ordinary workspace/account/results/subscription/support fixtures |
| `VITE_DASHBOARD_OVERVIEW_PATH` | `src/config/dashboard.ts:24` | Dashboard-overview fetch path |
| `VITE_RUNNER_PREVIEW` | `src/config/runner.ts:15` | Patient-runner fixtures |

Preview selection is exact-string based:

```ts
if (!development) return false;
if (areaFlag === "true") return true;
if (areaFlag === "false") return false;
return masterFlag === "true";
```

`src/config/preview.ts:10-19`.

Base/path config accepts strings unchanged; nonstrings become `""`; no default endpoint path. `src/config/api.ts:14-18`; `src/config/dashboard.ts:14-18`.

### Preview-only unions—not backend DTO values

- `DashboardPreviewState`:
  `populated`, `empty`, `expired`, `denied`, `error`, `loading`, `clinic`, `noSubscription`, `expiredClosed`, `noPlans`.
  `src/types/dashboard.ts:70-80`.
- `ClinicPreviewScenario`:
  `populated`, `fewerMembers`, `moreMembers`, `noPsychologists`, `noPatients`, `noResults`, `longNameNoLogo`, `expired`, `noSubscription`, `restrictedReports`, `pdfUnavailable`, `missingStatistics`, `denied`, `error`, `loading`.
  `src/types/clinic.ts:325-342`.

All business DTO literal unions and schema enum values are listed in their API sections above; open string label keys are explicitly distinguished from closed enums.

---

## Conflicts / inconsistencies requiring consolidation

| Concept | Exact differences | Evidence |
|---|---|---|
| Raw success vs presentation result | Registration wire requires `outcome:"created"`; reset wire requires `outcome:"reset"`; neither outcome appears in its exported result interface | `src/features/auth/adapter.ts:209-212,230-233`; `src/types/auth.ts:84-87,100-102` |
| Catalog assessment | Public `title`, `details`, `image`, `available:boolean`; workspace `title`, `englishTitle`, `description`, `application`, `instructions`, `imageUrl`, `availability:"available"\|"unavailable"`; runner `titleFa/titleEn`, `estimatedMinutes`, version/questions | `src/types/public.ts:21-35`; `src/types/workspace.ts:5-24`; `src/types/runner.ts:34-49` |
| Question kinds | Runner `single_choice/multiple_choice/image_choice`; answer-history `single/multiple/image` | `src/types/runner.ts:10`; `src/types/results.ts:63-68` |
| Role vs account type | Security role `psychologist/clinicManager`; subscription account type `individual/clinic/clinicMember`; support author role `user/support`; article author role arbitrary nullable string | `src/features/shell/role.ts:3`; `src/types/subscription.ts:10`; `src/types/support.ts:31`; `src/types/editorial.ts:202` |
| Role presence | Auth account requires role; dashboard profile role optional; clinic raw account role required and normalized to top-level `role` | `src/types/auth.ts:15`; `src/types/dashboard.ts:12`; `src/types/clinic.ts:162`; `src/features/clinic/adapter.ts:66` |
| Display/person naming | Auth `displayName`; dashboard profile `name`; account `firstName/lastName`; clinic manager `displayName`; list patient variants combined or split | `src/types/auth.ts:13`; `src/types/dashboard.ts:8,60-62`; `src/types/account.ts:6-7`; `src/types/clinic.ts:60-64`; `src/types/workspace.ts:27-29` |
| Contact naming | Account/auth/patient use `mobile`; site/clinic contact use `phones[]`; contact form has type literal `"phone"` but field IDs are Django-defined—**no fixed `phone` account request field exists in these sources** | `src/types/account.ts:9`; `src/types/auth.ts:32,51`; `src/types/workspace.ts:30`; `src/types/content.ts:61-63`; `src/types/clinic.ts:52-54`; `src/types/editorial.ts:90-98` |
| Patient contact visibility | Workspace patient `mobile:string`; clinic patient `mobile:string|null` plus overview contact permission | `src/types/workspace.ts:30`; `src/types/clinic.ts:218`; `src/features/clinic/patients.tsx:291` |
| Demographics | Workspace `demographics:Record<string,string>`; clinic `details:{label,value}[]` | `src/types/workspace.ts:36,125`; `src/types/clinic.ts:219-220` |
| Patient summary | Dashboard patient has `name` and required numeric `assessmentCount`; workspace has split names and nullable counts | `src/types/dashboard.ts:57-65`; `src/types/workspace.ts:25-36` |
| Assignment shape | Dashboard lacks workspace `assessmentId` and `expiresAt`; workspace has `url/canCopy`; clinic instead adds `psychologist/resultId` and intentionally omits URL/copy | `src/types/dashboard.ts:37-55`; `src/types/workspace.ts:44-63`; `src/types/clinic.ts:223-241` |
| Analysis status | Assignment/dashboard only `ready/processing/unavailable`; results add `failed`; report interpretation adds `restricted` | `src/types/workspace.ts:56`; `src/types/dashboard.ts:48`; `src/types/results.ts:4`; `src/features/results/adapter.ts:25` |
| Subscription status | Dashboard only `active/expired`; subscription/clinic five states including `none/expiredGrace/expiredClosed` | `src/types/dashboard.ts:27-35`; `src/types/subscription.ts:9`; `src/types/clinic.ts:68-80` |
| Subscription activation date | Dashboard `startsAt:string`; full subscription `activatedAt:string|null`; clinic `activatedAt?:string|null` | `src/types/dashboard.ts:31`; `src/types/subscription.ts:46`; `src/types/clinic.ts:73` |
| Subscription progress | Dashboard required nonnullable 0–100; clinic required nullable 0–100; full subscription nullable without runtime schema here | `src/types/dashboard.ts:33`; `src/types/clinic.ts:76`; `src/types/subscription.ts:50` |
| Plan model | Public/shared `planType`, `order`; authenticated `accountType`, `displayOrder`, extra `current`; public omits clinicMember | `src/types/plan.ts:5-19`; `src/types/subscription.ts:25-39` |
| Permission vocabulary | Dashboard assignment action `canAssign`; subscription `canCreateAssessment`; report PDF `canDownloadPdf`; subscription `canDownloadAnalysisPdf`; these are distinct fields, not aliases implemented here | `src/types/dashboard.ts:14-20`; `src/types/subscription.ts:12-23`; `src/types/results.ts:53-58` |
| License configuration | Account allows `hidden/optional/required`; registration allows only `hidden/optional` | `src/types/account.ts:13`; `src/types/auth.ts:62` |
| Pagination | General `Paged<T>` has `pageSize`, no `pageCount`; editorial `ArticleList` has `pageCount`, no `pageSize` | `src/types/workspace.ts:94-99`; `src/types/editorial.ts:245-250` |
| Document listing | Workspace `{policy,items}`; clinic bare document array | `src/types/workspace.ts:151-153`; `src/types/clinic.ts:314` |
| Upload progress | Account names unit `fraction`; workspace names unit `percent`; support uses `(f:number)` without unit in signature | `src/types/account.ts:66`; `src/types/workspace.ts:157`; `src/types/support.ts:125-126` |
| Social links | Site raw `{url}`; contact raw labelled `{value}`; normalized both `NavigationItem.destination` | `src/types/content.ts:66-70`; `src/features/content/adapter.ts:227-236`; `src/features/editorial/adapter.ts:100-108` |
| Raw vs normalized SEO/content | Public raw site accepts `favicon/seo` but normalized PublicContent omits them; editorial explicitly returns normalized `SeoMeta` | `src/types/content.ts:58,75-77`; `src/types/public.ts:119-135`; `src/types/editorial.ts:32-40` |
| Report duplicate fields | Top/nested clinician contract plus duplicated top-level scoring fields; contract wins, conflicts retained | `src/features/results/adapter.ts:175-186` |
| Error field support | Auth/Account/Workspace/Support classes support fieldErrors; Runner/Subscription/Editorial do not; contact rejection carries separate response fieldErrors | Error definitions cited in each section |
| Date format | DTO timestamps/date filters are plain `string` or nullable strings, not a declared ISO/Gregorian/Jalali format; no format equivalence should be assumed | `src/types/workspace.ts:32-35,52-54,115-116`; `src/types/subscription.ts:46-48,127-128`; `src/types/editorial.ts:294-296` |
| Identifier types | Declared business IDs/context/reference keys in these DTOs are strings; `AnswerRow.number` is numeric question numbering, not an ID. **No numeric-vs-string business-ID conflict established in these sources.** | `src/types/workspace.ts:5-6,25-26,44-45`; `src/types/results.ts:46-49,63-64`; `src/types/auth.ts:71,77,92` |

---

