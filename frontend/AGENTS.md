<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Frontend architecture

- Keep this app frontend-only; Django/DRF owns all authoritative logic, authentication, permissions, payments, scoring, storage and PDF generation, so never add backend integrations or server handlers.
- Use TanStack file routes with shared public layouts, reusable feature components, strict DTO types and a centralized browser API adapter, so the owner can integrate an external Django API without rebuilding views.
- Load fixtures only by dynamic import placed directly behind a literal `import.meta.env.DEV` check (so production bundles omit `src/mocks`); production never falls back to mocks.
- Configure the API base URL and public-content endpoint separately through Vite environment variables; do not assume undocumented Django endpoints.
- Keep clinical answers and credentials in temporary memory only and do not add tracking to private or patient pages, to preserve privacy boundaries.
- Dashboard routes use a client-only parent loader and a validated, centralized browser service with its own configurable overview path; no Django authentication or endpoint contract is assumed.
- Dashboard preview scenarios stay in memory, and API errors never fall back to fixtures.
- Phase-one dashboard navigation opens honest future-phase dialogs rather than linking to unimplemented routes; future child pages reuse the dashboard shell and typed capability fields without frontend authorization enforcement.

- Phase 2 workspace pages call `workspaceApi()` (src/services/workspace-api.ts) through the `WorkspaceApi` interface; production returns a fail-closed adapter until the owner wires Django, and the in-memory preview service lives only in src/mocks/workspace.ts.
- List filters, sort, page, profile tab and assignment-wizard selections live in URL search params so pages can be linked and resumed.
- Phase 3 reports go through `resultsApi()` (src/services/results-api.ts) and render only via `normalizeReport` in src/features/results/adapter.ts; keep all Django field mapping in that adapter so contract changes stay in one file, and never compute scores, severity or validity there.
- Phase 4 subscriptions, checkout and transactions call `subscriptionApi()` (src/services/subscription-api.ts); production fails closed, preview financial responses stay isolated in src/mocks/subscription.ts, and all amounts, discount outcomes, payment states and capabilities must be rendered from supplied DTOs without browser-side financial logic or activation.
- Editable content follows `.lovable/django-dynamic-content-contract.md`: schemas in src/types/content.ts, all Django mapping/ordering/visibility/safe-link/media rules in src/features/content/adapter.ts, homepage via the controlled section registry; never hardcode production copy, counts or collections in pages, so Django Admin can manage content without code changes.
- Phase 5 settings and support call `accountApi()` / `supportApi()` (fail closed in production, fixtures only in src/mocks/account.ts and src/mocks/support.ts); support categories, priorities, counts and help content render only through `normalizeSupportConfiguration`, and passwords or selected files never leave component memory, to keep security and storage with Django.
- Phase 6 clinic manager pages live under `/clinic` and read only through the mutation-free `ClinicApi` (`clinicApi()` in src/services/clinic-api.ts, fixtures only in src/mocks/clinic*.ts behind `VITE_CLINIC_PREVIEW`); never feed clinic screens from the psychologist provider or add write controls there, because the manager is read-only and Django scopes the data.
- Role shells share `AppShell`, `AppScope` (settings/support) and `ResultsHost` (report, answers, PDF, comparison) instead of duplicated pages; add a new role by supplying a scope/host, keep each role's query keys under its own prefix, and take the role only from Django data via `roleAllowsShell`.
- Phase 7 patient runner lives at `/assessment/$token` with its own minimal shell and goes through `openAssessment` / `submitAssessment` (src/services/runner-api.ts, fixtures only in src/mocks/runner.ts behind `VITE_RUNNER_PREVIEW`); keep Django mapping in src/features/runner/adapter.ts, which blocks the whole assessment on any unsupported or malformed question rather than skipping it, because a partial test is clinically invalid.
- Runner answers stay in `RunnerSession` component state only (pure helpers in src/features/runner/state.ts): no storage, URL state, drafts, auto-advance, automatic resubmission or logging of tokens/answers, and success is shown only after Django's `accepted` outcome, to keep the link a one-time credential owned by Django.
- Preview fixtures are switched by `previewEnabled` (src/config/preview.ts): one `VITE_PREVIEW_MODE` flag covers every area, explicit per-area flags override it, and development mode is always required, so the Lovable preview works without Django while production builds can only reach the API adapters.
- Clinic screens never contain purchase, payment, renewal, checkout or transaction UI or capabilities, and `/clinic/subscription` only renders Django-supplied subscription data, because clinic subscriptions are activated and renewed solely by RavanCheck administration in Django Admin; keep the psychologist subscription system (Phase 4) separate from it.
- Phase 8 editorial pages read only through `EditorialApi` (src/services/editorial-api.ts, fixtures only in src/mocks/editorial.ts) and map in src/features/editorial/adapter.ts; rich content is typed plain-text blocks (`normalizeBlocks` + `RichText`), never HTML, so Django owns all copy and CMS content cannot inject markup or unsafe links.
- Public routes server-render static `publicHead` defaults and apply Django `seo` in the browser via `useSeo`; this is not guaranteed indexing, and reads move to route loaders only if the owner approves server-side Django calls.
- Phase 9 account flows live in src/features/auth (rules in its AGENTS.md); Django owns all authentication.
- Django integration follows `.lovable/django-integration-master-contract.md`; never put link validity, seat counts or prices in copy.
