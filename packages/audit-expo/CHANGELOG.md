# Changelog of @prometeo/audit-expo

What each version changes in what `pnpm connector add --kind expo` and `pnpm connector update`
install (docs/audit/adr/0009). Versions before 0.2.2 were released with the audit template, as
`audit-expo` (its git history).

## 0.3.0 (2026-12-01)

- The phone's push token is the app's own (its devices): the connector no longer registers it
  (`registerPushToken`, the adapter's `pushTokenRegistrar` and the transport's push-token routes
  are gone). "Was it you?" arrives through the API's push outbox.
- `pnpm connector add --kind expo` wires the Expo app of a project created from Prometeo itself,
  all or nothing: expo-crypto (at the app's SDK), the installation's storage key, a hook that adds
  the connector's headers to every request of the app's API client (`setRequestHeaders`), and the
  test setup's doubles (its queue on Node's SQLite, expo-crypto, its transport).
- The logger port has no `info` level any more (nothing logs at it).
- Its specs leave no timers behind: the app's Jest exits cleanly once they run in it (the
  queries spec's client has no garbage-collection timers), and the full-queue spec fills the queue
  directly instead of recording a thousand events.

## 0.2.2 (2026-12-01)

- Published as `@prometeo/audit-expo`, for Prometeo's Expo app (its folder, or the root of a
  project from the former app template); the SDK name the events carry stays `audit-expo`.
- Comments point at Audit Hub's documents under `docs/audit/` and the app's
  `docs/mobile-architecture.md`.
