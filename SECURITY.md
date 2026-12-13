# Security policy

- [Reporting a vulnerability](#reporting-a-vulnerability)
- [Supported versions](#supported-versions)
- [Threat model](#threat-model)
  <!-- prometeo:begin api,audit -->
- [The APIs](#the-apis)
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin mobile -->
- [OWASP MASVS](#owasp-masvs)
  <!-- prometeo:end mobile -->
- [Secrets](#secrets)
- [Storage](#storage)
- [Network](#network)
- [Logging and reports](#logging-and-reports)
  <!-- prometeo:begin mobile -->
- [Platform hardening](#platform-hardening)
- [Advanced device controls](#advanced-device-controls)
  <!-- prometeo:end mobile -->
- [Dependencies](#dependencies)
- [Known advisories](#known-advisories)
- [Dependency policy](#dependency-policy)
- [Static analysis](#static-analysis)
- [Release integrity](#release-integrity)

## Reporting a vulnerability

Please report vulnerabilities **privately**, never in a public issue, pull request or discussion:

- GitHub: **Security → Report a vulnerability** on this repository (private vulnerability
  reporting). For Prometeo itself, the template, that is
  [github.com/Entity-bot-null/prometeo](https://github.com/Entity-bot-null/prometeo/security/advisories/new).
  A private repository has no such button unless its plan offers it: use the address below.
- Email: `security@example.com` <!-- REQUIERE CONFIGURACIÓN: replace with a monitored address -->

Include what you found, how to reproduce it, the affected version or commit (or, for the mobile
app, its version and build from Settings → About, the device and OS), and the impact you expect.
Do not access, modify or delete data that is not yours, and do not run denial-of-service tests.

We acknowledge reports within **3 working days**, keep you informed while we fix the issue, and
credit you in the advisory if you wish. <!-- REQUIERE CONFIGURACIÓN: adjust the response times -->

## Supported versions

Only the latest release (the newest `vX.Y.Z` tag, built from `main`) receives security fixes, and
each server runs one version at a time: the latest deployed. Each release lists its npm
dependencies in the SBOM attached to its GitHub release.
<!-- prometeo:begin mobile -->

The mobile app: the latest store release receives fixes. Fixes in JavaScript reach installed
builds of supported runtime versions as OTA updates; native fixes need a store release, and a
minimum supported version enforced by the API for vulnerabilities that cannot wait for users to
update: below `MOBILE_MIN_VERSION_<PLATFORM>` every request from the app answers 426
([docs/adr/0010-minimum-supported-app-version.md](docs/adr/0010-minimum-supported-app-version.md);
the app's side: [docs/releases.md](docs/releases.md#minimum-supported-version)).

<!-- prometeo:end mobile -->

## Threat model

What every deployment assumes:

- **Input from outside is untrusted**: request bodies, query strings, headers, links, API
  responses (a proxy, an old server, a bug). Everything is validated before use.
- **The network is hostile**: HTTPS only, no cleartext outside local development.
- **Authorization happens on the server, always**, in every query: a client hides what a user may
  not do, it never decides it.

<!-- prometeo:begin web -->

The web app runs in a browser the publisher does not control:

- **Its code and its settings are public**: the bundle and its runtime configuration
  (`/app/app-config.json`) can be read by anyone; a `VITE_*` value is compiled into the bundle.
  No secret can be kept in it.
- **An injected script must find nothing to steal**: the access token lives in memory only, the
  refresh token in an httpOnly cookie no script can read; a strict Content-Security-Policy and no
  raw HTML keep scripts out.
- **Other sites are hostile**: same-origin requests only, CSRF and CORS checks in the API.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app runs on a device the publisher does not control:

- **The app and everything in it are public.** The binary, the JavaScript bundle and every
  `EXPO_PUBLIC_*` value can be extracted and read. No secret can be kept in the app.
- **The device may be lost, shared, backed up or compromised.** Credentials are stored in the
  platform's secure storage, sessions can be ended server-side, and nothing sensitive goes into
  plain storage, logs or backups.
- **Deep links, notification payloads and the clipboard are untrusted input** too.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub keeps the evidence of what happened in other applications:

- **Its log must survive the systems it audits**: it is a separate deployable with its own
  database, and an incident in a connected application never reaches it.
- **Its records are append-only**: the database refuses to update them, and deletes them only
  through its retention and erasure functions; time-window seals make a change detectable.
- **Every sender proves who it is**: each connected application signs its requests (HMAC-SHA256)
  with a key Audit Hub keeps encrypted.
- **Its users are few and powerful**: a second factor for every account, recent authentication for
  sensitive actions, and access per application ([docs/audit/security.md](docs/audit/security.md)).

<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

## The APIs

An API is where every authorization decision happens. The design, in detail, is in
[docs/security.md](docs/security.md).

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api -->

The product API (`apps/api`): sessions with rotating refresh tokens and family revocation on reuse,
browsers on `/api/auth/*` with the refresh token in an httpOnly cookie (`__Host-refresh_token` in
production) and phones on `/api/mobile/*` with it in the body, refused to browsers, each session
bound to its client
([ADR 0014](docs/adr/0014-one-api-for-browser-and-mobile-sessions.md),
[ADR 0007](docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md)); access tokens ended
at once by a password change ([ADR 0006](docs/adr/0006-security-version-in-access-tokens.md));
argon2 password hashing and policy; object-level authorization in every query; rate limits that
count a person or an account rather than a shared address; validated input; one-time links hashed
at rest; an email outbox that never leaks whether an account exists; account deletion
([ADR 0012](docs/adr/0012-account-deletion.md)); redacted logs and error reports; its images
scanned by Trivy.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's API (`apps/audit-api`) has the same foundation and adds what
[docs/audit/security.md](docs/audit/security.md) describes: a second factor for every account,
closed sign-up, panel roles per application, signed ingestion, the append-only log and its seals.

<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

## OWASP MASVS

How the mobile app addresses the [OWASP Mobile Application Security Verification
Standard](https://mas.owasp.org/MASVS/) (v2). Testing guidance: the OWASP MASTG.

| Control group    | In the template                                                                                                                                                                                                                                                                                                       | Project's responsibility                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| MASVS-STORAGE    | refresh token in Keychain/Keystore (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), access token in memory only, no AsyncStorage, Android backups off, caches cleared at sign-out, no secrets in logs                                                                                                                         | classify new data before storing it ([Storage](#storage))                                                              |
| MASVS-CRYPTO     | no custom cryptography: platform keystores and TLS                                                                                                                                                                                                                                                                    | use platform APIs (`expo-crypto`, keystore) if cryptography is needed                                                  |
| MASVS-AUTH       | server-side sessions, rotating single-use refresh tokens, renewal race handling, sign-out on server rejection, keychain wipe on fresh install; in the API: authorization in every query, refresh token reuse detection with family revocation, `securityVersion` revocation of access tokens, rate limits per account | MFA and biometrics as the product requires; the authorization rules of each new feature                                |
| MASVS-NETWORK    | HTTPS required outside localhost (validated at build and startup), cleartext refused in Android release builds, timeouts                                                                                                                                                                                              | TLS configuration of the API; certificate pinning if the threat model requires it ([below](#advanced-device-controls)) |
| MASVS-PLATFORM   | deep link allowlist with parameter validation, links never perform actions, notification URLs validated, permissions asked in context, minimal declared permissions, no WebView                                                                                                                                       | review new permissions, intents, WebViews (if added: no JavaScript bridges to untrusted content)                       |
| MASVS-CODE       | strict TypeScript, Zod validation of every external input, dependency policy and audits, SDK kept current, R8 on Android; the API's minimum app version (426)                                                                                                                                                         | keep dependencies and the SDK updated; raise the minimum app version when a vulnerable release must stop being served  |
| MASVS-RESILIENCE | Hermes bytecode and R8 minification (not protections, only cost for an attacker)                                                                                                                                                                                                                                      | add attestation or tamper detection only with server-side verification ([below](#advanced-device-controls))            |
| MASVS-PRIVACY    | analytics only after consent, opaque user ids, no personal data in events or reports, `sendDefaultPii` off, screenshots of reports off; account deletion in the API                                                                                                                                                   | privacy policy, App Store privacy labels, Play data safety, a deletion request path outside the app                    |

<!-- prometeo:end mobile -->

## Secrets

- **No secret in a client.** Whatever a browser or a phone receives can be read: URLs, a Sentry
  DSN (designed to be public), flags. API keys with write access, signing keys and tokens of
  third-party services stay on the server; the client calls the API, which calls the third party.
- **No secret in git.** `.env` files are git-ignored and refused by the pre-commit hook
  (`scripts/forbid-env-files.mjs`); only `.env.example` files with placeholders are committed.
  Signing material and service account files are git-ignored by pattern. secretlint scans staged
  files on every commit and the whole tree in CI; gitleaks scans the full history in CI.
- **Where secrets live**: on each server, in its settings files outside git (`*.env`, from the
  committed `.example` files); deployment credentials as secrets of protected GitHub environments
  ([docs/ci-cd.md](docs/ci-cd.md)).
- A leaked secret is revoked and rotated first, then removed from history; removing it from git
  alone does not make it secret again.
  <!-- prometeo:begin mobile -->
- **The mobile app**: `EXPO_PUBLIC_*` variables are compiled into the bundle, never a secret.
  Signing credentials and store and push keys live on EAS (`eas credentials`); build-time secrets
  (`SENTRY_AUTH_TOKEN`) are EAS environment variables of visibility `secret`; CI tokens
  (`EXPO_TOKEN`) are secrets of protected GitHub environments.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- **Audit Hub**: the applications' signing keys and webhook secrets are stored encrypted with
  `AUDIT_SECRETS_KEY`, and the seals keyed with `AUDIT_INTEGRITY_KEY`; both are required in
  production ([docs/audit/operations.md](docs/audit/operations.md#environment-variables)).
  <!-- prometeo:end audit -->

## Storage

Choose the storage by what the data is. Every client follows the same rule: credentials where
scripts and other apps cannot read them, server data in memory, nothing sensitive in plain
storage, and everything that belongs to the user cleared at sign-out.

<!-- prometeo:begin mobile -->

The mobile app ([docs/mobile-architecture.md](docs/mobile-architecture.md#storage)):

| Data                                            | Where                                                           |
| ----------------------------------------------- | --------------------------------------------------------------- |
| Refresh token, other credentials                | `secureStorage` (Keychain / Android Keystore)                   |
| Access token                                    | memory only                                                     |
| Preferences, onboarding, consent                | `persistentStorage` (SQLite, private to the app, not encrypted) |
| Server data                                     | TanStack Query's in-memory cache, cleared at sign-out           |
| Passwords                                       | nowhere: sent to the API once, never stored                     |
| Personal data cached for offline use (if added) | encrypted storage, cleared at sign-out, excluded from backups   |

SecureStore is for small secrets, not for bulk data. The installation marker in persistent storage
lets the app wipe a session the iOS Keychain kept from a previous installation. The push
installation id there names this installation to the API's devices: a random UUID, not personal.

<!-- prometeo:end mobile -->
<!-- prometeo:begin web,audit -->

The browser apps (the web app, Audit Hub's panel): the access token in the session module's
memory, never in `localStorage`, `sessionStorage` or a readable cookie; the refresh token in the
API's httpOnly cookie; server data in the page's memory; nothing in browser storage.

<!-- prometeo:end web,audit -->

### Data inventory

Every piece of data each app keeps or sends, as the template ships it. A feature that adds data
adds its row; the privacy policy (and, for the mobile app, the store privacy forms) follow these
tables.

**No personal data in telemetry** (analytics, error reports, logs) unless a product requirement
justifies it, it is configured on purpose, declared where the law and the stores require it, and
covered by the privacy policy. Identifiers are opaque ids, never emails or names.

<!-- prometeo:begin web -->

#### Data the web app keeps

| Data                                  | Sensitivity                                     | Where                                                                                                                                       | Kept until                                                         | Deleted at sign-out     | In error reports and Web Vitals |
| ------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------- | ------------------------------- |
| Refresh token                         | secret                                          | httpOnly cookie set by the API (`__Host-refresh_token` in production, `refresh_token` on `/api/auth` in development), unreadable by scripts | its expiry, sign-out, a refused renewal; replaced at every renewal | yes (the API clears it) | never                           |
| Session hint (`has_session`)          | none (no secret: only that a session may exist) | a readable cookie set and cleared with the refresh cookie                                                                                   | the session's expiry                                               | yes                     | never                           |
| Access token                          | secret                                          | the session module's memory                                                                                                                 | its expiry, or the page                                            | yes                     | never (redacted)                |
| Signed-in user: id, email, name, role | personal                                        | memory, from every sign-in and renewal                                                                                                      | sign-out, or the page                                              | yes                     | the opaque id only              |
| Link token of an emailed link         | secret (one use)                                | the address's fragment (never sent to a server), then the page's memory; taken out of the address bar                                       | used or refused, or the page                                       | yes                     | never                           |
| Passwords and account forms           | secret / personal                               | nowhere: sent once to the API                                                                                                               | —                                                                  | —                       | never                           |
| Server data                           | personal (depends on the product)               | the page's memory                                                                                                                           | the page                                                           | yes                     | never (bodies are not reported) |
| Error reports (optional)              | an opaque user id, release, browser, the error  | Sentry, when `WEB_SENTRY_DSN` is set                                                                                                        | the Sentry project's retention                                     | the user id is cleared  | —                               |
| Web Vitals                            | none (no personal data)                         | sent to the API: the metric, its value, the navigation type and the route pattern, never the URL                                            | the API's metrics retention                                        | n/a                     | —                               |

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

#### Data the mobile app keeps

| Data                                                   | Sensitivity                                                             | Where                                                                                  | Encrypted at rest                     | Kept until                                             | Deleted at sign-out                            | Survives uninstall                                                                                         | In analytics                                 | In crash reports                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------ |
| Refresh token                                          | secret                                                                  | SecureStore: Keychain / Android Keystore, this device only, after first unlock         | yes (platform keystore)               | sign-out, a refused renewal; replaced at every renewal | yes                                            | iOS Keychain may keep it: wiped at the first launch of a new installation (`session.spec.ts`); Android: no | never                                        | never (redacted)                                       |
| Access token                                           | secret                                                                  | memory                                                                                 | n/a                                   | its expiry, or the process                             | yes                                            | no                                                                                                         | never                                        | never (redacted)                                       |
| Password                                               | secret                                                                  | nowhere: sent once to the API                                                          | n/a                                   | —                                                      | —                                              | —                                                                                                          | never                                        | never (redacted)                                       |
| Signed-in user: id, email, name, role                  | personal                                                                | memory (the session store), from every sign-in and renewal                             | n/a                                   | sign-out, or the process                               | yes                                            | no                                                                                                         | the opaque id only, with consent             | the opaque id only                                     |
| Link token of an emailed link                          | secret (one use)                                                        | memory (`apps/mobile/src/auth/linkTokens.ts`), never in a path or the navigation state | n/a                                   | taken by its screen, or 30 minutes                     | no (not the session's; gone within 30 minutes) | no                                                                                                         | never                                        | never                                                  |
| Account forms: name, email, new email                  | personal                                                                | nowhere: sent once to the API (sign-up, invitation, change of email)                   | n/a                                   | —                                                      | —                                              | —                                                                                                          | never (events carry no values)               | never (redacted)                                       |
| App platform, version and build                        | none (no personal data)                                                 | not stored: sent with every request (`X-App-*` headers)                                | n/a                                   | —                                                      | —                                              | —                                                                                                          | no                                           | the release, as before                                 |
| Installation marker                                    | none (no personal data)                                                 | SQLite key-value store                                                                 | no (app sandbox)                      | uninstall                                              | no                                             | no                                                                                                         | no                                           | no                                                     |
| Push installation id                                   | none (a random UUID: the installation, not the user)                    | SQLite key-value store; in the path of the API's devices                               | no (app sandbox)                      | uninstall                                              | no (the next account registers under it)       | no                                                                                                         | never                                        | never                                                  |
| Preferences: theme, onboarding done, analytics consent | low                                                                     | SQLite key-value store                                                                 | no (app sandbox; Android backups off) | uninstall                                              | no (device settings, not the user's)           | no                                                                                                         | the theme as an event property, with consent | no                                                     |
| Server data: the account, users, invitations           | personal (depends on the product)                                       | TanStack Query cache, memory only                                                      | n/a                                   | the process; 5 minutes after its screen closes         | yes                                            | no                                                                                                         | no                                           | no (breadcrumbs keep paths and statuses, never bodies) |
| Images                                                 | depends on the product                                                  | `expo-image` memory and disk cache (the app's cache folder)                            | no                                    | evicted by size or by the system                       | yes (both caches)                              | no                                                                                                         | no                                           | no                                                     |
| OTA updates                                            | none                                                                    | expo-updates files in the app's storage                                                | no                                    | replaced by newer updates or a new binary              | no                                             | no                                                                                                         | no                                           | no                                                     |
| Push token (Expo)                                      | device identifier                                                       | not stored by the app: sent to the API while signed in, once allowed                   | n/a                                   | the API's (below)                                      | removed from the API first (best effort)       | n/a                                                                                                        | never                                        | never                                                  |
| Error reports                                          | an opaque user id, release, device model and OS, breadcrumbs, the error | Sentry (queued on the device while offline)                                            | in transit (TLS)                      | the Sentry project's retention                         | the user id is cleared                         | queued events: no                                                                                          | —                                            | —                                                      |
| Analytics events                                       | an opaque user id, event names, enums, route patterns                   | the provider (none ships: REQUIERE CONFIGURACIÓN)                                      | in transit                            | the provider's retention                               | the identity is reset                          | no                                                                                                         | —                                            | —                                                      |
| Logs                                                   | development only                                                        | the developer's terminal; in release builds only breadcrumbs                           | —                                     | —                                                      | —                                              | —                                                                                                          | —                                            | as breadcrumbs, redacted                               |

The store privacy forms follow this table ([docs/store-compliance.md](docs/store-compliance.md)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

#### Data the API keeps

What the clients send ends up here; the privacy policy covers it too. A feature that adds data adds
its row.

| Data                                          | Sensitivity                                                                           | Where                                                                                                                         | Protection at rest                                  | Kept until                                                                                 | On account deletion                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Account: email, name, role, password          | personal; the password secret                                                         | PostgreSQL `users`                                                                                                            | the password as an argon2id hash only               | deletion                                                                                   | deleted                                               |
| Sessions (refresh tokens), with their client  | secret                                                                                | PostgreSQL `sessions`                                                                                                         | SHA-256 of the token only                           | their expiry (swept), revoked ones too until then                                          | deleted (cascade)                                     |
| One-time links (password reset, email change) | secret                                                                                | PostgreSQL `account_tokens`, the address they concern                                                                         | SHA-256 of each copy's token only                   | used or expired                                                                            | deleted (cascade)                                     |
| Pending sign-ups and invitations              | personal (email, name)                                                                | PostgreSQL `sign_ups`, `invitations`                                                                                          | link token hashed; the sign-up's password as a hash | confirmed, replaced, revoked or expired                                                    | not tied to an account                                |
| Email outbox                                  | personal (the address)                                                                | PostgreSQL `mail_messages`                                                                                                    | a keyed hash of the address for limits and lookups  | the address until the message is sent or dropped (a failed one's: 7 days); the row 30 days | queued messages deleted; the deletion notice is sent  |
| Devices (push notifications)                  | device identifier (the Expo push token), the account, platform, app version           | PostgreSQL `devices`                                                                                                          | none beyond the database's                          | sign-out; 30 days after the token died; 270 days unseen                                    | deleted (cascade)                                     |
| Push outbox                                   | ids only: the kind, the account, the device; the text has no personal data            | PostgreSQL `push_messages`; the text passes through Expo's push service, then Apple or Google                                 | none beyond the database's                          | the row 30 days after it finished                                                          | deleted (cascade)                                     |
| Rate-limit counters, cache, locks             | none (hashed keys)                                                                    | memory or Redis                                                                                                               | addresses and tokens hashed in keys                 | their window or TTL                                                                        | expire on their own                                   |
| Logs, traces, metrics, error reports          | request ids, user ids, routes                                                         | the API's output, the OpenTelemetry backend, Sentry (all optional)                                                            | redacted: no tokens, passwords or bodies            | the platform's retention                                                                   | the user id remains in past entries                   |
| Web server access log (the public web image)  | the client's address, the path without its query string, the user agent, a request id | the web server's output (stdout → the platform)                                                                               | none beyond the platform's                          | the platform's retention                                                                   | not tied to an account                                |
| Backups of the database (the project's)       | all of the above                                                                      | the backup storage (REQUIERE CONFIGURACIÓN); on the reference server, the volume `app_db_backups` and its copy off the server | the storage's; on the server, its disk              | their rotation (on the server, `BACKUP_KEEP_DAYS`: 7 days)                                 | kept until they rotate (say so in the privacy policy) |

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

#### Data Audit Hub keeps

Audit Hub processes the personal data of the connected applications' users on their behalf: its
legal documents (processor contract, privacy notice, impact assessment, the procedure for access
and erasure requests) are in [docs/audit/privacy/](docs/audit/privacy/README.md), and how each
feature meets them in its design package ([docs/audit/design/README.md](docs/audit/design/README.md)).
What its own database (`audit`) holds:

| Data                                                  | Sensitivity                                                    | Where                                                                                            | Protection at rest                                                      | Kept until                                                                                 |
| ----------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Audit events of the connected applications            | personal (who acted, from where), as each application sends it | `audit_events`, with the personal and location parts apart (`event_personal`, `event_locations`) | append-only; sealed in time windows; personal parts erasable on request | each application's retention policy, never under the legal minimums; legal holds keep them |
| Its users: email, name, role, password, second factor | personal; the password and the factor's key secret             | `users`, `mfa_factors`, `mfa_recovery_codes`                                                     | the password as an argon2id hash; the factor's key encrypted            | the account's deletion                                                                     |
| Sessions, one-time links, sign-in challenges          | secret                                                         | `sessions`, `account_tokens`, `mfa_challenges`                                                   | hashes of the tokens only                                               | their expiry                                                                               |
| Connected applications' signing keys, webhook secrets | secret                                                         | `app_keys`, `connected_apps`                                                                     | encrypted with `AUDIT_SECRETS_KEY`                                      | revoked or rotated                                                                         |
| Alerts, rule state, actors' devices and countries     | personal (derived from the events)                             | `alerts`, `actor_*` and the rule tables                                                          | none beyond the database's                                              | the events' retention; the actor tables erased with the subject                            |
| Email outbox                                          | personal (the address)                                         | `mail_messages`                                                                                  | none beyond the database's                                              | the address until the message is sent or dropped (a failed one's: 7 days); the row 30 days |
| Webhook deliveries                                    | what each alert's webhook carries                              | `webhook_deliveries`                                                                             | the webhook's secret encrypted                                          | the row 30 days                                                                            |
| Logs, traces, metrics, error reports                  | request ids, user ids, routes                                  | the API's output, the OpenTelemetry backend, Sentry (all optional)                               | redacted                                                                | the platform's retention                                                                   |
| Backups of its database                               | all of the above                                               | the backup storage of its own server                                                             | the storage's                                                           | their rotation                                                                             |

<!-- prometeo:end audit -->

## Network

- HTTPS only outside local development: each API refuses `http://` origins in production, and the
  servers redirect HTTP to HTTPS (Caddy).
- Every request has a timeout and a request id; tokens are sent only to the configured API.
- Responses from an API are read through types generated from its contract and checked before
  use.

<!-- prometeo:begin web,audit -->

- The browser apps call their API on their own origin only (`/api`, proxied by their web server):
  no CORS, the refresh cookie same-origin.

<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

- The mobile app: `apps/mobile/src/config/env.schema.ts` rejects `http://` URLs except localhost
  and the Android emulator host, and requires HTTPS in production; Android release builds disallow
  cleartext (`usesCleartextTraffic` is only enabled for the `e2e` variant against the local e2e
  proxy); iOS App Transport Security stays at its default. API responses are validated with Zod
  before use.

<!-- prometeo:end mobile -->

## Logging and reports

Nothing that identifies a user or grants access leaves a process or a device in logs,
breadcrumbs, error reports, performance traces or analytics:

  <!-- prometeo:begin api,audit -->

- The APIs' logger redacts values under sensitive keys and credentials in text; logs carry ids,
  never personal data ([docs/observability.md](docs/observability.md)).
  <!-- prometeo:end api,audit -->
- Error tracking is off until configured; users are identified by opaque id only.
- `console.log` is not allowed in application code.

<!-- prometeo:begin web,audit -->

- The browser apps: Sentry loads only when a DSN is configured, and only through
  `src/monitoring`; failed requests are reported without their bodies; Web Vitals carry the route
  pattern, never the URL.

<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

- The mobile app: `apps/mobile/src/lib/observability/redact.ts` replaces values under sensitive
  keys (`password`, `token`, `authorization`, `cookie`, `secret`, `apiKey`, …), masks emails and
  bearer tokens in text, and drops query strings from URLs; Sentry events and breadcrumbs pass
  through it (`scrubEvent`, `scrubBreadcrumb`), and so do transactions when tracing is on
  (`scrubTransaction`: the request spans' URLs lose the query strings, where a search carries what
  the user typed). Sentry: `sendDefaultPii` off, no screenshots or view hierarchies attached,
  failed HTTP requests not captured with bodies. Analytics: only after consent; events carry enums,
  counts and ids, never free text. `logger` prints in development only.

<!-- prometeo:end mobile -->
<!-- prometeo:begin mobile -->

## Platform hardening

Configured in `apps/mobile/app.config.ts`:

- Android: `allowBackup` off (no adb or cloud backup of app data); only the permissions the app
  uses, and `blockedPermissions` for ones libraries add but the app does not need
  (`SYSTEM_ALERT_WINDOW`, external storage); R8 minification and resource shrinking in release
  builds; App Links verified (`autoVerify`) when a link domain is configured.
- iOS: universal links through associated domains (verified by Apple against the domain); the
  export compliance flag set for HTTPS-only encryption (review it if the app adds cryptography); no
  Face ID usage text, since nothing uses biometrics (`expo-secure-store` with
  `faceIDPermission: false`). The one other usage text, local network, comes from the development
  client and is never prompted in release builds
  ([docs/store-compliance.md](docs/store-compliance.md)).
- Both: separate application ids per variant, so development and test builds can never overwrite
  or read a production installation's data.

## Advanced device controls

**Absolute rule: the mobile client is never the only authority for authorization or for any
security-critical decision.** Everything in the app, its checks included, can be read, modified
and replayed by someone who controls the device. The controls below raise the cost of an attack or
give the server evidence about the client; the **server** decides.

None is enabled by default, and none is faked: each one only works with the server-side half and a
threat model that calls for it. All are **OPTIONAL / PROJECT-SPECIFIC**.

| Control                                 | Consider it when                                                                                                     | Threat it addresses                                                                         | What it does not solve                                                                                              | What the backend must verify                                                                                                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Certificate pinning**                 | high-value traffic (payments, health) on networks you do not trust, and the team can operate key rotation            | a man-in-the-middle with a certificate the device trusts (a corporate or malicious root CA) | a compromised device or a modified app (pinning is removed in minutes on a rooted phone); a server-side breach      | nothing per request; operate the pins: a backup key, rotation before expiry, and a server-driven way to relax pinning, since a wrong pin locks every user out until they update |
| **Apple App Attest** (iOS 14+)          | the API must know a request comes from a genuine copy of your app on a genuine Apple device (fraud, bots, API abuse) | scripted clients, modified apps, emulators calling the API                                  | a genuine app on a jailbroken device driven by an attacker; account takeover with stolen credentials                | the attestation once per key (certificate chain, app id, counter) and an assertion on each sensitive request; keep the key's counter; decide what failing devices may still do  |
| **Apple DeviceCheck**                   | you need a few bits of per-device state that survive reinstalls (a free trial or promotion claimed once)             | the same device claiming something again after reinstalling                                 | anything about the app's integrity                                                                                  | read and set the two bits server-to-server with Apple; the app only sends a token                                                                                               |
| **Google Play Integrity**               | the Android counterpart of App Attest (and licensing)                                                                | modified apps, unknown installers, emulators, devices that fail integrity                   | an attacker on a device that passes; bugs in your own authorization                                                 | decrypt and check the verdict on the server (app recognized, device integrity, request nonce/hash, timestamp); never trust a verdict checked only on the device                 |
| **Root / jailbreak detection**          | a regulation asks for it, or as one input to risk scoring                                                            | casual tampering on compromised devices                                                     | a determined attacker (detection is bypassed on the device it inspects); used alone it is a false sense of security | treat it as a signal sent to the server alongside attestation, not as a gate in the app                                                                                         |
| **Biometric unlock**                    | users want quick re-entry, or the product must confirm presence before a sensitive action                            | someone else picking up an unlocked phone                                                   | phishing, server-side account takeover; it is not a second factor for the server                                    | step-up actions still need a server-verified factor (or an App Attest/Play Integrity-backed assertion); keep the refresh token's own expiry and rotation                        |
| **Hardware-backed keys**                | the app must prove possession of a device-bound key (request signing, passkeys, step-up)                             | stolen tokens replayed from another device                                                  | a compromised device signing on the attacker's behalf                                                               | register the public key per device, verify signatures (and counters), revoke at sign-out                                                                                        |
| **Screenshot / screen-recording block** | specific screens show data that must not end up in screenshots or the app switcher                                   | shoulder surfing, screenshots synced to the cloud                                           | a photo of the screen; it hurts accessibility and support                                                           | nothing                                                                                                                                                                         |
| **Code obfuscation**                    | not recommended as a security control                                                                                | slows down reading the app                                                                  | everything: Hermes bytecode and R8 already raise the cost; secrets must not be in the app anyway                    | nothing                                                                                                                                                                         |

How to add each one, when the decision is made: certificate pinning through a config plugin that
writes the platform's pinning configuration (with a backup key); App Attest and Play Integrity
through a maintained module with a config plugin and the server verification above; biometrics with
`expo-local-authentication` and SecureStore's `requireAuthentication` (then give `expo-secure-store`
a `faceIDPermission` text in `apps/mobile/app.config.ts`); screenshot blocking with
`expo-screen-capture` on the screens that need it. Each one is a native change: a new store build
([docs/releases.md](docs/releases.md#what-can-ship-as-an-ota-update)).

<!-- prometeo:end mobile -->

## Dependencies

- Installed with pnpm under supply-chain settings (`pnpm-workspace.yaml`): a release must be at
  least **seven days old** (`minimumReleaseAge`), a package whose provenance or trust level drops
  is refused (`trustPolicy: no-downgrade`), transitive dependencies from outside the registry are
  refused (`blockExoticSubdeps`), and **no install script runs** unless listed in `allowBuilds`
  (every entry is `false` except the APIs' reviewed native builds, argon2 and Prisma's engines,
  each with its reason in `scripts/dependency-policy.json`).
- For an urgent security fix younger than seven days, exempt that exact version
  (`minimumReleaseAgeExclude: [name@1.2.3]`, never a name or a pattern) and record it in
  `scripts/dependency-policy.json` with its reason and `expires`, the date the version is old
  enough. From that date `pnpm deps:check` fails until both entries are deleted.
- One version of each shared dependency, in the catalog of `pnpm-workspace.yaml`
  ([docs/monorepo.md](docs/monorepo.md#rules-every-change-follows)): an update reaches every package
  at once, and Dependabot (at the root, catalog included) proposes it once.
- `pnpm audit --audit-level=high` in `pnpm security` and CI; Dependabot security updates.
- Packages released together move together: Prisma's in one pull request, and so do
  OpenTelemetry's ([release sets](#dependency-policy)).
- Every release carries a CycloneDX SBOM of the production dependencies (`pnpm sbom:generate`): the
  npm packages they resolve to in the lockfile, peer dependencies included. It describes the tag,
  not a build.
- A new dependency is justified in its pull request: maintained, license allowed, smallest
  reasonable footprint (the bundle budgets will tell).
  <!-- prometeo:begin mobile -->
- The mobile app: Expo SDK packages move together through SDK upgrades, and Dependabot proposes
  their patches only; `expo install` sets their versions, outside the catalog. The SBOM does not
  list the native libraries Gradle and CocoaPods resolve during an EAS build (AndroidX, the native
  Sentry SDKs, the Hermes engine): EAS keeps the build itself. A new dependency must also support
  the New Architecture.
  <!-- prometeo:end mobile -->

## Known advisories

`pnpm audit --audit-level=high` runs in `pnpm security` and CI. When an advisory cannot be fixed
yet, it is handled in the open, in `pnpm-workspace.yaml`, never by lowering the audit level.
`pnpm deps:check` prints the ignored advisories and the release-age exemptions on every run. Each
entry is removed as soon as a fix ships; a release-age exemption also fails the check from its
expiry date on.

| Advisory                                                                                                           | Package (path)                                                                           | Handling                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GHSA-w74x-v6f9-j3xg, GHSA-wjr9-j795-jxcr (moderate), GHSA-xhq7-xmqj-769h, GHSA-333x-w4r6-6crp (low)                | fast-uri (`ajv` in commitlint, secretlint, the Nest CLI, the Prisma CLI, astro check)    | fixed: `overrides` forces 3.1.9 or later within ajv's range; development tools only                                                                                     |
| GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 (moderate) | glob, minimatch (build and development tools: Jest's coverage, the Nest CLI, Expo's CLI) | open, below the audit level: the fixes are new majors the tools that pull them do not accept; never in an app binary or a server image. Re-check with every tool update |
| GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff (moderate)                                           | css-what (`svgo` in Astro's build)                                                       | open, below the audit level: the fix is a new major `css-select` does not accept; a build tool, never in a served page. Re-check with every Astro update                |
| GHSA-6jpm-p5cq-9q44 (moderate)                                                                                     | terser (Metro's minifier, Vite's optional one)                                           | fixed: `overrides` forces 5.51.4 or later; build tools only                                                                                                             |

<!-- prometeo:begin api,audit -->

| The APIs                                                                 | Package (path)                                                                                                                 | Handling                                                                                                                   |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| GHSA-ggr8-5vv4-36mx (high)                                               | deepmerge-ts (`@prisma/config`)                                                                                                | fixed: `overrides` forces 8.0.2 or later; remove the override once Prisma resolves it without                              |
| GHSA-7589-6fvf-x4pw (high)                                               | effect (`@prisma/config`: the schema the Prisma CLI validates `prisma.config.ts` with; the CLI is also in the migration image) | fixed: `overrides` forces 3.22.1 or later; remove the override once Prisma resolves it without                             |
| GHSA-3f6p-5ww8-9rcr (high), GHSA-rgwj-5xj2-c3m3 (moderate)               | mysql2 (the `prisma` CLI's MySQL support; the APIs use PostgreSQL)                                                             | fixed: `overrides` forces 3.24.5 or later; remove the override once Prisma resolves it without                             |
| GHSA-27r3-jxmh-p828 (high)                                               | body-parser (express 5: every JSON route)                                                                                      | fixed: `overrides` forces 2.4.0 or later within express's range; remove the override once the lockfile resolves it without |
| GHSA-q7qp-rjg7-q26m (high)                                               | multer (`@nestjs/platform-express`, in the images; no route takes uploads)                                                     | fixed: `overrides` forces 2.5.0; remove the override once `@nestjs/platform-express` requires it                           |
| GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w, GHSA-85x2-q946-cp5h (moderate) | nodemailer (the mail transport)                                                                                                | fixed: the lockfile resolves a version later than 10.1.4                                                                   |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin landing -->

| The landing                                               | Package (path)                                                                                                       | Handling                          |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| GHSA-r3h5-4585-7x3w (moderate), GHSA-mh32-jxcr-mh9f (low) | astro (the landing's static build; the advisory's image endpoint is `@astrojs/node`, which the landing does not use) | fixed: the landing requires 7.4.7 |

<!-- prometeo:end landing -->
<!-- prometeo:begin mobile -->

| The mobile app                                                                                                                                                                                                                                                                                                                                                                              | Package (path)                                                                                 | Handling                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GHSA-pqg4-j6r4-53mv (critical)                                                                                                                                                                                                                                                                                                                                                              | shell-quote (`react-devtools-core` in React Native)                                            | fixed: `overrides` forces 1.11.0 or later; remove the override once React Native's tree resolves it without                                                                                                                                                                                    |
| GHSA-68fv-2mgg-jv7q (high)                                                                                                                                                                                                                                                                                                                                                                  | source-map-js (postcss in Expo's Metro config)                                                 | fixed: `overrides` forces 1.2.2; remove the override once Expo's tree resolves it without                                                                                                                                                                                                      |
| GHSA-86w9-cpqp-85rv, GHSA-5x38-2vff-x55p, GHSA-7wch-p9px-956x, GHSA-8hrf-8g6f-7xwp, GHSA-hqq3-7jhf-c5jx, GHSA-jc66-7q78-782g (high), GHSA-525v-9gp9-w22h, GHSA-5cwg-6vw7-rj6p, GHSA-6wvx-3r32-xmcg, GHSA-w4xr-hqv8-ch44, GHSA-6cv4-p8m7-4r25, GHSA-j8rw-jp99-435v (moderate), GHSA-4642-5mcj-2rqw, GHSA-4487-j8r4-4g2f, GHSA-h6cr-wjv9-3cpp, GHSA-6889-vf6x-f3g5, GHSA-w73w-hhm4-q25p (low) | node-forge (`@expo/cli` update code-signing helpers)                                           | fixed: `overrides` forces 1.4.4 or later; development tools, not in the app binary; remove the override once `@expo/cli` requires it                                                                                                                                                           |
| GHSA-4528-x5fx-h6hg (high)                                                                                                                                                                                                                                                                                                                                                                  | joi (the peer `@hookform/resolvers` installs for its joi resolver; the app validates with zod) | fixed: `overrides` narrows the optional peer to 17.13.9 or later, so no vulnerable joi is installed (none is, today); remove the override once `@hookform/resolvers` no longer accepts a vulnerable joi                                                                                        |
| GHSA-mrhx-c7xc-m3w5 (high)                                                                                                                                                                                                                                                                                                                                                                  | zod 3 (`@expo/cli`; the apps and the APIs use zod 4)                                           | `audit.ignore`: no fixed 3.x exists, and every `@expo/cli` up to 58.1.15 required `^3.25.76`; a development tool validating its own configuration, never in the app binary. The `@expo/cli` the lockfile resolves today pulls no zod 3: delete the entry with the next update that confirms it |

<!-- prometeo:end mobile -->

## Dependency policy

`scripts/check-dependencies.mjs` (`pnpm deps:check`, part of `pnpm security`) enforces
`scripts/dependency-policy.json`:

- every package comes from the npm registry, with an integrity hash in the lockfile (a direct
  dependency linked from a local directory fails too; the workspace's own packages, `workspace:*`,
  are the exception);
- licenses: an allowlist for everything, a wider one for development-only packages, and named
  exceptions with their reason (for example the Sentry CLI, a build-time tool under the Functional
  Source License). An SPDX expression passes when it can be met with allowed licenses alone, read
  as SPDX reads it (`(MIT OR Apache-2.0) AND GPL-3.0` needs GPL-3.0), each version on its own
  (`scripts/licenses.mjs`);
- release sets: packages published together as one release resolve to one version wherever the
  workspace uses them (`scripts/release-sets.mjs`). Prisma's CLI, client and driver adapter are
  one: the CLI generates the code the client runs, so an update that moved the client alone (the
  trust policy had refused the CLI's new version) would build and pass the tests with two releases
  mixed. OpenTelemetry JS is two: its stable packages and its experimental ones (0.x), each
  released together and pinning the other line exactly. Each set has a Dependabot group of its
  own (OpenTelemetry's two share one, with the contrib instrumentations);
- the catalog: a dependency two or more packages use is declared once, in the default catalog of
  `pnpm-workspace.yaml`, and as `catalog:` in each `package.json`, except the ones
  `scripts/catalog.mjs` keeps out with their reason;
- the supply-chain settings above cannot be weakened without failing the check
  (`scripts/install-settings.mjs`, which reads `pnpm-workspace.yaml` as YAML and fails on what it
  cannot read unambiguously, such as anchors or a key set twice):

| Setting                                        | Fails when                                                                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `minimumReleaseAge`                            | missing or below 10080 minutes (seven days)                                                                                                |
| `minimumReleaseAgeStrict`                      | `false` (pnpm would fall back to a younger version)                                                                                        |
| `minimumReleaseAgeExclude`                     | an entry is a name or a pattern, is not recorded in the policy, or has reached its `expires` date (set at most the delay plus a day ahead) |
| `trustPolicy`, `blockExoticSubdeps`            | not `no-downgrade`, not `true`                                                                                                             |
| `trustPolicyIgnoreAfter`                       | below 43200 minutes (30 days); left out, every version is compared                                                                         |
| `trustPolicyExclude`                           | an entry is not recorded in the policy with its reason                                                                                     |
| `allowBuilds`                                  | an entry is not `false` and not recorded in the policy with its reason                                                                     |
| `dangerouslyAllowAllBuilds`, `strictDepBuilds` | `true` (every install script would run), `false` (an unreviewed build script would no longer stop the install)                             |
| an exception in the policy (any of the above)  | its entry is gone from `pnpm-workspace.yaml`, or it has no reason                                                                          |

Changing the policy is a reviewed decision (CODEOWNERS).

## Static analysis

| Tool                      | Runs                                                    | Scope                                                                                                 |
| ------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| TypeScript strict, ESLint | pre-commit (ESLint, staged files), pre-push (types), CI | type safety, each package's architecture rules, React and hooks rules                                 |
| Semgrep (`pnpm sast`)     | CI, on demand (Docker)                                  | curated rulesets: OWASP Top 10, TypeScript, React, Node.js, Express, JWT, Dockerfiles, nginx, secrets |
| Trivy                     | CI (the Images job)                                     | the server images: operating system packages and Node.js packages; fixable HIGH and CRITICAL fail     |
| OWASP ZAP                 | CI, weekly (advisory)                                   | the production images, started on the runner: the rules of `.github/zap-rules*.tsv`                   |
| CodeQL                    | CI, opt-in (`ENABLE_CODEQL=true`)                       | `security-extended` queries                                                                           |
| Dependency review         | pull requests, opt-in (`ENABLE_DEPENDENCY_REVIEW=true`) | the dependencies a pull request adds                                                                  |
| zizmor, actionlint        | CI, `pnpm lint:workflows` (Docker)                      | the workflows themselves                                                                              |
| secretlint, gitleaks      | pre-commit and CI; gitleaks on history                  | secrets                                                                                               |

CodeQL and dependency review need a public repository or GitHub Advanced Security: Prometeo is
public and can turn both on; a private project created from it turns them on (repository
variables) only when its plan includes them.

Any finding fails. A false positive is suppressed where it occurs with the reason on the same line
(`// nosemgrep: <rule> -- why`), so review sees it.

## Release integrity

- Releases and deployments come only from commits on `main` that passed every gate, started by a
  person through a protected GitHub environment ([docs/ci-cd.md](docs/ci-cd.md)).
- The server images are built by CI, pinned by digest, and deployed by digest; a rollback
  redeploys the previous digests.
  <!-- prometeo:begin mobile -->
- The mobile app: signing keys never leave EAS; Google Play App Signing holds the Android app
  signing key. OTA updates reach only builds of the same native fingerprint; the production
  channel is protected. For end-to-end verification of updates, enable EAS Update code signing
  (`--private-key-path`, the certificate in `apps/mobile/app.config.ts` under
  `updates.codeSigningCertificate`) when the account plan allows it.
  <!-- prometeo:end mobile -->
