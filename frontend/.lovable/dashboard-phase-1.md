# Psychologist dashboard — Phase 1

## Implemented surface
`/dashboard` is a client-only workspace with private noindex metadata. Existing public pages and login remain unchanged. Shared components include the dashboard shell, responsive sidebar, mobile modal drawer, profile menu, section headers, statistic cards, initials avatars, status indicators, copy-link feedback and sanitized exception states.

## Preview
`.env.development` sets `VITE_DASHBOARD_PREVIEW=true`. Both development mode and this exact flag are required. Fixtures are dynamically imported and contain only synthetic identities, aggregate counts, activity, assignments and patient summaries. Pending example links use `example.invalid`; they are intentionally not usable assessment tokens. Copy success appears only after actual clipboard success. No clinical interpretation, payment, login, SMS, storage or PDF generation is implemented.

The preview menu offers populated, first-use, expired-subscription, permission-denied, error and loading states. These are presentation scenarios, not permissions or expiry calculations. State and query data remain in memory; no persistence or tracking is added. Future-phase actions open explicit unavailable notices rather than broken URLs or simulated saves.

## Django integration boundary
`DashboardApi.getOverview(signal)` is the typed interface, with a Zod-validated presentation DTO. Configure `VITE_API_BASE_URL` and `VITE_DASHBOARD_OVERVIEW_PATH` independently of public content. No endpoint is assumed. The browser adapter accepts an owner-supplied fetch transport; real authentication, CSRF and credential handling await the owner's Django contract. Production without configuration fails closed and never loads fixtures. Django owns record access, status, expiry, counts, capabilities and subscription access messages.

## Remaining
Phases 2–5 from the master specification: catalog, patient records and assignments; results and dynamic reports; subscriptions and transactions; support and settings. The standalone patient runner and clinic manager are outside this phase. No authoritative catalog, clinical scores, answers or payment prices are introduced in Phase 1.
