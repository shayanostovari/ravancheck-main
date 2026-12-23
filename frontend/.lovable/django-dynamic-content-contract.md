# RavanCheck — Django dynamic content contract (provisional)

Frontend-only presentation contract for Codex/Django. These are **not** final Django models and no
endpoint path is assumed: the owner configures `VITE_API_BASE_URL` + `VITE_PUBLIC_CONTENT_PATH`
(public) and `VITE_DASHBOARD_OVERVIEW_PATH` (dashboard). Production never falls back to fixtures.

## Code map
| Concern | File |
|---|---|
| CMS presentation schemas (SiteSettings, NavigationItem, Announcement, HomepageSection, ContentItem, MediaAsset, FAQItem, PageIntro, RichTextBlock, ContentPage, Article, ArticleCategory, DashboardContent) | `src/types/content.ts` |
| Public response wire schema + normalized view model (Assessment, AssessmentCategory, plans, pages) | `src/types/public.ts` |
| Shared plan presentation model (public + authenticated) | `src/types/plan.ts` |
| Single mapping point: ordering, visibility, safe links/media, per-item parsing | `src/features/content/adapter.ts` |
| Homepage section registry | `src/features/content/home-sections.tsx` |
| Safe link / image / icon / rich-text renderers | `src/features/content/{links,media,icons,rich-text}.tsx` |
| Preview fixture (dev + `VITE_USE_MOCK_DATA=true` only) | `src/mocks/public-content.ts` |

## Routes
Public: `/`, `/assessments`, `/assessments/$id`, `/pricing`, `/login`.
Private (noindex): `/dashboard`, `/dashboard/assessments[/$id]`, `/dashboard/patients[/$id][/compare]`,
`/dashboard/assignments[/new]`, `/dashboard/results[/$id]`, `/dashboard/subscription[/plans]`,
`/dashboard/payment/result`, `/dashboard/transactions`.

## Public content response (one aggregate object)
```text
{
  site: SiteSettings,
  homepage: { sections: HomepageSection[] },
  pages: { assessments: PageIntro, pricing: PricingPage, login: LoginPage },
  contentPages: ContentPage[],
  categories: AssessmentCategory[],
  assessments: Assessment[],
  plans: PublicPlan[]
}
```
Top-level shape is strict (a malformed root fails closed with an error state). Collections are parsed
item by item: an invalid item is dropped, the rest render.

### Ordering and visibility (every editable collection)
`order: number` (ascending, ties keep response order) and `visible: boolean` (default true).
Hidden items never render. Applies to sections, section items, navigation, social links,
announcements, categories, assessments, plans, comparison rows and FAQs.

### SiteSettings
`siteName, brandNameFa, brandNameEn?, tagline?, footerTagline?, footerNote?, logo?: MediaAsset,
favicon?: MediaAsset, contact { emails[], phones[], address? }, social[] {id,label,url,icon?,order,visible},
headerNavigation: NavigationItem[], footerNavigation: NavigationItem[], copyright?, announcements: Announcement[],
seo { titleSuffix?, defaultDescription?, shareImage? }`.
If `logo` is missing the bundled approved logo is shown.

### NavigationItem / ContentLink destinations
`{ id, label, destination, icon?, order, visible }`, destination is either
`{ type: "route", route: "home" | "assessments" | "pricing" | "login" | "dashboard" | "subscription" | "support" }` or
`{ type: "external", url }` with `https:`, `mailto:` or `tel:` only. Anything else is dropped.
CMS links can never target private routes or grant access.

### MediaAsset
`{ url, alt, width?, height? }`. `url` must be `https://…` or a same-site root-relative path (`/media/…`).
Missing or failed images show the neutral placeholder. Alt text is required for meaningful images.

### HomepageSection
`{ id, type, order, visible, eyebrow?, title?, subtitle?, description?, image?, primaryAction?, secondaryAction?, items: ContentItem[], limit? }`
ContentItem: `{ id, title?, text?, label?, icon?, image?, order, visible }`. Icon keys:
`check, clipboard, file, handshake, grid, link, lock, shield, sparkles, users` (unknown → sparkles).

Supported `type` values (unknown types are skipped):
| type | Uses |
|---|---|
| `hero` | eyebrow/title/subtitle/description/image/actions; items with `label` = footnotes, first item with `title` = floating card |
| `trust` | items (label, icon) |
| `features`, `clinic`, `testimonials` | intro + item cards (title, text, icon) |
| `steps` | intro + numbered items (numbers come from order) |
| `categories` | intro; tiles from `categories` |
| `featuredAssessments` | intro, primaryAction, limit; assessments with `featured: true` (else first N) |
| `plans` | intro, primaryAction, limit; from `plans` |
| `faq` | intro + items (title = question, text = answer) |
| `cta` | title, description, two actions |
| `announcement` | title, description, primaryAction |
Text is rendered as plain text; HTML/JS is never executed.

### Assessment / AssessmentCategory
Category: `{ id, name, description?, image?, order, visible }`.
Assessment: `{ id, code, title, categoryId, description, details, questionCount|null, durationMinutes|null, image?, targetPopulation?, featured, available, order, visible }`.
Unavailable, hidden or orphaned (unknown/hidden category) assessments are not listed. No scoring keys.
Counts shown (e.g. "12 ابزار در 7 دسته") are counts of supplied visible items only.

### PublicPlan → PlanPresentation
`{ id, name, planType: individual|clinic, durationLabel, price: {amount,currency:IRT|IRR}|null, originalPrice?, promotionalLabel?, description, features[], available, recommended, discountEligible, order, visible }`.
No fixed plan count. The authenticated catalog (`SubscriptionPlan` in `src/types/subscription.ts`) is ordered
by `displayOrder` and renders every clinic plan; public and private plan IDs are not assumed to match.

### Pages
PageIntro: `{ eyebrow?, title, description? }`.
Pricing: PageIntro + `note?, comparison? { eyebrow?, title, columns[{id,label}], rows[{id,label,values: {[columnId]: string|boolean|null}, order, visible}] }, faqEyebrow?, faqTitle?, faqs: FAQItem[]`.
Login: PageIntro + `audienceNote?` (newlines preserved). Login remains non-functional until Django auth exists.

### Editorial pages (Phase 8)
About, Contact, Blog, Article, Terms and Privacy are built. Their models (`src/types/editorial.ts`),
the extended rich content blocks, the contact form contract, the legal document model and the `seo`
object are documented in `.lovable/phase-8-public-pages.md`. They are served through `EditorialApi`
(`src/services/editorial-api.ts`), separate from the aggregate public content response; the earlier
placeholder `ContentPage` / `Article` models and `contentPages` were removed in favour of these.

### DashboardContent (optional `content` on the dashboard overview response)
`{ welcomeText?, helpText?, announcements: Announcement[] }`. Statistics, profile, subscription and
capabilities stay in their own typed fields and are never derived from CMS content.

### ClinicDashboardContent (optional `content` on the clinic overview response, Phase 6)
`{ welcomeText?, helpText?, announcements: Announcement[], pageDescriptions?: { overview?, psychologists?,
patients?, assignments?, results?, subscription? }, sections: ContentItem[] }` — sections are optional
informational blocks (`title?`, `text?`, `image?`, `order`, `visible`); unknown page keys are ignored.
Also Django-managed on the same response, in their own typed fields (never CMS free text):
clinic `name`, `logo?` (safe media only), `contact?`; manager display name/photo; membership and
psychologist display data; `statistics` (+ ordered/hideable `additional[]` metrics `{id,label,value,
caption?,order,visible}`); `charts` (`periodLabel?`, `activity[]`, `categories[]`, `psychologists[]`);
`subscription` (name, status, dates, seats, benefits[], notices[], accessMessage?, assignedPsychologists[]; read-only, no purchase or renewal);
list `filters`; support content (same SupportConfiguration as Phase 5). Capabilities, role, read-only
rules and clinic navigation destinations are not CMS-editable. See `.lovable/clinic-phase-6.md`.

## Intentionally static (frontend constants)
- Route paths, URL search keys, enum/status keys, API method names, query keys, capability keys.
- Accessibility labels, validation messages, loading/empty/error states, skip link, menu labels.
- Header "ورود به روانچک" button (core route), catalog filter/search controls, assessment card units.
- Security, privacy and authorization messages; payment/discount state copy (Phase 4).
- Clinical safeguards in `src/features/results/adapter.ts` (score semantics, norm/validity/risk notices).
- Dashboard and clinic sidebar labels/routes (prescribed labels; access comes from backend capabilities).
- Fallback recommended-plan badge text and price-pending label.
- Route `head()` metadata: content is fetched client-side after hydration, so per-page SEO from Django
  needs an owner-approved delivery strategy (prerender or server-provided head) — unresolved.

## Unresolved assumptions
1. Endpoint path(s), versioning, publishing/draft preview and caching headers.
2. Whether public content is one aggregate response or several endpoints (adapter can be split).
3. SEO delivery for initial HTML and social crawlers; favicon/share image application.
4. Canonical mapping between public plan IDs and checkout plan IDs.
5. Authoritative policy claims (unlimited use, no trial, 3-month history, 24-hour links, clinic seats) must be
   supplied by Django copy; preview text mirrors the owner brief only.
6. Media hosting origin (absolute https vs same-site relative), image sizes and aspect ratios.
7. Whether "global" ever includes other locales; formatting is Persian-only today.

## Phase 5 additions
Support categories, priorities, attachment rules, summary counts and editable support content
(description, privacy notice, instructions, FAQs, contact methods, working hours, resources, announcements),
plus account guidance texts, follow the same order/visibility rules. See `.lovable/dashboard-phase-5.md`.
If the content request fails, the public header shows only a fixed home link and the sign-in button.

## Phase 7 additions — patient runner

Full contract: `.lovable/patient-runner-phase-7.md`. Code: `src/types/runner.ts`,
`src/features/runner/adapter.ts`.

- Django Admin manages, per assigned assessment version: title (fa/en), description,
  instructions, estimated minutes, cover image, notices, question text/instructions/image/type,
  required flag, selection limits, option labels/images/alt text, and the order of questions and
  options. No count is fixed in the frontend.
- `RunnerContent` (optional): `completionTitle`, `completionBody`, `help`, `contactNote`.
- Psychologist/clinic name and logo are shown only when included in the access response.
- Static by design: link-state headings, the unsaved-answers warning, validation and submission
  messages, navigation and accessibility labels.
- Unlike public collections, a malformed or unsupported question is never dropped: the whole
  assessment is shown as unavailable.

## Phase 8 additions — editorial pages
- Approved route keys for CMS destinations now include `about`, `contact`, `blog`, `terms`, `privacy`.
- Rich content is a list of typed plain-text blocks (heading, paragraph with link segments, list,
  quote, image, table, callout, approved video); HTML is never accepted.
- Every editorial page model carries an optional `seo` object; see the SEO limitation in the Phase 8 document.

## Phase 9 additions — sign-in pages
Full contract: `.lovable/phase-9-authentication.md`. Code: `src/types/auth.ts`, `src/features/auth/adapter.ts`.

- Django Admin manages, per page (`login`, `register`, `forgotPassword`, `resetPassword`): title,
  description, help text and ordered, hideable notices; plus one optional image, ordered
  informational sections, support links (approved routes or https/mailto/tel) and a contact note.
- Approved route keys for CMS destinations now include `register`.
- Registration options from Django: licence field shown or hidden, optional photo upload settings,
  and whether acknowledgment of the published Terms and Privacy documents is required (with its label
  and document versions).
- Static by design: field labels, validation and security messages, sign-in steps, code length
  source, password rules, roles, role destinations and the `/terms` and `/privacy` links. Content
  can never add a role choice, make the licence mandatory or change verification.
- Missing or unavailable content falls back to fixed headings; the forms keep working.

## Phase 10 additions — final audit
- The consolidated API reference is `.lovable/django-integration-master-contract.md`; the list of
  everything editable in Django Admin is `.lovable/django-admin-requirements.md` (its §17 lists the
  editorial text that is still hardcoded and where each item should come from).
- Removed as hardcoded business values: the "24 hours" link validity sentence (use `expiresAt`), the
  "5 accounts" clinic statement (use plan `features`) and the default plan badge (use `promotionalLabel`).
- `VITE_SITE_URL` supplies the public origin for absolute canonical and `og:url` addresses.
- Site `favicon` and `seo` (title suffix, default description, share image) are accepted by the
  schema but not yet applied to the first HTML response.
