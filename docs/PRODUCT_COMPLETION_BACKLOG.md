# Product completion backlog before accepting real customers

Phase-by-phase implementation evidence and current status are recorded in `docs/RAVANCHECK_PRODUCT_COMPLETION_REPORT.md`.

This backlog consolidates unfinished product and operational capabilities recorded in the roadmap and B12 validation. It is not approval to deploy, enable providers, publish clinical content, or use real patient data. Each gate needs its own owner approval and evidence.

## P0 — release blockers

### Clinical content and assessment governance

- Obtain rights and clinical review for every customer-facing instrument, question set, category description, and any claimed use.
- Define and validate the scoring, interpretation, report, and review methods with qualified clinical owners. Keep the separate analysis engine disconnected until this work is approved and independently tested.
- Add versioning, migration, correction, and withdrawal procedures for assessment content and results. Ensure historical results remain tied to the exact approved version.
- Verify assessment delivery, token lifecycle, answer integrity, result visibility, and deletion/retention with approved clinical test cases. Do not fabricate results.
- Approve any PDF/report format, language, accessibility, and wording before enabling generation.

### Privacy, legal basis, and customer terms

- Replace unpublished `/privacy` and `/terms` placeholders with owner- and counsel-approved documents before registration or patient data collection.
- Define lawful purpose, consent and acknowledgement versions, retention/deletion, export/correction requests, incident notification, and processor/vendor terms.
- Confirm whether public registration is permitted and explicitly set its production configuration. Keep it disabled until the registration, identity verification, legal-document, and abuse controls are accepted.
- Approve public content, pricing, service claims, support commitments, and business identity. Do not infer missing prices or clinical claims from preview copy.

### Authentication and account security

- Select and validate a real SMS/OTP provider, including delivery, throttling, abuse handling, sender identity, outage behavior, and recovery. No provider is connected currently.
- Complete production login, password recovery, account verification, lockout, session lifetime/revocation, CSRF, secure-cookie, and administrator access acceptance on the exact release configuration.
- Decide administrator MFA and emergency account recovery; implement and test the approved policy before broad staff access.
- Keep auth and session responses private and uncached. Retest cross-account SSR, browser cache, and direct-route access with distinct synthetic roles.

### Payment and subscription operations

- Select a payment provider and complete its security and business review before connection.
- Implement and verify signed webhooks, idempotency, retries, reconciliation, refunds/cancellations, failure states, audit records, and subscription entitlement transitions.
- Obtain approved amounts, plan terms, invoicing/tax handling, and customer-facing payment wording. Current development payment behavior is not a live payment implementation.

### Authorization and clinic policy

- Obtain an explicit business policy for every clinic capability currently restricted or default-denied.
- Validate manager/member role matrices against backend authorization for patient, assignment, result, psychologist, subscription, support, and administrative routes.
- Confirm tenant isolation for list, detail, update, export, attachments, search, background tasks, and any future reports. Frontend hiding is not authorization.
- Define and test audited staff access to patient records and break-glass workflow, if any.

## P1 — operational and quality gates

The confirmed broken local brand asset reference to the temporary Lovable `__l5e/assets-v1` path was corrected locally to `/favicon.png`; the existing acceptance listener returned HTTP 200 for that asset. Runner image failure now falls back to a neutral mark. No live configuration was changed.

### Data protection and operations

- Approve production secrets/key storage and rotation, encryption at rest/in transit, private media access, retention jobs, access audit logging, and incident response.
- Validate encrypted backup creation, off-host retention, key custody, restore drills, recovery objectives, and record integrity without using production data in tests.
- Establish monitoring, alerting, log redaction, capacity limits, rate limits, service objectives, and a tested rollback/recovery runbook.
- Document production data migration, initial administrator provisioning, staff offboarding, customer support ownership, and support response workflow.
- Confirm legal, security, and service-provider requirements for the actual deployment geography and customer contracts with the appropriate owners.

### Browser accessibility, responsive design, and performance

- Finish B12 full keyboard-order, in-app API network-error/recovery, contrast, zoom, and assistive-technology checks. Desktop/mobile RTL, a 768×1024 iPad Mini spot check, visible focus, login labels/errors, logout/direct route, second-account refresh isolation, manager/psychologist boundaries, and an earlier browser-level Offline failure followed by dashboard recovery after reload were observed locally on 2026-12-22/23. In the latest focused outage check, offline reload showed `ERR_INTERNET_DISCONNECTED`; after network restoration a fresh local tab loaded the homepage, while same-tab recovery and the application's API error/retry state remained unverified.
- If homepage content is needed for remaining visual acceptance, run only the approved editorial seed in the disposable DB; the current CMS response is empty because that seed was not run. Do not populate public prices or clinical claims without approval.
- Investigate the single local browser reload sample (DOMContentLoaded 28.78s, Load 29.18s, Finish 31.11s; not a p95) before adopting a production performance baseline. Repeat on a stable host and set explicit p95 targets.
- Run a documented assistive-technology review and fix confirmed issues without changing the approved visual design unnecessarily.

### B12 evidence update — 2026-12-23

- The live local public-content endpoint returned HTTP 200 with no homepage sections, catalog entries, categories, plans, or navigation. This matches the absent editorial seed in the disposable DB; the acceptance command seeds workspace fixtures only.
- The synthetic assessment is published but deliberately attached to a hidden category and filtered as a development fixture in `DEBUG=False`. Keep both protections. To test its UI without weakening them, use a separately disposable local development configuration that satisfies the explicit development fixture gate, or add approved non-clinical catalog content only after owner review.
- Browser keyboard traversal and an application-level API failure/recovery state remain open. The browser has been restored to normal network and left running. No code change or suite rerun occurred in this documentation-only update.

### B12 runtime recheck — 2026-12-23

- The existing Node SSR PID 18468 still points at the shared `frontend/.output/server/index.mjs`, but Chrome requests prior hashed chunks and receives HTTP 500 through both the proxy and Node port. Chrome remains stuck at its account-loading state. This is a real stale-runtime mismatch; it does not establish an application API failure.
- At the time of this check, no Node, Django, proxy, database, or container process had been restarted or modified. The owner subsequently reported that Node SSR was restored. Do not treat that owner report as a pass for the still-pending browser acceptance items.
- A read-only ORM check against local `backend/db.sqlite3` found no `SiteSettings`, `PublicPage`, visible navigation, or visible FAQ rows. It found 14 assessments (one published fixture) and two categories (one visible), with no writes. This confirms that homepage emptiness is absent CMS seed data and assessment-bank emptiness is the intentional hidden-fixture/public-catalog boundary.
- Remaining manual acceptance: complete keyboard traversal and assistive-technology review; verify an attributable application-level API error and recovery; verify browser refresh/session/cache isolation and role boundary after runtime recovery; establish a repeatable p95 baseline. Previously passed desktop/mobile RTL, tablet spot-check, visible focus, login validation, sequential account isolation, logout/direct route, and browser-level offline/reload evidence remain as recorded, with their stated scope limits.

### Phase 1 build safety — 2026-12-23

- The package build wrapper now forces `NITRO_PRESET=node-server` and refuses to write the shared SSR artifact while a Node process uses it. Full frontend tests passed 282/282, guard tests 5/5, TypeScript and targeted lint passed. The actual non-writing preflight detected active PID 7996 and blocked the build before any output was replaced. No production build was run after this change.

### Phase 0 network check and isolated release build — 2026-12-23

- A focused local browser check produced `ERR_INTERNET_DISCONNECTED` during offline reload; after restoring online emulation a new localhost tab loaded successfully. Same-tab recovery and an in-app API error state remain unverified because Browser Use blocked navigation from Chrome's internal error page.
- A production client+SSR build passed in `D:\RavanCheck\.local-build-isolated-phase1` with Nitro `node-server`; the active `.output` was not overwritten. The isolated clone remains because environment policy rejected its cleanup command. No deployment or persistent data change occurred.

### Owner-reported local Node restoration — 2026-12-23

- The owner reports local SSR is restored; root cause was a default build replacing the Node server artifact with a Cloudflare module artifact. Future builds must set `NITRO_PRESET=node-server` and must not replace an artifact used by a running process.
- No new runtime or B12 audit was performed after the report. Keyboard/assistive-technology, in-app API failure recovery, remaining session/cache isolation, and repeatable p95 acceptance are still pending.

### Release security and reliability

- Run a scoped external security assessment against a separately authorized release candidate; include authenticated and unauthenticated route tests, API authorization, CSRF, private media, rate limits, headers, TLS, and cache behavior.
- Recheck production `DEBUG`, allowed hosts, trusted origins, secure cookies, HSTS, noindex/indexing policy, public route allowlist, private routes, firewall, Docker bindings, health checks, and renewal/restore procedures.
- Verify dependencies, SBOM/vulnerability policy, upgrade process, migration rollback, and compatibility on the exact production images.
- Keep search indexing disabled until approved public pages and legal content are ready; then change robots/noindex deliberately and verify the sitemap contains only approved public routes.

## Safe scope until the gates pass

- Use synthetic data only in local acceptance and private staging.
- Keep clinical scoring, interpretation, reports/PDF, SMS, payments, public registration, and unvalidated clinic capabilities disabled.
- Keep patient records and media private and Django authorization authoritative.
- Do not treat successful local tests or prior staging checks as production certification.

## Suggested order

1. Assign clinical, legal/privacy, security/platform, billing, and customer-support owners; approve the policies and customer-facing terms.
2. Complete B12's remaining keyboard-order, in-app network-error recovery, and latency follow-up; the measured 768×1024 tablet spot check is recorded as passed.
3. Validate customer-ready authentication and account recovery with an approved provider.
4. Validate assessment content and clinical workflow independently from implementation work.
5. Complete clinic authorization and audited staff-access acceptance.
6. Build and verify payment/subscription operations only after business terms are approved.
7. Complete privacy/data operations, restore drills, monitoring, external assessment, and release runbooks.
8. Perform a separate production launch review and obtain explicit launch authorization.
