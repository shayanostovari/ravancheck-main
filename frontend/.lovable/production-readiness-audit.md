# RavanCheck — Phase 10 frontend audit

Final frontend audit before Django integration. Scope: frontend code and documentation only.
This is **not** a statement that the product is production-ready: that needs the Django
implementation, integration testing, a security review, deployment configuration and
end-to-end tests.

## 1. Result

No critical frontend defect remains open. Fourteen defects were fixed in this phase (section 4).
Open items are listed in section 5; none blocks backend integration.

## 2. Inventory

57 route files (54 distinct addresses exercised in the browser), 67 feature and layout component
files, 46 UI primitives, 11 service modules, 12 fixture modules, 15 test files.

| Area | Implemented | Notes |
| --- | --- | --- |
| Public: home, catalogue, assessment detail, pricing, about, contact, blog, article, terms, privacy, 404 | Yes | Content from Django responses; static metadata only in first HTML |
| Account: login (code and password), register, forgot password, reset password | Yes | Presentation only |
| Psychologist: overview, library and detail, patients and profile, assignment wizard and list, results, report (5 tabs), answers, PDF download states, comparison, subscription, plans and checkout, payment result, transactions, support (list, new, conversation), settings (profile, security, branding) | Yes | Payment start is disabled until Django provides a session |
| Clinic manager: overview, psychologists and detail, patients and profile, assignments, results, report, comparison, subscription (read-only), settings (profile, security), support | Yes | No write, purchase or link controls |
| Patient runner: introduction, single / multiple / image questions, navigation, confirmation, submission states, completion, invalid / expired / completed / revoked / unavailable / temporary / network states | Yes | |

Missing or incomplete by design (documented, not defects): no ticket close/reopen action
(capability fields exist, no operation), no patient delete, no clinic checkout, no "already
signed in" redirect on `/login`, no sitemap.

Duplicates found: three assessment shapes and three subscription shapes across areas (master
contract §5); digit conversion existed three times (now one helper).

## 3. Checks performed

| Check | How | Result |
| --- | --- | --- |
| Unit tests | `bunx vitest run` | 245 passed, 15 files, 0 failed |
| Type check and production build | platform typecheck, `bun run build` | Passed |
| Every address at 1280, 768, 390, 320 px | Browser crawl of 54 addresses × 4 widths: overflow, console errors, failed requests, broken images, missing `alt`, single `h1`, `lang`/`dir`, robots metadata | Clean after fixes; only the expected 404 response of the not-found test address |
| Direct load and refresh | Each address was opened directly | Passed |
| Assignment creation | Browser: assessment → patient → confirm → link created | Passed |
| Report detail | Browser: all five tabs, keyboard arrow navigation between tabs, PDF control present | Passed |
| Result comparison | Browser: page renders with its safety notice | Passed |
| Checkout | Browser: quote, valid and expired sample discount codes, payment button stays disabled with an honest notice | Passed |
| Contact form | Browser: validation, then accepted submission message | Passed |
| Blog share | Browser: copy link writes the article address | Passed |
| About: long text, reordered, optional hidden, no image | Browser, with overflow check | Passed |
| Runner leave warning | Browser: no prompt before answering; browser leave prompt after an answer | Passed |
| Keyboard-only sign-in | Browser: type, Enter, code, Enter → dashboard; tab order and visible focus on the password form | Passed |
| Profile image picker | Browser with a real local PNG: preview shown, removal, PDF rejected | Passed |
| Clinic restricted states | Browser: denied, error, restricted reports, expired; no write or purchase wording on five clinic pages | Passed |
| Dialog focus | Browser: focus moves in, stays in, Escape closes, focus returns | Passed |
| Mobile drawers | Browser at 390 px: dashboard drawer and public menu open/close, `aria-expanded` | Passed |
| Reduced motion | Browser with reduced-motion preference: transitions disabled | Passed |

Not checked: real screen-reader software, real mobile devices, browsers other than Chromium,
performance under real data volumes, anything involving a real backend.

## 4. Defects fixed in this phase

| # | Severity | Defect | Fix |
| --- | --- | --- | --- |
| 1 | High | Fixture modules (sample accounts, patients, reports, payments, tokens, sign-in preview) were emitted into the production build as loadable files, although never executed | Every fixture import now sits behind a literal `import.meta.env.DEV` check; the bundler removes them. Verified by searching the build output; enforced by a unit test |
| 2 | High | Patient assessment token could reach error telemetry through the page path | Path is reported as `/assessment/[redacted]` |
| 3 | Medium | Payment result page read a `scenario` from the address even outside preview and always showed "sample data" wording | Outside preview only Django's opaque `reference` is used as a lookup key; scenario links and sample wording are preview-only; no reference → neutral state |
| 4 | Medium | Fixed business values in copy: "24 hours" link validity, "5 accounts" clinic statement, default "پیشنهاد روانچک" badge | Removed; expiry comes from Django's `expiresAt`, badges only from `promotionalLabel` |
| 5 | Medium | `og:url` was relative; four public pages had no canonical address | Canonical on every public page; absolute canonical and `og:url` when `VITE_SITE_URL` is set |
| 6 | Medium | `robots.txt` allowed crawling of private areas and patient links | Private areas, account pages and `/assessment/` are disallowed |
| 7 | Medium | Local file checks were missing or bypassed by drag-and-drop (profile photo, report logo, patient documents, ticket attachments) | One shared usability check against Django's rules for picker and drop |
| 8 | Medium | Patient mobile validation rejected Arabic-Indic digits | Shared digit helper |
| 9 | Medium | Dashboard activity chart had no text alternative | Hidden data table added |
| 10 | Medium | Hidden chart table caused 3 px horizontal overflow on `/clinic` at 320 px | Hidden wrapper instead of a hidden table |
| 11 | Low | Ten data tables had no accessible name | `aria-label` added |
| 12 | Low | Assessment detail page title contained the raw identifier | Neutral static title |
| 13 | Low | Preview-only sample code and token lists remained in production bundles as inert text | Removed from production bundles |
| 14 | Low | Unused sign-in panel styles | Removed |

One existing test assertion was changed: it expected the relative `og:url` that defect 5 corrected.
No test was deleted.

## 5. Open items

| Severity | Item | Recommendation |
| --- | --- | --- |
| Medium | Muted text (#71817D) contrast is 3.71:1 on Warm Ivory and 4.09:1 on white; WCAG AA needs 4.5:1 for small text. It is part of the approved palette, so it was not changed | Owner decision: a slightly darker muted tone (about #5E6E6A) would pass |
| Medium | Django content and SEO are not in the first HTML response (section 7) | Decide the server-rendering approach during integration |
| Medium | When a secondary request fails (patient fields, categories in filters, support configuration), the control is shown empty or disabled without an error message | Add local error and retry states during integration |
| Medium | Account, workspace, results and subscription responses are not validated at runtime | Validate in the transport or add schemas |
| Low | Rich-text tables without a header row render without header cells | Require a header row in Django Admin |
| Low | Private-area block states are written to the browser console by the framework error boundary (block type only) | Acceptable; no personal data |
| Low | Unused dependencies `date-fns`, `@hookform/resolvers`; unused CSS blocks (`.hero-content`, `.hero-media`, `.step-item`, `.closing-band`, `.dash-subscription-state`); repeated date and number formatters | Clean up when convenient; left to avoid risk |
| Low | The page layout of sign-in pages widens when side content arrives | Server-render the content or reserve space |
| Low | Recharts chunk is about 368 kB before compression, loaded only on chart pages | Acceptable; revisit if needed |
| Info | Remaining hardcoded editorial text | Listed in `django-admin-requirements.md` §17 |

## 6. Preview and production separation

Flags: `VITE_PREVIEW_MODE` (all areas) and `VITE_USE_MOCK_DATA`, `VITE_DASHBOARD_PREVIEW`,
`VITE_CLINIC_PREVIEW`, `VITE_RUNNER_PREVIEW`, `VITE_AUTH_PREVIEW`.

Fixtures: `src/mocks/public-content`, `editorial`, `auth`, `dashboard`, `workspace`, `results`,
`subscription`, `account`, `support`, `clinic`, `clinic-account`, `runner` — sample accounts,
patients, reports, payments, transactions, assessments, tokens and sign-in scenarios.

Isolation, three layers:

1. `previewEnabled` returns false unless the build is a development build, whatever the flags.
2. Each fixture import is behind a literal `import.meta.env.DEV` check, so production bundles do
   not contain the fixture modules at all. Verified: the strings of sample names, mobile numbers,
   preview tokens, sample payment references and sample discount codes are absent from `dist/`.
3. Production providers return fail-closed adapters: every call rejects with "not connected".

Consequences in production today: no sign-in or registration can succeed, no session exists, no
private area renders data, no payment or payment result can be shown, no assessment token is
accepted, and there is no sample account. The Phase 9 convenience that keeps `/dashboard` and
`/clinic` reviewable after a refresh lives entirely inside the fixture module and its guarded
import, so it does not exist in a production build.

The only way to enable preview in a deployed build is to build with `NODE_ENV=development`.
Do not do that.

## 7. SSR and SEO

- Rendering: public and account routes are server-rendered by TanStack Start on a Cloudflare
  Worker; `/dashboard`, `/clinic` and `/assessment/$token` are client-only. There is no static
  prerendering.
- First HTML response of public pages (checked with plain HTTP requests): static title,
  description, Open Graph title/description/type, Twitter card and canonical — but **no page
  content and no Django metadata**. Content is requested by the browser after load, and Django
  `seo` values are applied in the browser by `useSeo`.
- Therefore: crawlers that do not run scripts see only the static shell. Browser-applied
  metadata is not a guarantee of indexing, and link previews will use the static values.
- Private, account and patient pages send `noindex` in their first HTML and are disallowed in
  `robots.txt`. Neither is access control.
- No sitemap exists; it should be generated from Django data.

Recommended approach (no framework change): read Django content in route loaders through a
server-side function so that content and metadata are in the first response, and build `head()`
from loader data. This requires the owner's approval of server-side calls from the frontend
host to Django and a reachable Django API. Until then set `VITE_SITE_URL` so addresses are absolute.

## 8. Security review of the frontend

Verified in code:

- No HTML injection: rich content is typed blocks rendered as elements; no `dangerouslySetInnerHTML`
  outside UI primitives.
- Links: only approved route keys or `https:` / `mailto:` / `tel:`; new tabs use `noopener`.
- Media: `https:` or same-site paths only; video only from an approved provider with a sandboxed frame, loaded on user action.
- Return addresses after sign-in are limited to the confirmed role's own area.
- Patient tokens: client-only route, `no-referrer`, not cached, not in return paths, not in telemetry.
- No use of `localStorage`, `sessionStorage` or cookies for credentials; codes, passwords and
  contexts are memory only.
- Private caches are cleared on confirmed logout and on any non-granted session answer.
- Sign-in error messages are fixed and neutral.

Required from Django (none of this is implemented or verified by the frontend): session and
cookie security (Secure, HttpOnly, SameSite), CSRF, CORS, session expiry and invalidation,
authorization and role isolation on every request, per-psychologist patient data scoping, clinic
manager read scopes, protected media and PDF access, upload validation and scanning, rate
limits, code expiry and attempt limits, uniform answers against account enumeration, idempotent
and single-use assessment submission, one-time token completion, `no-store` on private
responses, `Referrer-Policy: no-referrer` on token pages, and security headers (CSP, HSTS).

## 9. Accessibility

Passed in the browser: keyboard sign-in, tab order, visible focus, dialog focus trap and
return, drawers, reduced motion, single `h1` per page, `lang="fa"` and `dir="rtl"`, images with
`alt`, labelled form fields, status and alert roles on messages, code field with one-time-code
autofill, password show/hide with pressed state, named tables, text alternatives for charts.

Open: muted text contrast (section 5); no test with real assistive technology.

## 10. Handoff readiness

Ready for Django integration work against `.lovable/django-integration-master-contract.md`.
Not production-ready until the backend exists and the items in sections 5, 7 and 8 are addressed.
