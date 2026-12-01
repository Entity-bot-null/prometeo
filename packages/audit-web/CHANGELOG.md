# Changelog of @prometeo/audit-web

What each version changes in what `pnpm connector add --kind spa` and `pnpm connector update`
install (docs/audit/adr/0009). Versions before 0.1.2 were released with the audit template, as
`audit-web` (its git history).

## 0.1.2 (2026-12-01)

- Published as `@prometeo/audit-web`, for Prometeo's web app (`apps/web`); the SDK name the events
  carry stays `audit-web`.
- The adapter's spec signs in with a browser session as the web app keeps it (its `sessionId`).
- Comments point at Audit Hub's documents under `docs/audit/`.
