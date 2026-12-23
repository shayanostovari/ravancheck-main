# RavanCheck — Phase 8: public editorial, blog and legal pages

Frontend only. Django Admin owns every piece of content shown on these pages, validates and stores
contact requests, and decides what is published. Nothing here stores data, sends email or calls a
real endpoint. Field names below are a **provisional presentation contract**, not Django models.

## Routes

| Route | File | View |
| --- | --- | --- |
| `/about` | `src/routes/about.tsx` | `AboutPageView` (`features/editorial/about.tsx`) |
| `/contact` | `src/routes/contact.tsx` | `ContactPageView` (`features/editorial/contact.tsx`) |
| `/blog` | `src/routes/blog.tsx` (layout) + `blog.index.tsx` | `BlogPageView` (`features/editorial/blog.tsx`) |
| `/blog/$slug` | `src/routes/blog.$slug.tsx` | `ArticlePageView` (`features/editorial/article.tsx`) |
| `/terms`, `/privacy` | `src/routes/terms.tsx`, `privacy.tsx` | `LegalPageView` (`features/editorial/legal.tsx`) |
| unknown public address | `src/routes/__root.tsx` | 404 inside the shared public header/footer |

All routes are public, work on direct load and refresh, and use the existing `PublicLayout`.
`/dashboard`, `/clinic` and `/assessment/` keep their own minimal not-found screen.
Blog filters live in the address (`?q=&category=&featured=true&page=2`); default values are
stripped so links stay clean. An unknown or unpublished article slug shows an in-page 404.

Header and footer menus are unchanged in architecture: they come from `site.headerNavigation` /
`site.footerNavigation`. New approved route keys for CMS destinations: `about`, `contact`, `blog`,
`terms`, `privacy`. The desktop menu now appears from 1024px (hamburger below), because Django can
add any number of items; labels never wrap and phones under 380px get a compact header.

## Code map

| Concern | File |
| --- | --- |
| Schemas and view models | `src/types/editorial.ts` (rich blocks in `src/types/content.ts`) |
| Mapping, ordering, visibility, safe links/media, SEO | `src/features/editorial/adapter.ts` |
| Rich block normalizing (`normalizeBlocks`) | `src/features/content/adapter.ts` |
| Rich block renderer (`RichText`) | `src/features/content/rich-text.tsx` |
| Service interface, fail-closed adapter, query options, `submitContact` | `src/services/editorial-api.ts` |
| Preview fixtures and scenarios | `src/mocks/editorial.ts` |
| Shared pieces: `QueryState`, `ArticleCard`, `ArticleMeta`, `MediaPlaceholder`, `EditorialPreviewPanel` | `src/features/editorial/ui.tsx` |
| Metadata presentation (`useSeo`, `seoTags`) | `src/features/editorial/seo.ts` |
| Tests | `src/test/editorial.test.tsx` |

Reused, unchanged: `PublicLayout`, `ContentLink`, `ContentImage`, `ContentLoading/Error/Empty`,
`contentIcon`, existing `feature-grid`, `step-card`, `closing-card`, `intro-panel` styles.

## Service interface (`EditorialApi`)

```ts
getAboutPage(): Promise<unknown>
getContactPage(): Promise<unknown>
submitContact({ values: Record<fieldId, string> }): Promise<unknown>
getBlog(): Promise<unknown>                       // hero, categories, featured, sections, cta, seo
listArticles({ search, category, featured, page }): Promise<unknown>
getArticle(slug): Promise<unknown>                // rejects with kind "notFound"
getLegalDocument("terms" | "privacy"): Promise<unknown>
```

Every response is validated and mapped by the adapter before rendering. Errors are
`EditorialApiError` with `kind`: `unavailable | notFound | network | server`. In production
`editorialApi()` returns `unconnectedEditorialApi`, which rejects every call with `unavailable`;
the owner replaces it with the Django implementation. No endpoint paths are assumed.

## Models

Every collection item accepts `order` (number) and `visible` (boolean); hidden items are removed and
the rest sorted. A malformed item is dropped on its own without hiding its siblings.

### Rich content blocks (articles, About text, legal sections)

Plain text only — HTML is never interpreted. Unknown block types are dropped.

| `type` | Fields |
| --- | --- |
| `heading` | `text`, `level` 2 or 3 |
| `paragraph` | `text`, or `segments: [{ text, strong?, url? }]` for bold text and links |
| `list` | `ordered`, `items: string[]` |
| `quote` | `text`, `cite?` |
| `image` | `media: MediaAsset?`, `caption?` |
| `table` | `caption?`, `headers: string[]`, `rows: string[][]` |
| `callout` | `tone: info | note | warning`, `title?`, `text` |
| `video` | `provider: "aparat"`, `videoId` (letters and digits only), `title?` |

Links: only `https:`, `mailto:` and `tel:` survive; others lose the address and keep the text. Web
links open in a new tab with `rel="noopener noreferrer nofollow"`. Video: the frontend builds the
embed address from an approved provider key plus identifier, the frame is sandboxed, and nothing is
requested from the provider until the reader presses «نمایش ویدیو». Add a provider by extending the
schema enum and `VIDEO_EMBED` together.

### About — `{ seo, sections[] }`

Section: `id, type, order, visible, eyebrow?, title?, subtitle?, description?, body[] (rich blocks),
image?, items[] (ContentItem), primaryAction?, secondaryAction?, background: plain|tint|card,
decoration: none|arc`.

Registered `type`s: `hero`, `story` (text + image), `text` (mission, vision, any prose), `features`
(values, capabilities), `steps`, `statistics` (item `title` = value, `label` = caption), `cta`.
Unknown types are skipped. Any number of sections of any type, in any order.

### Contact — `{ seo, intro, instructions?, image?, phones[], emails[], address?, workingHours[], social[], map?, form? }`

`phones/emails/workingHours/social` items: `{ id, label?, value, order, visible }` (social `value`
must be https). `map: { label, url }` is rendered as a link, not an embedded map.

`form: { title?, description?, submitLabel?, fields[] }`; field:
`{ id, type: text|phone|email|textarea|select, label, placeholder?, helpText?, required, maxLength?, options[{value,label}], order, visible }`.
Unsupported types, duplicate ids and selects without options are dropped. With no usable form the
page shows the contact details and an "unavailable" note.

Submission result: `{ status: "accepted", message? }` or
`{ status: "rejected", message?, fieldErrors: { fieldId: text } }`. The success message appears only
for `accepted`. Network and server failures keep the typed values and say the message was not
registered. Frontend checks (required, email/phone shape, max length, select option) are for
usability only. Values stay in component memory.

### Blog

Configuration: `{ seo, hero: {eyebrow?, title, description?}, categories[], featured[], sections: {featured, search, categories, cta}, cta?: {title, description?, action?} }`.
Category: `{ id, slug, name, description?, image?, order, visible }`.
Article summary: `{ id, slug, title, summary?, cover?, category?: {slug,name}, author?: {name, role?, avatar?}, publishedAt?, readingMinutes?, featured, order, visible }`.
List response: `{ items[], page, pageCount, total }` — Django filters, searches and pages; the page
size is Django's.
Article detail = summary + `{ subtitle?, updatedAt?, body[], tags[], tableOfContents?: boolean, shareable, related[], previous?, next?: {slug,title}, seo }`.
The table of contents is built from heading blocks; `tableOfContents` forces it on or off, otherwise
it appears from three headings. Dates are ISO strings shown in the Persian calendar.

### Legal document — `{ seo, title, intro?, version?, effectiveDate?, updatedAt?, sections[], contactNote?, attachment?: {label,url} }`

Section: `{ id, title, body[], subsections[{ id, title, body[], order, visible }], order, visible }`.
Numbering and anchors are generated from position. A section list appears from three sections.
The attachment must be an https or same-site address. The frontend contains no legal wording.

### SEO — `seo` on every page model

`{ title?, description?, canonicalUrl? (https), ogTitle?, ogDescription?, ogImage?: MediaAsset (https), robots? }`
(`robots` accepts only index/noindex/follow/nofollow/noarchive/nosnippet tokens).

## SEO: what is implemented and what is not

- The app is server-rendered (TanStack Start), and each new route server-renders a static Persian
  title, description, Open Graph tags, `og:url` and a self-referencing canonical link.
- Django content, including `seo`, is still loaded **in the browser**, like the rest of the public
  site (project rule: no server-side calls or handlers). `useSeo` then applies Django's title,
  description, canonical, Open Graph and robots values to the open page.
- Limitation: crawlers and link-preview bots that do not run scripts see only the static defaults,
  and article text is not in the server HTML. Browser-side metadata does **not** guarantee indexing.
- Future solution (not built): once the Django API is reachable from the hosting, read
  `getBlog/getArticle/…` in the route `loader` and return `seo` from `head({ loaderData })`. The
  view models and adapter are already shaped for that; only the read location changes.
- Private dashboard, clinic and patient-runner routes keep their `noindex` metadata.

## Media

All images are `MediaAsset { url, alt, width?, height? }` from Django: https or same-site paths
only. Slots: About section image, contact image, category image, article cover, author avatar,
inline article images, Open Graph image. Missing or failed images fall back to a neutral placeholder
without layout shift (covers keep a fixed ratio). The first cover loads eagerly, the rest lazily.
No image is generated, bundled or fetched from an external service; the approved logo is the only
preview image.

## Preview fixtures (`src/mocks/editorial.ts`, development only)

Enabled by the existing public flag (`VITE_USE_MOCK_DATA` / `VITE_PREVIEW_MODE`, development mode
required). A «نسخه نمایشی» panel at the bottom of each page switches scenarios in memory.

- About: complete, optional sections hidden, long text, no image, reordered, service error.
- Contact: complete (successful submission), no optional details with a short form, form
  unavailable, Django validation failure, network failure, server error.
- Blog: 14 articles in 4 categories (plus one hidden category and one hidden article), 2 featured,
  3 pages, long title, missing summary; empty collection; no optional sections; service error.
- Article: every block type, long article, no author/related/cover, very long title, invalid slug.
- Legal (both documents): complete, long, no optional parts, second version, service error.

All text is labelled as sample. Contact details are visibly marked «نمونه نمایشی»; legal text is a
placeholder that states it creates no obligation. Submitted contact values are discarded.

## Known limitations

- No real endpoints, so loading, error and submission behaviour is verified against fixtures only.
- Preview covers are placeholders because no approved images exist yet.
- No newsletter form (it would need storage); only a Django-configured call to action.
- Share controls: copy link and the device share sheet where the browser offers one.
- Map is a link, not an embed.

## Remaining Django integration

1. Implement `EditorialApi` against Django and return it from `editorialApi()` in production.
2. Confirm or adjust the field names above (change only `types/editorial.ts` and the adapter).
3. Provide search, category, featured filtering and paging on the article list.
4. Return `notFound` (404) for unknown or unpublished slugs.
5. Contact submission: validation errors keyed by field id, throttling, spam protection, storage
   and notifications — all server side.
6. Enable the menu entries in site settings; supply approved About copy, contact details, articles,
   images and the final legal texts.
7. Decide whether public reads move to route loaders for server-rendered metadata (see SEO).
