# Changelog of @prometeo/audit-nestjs

What each version changes in what `pnpm connector add` and `pnpm connector update` install
(docs/audit/adr/0009). Versions before 0.3.2 were released with the audit template, as
`audit-nestjs` (its git history).

## 0.3.2 (2026-12-01)

- Published as `@prometeo/audit-nestjs`, for Prometeo's product API (`apps/api`); the name the
  events carry stays `audit-nestjs`.
- The specs' callers carry the session's client (`RequestUser.client`, browser or mobile), as
  Prometeo's product API has it.
- The integration spec the adapters include ends sessions with the refresh token in the body, as
  the product API's mobile sessions do.
- Comments point at Audit Hub's documents under `docs/audit/`.
- `pnpm connector add` now wires the API's mechanical integration points itself in a project
  created from Prometeo (`scripts/connector.mjs`, docs/audit/adr/0017).
