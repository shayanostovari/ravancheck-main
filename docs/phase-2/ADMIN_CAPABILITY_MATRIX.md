# Django Admin Capability Matrix

| Area | Management capability | Status and evidence |
|---|---|---|
| Site identity | Brand fields, image previews, contact, business hours, social links, default SEO | Structured forms, format validation, public API coverage; frontend brand fallback preserved |
| Homepage | Existing 12 registry types, ordering, visibility, common copy, images, CTA, repeatable items | Type-restricted editor; existing JSONField/DTO preserved; Admin-to-API test |
| About/contact | About sections, public page SEO and contact form fields | Registry-limited forms with API tests |
| Navigation/announcements | Header/footer links and one-level groups, order/visibility, time windows and optional links | API provides parent IDs; child links render grouped in desktop/mobile/footer; parent deletion protected; safe destination tests |
| Public pages | Title/intro/publish, SEO/canonical/robots, defined pricing/login/blog copy and contact fields | Dedicated forms for supported public pages; unmapped legacy `settings` keys remain preserved |
| Blog | Article metadata, blocks, tags, cover/alt, SEO and publication | Allowlisted content blocks and field validation; public API tested; HTML is not executed |
| Dashboard | Welcome/help copy, notices, page descriptions and cards | Restricted editor; psychologist-owned overview endpoint tested |
| Authentication | Login/register/forgot/reset copy, notices, sections and support links | Structured editor; route allowlist; auth-context tested |
| Legal documents | Versioning, sections, SEO, PDF attachment, publication lock | Sections editor and PDF/API workflow tested; real legal copy requires owner approval |
| Assessments | Category images/alt/approved icons, catalog, versions, questions, options and multi-file import preview/confirm | Draft-only editing with immutable published versions; legacy imports receive stable source IDs; 13 source assessments remain draft/non-executable |
| Plans/discounts | Plan copy/features, prices, discounts and entitlements | Feature-line editor preserves capability fields; public catalog tested; live payment disabled |
| Users/clinics | Users, memberships, capacity and subscription state | Platform-owner access; Django permissions are authoritative |
| Support | Tickets, replies, attachments and status | Privacy-scoped; no live Admin browser review |
| Media | Searchable reusable public raster library, category, alt, size/dimensions, usage tracking and safe deletion | Admin/API test coverage; referenced files cannot be replaced/deleted; restricted public serving; malware scanning remains absent |
| Private data | Patient records, answers and private files | Scoped permissions/endpoints; private content is excluded from public APIs |

Django test-client/API evidence does not substitute for live browser, PostgreSQL-host or deployment verification. No analysis-engine or clinical capability was changed.
