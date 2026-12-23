# RavanCheck — Dashboard Phase 5 (account settings, personal branding, support)

Frontend-only. Provisional presentation interfaces; **no Django endpoint is assumed** and production
fails closed (`unconnectedAccountApi`, `unconnectedSupportApi`). Backend integration is not verified.

## Routes (all noindex, inside the existing dashboard shell)
| Route | Screen |
|---|---|
| `/dashboard/settings` | redirects to `/dashboard/settings/profile` |
| `/dashboard/settings/profile` | اطلاعات حساب کاربری |
| `/dashboard/settings/security` | امنیت حساب |
| `/dashboard/settings/branding` | لوگوی اختصاصی |
| `/dashboard/support` | ticket directory (search/status/category/date/sort/page in URL) |
| `/dashboard/support/new` | new ticket |
| `/dashboard/support/$id` | ticket conversation + reply |

## Code map
| Concern | File |
|---|---|
| Account DTOs + `AccountApi` | `src/types/account.ts` |
| Support DTOs + `SupportApi` | `src/types/support.ts` |
| Fail-closed services + query options | `src/services/account-api.ts`, `src/services/support-api.ts` |
| Support configuration/content mapping (order, visibility, safe links, attachments) | `src/features/support/adapter.ts` |
| Preview fixtures (dynamic import, preview flag only) | `src/mocks/account.ts`, `src/mocks/support.ts` |
| UI | `src/features/settings/*`, `src/features/support/*` |

## Account profile (`AccountProfile`, `ProfileUpdateRequest`)
- Required: firstName, lastName, mobile. Optional: licenseNumber, photo (`MediaAsset`).
- `mobile` is the username and is rendered read-only. A change flow must be a Django-defined verified
  process (not designed here); `guidance` text explains this and is Django-editable.
- `capabilities { canEditProfile, canChangePhoto, canRemovePhoto }` only shape the UI; Django enforces.
- Update sends names, licenseNumber|null, `photo: File|null`, `removePhoto`. Field errors come back as
  `AccountApiError.fieldErrors` keyed by field name. Success is shown only after the response.
- No email, no professional verification requirement.

## Password states (`AccountSecurityState`, `PasswordChangeRequest`)
- `passwordConfigured=false` → set-password form (new + confirm) with Django `verificationNotice`.
  Django must require its own secure verification before accepting a first password; the frontend
  sends no OTP and invents no flow.
- `passwordConfigured=true` → change form (current + new + confirm).
- `requirements.items[]` are displayed as supplied; the browser only checks presence and confirmation
  equality. Passwords exist only in component memory, are cleared on success/unmount, and are never
  stored, logged or placed in fixtures. No hashing, 2FA or session management.

## Personal logo (`PersonalBranding`, `MediaUploadConfiguration`)
- `logo: MediaAsset|null`, `upload { accept, restrictions[], maxSizeBytes }`, `capabilities { canUpload, canRemove }`, `guidance`.
- Formats, size and dimensions are Django-defined and only displayed; the browser does not enforce them.
- Local selection shows a temporary object-URL preview (revoked on change/unmount). `uploadLogo(file, onProgress)`
  and `removeLogo()` return the updated branding. The logo never changes the RavanCheck brand.
- The "layout preview" is a static illustration, not a PDF; Django generates PDFs and decides placement.

## Support
`SupportConfiguration` (one response, normalized by `normalizeSupportConfiguration`):
- `categories[] { id, title, description?, order, visible, available }` — only visible+available are selectable;
  no fixed list. `priorities[] { id, label, order, visible }` — the priority field appears only when non-empty.
- `attachments { accept, restrictions[], maxSizeBytes, maxFiles }` — displayed; Django validates.
- `capabilities { canCreateTicket, canAttach, createRestrictionReason }`.
- `summary { total, open, awaitingSupport, closed }` — counts come from Django; null hides a card. Never computed from the page of tickets.
- `content` (editable): `description, privacyNotice, instructions[], faqs: FAQItem[], contactMethods: NavigationItem[], workingHours, resources: NavigationItem[], announcements: Announcement[]`. Missing blocks are hidden; no phone, hours or SLA is invented.

`SupportTicket { id, reference, subject, categoryId, categoryTitle, status, statusLabel?, createdAt, updatedAt, lastReplyAt }`;
status keys `open | awaitingSupport | awaitingUser | closed` (Django may override the label; transitions are Django's).
`SupportTicketDetail` adds `participants[]`, `messages[] { author{name, role: user|support, roleLabel}, sentAt, body, attachments[] }`,
`capabilities { canReply, canAttach, canClose, canReopen, replyRestrictionReason }`.
Message bodies render as plain multiline text. Attachment URLs must be short-lived authorized https or
same-site URLs; anything else is not linked. No realtime, polling, edit, delete, close or reopen UI.

Required operations: `getConfiguration`, `listTickets(query)` (server-side search/filter/sort/pagination),
`getTicket(id)`, `createTicket(request, onProgress)`, `reply(id, request, onProgress)`. Ticket IDs, references and
timestamps come from Django. Nothing (patient data, reports, session info) is attached automatically.
Support access also respects `subscription.capabilities.canAccessSupport`.

## Preview fixtures
- Account scenarios (settings header selector, preview only): complete, minimal (no license/photo/password/logo), restricted.
- Support: 6 categories (one disabled), 4 tickets (open, awaiting support, awaiting user, closed), conversations,
  synthetic attachment metadata without URLs. Global preview states cover empty history, denied, error, loading.
- All in memory; selected files are never stored. Preview references use `RC-PREVIEW-*`.

## Architecture corrections in this phase
- Public header keeps a fixed "صفحه اصلی" link (plus the existing sign-in button) only when the content request
  fails; valid CMS navigation, including an intentionally empty menu, is respected.
- CMS route allowlist now: `home, assessments, pricing, login, dashboard, subscription, support`. Registration has no
  route yet. Links never grant access; Django authorizes after sign-in.
- SEO: page titles/descriptions are static in route `head()` because content loads in the browser after hydration.
  Per-page Django SEO, share images and favicon need an owner-chosen delivery (prerender or server-provided head).

## Django must enforce
Account ownership, password verification, secure profile and mobile changes, file validation/scanning and private
storage, ticket ownership, message authorization, capability and subscription rules.

## Unresolved
1. Endpoints, auth transport and error envelope (field-error format).
2. Verification step for first password and for mobile change.
3. Upload transport (multipart vs presigned) and progress reporting.
4. Final ticket statuses/transitions and whether users may close or reopen.
5. Attachment download authorization and URL lifetime.
6. Whether support content is part of the configuration response or the shared content feed.
