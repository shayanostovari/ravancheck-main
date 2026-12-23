# Phase 1 — public frontend foundation

Implemented public layout, RTL design tokens, homepage, searchable category-filtered catalog, assessment detail view, subscription presentation and sign-in form presentation. No backend or clinical logic is implemented.

## Preview data
`.env.development` explicitly enables synthetic design fixtures. Both development mode and `VITE_USE_MOCK_DATA=true` are required. The catalog is illustrative, not a complete or authoritative production catalog. Prices intentionally remain null. Sign-in never authenticates or sends an OTP. The owner-supplied approved logo is displayed unchanged through a CDN asset pointer; a reduced copy supplies the favicon. No visual reference has been supplied, and content media use placeholders.

## External Django integration
Configure `VITE_API_BASE_URL` and `VITE_PUBLIC_CONTENT_PATH` only after the owner supplies their endpoint. No endpoint is assumed. The browser adapter validates a `PublicContent` presentation DTO with Zod. Adapt the owner-provided response into this DTO in the centralized service; API failures are rendered as errors and never use mock fallback. Production without configuration displays an explicit unavailable state. All public copy and catalog/plan details can be mapped from Django. Static presentational copy can be added to the DTO when the owner supplies a public-content schema.

Remaining registration/recovery, editorial/policy/contact pages, private dashboards, patient workflows, reports and real Django integration are future increments. Plan purchase is intentionally unavailable without integration; no fake payment or auth success is shown.
