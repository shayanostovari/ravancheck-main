# RavanCheck — what Django Admin must manage

Everything below must be addable, editable, hideable, reorderable or removable in Django Admin
without a frontend change. Field names are the frontend's presentation names (provisional; see
the master contract, Part B). Collections never have a fixed length in the frontend.

Conventions for every editable collection: `order` (number), `visible` (boolean), optional fields
may be missing, long Persian text is supported, images are optional unless stated.

## 1. Site settings

- `siteName`, `brandNameFa`, `brandNameEn`, `tagline`, `footerTagline`, `footerNote`, `copyright`.
- `logo` and `favicon` (image + alt). When the logo is absent the bundled approved logo is used;
  the favicon field is accepted but not yet applied.
- `contact`: `emails[]`, `phones[]`, `address`. `social[]`: id, label, url, icon, order, visible.
- `seo`: `titleSuffix`, `defaultDescription`, `shareImage` (accepted but not yet applied to the
  first HTML response; see the audit).
- Announcements: title, text, tone, optional link, order, visibility.

## 2. Navigation

- Header menu and footer links: label, destination, order, visibility.
- A destination is either an approved route key (`home`, `assessments`, `pricing`, `login`,
  `register`, `about`, `contact`, `blog`, `terms`, `privacy`, `dashboard`, `subscription`,
  `support`) or an `https:` / `mailto:` / `tel:` URL. Anything else is dropped.

## 3. Homepage sections

Ordered list of typed sections rendered through a fixed registry. Registered `type` values:
`hero`, `trust`, `features`, `steps`, `categories`, `featuredAssessments`, `plans`, `clinic`,
`faq`, `testimonials`, `cta`, `announcement`. Per section: id, type, order, visible, eyebrow,
title, subtitle, description, image, primaryAction, secondaryAction, items (id, title, text,
label, icon, image, order, visible), limit. Unknown types are skipped. Testimonials must be real
and supplied by the owner; none are invented.

## 4. Public pages

- Page intros (eyebrow, title, description) for catalogue and pricing; pricing comparison table.
- About: ordered sections (intro, mission, vision, values, capabilities, how it works,
  statistics, call to action) with rich text, images, feature and statistic collections.
- Contact: contact details, instructions, optional map location, social links, and the contact
  form definition (fields: id, type text/phone/email/textarea/select, label, placeholder,
  required, order, options, help text). Received submissions are stored and handled in Django.
- FAQs: question, answer, order, visibility.
- Sign-in pages (`login`, `register`, `forgotPassword`, `resetPassword`): title, description,
  help text, notices; optional image, informational sections, support links, contact note;
  switches for code sign-in, password sign-in, registration and recovery.

## 5. Blog

- Blog configuration: hero title and description, articles per page, visible sections, optional
  call to action, SEO.
- Categories: name, slug, description, image, order, visibility.
- Authors: name, role, photo.
- Articles: slug, title, subtitle, excerpt, cover image, category, author, tags, publication and
  update dates, reading minutes, featured flag, shareable flag, visibility, related articles,
  previous/next, body as typed blocks (heading, paragraph with links, list, numbered list, quote,
  image with caption, table, callout, approved video), SEO.

## 6. Legal content

Terms and Privacy documents: title, introduction, sections and subsections (rich blocks),
version, effective date, last updated date, contact note, optional attachment, SEO.
The registration acknowledgment (required or not, label, document versions) is configured here too.

## 7. Assessments

- Categories: name, description, order, visibility. (About 9 today; not fixed.)
- Assessments (about 50 today; not fixed): Persian and English title, short name, description,
  application, instructions, category, question count, estimated minutes, image, featured flag,
  availability, public detail content, scientific information.
- Versions of an assessment, so issued links keep the version they were created with.
- Questions: text, instructions, image + alt, type (`single_choice`, `multiple_choice`,
  `image_choice`), required flag, minimum and maximum selections, order.
- Options: label, image + alt, order.
- Runner texts: completion title and body, help text, contact note.
- Scoring keys, norms, cut-offs and interpretation rules are backend configuration and are never
  sent to the patient runner.

## 8. Plans, pricing and discounts

- Plans (today: individual 1, 2, 3 and 6 months, and one clinic plan — not fixed in code): name,
  duration label, description, features, price, original price, currency unit, promotional label,
  recommended flag, account type, availability, order.
- Checkout texts and policy notes the owner wants editable.
- Discount codes: code, type and amount, validity window, usage limits, applicable plans, state.
  The frontend only displays Django's validation result and quote.
- Payment provider configuration and return address.

## 9. Subscription administration

- Individual subscriptions: view, activate, extend, expire, with the history-access period.
- Clinic subscriptions: created, activated, renewed and ended **only** here. No clinic purchase,
  renewal or transaction exists in the frontend.
- Subscription capabilities returned to the frontend (create assessment, register patient, edit
  patient, upload documents, view results, download PDF, purchase, renew).

## 10. Clinics and membership

- Clinic: name, logo, contact details, description.
- Manager account: created and linked to the clinic here; separate from the psychologist seats.
- Psychologist seats (four in the current clinic plan; the number is Django's) and member
  assignment or removal. No invitation, removal or role control exists in the frontend.
- Manager capabilities, each an explicit Django flag (exact names in the master contract,
  Part B §10): viewing psychologists, patients, patient contact details, assignments, results,
  answers, comparison, PDF download, documents, subscription and support access.
- Clinic page descriptions and notices.

## 11. Accounts

- Users by mobile number; role assignment (psychologist, clinic manager, administrator).
- Account restriction and reactivation; password reset by staff if wanted.
- Profile fields: first name, last name, licence number (optional), photo; personal report logo.
- Upload rules shown to users: accepted types, maximum size, restriction texts.
- Password requirement texts.

## 12. Support configuration

- Ticket categories (title, description, order, visibility, availability) and priorities.
- Attachment rules (accepted types, maximum files, maximum size).
- Help content: description, privacy notice, instructions, FAQs, contact methods, working
  hours, resources, announcements.
- Ticket handling: view, reply, change status.

## 13. Dashboard content

Psychologist dashboard: `welcomeText`, `helpText`, `announcements[]`. Clinic area: page
descriptions and notices inside the clinic overview response.

## 14. SEO metadata

Per public page and per article / assessment: SEO title, meta description, canonical URL, Open
Graph title, description and image, robots directive. See the audit for how these reach the page.

## 15. Media

- Public images (logo, section images, covers, authors, category and assessment images, question
  and option images) with alt text and, ideally, width and height.
- Protected files (patient documents, report PDFs, ticket attachments, profile photos if private)
  served only to authorized sessions.
- Accepted by the frontend: `https://` URLs or same-site paths starting with `/`.

## 16. Intentionally not editable (fixed in code)

Field labels, button labels, validation and error messages, security and sign-in messages,
loading and empty states, accessibility labels, dashboard navigation, sign-in steps, role
destinations, and the fixed clinical safety notices in reports and comparisons.

## 17. Hardcoded content still in the frontend

Candidates for future Django fields. None blocks integration.

| Where | What | Suggested source |
| --- | --- | --- |
| `src/routes/*` `head()` and `src/routes/__root.tsx` | Static page titles and descriptions used in the first HTML response | Server-rendered Django SEO (see audit) |
| `src/lib/page-head.ts` | Title suffix "\| روانچک" | `site.seo.titleSuffix` |
| `features/public/plan-price.tsx` | "قیمت به‌زودی / اعلام از سوی روانچک" when a price is missing | Plan field or hide the block |
| `features/editorial/blog.tsx`, `article.tsx` | Section headings "مقاله‌های منتخب", "همه مقاله‌ها", "مقاله‌های مرتبط" | Blog configuration |
| `features/dashboard/overview.tsx` | Welcome heading and the "next assessment" call-to-action text | Dashboard content |
| `features/workspace/*`, `features/results/directory.tsx`, `features/subscriptions/*`, settings routes | One-line page descriptions and short guidance | Per-page description fields |
| `features/subscriptions/plans.tsx` | Statements that all individual plans share the same access, and the clinic membership policy note | Plan catalogue notes |
| `features/clinic/subscription.tsx` | Notices that activation and renewal are done by RavanCheck administration | Clinic content |
| `features/runner/screens.tsx`, `runner.tsx` | Default completion text and the image-question fallback sentence | Runner content / question text |
| `features/auth/layout.tsx`, `register.tsx` | Default page headings and the fallback acknowledgment sentence | Sign-in content (already supported) |
| `features/shell/app-shell.tsx`, dashboard and clinic layouts, runner header | Brand name and sidebar captions | Site settings |

Removed in Phase 10 because they were business values: the fixed "24 hours" link validity text,
the fixed "5 accounts" clinic statement and the default "پیشنهاد روانچک" plan badge.
