# RavanCheck — Phase 9: sign-in, registration and account access

Frontend presentation only. Django owns SMS delivery, code generation and checking, account
creation, password hashing and checking, sessions, roles, rate limits and every security
decision. Nothing in this phase is authoritative, and no frontend state here proves that any
of those protections exist.

## Routes

| Route | Screen | Notes |
| --- | --- | --- |
| `/login` | `LoginScreen` | Existing sign-in route, rebuilt in place. Optional `?redirect=` is only a request (see "Return paths"). |
| `/register` | `RegistrationScreen` | Individual accounts only. |
| `/forgot-password` | `PasswordRecoveryScreen` | Mobile number, then code. |
| `/reset-password` | `PasswordResetScreen` | Works only with a recovery context held in memory. |

All four are public, server-rendered with static titles, share `AuthenticationLayout`, survive
direct load and refresh (a refresh restarts the flow, by design), and carry
`robots: noindex, nofollow`. Code entry is a step inside each screen, not a separate route.

## Components (`src/features/auth/`)

- `layout.tsx` — `AuthenticationLayout`, `AuthenticationHeader`, `useAuthContext`, `AuthPreviewPanel`.
- `fields.tsx` — `MobileNumberInput`, `PasswordInput`, `PasswordRequirements`, `OtpInput`.
- `otp.tsx` — `OtpVerificationForm`, `ResendCodeAction`.
- `login.tsx` — `LoginScreen`, `LoginMethodSelector` (password form is part of the screen).
- `register.tsx` — `RegistrationScreen`, `RegistrationProgress`, `ProfileImageUpload`, `LegalAcknowledgment`.
- `recovery.tsx` — `PasswordRecoveryScreen`, `PasswordResetScreen`, `AuthenticationErrorState`.
- `session.tsx` — `requireAccess`, `AccessState` (expired / denied / restricted / outage), `useCompleteSignIn`, `LogoutDialog`.
- `logic.ts` — pure helpers (mobile and code clean-up, return-path validation, access decision, fixed messages, form checks).
- `adapter.ts` — the only place Django responses are mapped. `flow-memory.ts` — in-memory hand-over between screens.

Reused: public header/footer, `ContentLink`, `ContentImage`, `FormNotice`, `useObjectUrl`,
`DashboardModal`, `AppShell`. The account security page now uses the same `PasswordInput`,
`PasswordRequirements` and `validateNewPassword`, so first password, change and reset behave alike.

## Mobile number

- Field accepts Persian, Arabic and Latin digits and `+98`, `0098`, `98…`, `9…` and `09…` forms; LTR inside RTL.
- The value sent to Django is the local form **`09xxxxxxxxx`** (11 Latin digits). This is a
  usability normalisation: Django must normalise and validate again and may store another format.
- A well-formed number says nothing about whether an account exists.

## Sign-in methods

1. **SMS code**: mobile → `requestLoginOtp` → code step is shown only after Django's
   confirmation → `verifyLoginOtp` → confirmed session → navigation.
2. **Password**: mobile + password → `passwordLogin` → confirmed session → navigation.

Switching methods keeps the mobile number and discards the password or code. There is no
email field and no remember-me. Methods, registration and recovery can be switched off through
`capabilities` in the context response.

## Code presentation

- Length comes from `codeLength` in Django's response (3–10 accepted as presentable); never fixed.
- One input with `autocomplete="one-time-code"`, numeric keyboard, paste support, Persian/Arabic digit conversion.
- `resendAfterSeconds` (and `retryAfterSeconds` on a restricted resend) drive a display countdown
  only. Django decides expiry and whether a resend is accepted.
- States: incorrect, expired, too many attempts, resend restricted, network failure, service failure.
  A rejected or expired code is cleared from the screen; codes are never stored or logged.

## Registration

1. Mobile + code (`requestRegistrationOtp`, `verifyRegistrationOtp`). Django answers either
   `verified` (with an opaque `registrationContext`, the verified mobile and the form options) or
   `existingAccount`, which ends the flow with a link to sign-in. No second account is requested.
2. Personal information: first name and last name (required), verified mobile (read-only;
   changing it restarts verification), licence number (optional, can be hidden by Django),
   profile photo (optional, shown only when Django supplies upload settings).
3. Confirmation: summary, plus acknowledgment of the published Terms and Privacy documents when
   Django sets `legal.required`. The checkbox wording is Django's `legal.label`; the fallback is
   a neutral interface sentence. If a required document cannot be loaded, registration is blocked.
4. Result: success only after Django answers `created`. With a confirmed session the user goes
   to `/dashboard`; without one, a success state links to sign-in.

Not collected and not accepted from Django as required: email, national ID, clinic name, degree,
documents, password, role. A `licenseField` other than `hidden`/`optional` is treated as an
unreadable response.

## Password recovery and reset

- `/forgot-password`: mobile → `requestRecoveryOtp` → code → `verifyRecoveryOtp`, which returns an
  opaque `recoveryContext` and the password requirements. Wording is identical whether or not
  an account exists. No email recovery.
- `/reset-password`: reads the recovery context from memory only. A direct visit, a refresh or
  any URL parameter shows a blocked state with a link back to recovery. New password + repeat,
  requirements shown as supplied, confirmation equality is the only browser check.
- After `reset`, a session exists only if Django returns one; otherwise the user signs in again.
  Expired or invalid contexts stop the flow. Password values are cleared on completion and on leaving.

## Roles, navigation and return paths

- Role comes only from the confirmed session (`psychologist` → `/dashboard`, `clinicManager` → `/clinic`).
  Unknown roles fail parsing. No role field, role switcher or administrator screen exists.
- `destinationAfterSignIn(role, requested)`: the requested path is used only when it is an
  internal path inside the confirmed role's own area. Other origins, protocol tricks, `..`,
  another role's area and `/assessment/…` fall back to the role's home.
- Return paths are produced only for `/dashboard…` and `/clinic…`; assessment tokens never
  enter them.

## Session states and protected routes

`AuthApi.getSession()` → `AccountSession { state, account }` with states `authenticated`,
`unauthenticated`, `expired`, `unauthorized`, `restricted`; a failed check is a separate
"could not check" state and is never shown as an expired session.

`/dashboard` and `/clinic` call `requireAccess` in `beforeLoad`, before any private loader:

| Answer | Result |
| --- | --- |
| authenticated, matching role | area renders |
| unauthenticated | redirect to `/login?redirect=<area path>` |
| expired | "session ended" screen with sign-in again |
| unauthorized / other role | permission-denied screen (link to own area when known) |
| restricted | restricted-account screen |
| check failed | outage screen with retry |
| service not connected (production today) | "not connected" screen |

Every non-granted answer also removes cached private data. The existing role checks inside the
layouts remain. `/assessment/$token` has no guard, no session call and no return path.
This is presentation only: Django must authorize every request.

## Logout

`LogoutDialog` (both shells) calls `logout()`. Only after Django answers `loggedOut` are the flow
memory and the whole query cache (dashboard, clinic, reports, patients, account) cleared and the
user sent to `/login`. If the request fails or the answer is unreadable, nothing is cleared and
the dialog says the session may still be active.

## Dynamic content (Django Admin)

`getContext()` → `{ content, capabilities }`, normalised by `normalizeAuthContext`:

- `content.pages.{login,register,forgotPassword,resetPassword}`: `title`, `description`,
  `helpText`, `notices[] { id, tone: info|warning, title, text, order, visible }`.
- `content.image` (optional, safe media only; nothing is drawn when missing),
  `content.sections[] { id, title, text, order, visible }`,
  `content.supportLinks[] { id, label, destination, order, visible }` (approved routes or
  https/mailto/tel only), `content.contactNote`.
- `capabilities { otpLogin, passwordLogin, registration, passwordRecovery }`.

If content is missing or unavailable, fixed headings are used and the forms still work.
Field labels, validation and security messages, steps, roles and legal route links are fixed
in code and cannot be changed by content. The older `pages.login` intro in public content is no
longer read. `register` was added to the approved public route keys.

## API presentation interface (`src/types/auth.ts`, `src/services/auth-api.ts`)

`AuthApi`: `getContext`, `requestLoginOtp`, `verifyLoginOtp`, `passwordLogin`,
`requestRegistrationOtp`, `verifyRegistrationOtp`, `completeRegistration`, `requestRecoveryOtp`,
`verifyRecoveryOtp`, `resetPassword`, `getSession`, `logout`.

Models: `AccountSession`, `AuthenticatedAccount`, `AuthenticationState`, `AccountRole`,
`LoginMethod`, `MobileVerificationRequest/Response`, `OtpVerificationRequest/Result`,
`PasswordLoginRequest`, `RegistrationFormConfiguration`, `RegistrationVerificationResult`,
`RegistrationRequest/Result`, `PasswordRecoveryRequest`, `RecoveryVerificationResult`,
`PasswordResetRequest/Result`, `PasswordRequirements`, `AuthenticationCapabilities`,
`AuthenticationContent`, `AuthenticationContext`, `AuthApiError` (`kind`, `fieldErrors`,
`retryAfterSeconds`), `LogoutResult`.

All provisional: no endpoint, transport or token format is assumed. `unconnectedAuthApi`
rejects every operation, so a production build cannot sign in, register, recover, read a session
or log out until the owner wires Django. Unreadable or unconfirmed answers become errors.
Error messages shown to users are fixed per `kind`; server text is not rendered, apart from
per-field validation text shown as plain text.

## Preview (development only)

`VITE_AUTH_PREVIEW` (or the single `VITE_PREVIEW_MODE`), always requiring development mode.
Fixtures live only in `src/mocks/auth.ts` and are loaded by dynamic import. The panel under the
form switches:

- Service answer: success, invalid credentials, incorrect code, expired code, resend restricted,
  too many attempts, existing account, minimal registration form (no licence, photo or
  acknowledgment), service validation error, registration unavailable, restricted account,
  account unavailable, expired step, network failure, service failure, no editorial content.
- Preview account: psychologist or clinic manager. Code length: 4, 5 or 6.
- Session: valid, expired, permission denied, restricted, check failure.

In the success answer any code of the configured length and any password is accepted; no code
is generated, no SMS is sent, nothing is stored. Preview convenience: until someone signs in or
out during a page load, opening `/dashboard` or `/clinic` shows that area with a synthetic
account, so screens stay reviewable after a refresh; after a preview sign-in or sign-out the
confirmed role is respected.

## Security requirements for Django (not implemented or verified here)

- Code expiry, single use and attempt limits; SMS request rate limits per number and client.
- Password sign-in rate limiting and temporary lockout; secure password hashing.
- Uniform responses that do not reveal whether an account exists or has a password.
- Recovery context bound to the verified number, short-lived and single use.
- Registration context bound to the verified number; duplicate numbers rejected server-side.
- Session invalidation on logout, password reset and role or membership change.
- CSRF protection, secure transport, and `no-store` caching for private responses.
- Authorization of every private request by role and scope; frontend guards are not authorization.
- Server-side validation of names, licence number and photo type and size.

## Decisions still open

- Session or token transport, cookie settings (Secure, HttpOnly, SameSite), CSRF and CORS.
- Session lifetime and how an expired session is reported on ordinary API calls (the API adapters
  should then invalidate the `["auth","session"]` query so the expired screen appears).
- Whether registration and password reset sign the user in.
- Final error codes and their mapping to `AuthApiError.kind`.
- Whether `/login` should redirect an already signed-in visitor (not done: it would need a
  session call on a public page).
- Server-side `X-Robots-Tag` for account and private routes, if wanted in addition to the meta tag.

## Known limitations

- Nothing here is connected to Django; preview outcomes are synthetic.
- A refresh during any flow restarts it, because codes, contexts and passwords live only in memory.
- The page layout widens when Django supplies side content after the first paint.
- A blocked private area logs the block type to the browser console in development (framework
  error boundary); it contains no personal data.
