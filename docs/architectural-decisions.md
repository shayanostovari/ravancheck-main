# Architectural decisions

1. `MASTER_SPEC.md` and `CODEX_GOAL.md` override historical frontend-only Lovable notes for this authorized local implementation.
2. Keep the approved React/TanStack frontend and Persian RTL design; add a modular Django/DRF backend rather than migrate frameworks.
3. Use a custom mobile-number account model, Django session/CSRF authentication and same-origin API architecture. Production DB target is PostgreSQL; SQLite only supports local tests.
4. Preserve assessment identity/version/question/option IDs and source order. Imports are draft, non-executable and preserve original Persian text; no scoring or inferred clinical rules.
5. Separate patient assignment completion from any future analysis. Store structured version-aware responses without scores and keep patient-facing results unavailable.
6. Patient link secrets are high entropy, hashed at rest, one-time disclosed and owner-bound. Runner requests omit cookies/referrer.
7. Entitlements and plan/transaction terms are server-derived. Signed short-lived quotes bind user and plan terms; quote fingerprints prevent replay from creating a second order.
8. Development payment can only be simulated through explicit local DEBUG/provider settings and CSRF POST; production rejects test/development providers.
9. Clinic membership and lifecycle are owner-administered; ambiguous manager clinical capabilities remain deny-by-default and the frontend clinical clinic API fails closed.
10. Result history lists completed assignments honestly as analysis-unavailable; reports/answers/comparison/PDF and the separate psychological analysis engine are not fabricated or implemented. Live providers, production deployment and real patient use are out of scope.
11. No root Git repository is present; no commit/worktree/checkpoint operation was possible.
