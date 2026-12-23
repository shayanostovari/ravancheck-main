# src/features/auth

- Phase 9 sign-in, registration and recovery go through `authService` (src/services/auth-api.ts, fixtures only in src/mocks/auth.ts) with Django mapping in src/features/auth/adapter.ts; codes, passwords and recovery/registration contexts stay in component or `flowMemory` memory, never in storage, URLs or logs, and success follows only a confirmed Django answer, because Django owns all authentication.
- Private areas call `requireAccess` in `beforeLoad` and take the role only from the session answer; post-sign-in destinations go through `destinationAfterSignIn`, and `/assessment/$token` never gets a guard, session call or return path, so patients need no account and redirects cannot leave the role's own area.
- Logout uses the shared `LogoutDialog`, which clears caches only after Django confirms, so a failed logout is never reported as done.
