# RavanCheck — project handoff for Django / Codex

Read this first, then `.lovable/django-integration-master-contract.md` (what to implement) and
`.lovable/django-admin-requirements.md` (what must be editable). `AGENTS.md` holds the standing
architecture rules. Older phase documents remain as detailed background.

The frontend is complete as a presentation layer. It has never talked to a real backend.
"Ready for handoff" means ready for integration work, not ready for production.

## 1. Stack

- React 19, TypeScript (strict), TanStack Start 1 with TanStack Router (file routes) and
  TanStack Query 5, Vite 8, Tailwind CSS 4 (tokens in `src/styles.css`), Zod 4, Radix UI
  primitives (`src/components/ui`), Recharts, Vitest + Testing Library.
- Deployed as a server-rendered app on a Cloudflare Worker (Nitro). Public routes are
  server-rendered; `/dashboard`, `/clinic` and `/assessment/$token` are client-only (`ssr: false`).
- Persian only, RTL, Vazirmatn, light mode only.
- There is no backend code, no database and no server function in this repository, and there
  must not be: Django owns all of it.

## 2. Commands

| Task | Command |
| --- | --- |
| Install | `bun install` |
| Develop | `bun run dev` |
| Unit tests | `bunx vitest run` (245 tests, 15 files) |
| Type check | `tsc -b --noEmit` equivalent used by the platform (`oj typecheck -b --noEmit`) |
| Production build | `bun run build` → `dist/` |
| Lint | `bun run lint` |

## 3. Environment variables (all `VITE_*`, all public)

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Django origin for the two existing `fetch` reads |
| `VITE_PUBLIC_CONTENT_PATH` | Path of the public content response |
| `VITE_DASHBOARD_OVERVIEW_PATH` | Path of the dashboard overview response |
| `VITE_SITE_URL` | Public site origin; makes canonical and `og:url` absolute |
| `VITE_PREVIEW_MODE` | `true` turns every fixture area on — development mode only |
| `VITE_USE_MOCK_DATA`, `VITE_DASHBOARD_PREVIEW`, `VITE_CLINIC_PREVIEW`, `VITE_RUNNER_PREVIEW`, `VITE_AUTH_PREVIEW` | Per-area overrides (`true` / `false`) |

Never put a secret in a `VITE_*` variable: they are compiled into the browser bundle.

## 4. Folder structure

```text
src/
  routes/            file routes (57 route files); thin: head(), search validation, one feature component
  features/
    public/ content/ editorial/   public site, CMS section registry, rich text, About/Contact/Blog/Legal
    auth/                         sign-in, registration, recovery, session guard, logout (own AGENTS.md)
    shell/                        AppShell, AppScope, role helper shared by both private areas
    dashboard/ workspace/ results/ subscriptions/ support/ settings/   psychologist area
    clinic/                       read-only clinic manager area
    runner/                       patient assessment runner
  services/          one file per API area: interface provider, fail-closed adapter, query options
  types/             DTOs, Zod schemas, error classes, API interfaces
  mocks/             synthetic fixtures (development only, never in production bundles)
  config/            preview flags, API base/path, site origin
  components/ui/     shadcn-style primitives;  components/layouts/public-layout.tsx
  lib/               head helpers, digits, file rules, error reporting
  test/              all unit tests
```

## 5. Routing

- Public: `/`, `/assessments`, `/assessments/$id`, `/pricing`, `/about`, `/contact`, `/blog`,
  `/blog/$slug`, `/terms`, `/privacy`, plus a shared 404.
- Account: `/login`, `/register`, `/forgot-password`, `/reset-password` (noindex).
- Psychologist: `/dashboard` and children (assessments, patients, assignments, results,
  subscription, payment result, transactions, support, settings).
- Clinic manager: `/clinic` and children (psychologists, patients, assignments, results,
  subscription, settings, support).
- Patient: `/assessment/$token`.
- List filters, sort, page, tabs and wizard steps live in URL search parameters.

## 6. API adapter architecture

For each area: `types/<area>.ts` declares the interface and DTOs; `services/<area>-api.ts`
exports a provider function returning that interface. To connect Django, implement the interface
with real requests and return it from the provider in place of `unconnected…Api`. Screens,
query keys and tests do not change.

- Mapping from Django field names belongs in the adapters only:
  `features/content/adapter.ts`, `features/editorial/adapter.ts`, `features/auth/adapter.ts`,
  `features/results/adapter.ts`, `features/runner/adapter.ts`, `features/clinic/adapter.ts`.
- Errors: throw the area's error class with the right `kind` (master contract §1.3).
- Never add a fallback to fixtures on failure.
- Query key prefixes: `["auth"]`, `["dashboard"]`, `["workspace"]`, `["subscription"]`,
  `["account"]`, `["support"]`, `["clinic", …]`, `["editorial"]`, `["public-content"]`.
  Logout clears everything; a blocked session clears everything except `["auth"]`.

## 7. Preview mode

- `previewEnabled(development, areaFlag, masterFlag)` in `src/config/preview.ts`: false whenever
  the build is not a development build.
- Every `import("@/mocks/…")` sits directly behind a literal `import.meta.env.DEV` check, so a
  production build contains no fixture module. A unit test (`preview-mode.test.ts`) enforces the
  source rule; searching the built `dist/` for fixture strings confirmed the result.
- Preview-only UI (scenario switchers, sample notices) renders only when the area's preview flag
  is on.
- Do not deploy a build made with `NODE_ENV=development`: that is the one way to turn
  `import.meta.env.DEV` on.

## 8. Authentication presentation and roles

- `authService` wraps `AuthApi`; unreadable or unconfirmed answers are errors.
- `/dashboard` and `/clinic` call `requireAccess` in `beforeLoad`: session first, data second.
  States: granted, sign-in redirect, expired, denied, restricted, outage, not connected.
- Role (`psychologist` | `clinicManager`) comes only from `getSession()`; destinations after
  sign-in go through `destinationAfterSignIn` (own area only).
- Codes, passwords and recovery/registration contexts live in component memory or
  `flowMemory`; never storage, URL or logs.
- `LogoutDialog` clears caches only after a confirmed logout.
- The patient runner has no guard, session call or return path.
- All of this is presentation. Django must authorize every request.

## 9. Assessment runner

`/assessment/$token` → `openAssessment(token)` → one of the link states or a valid assessment.
One question per screen (`single_choice`, `multiple_choice`, `image_choice`), answers in
component state only, back navigation allowed, confirmation, `submitAssessment` once, completion
only after `accepted`. A malformed or unsupported question blocks the whole assessment. Unknown
submission outcome → "check status" re-opens the token. Details: `patient-runner-phase-7.md`.

## 10. Clinical report renderer

`normalizeReport` (`features/results/adapter.ts`) is the only reader of the analysis payload
(`clinician_contract` plus legacy top-level fields; the contract wins). Five tabs: summary,
scores and charts, clinical analysis, answers, scientific information. It renders supplied raw,
corrected and standard scores, validity scales, interpretation blocks, suggestions and notices;
it never totals, thresholds, grades or diagnoses, and treats `null` as unavailable. Fixed safety
notices stay in code. PDF is downloaded from Django. Details: `dashboard-phase-3.md`.

## 11. Dynamic content and media

- Public content: one normalised response (`normalizePublicContent`) feeding site settings,
  menus, announcements, homepage section registry, page intros, plans, FAQs, catalogue.
- Editorial pages, sign-in pages, support help, clinic and dashboard content each have their own
  response and normaliser. Hidden items are dropped, `order` is respected, unknown section types
  are skipped, unsafe links and media are removed, HTML is never interpreted.
- Media: `MediaAsset { url, alt, width?, height? }`, https or same-site paths only, rendered by
  `ContentImage` with neutral fallbacks. The bundled approved logo is the only image in the repo.

## 12. Known limitations

- No real backend connection anywhere except the two configurable `fetch` reads.
- Django content and SEO are not in the first HTML response (see the audit, "SSR and SEO").
- Muted text colour of the approved palette is below WCAG AA contrast on light backgrounds.
- Some secondary lists (patient fields, categories, support configuration) show nothing rather
  than an error when their request fails.
- Typed responses of account, workspace, results and subscription are not validated at runtime.
- Unused template dependencies (`date-fns`, `@hookform/resolvers`) and a few unused CSS blocks remain.

Full list with severities: `.lovable/production-readiness-audit.md`.

## 13. Recommended Django implementation order

1. Project foundation: custom user (mobile username), roles, session transport, CSRF, CORS.
2. Authentication API (codes, password, registration, recovery, session, logout) + rate limits.
3. Site settings and public content response; About, Contact, Blog, Legal, sign-in content.
4. Assessment catalogue, categories, questions, options, images (Admin-managed).
5. Patients, documents and assignments with one-time links.
6. Patient runner open/submit with idempotent, single-use submission.
7. Scoring, analysis and the report payload; PDF generation.
8. Plans, quotes, discounts, payment provider, verification, transactions.
9. Clinic organisation, seats, manager read scopes, clinic subscription administration.
10. Support tickets, account settings, protected media.
11. Server-side metadata for public pages, sitemap, security headers, end-to-end tests.
