# Changelog of @prometeo/audit-nestjs

What each version changes in what `pnpm connector add` and `pnpm connector update` install
(docs/audit/adr/0009). Versions before 0.3.2 were released with the audit template, as
`audit-nestjs` (its git history).

## 0.4.0 (2026-12-01)

- "Was it you?" is pushed through the project's own devices and push outbox: queued in the
  transaction that stores the prompt (`AUDIT_PUSH`, now an `AuditPromptPush`), as the push kind
  `security_prompt`, whose template (`src/audit/audit.push.ts`) `add` registers in the product's
  `push.templates.ts` and whose value it adds to `PushKind` (a marked line). The connector's own
  push module is gone: the `PUT`/`DELETE /api/account/push-token` routes, the Expo push sender,
  `AUDIT_HUB_PUSH`, `AUDIT_HUB_EXPO_ACCESS_TOKEN`, `handlers.promptPush` and the table
  `audit_push_tokens`, which an update from 0.3.x drops (its migration carries the contract
  reason; an enum value is added `IF NOT EXISTS`).
- The adapters' integration spec signs out and refreshes through the product's mobile session
  routes.

## 0.3.2 (2026-12-01)

- Published as `@prometeo/audit-nestjs`, for Prometeo's product API; the name the
  events carry stays `audit-nestjs`.
- The specs' callers carry the session's client (`RequestUser.client`, browser or mobile), as
  Prometeo's product API has it.
- The integration spec the adapters include ends sessions with the refresh token in the body, as
  the product API's mobile sessions do.
- Comments point at Audit Hub's documents under `docs/audit/`.
- `pnpm connector add` now wires the API's mechanical integration points itself in a project
  created from Prometeo (`scripts/connector.mjs`, docs/audit/adr/0017).
