---
name: Replit Auth Integration
description: How Replit Auth (OIDC) is set up in this project — sessions, DB schema, tsconfig quirks for replit-auth-web lib.
---

## What replaced what
- Removed: `express-session`, `connect-pg-simple`, `bcryptjs`, custom login/change-password pages, `lib/auth.tsx` in freight-app.
- Added: `openid-client`, `cookie-parser`, `@workspace/replit-auth-web` lib, Replit OIDC flow.

## Auth flow
1. `useAuth()` → `GET /api/auth/user` → null → calls `login()`
2. `login()` → `window.location.href = /api/login?returnTo=...` → server does OIDC redirect
3. Replit OIDC callback → `GET /api/callback` → session cookie set → redirect to `returnTo`
4. `useAuth()` re-fetches `/api/auth/user` → returns user object

## DB schema (`lib/db/src/schema/users.ts`)
- `sessions` table: `sid varchar PK`, `sess jsonb`, `expire timestamp` — Drizzle-managed, NOT connect-pg-simple.
- `users` table: `id varchar PK` (UUID, NOT serial), `email`, `first_name`, `last_name`, `profile_image_url`, timestamps.
- Run `drizzle-kit push` after schema change; drop old tables first if id type changed.

## Key files
- `artifacts/api-server/src/lib/auth.ts` — OIDC config, session CRUD
- `artifacts/api-server/src/middlewares/authMiddleware.ts` — sets `req.user`, `req.isAuthenticated()`
- `artifacts/api-server/src/routes/auth.ts` — `/login`, `/callback`, `/logout`, `/auth/user`, `/mobile-auth/*`
- `lib/replit-auth-web/src/use-auth.ts` — React hook, `login()` / `logout()` helpers

## tsconfig quirk for replit-auth-web lib
The lib directly imports `react` and uses `import.meta.env.BASE_URL`. As a composite lib, tsc --build runs it standalone so:
- Add `"react": "catalog:"` AND `"vite": "catalog:"` to devDependencies (peerDeps not installed for standalone compile).
- Add `"types": ["vite/client"]` to the lib's compilerOptions (to resolve ImportMeta.env).
- Without these, codegen fails on `typecheck:libs` with "Cannot find module react" and "Property env does not exist on ImportMeta".

## Auth guard in routes/index.ts
```ts
router.use((req, res, next) => {
  if (req.isAuthenticated()) { next(); return; }
  res.status(401).json({ error: "غير مصرح" });
});
```
Public routes (authRouter, healthRouter) are mounted BEFORE the guard.

## Preventing stale session state after sign-in
- If sign-in can complete while the provider's initial `/api/auth/user` request is pending, abort that bootstrap request before setting the authenticated user. Otherwise its later response can overwrite the newly signed-in user's role and permissions.
**Why:** the initial session lookup and local sign-in can race; the stale lookup may restore an older or unauthenticated state after sign-in succeeded.
**How to apply:** when any auth flow sets a newer user before bootstrap finishes, cancel or invalidate the bootstrap request and cover the race across navigation and refresh.
