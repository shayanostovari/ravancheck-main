# Suggested next-phase Codex prompt (English)

This is a proposal only. It has not been run or authorized.

> Continue RavanCheck from the independent audit at `docs/audit/12_MASTER_AUDIT_REPORT.md`. Do not restart completed work or modify existing clinical records. First obtain/verify an owner-approved local or staging environment with reachable loopback HTTP and PostgreSQL. Read `MASTER_SPEC.md`, `CODEX_GOAL.md`, `AGENTS.md`, `frontend/AGENTS.md`, and the audit reports. Work only on P0 acceptance blockers: prove Django, PostgreSQL, and TanStack Start health; run migrations and PostgreSQL-only regression tests against an isolated test database; verify Admin assessment import with a synthetic or explicitly authorized file; and execute browser journeys for authentication, synthetic patient creation, assignment, patient runner, answer persistence, and honest analysis-unavailable presentation. Verify role/clinic denial boundaries, SSR HTML and SEO output. Do not connect real SMS/payment services, deploy, publish real content, inspect or implement the psychological analysis engine, score assessments, generate diagnoses/recommendations, or create fake clinical results. Preserve frontend design and existing owner data. Report exact commands, outputs, limitations, and defects; update the progress documentation only after verified checkpoints. Ask the owner only for external decisions or access that cannot be inferred safely.

## Gating evidence

Do not label PostgreSQL, browser E2E, Admin UI, or SSR verified without fresh evidence from the approved environment. Keep the 13 current source assessments unpublished and non-executable unless the owner supplies explicit scientific authorization and acceptance criteria.
