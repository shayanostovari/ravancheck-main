# Remaining Limitations and Owner-host Checks

1. Live Admin browser, SSR/frontend-to-Django HTTP, and responsive/accessibility review were not verified in this host.
2. Current-host PostgreSQL was unavailable; four PostgreSQL-only tests were skipped. Run migration/concurrency checks on an authorized PostgreSQL host.
3. Public media management now includes searchable reuse, usage tracking and reference-safe deletion/replacement; malware scanning is absent. Existing validation checks raster image content/type.
4. Some homepage repeating item shapes do not expose an individual image editor/rendering path; unmapped legacy keys in `PublicPage.settings` remain preserved without dedicated fields until a frontend contract exists. See `DYNAMIC_CONTENT_CONTRACT.md`.
5. The recorded backup covers SQLite only, not private media, and predates the five additive migrations. No restore drill is claimed.
6. Real legal/scientific copy, canonical origin, retention/licensing, and file-retention policies require product-owner decisions.

These limits do not invalidate isolated test DB results, but they are not evidence of live browser, host PostgreSQL or production readiness.

The separate analysis engine, scoring, diagnosis, and clinical recommendations/interpretation were not inspected or connected. Phase 3 was not started; no live payment/SMS, deployment or publication occurred.
