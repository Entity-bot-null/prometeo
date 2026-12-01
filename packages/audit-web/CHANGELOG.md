# Changelog of @prometeo/audit-web

What each version changes in what `pnpm connector add --kind spa` and `pnpm connector update`
install (docs/audit/adr/0009). Versions before 0.1.2 were released with the audit template, as
`audit-web` (its git history).

## 0.2.0 (2026-12-01)

- `pnpm connector add --kind spa` wires the web app of a project created from Prometeo itself, all
  or nothing: zod among its development dependencies, the reporter started after the first
  render (`src/main.tsx`), a refused return path and a session the server ended reported
  (`src/auth/return-path.ts`, `src/auth/session.ts`).
- The reporter no longer waits for the API's capabilities (`auditClientEvents`): it starts after
  the first render, and the API's connector refuses the events (404) while it is off.

## 0.1.2 (2026-12-01)

- Published as `@prometeo/audit-web`, for Prometeo's web app; the SDK name the events
  carry stays `audit-web`.
- The adapter's spec signs in with a browser session as the web app keeps it (its `sessionId`).
- Comments point at Audit Hub's documents under `docs/audit/`.
