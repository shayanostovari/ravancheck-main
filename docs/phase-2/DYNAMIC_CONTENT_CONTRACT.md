# Dynamic Content Contract

## Source of truth

- Page model: `content.PublicPage`; homepage sections are stored in `content`.
- Public API: `GET /api/v1/public/content/`, key `homepage.sections`.
- Frontend consumer: schema in `frontend/src/types/content.ts`, normalization in `frontend/src/features/content/adapter.ts`, registered renderers in `home-sections.tsx`.
- Phase 2 Admin forms store structured edits in the existing field/shape. Only new site contact/business-hours fields required additive migrations; existing DTO/API shapes remain compatible.

## Registered homepage types

`hero`, `trust`, `features`, `steps`, `categories`, `featuredAssessments`, `plans`, `clinic`, `faq`, `testimonials`, `cta`, `announcement`.

Common editable fields include `id`, `type`, `eyebrow`, `title`, `subtitle`, `description`, `image {url, alt}`, actions, `items`, `limit`, `order`, and `visible`. Unknown existing JSON properties are preserved when the editor updates an object.

## Safe destinations

Destinations use `{type:"route", route:<approved key>}` or `{type:"external", url:<https/mailto/tel>}`. Internal keys are allowlisted; the CMS does not grant authorization. `javascript:`, `data:` and protocol-relative URLs are rejected. The frontend also fails closed.

## Publication and cache

Only `published=true` pages are exposed by public APIs. The public content endpoint uses a 60-second cache and 120-second stale-while-revalidate window. Public responses do not include raw/private assessment files or patient answers.

## Admin form coverage and limits

- Homepage/about: restricted registered section types and supported fields; old/unknown data is preserved.
- Public pages: title, intro, publish, SEO/canonical/robots, supported page copy, pricing comparison, blog hero/section/CTA settings and contact form fields.
- Navigation/announcements: route-allowlisted or HTTPS/email/tel destinations; navigation supports one child level, serializes `parentId`, and prevents deleting a parent with children.
- Articles: allowlisted text/image/video blocks, tags, cover alt and SEO. User HTML is not executed.
- Dashboard/auth editorial: structured copy, cards, notices and links.
- Site settings: brand, contacts, business hours and social links.
- Legal documents: sections/SEO with the existing publication lock.

Unmapped legacy `PublicPage.settings` keys are preserved on save but have no dedicated editor until a frontend contract exists. The public media library supports search, category filtering, raster validation, alt text, dimensions/size, reference tracking and deletion/replacement protection; malware scanning is not included. Admin-to-API behavior was verified through Django test client; live SSR HTTP, Admin browser review and current-host PostgreSQL were unavailable. Four PostgreSQL-only tests are skipped on SQLite. Rich content remains block/plain-text based; HTML is not executed.
