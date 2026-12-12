# Security

The security design of the APIs and of the clients that call them: what they do, where, what they
do not do, and what every project still has to decide. The security policy, reporting a
vulnerability included, is in [SECURITY.md](../SECURITY.md).
<!-- prometeo:begin api -->

The product API (`apps/api`) keeps the product's accounts and sessions. Each client has session
routes of its own, and each set refuses what belongs to the other client
([ADR 0014](adr/0014-one-api-for-browser-and-mobile-sessions.md)).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app (`apps/web`, served under `/app/`) holds its refresh token in an httpOnly cookie and
its access token in memory: [Browser sessions](#browser-sessions), [Web client](#web-client).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app (`apps/mobile`) holds its refresh token in the device's secure storage and sends it
in request bodies under `/api/mobile`: [Mobile sessions](#mobile-sessions). Its half of the design
(the device, the network rules, OWASP MASVS, the data inventory) is in
[SECURITY.md](../SECURITY.md#owasp-masvs).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's API and panel (`apps/audit-api`, `apps/audit-panel`) are built on the same design: the
generic controls on this page apply to them. Their own flows, and what Audit Hub adds (a second
factor for every account, panel roles, closed sign-up, the audit log's integrity), are in
[docs/audit/security.md](audit/security.md).
<!-- prometeo:end audit -->

No configuration makes an application impenetrable. These controls close the common, well-known
attacks by default and make the rest visible: [Known limits](#known-limits) lists what stays open
on purpose, and [Per project](#per-project-requiere-configuración) what each project must decide.

Paths are relative to each API's `src/` folder unless they start at the repository root (`apps/`,
`deploy/`, `packages/`, `scripts/`, `.github/`, `docs/`).

## Controls by OWASP Top 10 (2021) category

| Risk                                  | Control                                                                                                                                                                                                                                                                                                                                                                  | Where                                                                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| A01 Broken access control             | `@Auth(...roles)` on every non-public route; ownership checks in the services' queries (404 for others' records); Fetch Metadata guard on every route                                                                                                                                                                                                                    | `auth/auth.decorator.ts`, `users/users.service.ts`, `common/guards`                                                                       |
| A02 Cryptographic failures            | argon2id (OWASP parameters); refresh tokens and one-time tokens stored as SHA-256; HS256 pinned on signer and verifier, 64+ character secret; refresh tokens where no page script can read them; `Cache-Control: no-store` on every API response; HTTPS at the edge                                                                                                      | `auth/password.ts`, `auth/sessions.service.ts`, `auth/account-tokens.ts`, `auth/auth.module.ts`, `env/`                                   |
| A03 Injection                         | Zod validation of every body and query; Prisma parameterized queries (ESLint forbids the `*Unsafe` raw variants); every value in an email template HTML-escaped, no line break in a subject; strict CSPs on the web servers; SAST (Semgrep) on every pull request; ZAP API scan (DAST) weekly                                                                            | `common/pipes`, `common/openapi`, `infrastructure/mail/templates`, `packages/eslint-config`, `scripts/sast.mjs`, `.github/zap-rules*.tsv` |
| A04 Insecure design                   | Contract review before implementation (each API generates its OpenAPI contract in `openapi/`, reviewed like code); threat questions in code review; Definition of Done security item                                                                                                                                                                                     | `openapi/README.md`, `docs/code-review.md`, `docs/definition-of-done.md`                                                                  |
| A05 Security misconfiguration         | Validated env (boot fails on bad config; `NODE_ENV` has no default; `TRUST_PROXY` required in production); helmet headers; no Swagger UI in production; API on loopback outside production; health probes not public; non-root containers without Node.js package managers                                                                                               | `env/`, `app.setup.ts`, `server.ts`, the Dockerfiles, the nginx configurations                                                            |
| A06 Vulnerable components             | `pnpm audit` (high+ fails) locally and in CI; image scanning (Trivy) in CI; Dependabot; seven-day release delay, trust-downgrade refusal, install-script allowlist, registry-only sources, one version of each shared dependency (pnpm's catalog) and a license policy; GitHub Actions pinned by SHA, tool and base images by digest                                     | `pnpm-workspace.yaml`, `scripts/dependency-policy.json`, `.github/`                                                                       |
| A07 Identification and authentication | Short access tokens, kept in memory by the clients; rotating refresh tokens in families with reuse detection and a 90-day absolute lifetime; timing-safe sign-in; sign-in attempts limited by a client address that a forged `X-Forwarded-For` cannot choose                                                                                                             | `auth/`                                                                                                                                   |
| A08 Software and data integrity       | Frozen lockfile installs with sha512 integrity, lockfile diffs visible in review; committed migrations only; CI gates before merge; workflows audited (zizmor) with least-privilege tokens; deployments of commits on `main` only, the gates re-run on that exact commit; immutable release tags; SBOM per release; provenance and SBOM attestations on published images | `.github/workflows/`, `.github/rulesets/`, `scripts/check-dependencies.mjs`                                                               |
| A09 Logging and monitoring failures   | Structured logs with request ids shared by nginx and the API; automatic redaction of credentials in every log line, error report and span; 5xx logged with stack and origin; access logs without query strings or bodies; theft of a refresh token logged as a warning; optional error tracking and tracing with the same redaction                                      | `common/logging/`, `observability/`, [observability.md](observability.md)                                                                 |
| A10 Server-side request forgery       | No outbound request beyond the services the API is configured for; integrations use `createExternalHttpClient`, which keeps every path under the configured base URL (values encoded as segments); any feature that fetches a user-supplied URL needs an allowlist (REQUIERE CONFIGURACIÓN); nginx sends the API its own upstream name as `Host`                         | `common/http/external-http.ts`, the nginx configurations                                                                                  |

The clients add their own controls to these.
<!-- prometeo:begin web -->

**The web app:** route guards (A01, [Route protection](#route-protection)); the access token in
memory only, never in `localStorage` or `sessionStorage` (A02, A07); React's escaping, with ESLint
refusing `dangerouslySetInnerHTML`, under the strict CSP of the public web image (A03)
(`apps/web/src/auth/`, `deploy/web-image/nginx/`).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app:** the refresh token in the iOS Keychain or the Android Keystore (A02,
[SECURITY.md](../SECURITY.md#storage)), its own redaction of what leaves the device (A09), and the
controls of OWASP MASVS ([SECURITY.md](../SECURITY.md#owasp-masvs)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

**The landing:** static HTML and CSS under a CSP that allows no script at all (A03, A05).
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

**Audit Hub's panel:** route guards, React's escaping and a strict CSP of its own image (A01, A03);
Audit Hub adds a second factor and recent authentication (A07) and an audit log sealed against
changes (A08, A09) ([docs/audit/security.md](audit/security.md)).
<!-- prometeo:end audit -->

## Authentication and tokens

Each API keeps its own accounts: an email and a password. A session is a short access token and a
refresh token that works once and is replaced at every renewal. Where the refresh token travels
depends on the client: each client's section below says how.
<!-- prometeo:begin api -->

**Not included in the product API** (REQUIERE CONFIGURACIÓN per product): MFA, SSO, account
lockout per user, a list of the account's sessions, changing a user's role through the API (an
operator's job).
<!-- prometeo:end api -->

- **Access token:** JWT, HS256, 15 minutes (the `expiresIn` of every session response), with the
  claims `sub`, `role` and `sv` (the account's security version). The clients keep it in memory
  only and send it as `Authorization: Bearer` (the scheme in any letter case). It is verified
  offline (signature, expiry, claims shape), with the algorithm pinned, then `sv` against the
  account's `security_version` (one primary-key lookup per request): a password change or reset,
  a change of email or its undo increments it, so every access token issued before is refused at
  once, not when it expires; an account that no longer exists has no row, so its tokens are
  refused too ([ADR 0006](adr/0006-security-version-in-access-tokens.md)).
- **Refresh token:** 32 random bytes in base64url (43 characters). The database keeps only its
  SHA-256: a leaked table cannot be replayed, and since the token has full entropy a plain hash is
  enough (no secret, an exact lookup).
- **Sign-in** answers one message for an unknown email and a wrong password, with equal timing (a
  dummy hash, built at boot, so the first unknown email after a start pays no extra hash). No
  password policy applies at sign-in: what was accepted when it was set keeps working. Attempts
  are limited ([Rate limiting](#rate-limiting)).
- **Lifetimes:** each rotation slides the session to 30 days of inactivity; a family ends 90 days
  after its sign-in whatever the activity (`REFRESH_FAMILY_MAX_AGE_SEC`). Expired rows are swept
  at boot and hourly; revoked ones stay until their own expiry, so a replay is recognized at any
  point of a token's life.

### Sessions

Refresh token rotation with family revocation, the pattern of RFC 9700
(`auth/sessions.service.ts`):

- **Rotation and families:** every refresh token works once. A renewal revokes it as rotated,
  creates its successor in the same family (one family per sign-in) and returns the new tokens,
  with the user and the role read fresh from the database: a role change applies at the next
  renewal.
- **Reuse detection:** a token presented again after its rotation means someone else holds a copy:
  its whole family ends (the thief's copy and the user's current token), the incident is logged as
  a warning (`Refresh token reuse for user <id> (at refresh)`, or `(at sign-in)` or `(at logout)`
  when the token comes with a sign-in or to a logout), and the user's other families (other
  devices) are untouched. The request
  answers 401. Within 30 seconds of the rotation (`REFRESH_REUSE_LEEWAY_SEC`), the client's own
  rule applies instead (below).
- **One change at a time:** every change to a user's sessions (sign-ins, rotations, logouts,
  revocations) and every account change (a new password, a reset, a change of email, a deletion)
  takes that user's row lock first (`SELECT ... FOR UPDATE` on `users`), so they never interleave.
  Those transactions run in READ COMMITTED whatever the database's default, so what they read
  after the lock is what the one they waited for committed (under a stricter default, a renewal
  that waited for another would fail with a serialization error). A sign-in whose password hash
  changed between the check and the session (a password change in between) is refused, so it
  cannot outlive the revocation. Revoking sessions by hand takes the same lock
  (`SessionsService.revokeAll`, or `lockUser` inside a transaction): a plain `UPDATE` misses the
  token a renewal in flight commits after it.
- **Failures:** only a 401 means the session ended. A renewal that fails on the server (a database
  failover: a 5xx) rolls back and changes nothing, so the token still works when retried and an
  outage signs nobody out; the clients keep their tokens on anything but a 401.

How each client holds and renews its session follows.
<!-- prometeo:begin web,audit -->

### Browser sessions

A browser keeps the refresh token in a cookie that no script can read, and the access token in the
page's memory only. The cookie is an ambient credential: [CSRF, CORS, XSS](#csrf-cors-xss) says
what keeps other sites from riding it.

- **The cookie:** httpOnly, `Secure` in production, `SameSite` from `AUTH_COOKIE_SAMESITE`
  (`strict` by default; `none` only in production, since it needs `Secure`), expiring with its
  session. In production it is `__Host-refresh_token`: the prefix makes browsers accept it only
  `Secure`, without `Domain` and on `Path=/`, so a site on a sibling subdomain cannot plant one
  (cookie tossing, which would sign the victim in to the attacker's account). The price of
  `Path=/` is that it also travels with requests outside `/api/auth`, where nothing reads it. Plain
  HTTP (development, tests) cannot use the prefix: there it is `refresh_token` on `Path=/api/auth`.
- **`has_session`:** a readable companion cookie that holds no secret, only the fact that a
  refresh is worth trying: without it a page skips its boot refresh (and the 401 an anonymous
  visitor would collect). Set and cleared with the refresh cookie.
- **Session responses** carry the access token, its `expiresIn` and the user, never the refresh
  token. Refresh and logout read the cookie only, never a body field.
- **Starting a session** ends the family the browser's cookie still held: one family per browser.
- **Two refreshes of one token within 30 seconds** are two tabs racing with one cookie jar: the
  second answers 401 and nothing changes (the winner's cookie is already in the jar). Past the
  window, a token presented again is reuse, and its family ends.
- **Logout** ends the family of the presented cookie, even a token already rotated (a tab that
  missed a rotation still signs the session out), then clears both cookies. When the database
  cannot be reached it answers 500 and keeps them: the family is still live, and the sign-in
  page's retry needs the cookie to end it.
- **Two refresh cookies** (one planted for a parent domain next to ours, where the prefix is not
  available) are never guessed between: refresh answers `401 Ambiguous session cookies` without
  clearing anything (clearing would delete only ours and hand the next refresh to the planted
  one), and sign-in ends neither.
- **Failures:** only a 401 clears the cookies. Two refresh cookies keep them (above), a lost race
  keeps them, and so does a server error: a database failover signs nobody out.

<!-- prometeo:end web,audit -->
<!-- prometeo:begin web -->

The web app's session routes are `POST /api/auth/sign-in`, `/api/auth/refresh`, `/api/auth/logout`,
`/api/auth/sign-ups/confirm`, `/api/auth/invitations/accept` and `POST /api/account/password`: each
answers a `BrowserSession` (`{ accessToken, expiresIn, sessionId, user }`) and sets the cookies
(`auth/browser-sessions.controller.ts`, `auth/session-cookies.ts`). No cookie parser runs for the
whole API: only these routes take the refresh cookie as a credential, so no other route can be
authenticated by a cookie, even by mistake.

The session's id (`sessionId`: its family, the same across refreshes) is not a credential: it lets
a logout name the sessions it ends (`{ "sessionIds": [...] }`: a client's retry, and its logout of
a session it discarded). Such a logout ends the cookie's family only when it is one of them, and
touches the cookies only then: a session started meanwhile is left alone, and gets its
`has_session` hint back unless the refresh cookies are ambiguous. It tries up to four refresh
cookies the request carries; only named sessions end, so that is safe. Ids compare in lower case.

### Web client

The web app's half of the session (`apps/web/src/auth/`):

- **401 handling** (`middleware.ts`): a 401 to a request that carried a token triggers one refresh
  (shared by every concurrent caller) and one replay; a second 401 signs out, unless a newer
  session (a password change answered meanwhile) replaced the one replayed. A request that went
  out without a token is left alone; when another request already refreshed, the replay uses that
  token instead of rotating again; and a request is never replayed for another user than the one
  who sent it.
- **One cookie change at a time across tabs** (`session.ts`): tabs share the cookie, and refresh
  (which rotates it), sign-in (which replaces it) and logout (which clears it) all write it, so
  they take turns through two Web Locks: refreshes and sign-ins share one, sign-ins and logouts the
  other. No tab presents a token another has just rotated, and no late answer undoes a newer one:
  a refresh answered after another tab's sign-in would put the old session back, a logout would
  clear the new one. A logout never waits for a refresh. A refresh gives up after 10 seconds
  without an answer, a sign-in or a logout after 20, so a stalled one cannot hold a lock for every
  tab. Without Web Locks (or when the browser refuses one), one retry covers a race between two
  refreshes.
- **A rate-limited boot** (`429` on the first refresh of a page) waits out a `Retry-After` of up to
  5 seconds once, then settles as usual: people behind one address share its per-IP ceiling, and
  a `429` says nothing about the session.
- **A refresh survives the page** (`keepalive`): the server rotates the token before it answers,
  so a refresh abandoned by a reload, a navigation or a closed tab would leave the old cookie in
  the jar, read as a lost race at the next page load and as theft 30 seconds later. Its answer
  lands after the page is gone, and the next page's one retry picks up the new cookie.
- **Sign-out** is immediate in the tab and in the other open tabs (`BroadcastChannel`), including
  one that was picking up the session at that moment (its refresh never lands). The `has_session`
  hint is dropped first, so even a page closed at that instant leaves nothing the next visit would
  restore; the logout request leaves at once, with `keepalive` so closing the page does not cancel
  it, without waiting for a refresh in flight (any token of the family ends the whole family):
  only another tab's sign-in on its way goes first; if it succeeds it ends this session itself,
  and if it fails this logout follows (or the sign-in page's retry). A rotation that lands after
  the sign-out cannot bring the hint back: it is dropped again, unless a sign-in followed the
  sign-out (the hint is then the new session's). If the server cannot be reached, the sign-in page
  says so and offers a retry, which names the session the sign-out ended and every discarded
  session whose own logout failed (at most four): a newer sign-in another tab made meanwhile
  stands. When one of them is unknown (a sign-out of a tab that never learnt its session), the
  retry ends the cookie's session, whichever it is. Only a logout issued since the latest sign-out
  sets what the page says; an older one's answer cannot bring back the hint that sign-out dropped.
  Each tab knows the browser's session, its own or the one another tab announced
  (`BroadcastChannel`). A sign-out never joins a retry still on its way: it sends its own logout,
  for the cookie's session, whichever it is.
- **Picking up another tab's sign-in:** an anonymous tab refreshes when told; a refresh of its own
  still on its way from before a sign-out is waited for, not joined (its answer is dropped), and a
  sign-out that comes meanwhile calls the pick-up off.
- **Ordering:** a sign-in waits for a logout or a refresh still on its way, which would otherwise
  clear or replace the cookie it sets; a refresh that lands after a sign-in or a sign-out never
  overwrites it; a sign-in or a password change still on its way when a sign-out reaches the tab
  (this tab's, or another tab's; a sign-in still waiting for a lock is not on its way yet, and
  stands once sent) does not sign the tab back in, and the session it started is ended on the
  server too, by a logout that names it (and the session the sign-out ended), behind the
  sign-out's own: the server ends whichever of them the cookie holds by then, a later rotation
  included, and leaves a newer session alone. When that logout fails, the sign-in page says the
  session may still be valid and its retry names it.
- After a sign-out the next user starts at home, not on the page the previous one left.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

### Mobile sessions

The mobile app has no cookie jar it controls: it keeps the refresh token in the device's secure
storage and sends it in the body of its own routes, under `/api/mobile`
([ADR 0007](adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md)). Its renewals lose their
answers to dropped connections, so its rule for the 30-second window is a retry, not a race. The
app's half (memory, secure storage, renewal, sign-out):
[mobile-architecture.md](mobile-architecture.md#authentication).

- **Routes:** `POST /api/mobile/auth/sign-in`, `/api/mobile/auth/refresh`,
  `/api/mobile/auth/sign-ups/confirm`, `/api/mobile/auth/invitations/accept` and
  `POST /api/mobile/account/password` answer `{ accessToken, refreshToken, expiresIn, user }` (the
  contract's `Session`; `user` is a `SessionUser`: id, email, name, role). Refresh and
  `POST /api/mobile/auth/logout` take `{ refreshToken }` in the body; anything but 43 base64url
  characters is refused (400) before any lookup. They set no cookie and read none
  (`auth/mobile-sessions.controller.ts`).
- **Browsers refused:** every `/api/mobile` route answers 403 to a request that carries `Origin`,
  `Sec-Fetch-Site`, `Sec-Fetch-Mode` or `Sec-Fetch-Dest`, or a refresh cookie, before its body is
  read (`auth/mobile-client.guard.ts`). Browsers add those headers themselves and no script can
  remove them (forbidden header names), so no page, an injected script included, can make a
  browser obtain a refresh token in a body or register a device; native code sends none of them.
- **Sign-in** starts a family of its own: each device has its own session, and signing in on one
  ends none of the others.
- **The reuse window, for lost answers:** the server rotated the token, the connection dropped
  before the answer arrived, and the phone, which still holds the old token, sends it again. A
  token presented again within 30 seconds of its rotation, while the successor that rotation
  created was never used, is that renewal retried: it gets a new pair. The unused successor is
  revoked and marked `superseded`, and the retried token's `replaced_by_id` points at the new one.
  A retry keeps the time of the first rotation, so retries never stretch the window. Past the
  window, or within it with the successor already used (another client renewed with it), the token
  is reused: the family ends. The 90-day family limit holds for a retried renewal too.
- **A superseded token presented later** (the lost answer reached someone after all) means two
  clients hold the family: it ends, logged as reuse.
- **Concurrent renewals of one token** (a retry sent while the first is still running) are
  serialized by the user's row lock: the second finds the token just rotated and its successor
  unused, a retry within the window. Both answer 200, and the **last** pair is the live one, the
  first superseded: that is the answer the phone waits for, since it dropped the first request when
  it retried. The family is never left without a live session and never has two. A logout that
  races a renewal of the same token leaves no live session.
- **Logout** (`POST /api/mobile/auth/logout`, 204) ends the family of the presented token,
  whatever its state: a token already rotated (a sign-out that raced a renewal sends the previous
  one) still ends the session it belongs to. Idempotent: a token already ended, expired or unknown
  answers 204 too. When the database cannot be reached it answers 500 and nothing changes; a retry
  ends the session.
- **On the device:** the app keeps the refresh token in SecureStore (the Keychain / the Android
  Keystore, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: never in a backup or on another device) and the
  access token in memory only ([SECURITY.md](../SECURITY.md#storage)).
- **Accepted trade-off:** a copy of a token replayed within 30 seconds of its rotation, before the
  legitimate client used the successor, gets a pair. The theft is detected at the legitimate
  client's next renewal (its token is superseded by then) and the family ends there.

<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Each session belongs to its client

Each client of the product API has session routes of its own
([ADR 0014](adr/0014-one-api-for-browser-and-mobile-sessions.md)), and a session never crosses from
one client's routes to another's:

- **Bound at sign-in:** `sessions.client` records the client whose routes started the family
  (`browser` or `mobile`), and every rotation keeps it. A refresh token presented on another
  client's routes was taken out of the client it was issued to: its family ends, the API logs
  `Refresh token of a <client> session presented by a <other> client for user <id>` as a warning,
  and the request answers 401 (a logout, 204).
- **Named in the access token:** the claim `cl` (next to `sub`, `role` and `sv`;
  `RequestUser.client`). A route that only one client may use declares it
  (`@SessionClientOnly('browser' | 'mobile')`), and the auth guard answers 403 to another client's
  access tokens, even replayed from outside that client. Every other route serves every client.
- **The 30-second window follows the client:** each client's section above says which rule
  applies to its families.

<!-- prometeo:end api -->

### Passwords

The policy of every password a person sets (`auth/password-policy.ts`; `user:create`, sign-up,
invitation acceptance, password reset and change, the undo of a change of email), following NIST SP
800-63B-4 and the password requirements of OWASP ASVS 5.0 (chapter V6). The design follows them; it
is not certified, and a project that needs a compliance claim verifies it itself.

- **Length:** 15 to 200 characters, counted as code points (an emoji is one), never truncated. A
  request carries at most 400 UTF-16 units of password (200 characters outside the basic plane): a
  longer field is refused before any hashing. No composition rules (no "one digit, one symbol"), no
  periodic expiry; spaces and any Unicode are allowed.
- **Normalized** to NFKC before hashing and comparing, so the same passphrase typed on another
  keyboard or device matches. Hashes made before normalization still verify (the raw form is tried
  when it differs), so no existing password stops working.
- **Refused:** the 16,050 passwords of 15 characters or more that are most used (SecLists, checked
  locally: a password never leaves the API, `scripts/build-common-passwords.mjs` pins the source by
  commit and SHA-256); repeated characters, sequences (`abcdef...`) and repeated blocks; the
  account's email address, its local part or a word of the name (4 characters or more). A refused
  password answers 400 with the reason, its field named in `errors` (`password`, or `newPassword`
  for a change: [error-handling.md](error-handling.md)).
- **Argon2id** (19 MiB, 2 passes, parallelism 1: OWASP's minimum configuration). Sign-in hashes
  once whether the account exists or not (a dummy hash), so timing does not reveal accounts.

The clients check what they can before sending, for quick feedback; the API has the last word.
<!-- prometeo:begin web -->

The web app checks every rule but the list of common passwords, which only the API holds
(`apps/web/src/auth/password-rules.ts`). Every password field has a button to show what was typed
(a real button, keyboard-reachable, `aria-pressed`), so a long passphrase can be checked before it
is submitted.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app checks the length (`apps/mobile/src/auth/passwords.ts`) and shows the API's reason
under the field.
<!-- prometeo:end mobile -->

### One-time tokens

The links the API emails (password reset, sign-up confirmation, invitation, change of email and its
undo) carry one-time tokens. An account's own links live in `account_tokens`
(`auth/account-tokens.ts`); a sign-up's and an invitation's token lives on its row:

- **256 random bits** (32 bytes, base64url: 43 characters), minted when the message is sent (the
  outbox renders it then), so a message that is never sent leaves no working token behind. The
  database keeps only its SHA-256: the token exists in the message on its way and in the link its
  owner opens, never in the database or the outbox.
- **Bound to the account:** an account token records its purpose, the account, the address it was
  sent to and the account's `security_version`. It works once, until it expires, and only while the
  account is as it was when it was minted (the same `security_version` and address), except the
  undo link of a change of email ([Change of email](#change-of-email)). A new link of a kind
  replaces the earlier unused ones, so only the latest message's link works; a credential change
  ends every outstanding one.
- **Every copy of one message works:** email is delivered at least once, and a message sent again
  (a retry, a takeover) is rendered again, with a token of its own. The earlier copies' tokens stay
  valid (`account_tokens.mail_message_id`; `earlier_token_hashes` on a sign-up or an invitation,
  which has one message), since both copies share one `Message-ID` and a mailbox may keep only the
  first. Each lasts as long as the copy it came in says: an account link from its own render, a
  sign-up's or an invitation's links until the newest copy's expiry (the row has one). Using one
  ends the others with it (the flow that uses it drops the account's unused links of the kind, or
  deletes the sign-up or the invitation).
- **Spent once:** using an account token locks the account's row, then the token's
  (`FOR UPDATE`), checks it and marks it used, in the transaction that makes the change; a
  sign-up's or an invitation's row is locked and deleted in the transaction that creates the
  account. Two requests with one token: one succeeds, the other finds it used or gone. Every token
  that does not work answers one 404 ("invalid or expired"), whatever the reason. A token that is
  not 43 base64url characters is refused (400) before any lookup.
- **Swept:** used and expired tokens a day later (the hash is worthless by then; the day leaves a
  trace for an investigation of the moments around it), with the sign-ups and invitations nobody
  can finish any more.

**The link** is built from configuration only (`APP_ORIGIN`, the page and `#token=...`), never
from a request's `Host`. The token travels after `#`, which no browser sends to a server or in a
`Referer`. Opening a link changes nothing: only the request that sends the token, from the page or
the screen where the person submits it, spends it, so a mail scanner or a preview that fetches the
link does no harm.
<!-- prometeo:begin api -->

The product API's links are `APP_ORIGIN` + `APP_BASE_PATH` (`/app` by default) + the page, for
example `https://app.example.com/app/reset-password#token=...`: the public web image serves them
([architecture.md](architecture.md#email)).
<!-- prometeo:end api -->
<!-- prometeo:begin web,audit -->

A browser page that a link opens reads the token, takes it out of the address bar and the history
at once (`replace`, not `push`), keeps it in memory only (never browser storage) and drops it once
used (`src/auth/useLinkToken.ts`).
<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

For the mobile app, `APP_ORIGIN` is the https domain it claims for universal links and App Links
([mobile-architecture.md](mobile-architecture.md#deep-links)): it opens a link only through the
allowlist of `apps/mobile/src/lib/links.ts`, and its screens for these links keep the token in
memory only, never in storage, logs or reports.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Password recovery

- **Asking for a link** (`POST /api/auth/password-resets`, `auth/password-reset.service.ts`):
  answers 204 at once, the same for any address, before looking it up; the lookup and the queueing
  run after the answer, so neither the body, the status nor the timing tells whether an account
  exists. Limits: 5 requests per 15 minutes per address tried, at most 50 per 15 minutes from one
  IP, and per address one message a minute and `MAIL_DAILY_LIMIT_PER_ADDRESS` a day (shared by
  every instance, [Email](#email)); an address differing only in letter case or spaces is the same
  address. 503 when email is off, and `GET /api/auth/capabilities` tells the clients not to offer
  it.
- **The token** ([One-time tokens](#one-time-tokens)): valid for 30 minutes, at the page
  `reset-password`.
- **Using it** (`POST /api/auth/password-resets/confirm`): the new password is checked first (a
  refused one keeps the link working); then one transaction, under the account's row lock, locks
  the token row, requires it unused, unexpired, for the same account, address and
  `security_version`, marks it used, replaces the hash, increments `security_version`, ends every
  refresh session and other reset link, and queues a notice to the owner. Two simultaneous uses:
  one 204, the other 404. Any failure rolls all of it back. Nobody is signed in: the person signs
  in with the new password on each device.
- **The notice** ("your password was changed", never held back by the per-address limits) says
  when and how, and links to password recovery in case it was not the owner. It carries no token.
- **Logs** name the account by id, never its address; tokens, passwords and links are never logged
  (the logger also redacts credential shapes).

### Password change

Signed in, from the client's own route (`account/account.service.ts`):

- **The current password again:** a session alone is not enough (it may be in someone else's
  hands). A wrong one answers 403, not 401: the session is fine, the confirmation is not, and a 401
  would make the client renew its session and send the request again. 5 attempts per 15 minutes
  per user.
- **The same policy** for the new one ([Passwords](#passwords)).
- **One transaction** under the account's row lock: a change is refused if the password changed
  meanwhile (409); otherwise the hash is replaced, `security_version` increments (every access
  token ends at once), every session and reset link ends, and the notice is queued.
- **The client that asked carries on** in a new session the answer brings; every other device is
  signed out at once.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app changes it with `POST /api/account/password`, which takes the web app's access tokens
only and answers a `BrowserSession` with a new refresh cookie.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app changes it with `POST /api/mobile/account/password`, which takes the app's access
tokens only and answers a `Session`, which the app adopts.
<!-- prometeo:end mobile -->

### Sign-up

Public sign-up is OPTIONAL: off unless `SIGN_UP_ENABLED=true`, which requires email (the boot fails
otherwise). Off, accounts are created by an operator (`user:create`) or invited, and
`GET /api/auth/capabilities` tells the clients not to offer it (403 on its routes). When it is on:

- **No account until the address is confirmed.** `POST /api/auth/sign-ups` records a pending
  sign-up (`sign_ups`: address, name, the password's Argon2id hash) and emails a link; the account
  is created only when the link is confirmed. Sign-in, password recovery and the user list never
  see an unconfirmed sign-up, and an unconfirmed one cannot sign in. One pending sign-up per
  address: a newer one replaces it and its link, unless its own message is held back by the
  per-address limits (then the earlier one stays as it was).
- **No account enumeration.** The answer (202) is the same, byte for byte and at once, for every
  well-formed request whose password follows the policy (400 otherwise, which says nothing about
  the address); the lookup, the hashing and the queueing run after it. An address that already has
  an account gets a notice to its owner ("someone tried to create an account with this address"),
  never a link; the person signing up cannot tell the difference.
- **The confirmation needs the link AND the password chosen at sign-up.** Someone who signs up with
  another person's address (to pre-claim it) cannot use the account without that person's mailbox;
  and the person who receives a link they did not ask for cannot finish the stranger's sign-up by
  opening it, because they do not know its password (401). Every attempt is counted before its
  password is checked, in one atomic statement, so requests sent in parallel cannot check more
  than five; a wrong fifth drops the sign-up and its link. The confirmation creates the account
  (role `member`) and signs it in: a session of its own, like a sign-in.
- **The token:** 256 random bits, minted when the message is sent, only its SHA-256 stored on the
  sign-up; 24 hours, once (the sign-up row is deleted in the transaction that creates the account,
  under its row lock: two confirmations, one account). The link opens the page `confirm-sign-up`,
  handled like every emailed link ([One-time tokens](#one-time-tokens)). An address that gets an
  account by other means after the link was sent answers 409.

Sign-ups whose link expired a day ago, or whose message never went out, are deleted by the hourly
sweep.
<!-- prometeo:begin api -->

The product API's limits: 5 sign-ups per 15 minutes per address, at most 50 per 15 minutes from one
IP; 10 confirmations per 15 minutes per link, at most 100 per 15 minutes from one IP; per address,
one message a minute and `MAIL_DAILY_LIMIT_PER_ADDRESS` a day, shared with password recovery.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app confirms with `POST /api/auth/sign-ups/confirm` (a `BrowserSession`, and the session the
browser had ends).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app confirms with `POST /api/mobile/auth/sign-ups/confirm` (a `Session`).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub keeps sign-up closed: `SIGN_UP_ENABLED=true` stops its boot
([docs/audit/security.md](audit/security.md#sign-up)).
<!-- prometeo:end audit -->
<!-- prometeo:begin api -->

### Invitations

Administrators invite people through `/api/admin/invitations` (`@Auth('admin')`: the role is
checked by the API on every route, whatever a client shows):

- **No account until it is accepted.** An invitation lives in `invitations` (address, role, who
  invited) until its link is accepted; sign-in, recovery and the user list never see it. Inviting
  an address that has an account answers 409 (administrators see every account anyway); inviting
  one again replaces its invitation and link; revoking deletes it and its link at once. 503 when
  email is off.
- **The person chooses their own name and password** (the password policy applies, a refused one
  keeps the link): the administrator never knows it. The **role is fixed by the administrator** and
  read from the invitation under its row lock when the account is created: nothing in the request
  can change it. An invitation works only while **whoever sent it is still an administrator**: a
  demotion or a deletion voids the invitations they sent, with the role they grant. Accepting takes
  the address's lock, as inviting does, so a new invitation cannot be created alongside an
  acceptance. The acceptance signs the new account in: a session of its own, like a sign-in.
- **The token:** 256 bits minted when the message is sent, only its SHA-256 stored on the
  invitation, 7 days, once (the invitation row is deleted in the transaction that creates the
  account: two acceptances, one account; an address that got an account meanwhile answers 409).
  The link opens the page `accept-invitation`, handled like every emailed link.
- **Limits:** 30 invitations per 15 minutes per administrator; per address, one message a minute
  and `MAIL_DAILY_LIMIT_PER_ADDRESS` a day (an administrator who resends too soon gets 429, and the
  earlier invitation stands); 10 acceptances per 15 minutes per link, at most 100 per 15 minutes
  from one IP. Expired invitations are swept.
- **Logs** name invitations and accounts by id (who invited, who revoked, which account was created
  with which role), never the address.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app accepts with `POST /api/auth/invitations/accept`, which also ends the session the
browser had.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app accepts with `POST /api/mobile/auth/invitations/accept`.
<!-- prometeo:end mobile -->

### Change of email

The account's address changes in three steps, built so that a session (and even the password) in
someone else's hands cannot take the account for good (`account/email-change.service.ts`):

- **Asking** (`POST /api/account/email`, signed in): requires the current password (403 otherwise,
  for the reason a password change gives; 5 attempts per 15 minutes). The current address answers
  400 (`errors` names `newEmail`); 503 when email is off. A link valid for 24 hours goes to the
  **new** address; nothing changes until it is opened. If the new address already has an account,
  its owner gets a notice instead and the person asking is answered the same (202, the lookup after
  the answer): no enumeration. Limited per address like every link.
- **Confirming** (`POST /api/auth/email-changes/confirm`, from the new mailbox, signed in or not):
  the token works once and only while the account is as it was when the change was asked for (same
  address and `security_version`: a password change in between voids it, and a request whose
  message is still in the outbox then goes out with no link). In one transaction under the
  account's row lock: the address changes, `security_version` increases (every access token ends
  at once), every session ends (sign in again with the new address), the other reset and change
  links of the account are dropped, and the **previous** address gets a notice with a link to undo
  the change. An address taken meanwhile answers 409.
- **Undoing** (`POST /api/auth/email-changes/revert`, from the previous mailbox, within **7
  days**): the previous address comes back **with a new password chosen there** (whoever changed
  the address knew the old one), `security_version` increases and every session ends. Every other
  link of the account is dropped **except the undo links of earlier changes**, so the earliest
  owner wins. They are ranked by the change they undo (the account's `security_version` right
  after it), not by when their notice went out: a notice that waited in the outbox still outranks
  the links of later changes, and the notices of later changes still waiting in the outbox are
  dropped unsent (one being composed at that moment is not sent: its template reads its own row
  under the account's lock the undo holds; one already composed goes out with a link the undo
  voided). The previous release's undo drops nothing, so a notice also refuses its link when an
  undo link of its change or an earlier one was used after it was queued (used links are kept a
  day), and a notice of the previous release older than that is dropped (only a failed one put
  back by hand gets there). A row another worker took over mints no second link. A change made
  after an undo is told as usual. An undo that loses a deadlock to the outbox's sweep runs once
  more. Two limits hold only while a deployment replaces the previous release: a notice that
  release queued carries no rank, so it is ranked by the account as it is when it goes out, and an
  undo of any later change, the thief's own included, refuses it (it cannot tell the owner's notice
  from one that would undo an undo; drain the outbox's `email_changed` notices before deploying to
  avoid it, with the API's `mail status` command: [architecture.md](architecture.md#email)); and an
  undo the previous release makes counts from when its request arrived (its password hash comes
  after), so a notice this release queues during those milliseconds still goes out. Whoever took
  the account and undoes their own later change cannot void the owner's link; the owner's link
  voids theirs, whichever notice went out first (every order is tested). The undo link is **not
  bound to the account's later state** and is never replaced by a newer one: changing the address
  again or the password does not void it either. A refused password keeps the link usable; an
  address taken meanwhile answers 409.
- **Links and tokens** as for every emailed link ([One-time tokens](#one-time-tokens)), at the
  pages `confirm-email-change` and `revert-email-change`, with the target address stored next to
  the hash.

The notice to the previous address shows the new one masked (`a•••@example.com`).
<!-- prometeo:begin api -->

In the product API, the confirming and undoing links take 10 uses per 15 minutes per link, at most
100 per 15 minutes from one IP; asking counts per signed-in user.

### Account deletion

`POST /api/account/deletion` with `{ password }`, signed in: 204 (`account/account.service.ts`,
[ADR 0012](adr/0012-account-deletion.md)).

- **The password again:** a session alone is not enough. A wrong password answers 403, not 401:
  the session is fine, the confirmation is not, and a 401 would make the client renew its session
  and send the request again. 5 attempts per 15 minutes per user.
- **For good, at once:** a hard delete, not an anonymization. One transaction, under the account's
  row lock, reads the account again and deletes its row; the database's cascades take everything it
  owns: its sessions, its one-time links (`account_tokens`) and its messages in the outbox.
  Invitations it sent as an administrator lose
  their inviter (`invited_by_id` set to null), which voids them ([Invitations](#invitations)).
  Every access token stops at once (the guard finds no account), and every refresh token too (its
  session row is gone): the device that asked and every other one are signed out at their next
  request.
- **Refused:** the only administrator (409, "The only administrator cannot delete their account":
  nobody could invite or manage anyone). Deletions run one at a time, on every instance (a
  transaction-scoped advisory lock), so the last two administrators cannot both pass the count. A
  password changed between the check and the deletion answers 409; an account deleted meanwhile
  from another device, 404.
- **The notice:** an `account_deleted` message to the account's address, queued in the same
  transaction on a message that belongs to no account (no `user_id`: the user is gone). The address
  stays on the outbox row until the message is sent, then is cleared like any other. It carries no
  link and no secret, says when, and tells a person who did not ask that someone knew the password.
  It also goes to every previous address that could still undo a change of email (its notice still
  queued, which the deletion takes with the account, or its undo link still working): whoever moved
  the account to an address of their own and deleted it cannot keep its owner from hearing of it.
  Never held back by the per-address limits.
- **Records:** the log names the account by id (`Account <id> deleted by its owner`); the metric
  `app.account.deletions` counts deletions, with no attributes.
- **What stays:** database backups taken before the deletion hold the account until they rotate
  out, so their retention is how long a deleted account survives (say so in the privacy policy);
  logs and error reports keep the opaque user id of past requests for their own retention. What the
  API keeps, and what a deletion takes: [SECURITY.md](../SECURITY.md#data-the-api-keeps).

Each client offers it to a signed-in person, who confirms with the password and is signed out
locally after the answer.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app offers it on its Account page.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app offers it in Settings (Delete account); the deletion also takes the account's
devices and their push notifications (cascade). The stores require that an account created
in an app can be deleted from it, and Google Play asks for a web page where people can ask for a
deletion without the app ([store-compliance.md](store-compliance.md)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

The landing's account deletion page says how to delete an account from each client, and how to ask
for it by email when signing in is not possible.
<!-- prometeo:end landing -->

## Secret rotation

`JWT_ACCESS_SECRET` signs access tokens only; refresh sessions do not depend on it, so rotating it
never signs anyone out: a refused access token is renewed by the next refresh. It is also the key
material of the outbox's address hashes (HKDF): after a rotation, hashes made before no longer
match, so the per-address email limits start over and older outbox rows are found by id instead of
by address.

- **Leaked secret:** deploy a new `JWT_ACCESS_SECRET` (`openssl rand -hex 32`) without
  `JWT_ACCESS_SECRET_PREVIOUS`. Every token signed with the old one, forged or not, is refused at
  once.
- **Planned rotation, one instance:** deploy `JWT_ACCESS_SECRET=<new>` and
  `JWT_ACCESS_SECRET_PREVIOUS=<old>`; after 15 minutes (`ACCESS_TOKEN_TTL_SEC`) remove the previous
  value and deploy again.
- **Planned rotation, several instances:** during a rolling deployment old and new instances run
  together, so first deploy `JWT_ACCESS_SECRET_PREVIOUS=<new>` (every instance accepts the new
  secret, none signs with it yet), then swap the two values, then remove the previous one after 15
  minutes.

Other secrets (`DATABASE_URL` credentials, `MAIL_SMTP_URL`, `REDIS_URL`, registry tokens) rotate
the same way as anywhere: create the new value, deploy, verify, then revoke the old one.
<!-- prometeo:begin audit -->

Audit Hub's own keys (`AUDIT_SECRETS_KEY`, `AUDIT_INTEGRITY_KEY`) rotate with a previous value too:
[docs/audit/security.md](audit/security.md#secret-rotation).
<!-- prometeo:end audit -->

## Authorization

Two layers, both required:

1. **Role (RBAC):** `@Auth('admin')` on the controller, or `@RequireRoles('admin')` on one handler
   of an `@Auth()` controller. Roles live in `common/types/request-user.ts` and the Prisma `Role`
   enum (a spec keeps them equal).
2. **Ownership (BOLA/IDOR):** the service decides whether this caller may touch this record, in the
   query itself (`UsersService.findVisible`). Records the caller may not see answer **404**,
   exactly like missing ones, so ids cannot be probed. The rules (writes, lists, nested and shared
   records, admin access) and the access-matrix test every such route gets:
   [authorization.md](authorization.md).

Role changes apply at the next refresh. `SessionsService.revokeAll(userId)` ends every refresh
session at once; an access token already issued stays valid until it expires (at most 15 minutes)
unless the account's `security_version` changes: a password change or reset, a change of email or
its undo increments it, and `JwtAuthGuard` then refuses every older access token at once. Increment
it in the same transaction for any other change that must end access at once (a role removed, an
account disabled). A deleted account's tokens stop at once without it: the guard finds no account.

What a client shows is not what is allowed: a client decides what to **show**, the API decides what
is **allowed**. Never rely on a hidden button or a client check alone.
<!-- prometeo:begin web -->

### Route protection

The web app's `RequireAuth`, `RequireRole` and `GuestOnly` (`apps/web/src/auth/guards.tsx`) are
layout routes. They decide what to **show**; the API decides what is **allowed**. Never rely on a
hidden link or a client guard alone.
<!-- prometeo:end web -->

## CSRF, CORS, XSS

- **Fetch Metadata:** `FetchMetadataGuard` runs first on **every** route (a global guard, before
  the rate limiter). It stops other sites from making a visitor's browser call the API in the
  visitor's name (a session route, a sign-up, a password reset request, a link) and from using up
  limits counted per client address. A request whose `Sec-Fetch-Site` says another origin made the
  browser send it (`cross-site`, and `same-site`: a sibling subdomain) is refused with 403 unless
  its `Origin` is in `CORS_ORIGINS`. Browsers that send no Fetch Metadata (Safari before 16.4, and
  any browser on a page served over plain HTTP from a non-local address) still send `Origin` on
  cross-origin requests and on same-origin POSTs: without `Sec-Fetch-Site`, an `Origin` must be
  `APP_ORIGIN`, the scheme and host the request was sent to, or one of `CORS_ORIGINS`, and
  `Origin: null` is refused. Requests with neither header pass: native clients, CLIs, servers and
  probes carry no visitor's cookies, and a browser that sends neither still applies the cookie's
  `SameSite`. In production the API warns at boot without `APP_ORIGIN`: behind a proxy that sends
  it its own upstream name as `Host` (the nginx images do), nothing else tells the API its public
  origin.
- **JSON bodies only** (`common/http/json-only.middleware.ts`, 415 otherwise): HTML forms
  (urlencoded, multipart, `text/plain`), the one kind of body another site can make a browser send
  without a CORS preflight, never reach a handler, even with an empty body.
- **CORS:** off by default (`CORS_ORIGINS` empty: no CORS headers at all). `CORS_ORIGINS` is for a
  browser client you build on another origin, sibling subdomains included.

**XSS:** each API serves JSON only (its interactive docs outside production only), and every value
in an email is HTML-escaped ([Email](#email)).
<!-- prometeo:begin web,audit -->

**The cookie session** rides on an ambient credential: a browser attaches the refresh cookie by
itself. Three defenses stand in front of it: the Fetch Metadata guard, JSON bodies only, and the
cookie's `SameSite` (`strict` by default). Bearer-token routes cannot be forged anyway: browsers
never attach the header.

`CORS_ORIGINS` allows credentials mode, so a browser client on another origin sends its refresh
cookie. A client on another _site_ also needs `AUTH_COOKIE_SAMESITE=none` (production only) and
third-party cookies, which Safari blocks by default and other browsers block in private windows or
by user choice: there it cannot renew its session, and its users sign in again at every page load.
Give such a client a proxy to the API on its own origin instead.
<!-- prometeo:end web,audit -->
<!-- prometeo:begin web -->

**The web app** reaches the API on its own origin (Vite's proxy in development, the public web
image in production), and that is the only way it runs: it calls `/api` with same-origin
credentials, and its boot reads the `has_session` hint, a cookie a page on another origin cannot
read. Serving it from another origin than the API is not supported. In development Vite's proxy
passes the browser's `Host` through, so a phone on the LAN can use the dev server. React escapes
output; ESLint refuses `dangerouslySetInnerHTML` (add a sanitizer, OPCIONAL: DOMPurify, before
allowing one), and the public web image sends a strict CSP
([Security headers](#security-headers-and-caching)).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app** is not a browser: CORS does not apply to it, it sends neither `Origin` nor Fetch
Metadata and passes the guard, and nothing it holds is ambient (a bearer header, a refresh token in
a body). Its own routes go further and refuse browsers ([Mobile sessions](#mobile-sessions)). It
has no WebView ([SECURITY.md](../SECURITY.md#owasp-masvs)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

**The landing** ships static HTML and CSS: no script, nothing from another origin (its JavaScript
budget is 0 kB), under a CSP with `script-src 'none'`.
<!-- prometeo:end landing -->

## Security headers and caching

Each API sets helmet's defaults on every response (CSP, HSTS, `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, CORP/COOP, no `X-Powered-By`) and `Cache-Control: no-store`
(responses carry tokens and personal data: neither a device nor a shared cache may store them),
set in `app.setup.ts` before any route. Every response also echoes its request id
(`X-Request-Id`). HSTS for the pages belongs to the TLS-terminating proxy ([HTTPS](#https)).
<!-- prometeo:begin web,landing -->

The public web image (`deploy/web-image`) sets its own headers on everything it serves:
`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` (pages are opened
from one-time links), a `Permissions-Policy` without camera, microphone or location, COOP, and a
CSP that allows this origin only, `frame-ancestors 'none'` included, and **no script at all**
(`script-src 'none'`, `security-headers.conf`): the JSON answers
(`/release.json`, nginx's own errors on `/api`) run nothing. Redirects carry a path only
(`absolute_redirect off`), never an address built from the request's `Host`; `server_tokens` is
off; `/api/health/*` answers 404 from outside (the orchestrator reaches the API directly).
<!-- prometeo:end web,landing -->
<!-- prometeo:begin landing -->

The landing keeps within that CSP by construction (static HTML, stylesheets as files, a 0 kB
JavaScript budget). Its pages are revalidated (`no-cache`), its hashed assets (`/_astro/`) cached
for a year, and its absolute links take the configured `APP_ORIGIN`, written in by nginx as it
serves them, never the request's `Host`.
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

The web app under `/app/` has a CSP of its own (`spa-security-headers.conf`): this origin only, no
inline script, no third party. Its `connect-src` gains exactly one origin when browser error
tracking is configured: Sentry's ingest host, derived from `WEB_SENTRY_DSN` by the web server
(nothing else can widen it at runtime). `index.html` and every client route are revalidated
(`no-cache`), `/app/assets/` is cached for a year (never an error response), and
`/app/app-config.json`, the runtime settings, is never stored. Widen the CSP per directive, in
review, when a feature needs it.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's link files (`/.well-known/apple-app-site-association`,
`/.well-known/assetlinks.json`) are cached for 5 minutes. The landing's open-in-app page, when the
image answers `/app/*` with it, carries `X-Robots-Tag: noindex` and is served at the link's own
address, never through a redirect: an emailed link's token rides in the fragment, which no
request carries, and the web server's access log drops query strings besides.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's panel image sets the same headers on its pages (`apps/audit-panel/nginx/`).
<!-- prometeo:end audit -->

## HTTPS

TLS terminates at the edge (load balancer, ingress, the platform's router); REQUIERE CONFIGURACIÓN
per provider. Set HSTS there (`max-age` ≥ 1 year once HTTPS is permanent) and redirect HTTP to
HTTPS. On the reference server, Caddy does both ([deploy-vps.md](deploy-vps.md)).
<!-- prometeo:begin mobile -->

The mobile app refuses an `http://` API outside local development
([SECURITY.md](../SECURITY.md#network)).
<!-- prometeo:end mobile -->

**Client IP behind proxies.** Rate limits and logs need the real client address, which proxies pass
in `X-Forwarded-For`, a header any client can also send. The API believes it only across the hops
`TRUST_PROXY` names (Express's `trust proxy`), and production refuses to boot without the setting:

- A number is how many proxies stand in front of the API: the client address is read that many
  entries from the right of `X-Forwarded-For`, where the trusted proxies appended theirs, so
  whatever a client wrote further left is ignored. Addresses or subnets (`loopback`, `10.0.0.0/8`)
  trust those proxies instead. Count the real hops: one more than there are lets a client choose
  its own address and escape every per-IP limit.
- Behind the nginx image in front of each API: `TRUST_PROXY=1`, as in the Compose stacks. nginx
  **replaces** `X-Forwarded-For` with the address that connected to it, so whatever a client wrote
  there is dropped. With a load balancer in front of nginx, keep `TRUST_PROXY=1` and let nginx's
  realip module put the client address in `$remote_addr` (`set_real_ip_from` with the balancer's
  addresses and `real_ip_header X-Forwarded-For`), instead of trusting more hops.
- Outside production the default is `loopback`.
- The API must be reachable only through those proxies (a private network). A client that reaches
  it directly can choose its own `X-Forwarded-For`.

**Host header.** nginx sends the API its own upstream name as `Host`, never the one the client
wrote, and blanks `X-Forwarded-Host` and `Forwarded`. Nothing builds a link or a redirect from the
request's `Host` or forwarded headers: the links in emails come from configuration (`APP_ORIGIN`),
required with email and https in production ([Email](#email)), so a forged `Host` cannot poison a
password-reset link. A feature that needs the public URL reads it from configuration, never from
the request.

**Upstream address.** nginx looks `API_UPSTREAM` up again every 10 seconds, through the DNS of the
container platform, instead of once at start. After a redeployment the API's previous address can
belong to another container; a proxy that kept it would hand that container the API's traffic,
cookies and tokens included.

Outside production the API listens on 127.0.0.1 only (`HOST`), so a development server with public
seed accounts never reaches the network; in production it listens on every interface, IPv4 and
IPv6.

## Rate limiting

`@nestjs/throttler` (`common/guards/rate-limit.guard.ts`): a global limit on every route,
`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_SEC` (100 per 60 seconds), and on top of it a tighter limit
of the route's own, declared with `@RouteRateLimit`: whichever runs out first blocks. Health probes
are exempt, and a `429` carries `Retry-After` whichever limit blocked. Never set a route's limit
with `@Throttle({ default: ... })`: that replaces the global limit for the route instead of adding
to it.
<!-- prometeo:begin api -->

The product API counts with three throttlers, each counting every request it applies to (values in
`auth/auth.constants.ts`):

- **`default`**, on every route: `RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_SEC`, per signed-in user
  (a valid access token, verified offline once per request), otherwise per client IP and the
  account the route names, otherwise per client IP.
- **`route`**, on the routes that declare a limit of their own: `per: 'user'` counts the signed-in
  user; a `per` that names what the request carries (the address tried, a link's token, the refresh
  token presented) counts the client IP and the SHA-256 of that value (an address normalized
  first), whoever is signed in: a sign-in or a link is about the account it names. Counter keys
  never hold an address or a token.
- **`route-ip`**, the per-IP ceiling (`ipCeiling`) of the routes that count per account: every
  account tried from one address together, at a looser limit.

**Why not per IP.** People share public addresses (carrier NAT on phones, offices, campuses):
thousands of people can reach the API from one IP. Counting per IP alone would let one person's
mistakes, or one attacker, lock everyone behind that address out. So no route of the product API
counts per client IP alone: a signed-in person is counted as themselves, an attempt as the account
it names, and the per-IP ceilings, sized for many people, still bound what one address can do.

| Route                                                                                       | Limit                                                     | Per                                          | Ceiling per IP     |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------- | ------------------ |
| Sign-in                                                                                     | 10 per 60 seconds                                         | address tried                                | 300 per 60 seconds |
| Refresh                                                                                     | 10 per 60 seconds                                         | refresh token presented                      | 600 per 60 seconds |
| Password reset request                                                                      | 5 per 15 minutes                                          | address                                      | 50 per 15 minutes  |
| Sign-up                                                                                     | 5 per 15 minutes                                          | address                                      | 50 per 15 minutes  |
| Password reset confirm, sign-up confirm, email change confirm and revert, invitation accept | 10 per 15 minutes                                         | link token                                   | 100 per 15 minutes |
| Password change, email change, account deletion                                             | 5 per 15 minutes                                          | signed-in user                               | none               |
| Invitations (administrators)                                                                | 30 per 15 minutes                                         | signed-in user                               | none               |
| Every route (global)                                                                        | `RATE_LIMIT_MAX` (100) per `RATE_LIMIT_WINDOW_SEC` (60 s) | signed-in user, else IP and account, else IP | none               |

**Sizing `RATE_LIMIT_MAX`.** A route that names no account, called without a valid access token
(`GET /api/auth/capabilities`, a logout), counts per client IP at `RATE_LIMIT_MAX`. Behind a large
carrier NAT, many people share that allowance: raise `RATE_LIMIT_MAX` when the 429s of those
routes say so. Signed-in traffic counts per person and is not affected.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app's Web Vitals intake has a limit of its own: 60 per minute per client IP
([Web Vitals](#web-vitals)).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

Requests from a mobile app version below the minimum are answered 426 before the limiter and never
counted ([Minimum app version](#minimum-app-version)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's API counts every limit per client IP: the global one, and its routes' own on top
(sign-in 10 a minute, refresh 30 a minute, password reset requests and sign-ups 5 per 15 minutes,
its other values in its `auth/auth.constants.ts`).
<!-- prometeo:end audit -->

The counters live in a **store** chosen by `RATE_LIMIT_STORE`
(`infrastructure/rate-limit/rate-limit.store.ts`); the guard, the limits and the routes are the same
with either:

| Store              | When                                                                                                   | Behavior                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `memory` (default) | one instance                                                                                           | the throttler's in-memory store                                                                                                             |
| `redis`            | several instances (needs `REDIS_URL`; development, the Compose stacks and the reference server use it) | shared counters: a client cannot multiply its allowance by the number of instances; same algorithm, atomically in a Lua script, server time |

While Redis is unreachable the Redis store does **not fail open**: each instance falls back to its
own in-memory counters (limits become per instance), logs the switch once, counts it
(`app.degraded.operations`) and goes back to Redis as soon as it answers.
<!-- prometeo:begin mobile -->

## Minimum app version

Requests from a mobile app version below `MOBILE_MIN_VERSION_IOS` / `MOBILE_MIN_VERSION_ANDROID`
(unset: any version) answer 426 before any other check (`common/http/app-version.middleware.ts`,
[ADR 0010](adr/0010-minimum-supported-app-version.md)). It is a compatibility gate, not a security
control: it reads the `X-App-Platform` and `X-App-Version` headers, which any client can set to
anything, and requests without `X-App-Platform` (curl, probes, browsers, any other client) pass.
It stops installed versions that can no longer work with the API; it keeps no attacker out.
<!-- prometeo:end mobile -->

## Input and output validation

Every body and query passes a Zod schema (`@ZodBody`, `@ZodQuery`); path ids pass `ParseUUIDPipe`.
A 400 names every field at fault in `errors` ([error-handling.md](error-handling.md)). Responses
select explicit columns (the services' `*_SELECT` constants, such as `USER_SELECT`) and match the
documented schema. Bodies are capped at 100 kB (the body parser's default).

## SQL injection

Prisma parameterizes every query. Raw SQL only through tagged templates
(`` $queryRaw`...${value}` ``), never the `*Unsafe` variants with interpolated input: an ESLint rule
(`packages/eslint-config`) refuses them everywhere, scripts and tests included. The exceptions are
test helpers (each API's table reset in `test/app.ts`) that interpolate table names read from the
database catalog (identifiers cannot be bound as parameters), each with a disable comment that says
so.

## Database access

The API connects as a role that reads and writes data and cannot change the schema (`app_runtime`),
the migration job as the schema's owner (`app_migrator`): neither is a superuser, and each gets only
its own `DATABASE_URL` ([disaster-recovery.md](disaster-recovery.md#backup-strategy)). The same
roles everywhere, made three ways: by hand on a managed database, by `pnpm iac:database` on
Terraform's, and by the server deployment's `db-init.sh` on the reference server's own
([deploy-vps.md](deploy-vps.md#5-the-database)), which adds `app_backup`, read-only, for the
nightly backup. There PostgreSQL is on the server's internal network only, never published, and asks
every container for its password; its superuser is reached only through the database container.
`pnpm iac:check` runs the role scripts on PostgreSQL in CI and fails when a role can do more than
its share ([ci-cd.md](ci-cd.md#infrastructure-as-code)). Locally, Compose's `app` user serves both.
Use TLS to a database that is not on a private network (`?sslmode=require`).

## Secrets

- **Never in git:** `.gitignore` excludes `.env*`, `*.env` and `.envrc` except the examples; the
  pre-commit hook refuses those files when staged and scans every staged file with secretlint,
  files forced past `.gitignore` included; `pnpm secrets:scan` (in CI too) scans every file git
  tracks or would add, and CI scans the whole history (gitleaks). The `.env.example` files hold
  placeholders only.
- **Never in an image:** the Docker build context is an allowlist (`.dockerignore`): the workspace
  manifests, the lockfile, `apps/`, `packages/` and the build files of the images kept outside
  `apps/`, minus env files, keys and certificates, dumps, logs and build output. Anything else
  placed under those folders (a database dump, say) would still reach the build stage and its
  cache, so keep such files out of the repository tree; the final images get only what their
  Dockerfiles copy.
- **Never in logs:** the access logs (the API's and nginx's) have no cookies, authorization or
  other headers (nginx records the user agent), no bodies and no query strings; env validation
  errors name the variable, never the value; the 5xx log has the stack, not the request; and every
  line is redacted automatically ([Logging](#logging)). They do record the client IP and the user
  id (what an investigation needs): personal data in some jurisdictions, so log retention and
  access follow the project's data policy.
- **Never in a client:** whatever a client is built with, and whatever an nginx image serves as
  runtime settings (`/app-config.json`), is public: never a secret.
- **Never in Terraform's files or outputs:** the provider token comes from the environment only,
  the generated database passwords are sensitive outputs, and the state that holds them stays out
  of git (`*.tfstate*` in `.gitignore`) ([deploy-vps.md](deploy-vps.md#state)).
- **In production:** the platform's secret store or the GitHub environment secrets, one value per
  environment ([environment.md](environment.md#secrets)); on the reference server, files readable
  by the deploy user only, one per container with only what it needs
  ([deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)). Rotation:
  [Secret rotation](#secret-rotation).
- **A leaked secret** is rotated first, then removed from history if needed; removal alone is not
  enough.

## Logging

Logs, error reports and spans leave the process; credentials must not. Three layers, in order:

1. **Nothing sensitive is logged on purpose:** the access log records method, path (no query
   string), status, duration, IP and user id; error lines record the stack; no code logs headers,
   cookies, bodies, tokens or env values (review rule,
   [engineering-standards.md](engineering-standards.md)).
2. **Automatic redaction** (`observability/redact.ts`) of everything the logger prints, whatever a
   developer passes to it: values under sensitive keys (any key containing `password`, `passwd`,
   `passphrase`, `secret`, `token`, `authorization`, `cookie`, `apiKey`, `privateKey`,
   `accessKey`, `credential`, `signature` or `sessionId`, and `dsn`, in any letter case and at any
   depth), and credentials written inline in strings, error messages and stack traces:
   user:password in URLs (database, Redis, SMTP), `Bearer`/`Basic` values, JWTs,
   `token=`/`password=`/`apiKey=` pairs in query strings, cookies, JSON (JSON serialized inside a
   JSON string too) and pretty-printed objects (Prisma's error messages), PEM private keys, and
   well-known provider token formats. The logger, the error tracker's `beforeSend` and the span
   processor all use it. The patterns are linear-time (a hostile multi-megabyte string cannot
   stall the logger) and inputs are never mutated.
3. **Specs** prove it: `observability/redact.spec.ts` (each pattern, objects, errors, cycles, a
   performance bound), `common/logging/logger.spec.ts` (JSON and text output never contain the
   planted secrets).

Redaction is a safety net, not a license: it recognizes credential shapes, not every piece of
personal data. Log ids, not emails, names or free text.
<!-- prometeo:begin mobile -->

The mobile app's own redaction, for what leaves the device, is in
[SECURITY.md](../SECURITY.md#logging-and-reports).
<!-- prometeo:end mobile -->
<!-- prometeo:begin web -->

## Web Vitals

`POST /api/telemetry/web-vitals` is public: the web app sends the Web Vitals of its page loads there
with `navigator.sendBeacon`, signed in or not
([observability.md](observability.md#web-vitals)). What protects it:

- **The rules of every route:** the Fetch Metadata guard refuses what another site made a browser
  send, only JSON bodies are accepted (a beacon of a JSON `Blob` is), bodies are capped at 100 kB,
  and the global rate limit applies, with a limit of the route's own on top: 60 a minute per client
  IP.
- **A strict schema, bounded values:** known metric names, values within what a page load can
  measure (two minutes, a layout shift of 50), at most 10 per batch, no field but those of the
  contract; anything else is a 400 and nothing is recorded.
- **Bounded labels, no personal data:** the page is a route pattern from a closed list (the app's
  routes), never a URL, a path value or a query string, so ids, emails and tokens in a URL never
  leave the browser; the rating is computed by the API. The metrics identify no visitor: no user
  id, no session, no user agent in them. The browser attaches its cookies to a same-origin beacon,
  but the route reads none. Like every request, a beacon is in the access log with the client's IP
  (and, with tracing on, in a server span with the IP and the user agent): it serves the rate limit
  and the logs, never the metrics.
- **Nothing stored but metrics:** the values become histogram samples, aggregated per label set. A
  client can at worst skew the distribution of the pages it reports, within the rate limit.

<!-- prometeo:end web -->

## Error tracking data

When a Sentry DSN is set (OPTIONAL: `SENTRY_DSN` for an API), reports go to a third party
([observability.md](observability.md#error-tracking)). What they may contain is decided in code:

- **Explicit context only.** The API's client has no breadcrumbs and no request data; each report
  carries the error, its stack and the fields the error filter passes: request id, method, route
  pattern, status, origin, an opaque user id, environment and release.
- **Collection off by category:** Sentry's data collection defaults collect cookies, headers,
  bodies, query strings, user details and local variables; the API switches each category off
  (`DATA_COLLECTION` in `observability/sentry.ts`) and types its options, so a renamed option fails
  the build instead of silently re-enabling a default.
- **Scrubbed again before sending** (`scrubEvent`): request reduced to method and URL without query,
  user to its id, breadcrumbs and stack frame variables dropped, every message and field through
  the log redaction. A Prisma error goes by its class, code and frames, never its message, which
  can quote the query's arguments (logs too).
- **Production DSNs must be https** (boot check); a malformed DSN fails the boot instead of turning
  error tracking off silently. Use a Sentry project of its own for each API and each client,
  restrict who can read them, and set the data retention the project's policy allows.
- **Telemetry follows the same rules:** spans carry statements with placeholders, never values; URL
  attributes lose their query string and credentials; values under a sensitive name are masked
  whole and every other string attribute (string arrays included) is redacted, on the span, on its
  events (exception messages and stack traces) and in its status message
  (`RedactingSpanProcessor`). The resource names the process (`service.instance.id`), not the
  machine: no host name or machine id unless the operator sets one. Provider credentials
  (`OTEL_EXPORTER_OTLP_HEADERS`) are read by the exporters from the environment, never by
  application code.

Each client has a DSN and a scrubbing of its own.
<!-- prometeo:begin web -->

The web app's (`WEB_SENTRY_DSN`, a runtime setting of the public web image) switches the same
categories off (`DATA_COLLECTION` in `apps/web/src/monitoring/sentry.ts`) and sends the page path
without its query string and its own error context; breadcrumbs lose the query strings of their
URLs and their secret-looking fields, console breadcrumbs are dropped, and DOM breadcrumbs are
reduced to the element without its attributes' values (a button's label can name someone).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's (`EXPO_PUBLIC_SENTRY_DSN`): what it sends and how it is scrubbed is in
[SECURITY.md](../SECURITY.md#logging-and-reports).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's panel's (`WEB_SENTRY_DSN`, a runtime setting of its own image) switches the same
categories off (`DATA_COLLECTION` in `apps/audit-panel/src/monitoring/sentry.ts`).
<!-- prometeo:end audit -->

## Redis

OPTIONAL for the application ([architecture.md](architecture.md#redis)), and on by default in
development, in the Compose stacks and on the reference server. Secure defaults in every place:

| Concern             | Development (`pnpm services:up`)                                                       | The reference server ([deploy-vps.md](deploy-vps.md))                                                                                                         | Elsewhere (REQUIERE CONFIGURACIÓN)                                                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where               | a container on this machine (`docker-compose.yml`), shared by the Compose stacks       | a container on the server, beside the API                                                                                                                     | a managed or private Redis (ElastiCache, Memorystore, Azure Cache, Upstash...) on the private network only, never a public endpoint                            |
| Network             | published on 127.0.0.1 only (port 6470)                                                | the internal network `data` only, never published                                                                                                             | reachable from the API's network only (security groups, private endpoints)                                                                                     |
| Authentication      | a password (`REDIS_PASSWORD` in the root `.env`; `app` when unset, development only)   | an ACL user, `app`, limited to the API's key prefix (`REDIS_KEY_PREFIX`) and the commands the adapters run; the default user off; its password in `redis.env` | an ACL user limited to the key prefix and the commands the adapters run (list in [architecture.md](architecture.md#redis)), its password from the secret store |
| Encryption          | none (loopback)                                                                        | none: the internal network stays on the server (the boot warning about `redis://` is expected)                                                                | TLS: `rediss://` (the API warns at boot about `redis://`, and about a URL without a password, in production)                                                   |
| Credentials in logs | never: the URL is logged without its credentials, errors are redacted                  | same                                                                                                                                                          | same                                                                                                                                                           |
| Persistence         | AOF every second, a volume                                                             | AOF every second, a volume                                                                                                                                    | per use: cache and rate limits can lose data; locks and idempotency claims should survive a restart (AOF or the provider's persistence)                        |
| Memory              | 256 MB, evicts only keys with a TTL (`volatile-lru`)                                   | the same, in a container with a memory limit                                                                                                                  | sized to the workload, with the same policy: every key the APIs write has a TTL, so keys without one (a future job queue) are never evicted                    |
| Process             | runs as the `redis` user; the password reaches it through a file, not the command line | the same, with the server's hardening ([Container images](#container-images)); the ACL file on a `tmpfs` only Redis reads                                     | the provider's hardening                                                                                                                                       |

The application treats Redis as untrusted for correctness: losing it degrades features but never
authorizes a request, and no session or authorization data lives there.

## Email

OPTIONAL infrastructure ([architecture.md](architecture.md#email),
[ADR 0005](adr/0005-transactional-email-outbox.md)):

| Concern                | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transport              | Production requires encryption: `smtps://`, or `smtp://` with STARTTLS required (a server without it, Mailpit among them, is refused); TLS 1.2 or later; the server's certificate is verified. The one exception is a server on the machine itself (`localhost`, `127.0.0.1`, `[::1]`: a local relay, the end-to-end suites' Mailpit): that traffic never crosses a network, and `localhost` is connected to as `127.0.0.1`, never through a DNS answer. In production the API warns at boot when it uses the exception (a copied development setting). |
| Credentials            | In `MAIL_SMTP_URL`, a secret of the platform's store; the logger redacts `user:password@` in any URL, and the SMTP server's own text is never logged (only a category such as `smtp_5xx_535`).                                                                                                                                                                                                                                                                                                                                                          |
| Links                  | Built from configuration only (`APP_ORIGIN`, required with email; https in production, http only on a loopback origin, where links open on that machine alone), never from a request's Host or forwarded headers: no password-reset poisoning (see [HTTPS](#https)).                                                                                                                                                                                                                                                                                    |
| What the outbox stores | No message body and no token: the worker renders a message when it sends it, and a link's token is minted then, only its hash stored. The address is cleared once the message is sent or dropped (a CHECK constraint enforces it); a keyed hash (HMAC-SHA256, key derived from `JWT_ACCESS_SECRET`) stays for the per-address limits.                                                                                                                                                                                                                   |
| Logs, metrics, errors  | A message is named by its id and kind; an address appears at most as the first 12 characters of its keyed hash. Metric attributes are the kind and the outcome only. `mail status` prints no address. Database errors are logged by class and code, never their message (it can quote a query's arguments).                                                                                                                                                                                                                                             |
| Content                | Every value in a template is HTML-escaped; subjects carry no line break (no header injection); nothing remote is loaded (no image, font or stylesheet: no tracking pixel); nodemailer may not read files or URLs named in a message. `MAIL_FROM` is validated at boot, quotes and line breaks refused.                                                                                                                                                                                                                                                  |
| Abuse                  | Messages anyone can request are limited per mailbox (one a minute, `MAIL_DAILY_LIMIT_PER_ADDRESS` a day; a `+tag` counts as the same mailbox), counted in PostgreSQL so every instance shares them, on top of the routes' limits. Callers answer the same whatever was queued: no account enumeration through email. Security notices are never held back, and workers send them before the others.                                                                                                                                                     |
| Automatic replies      | `Auto-Submitted: auto-generated` and `X-Auto-Response-Suppress: All` on every message (RFC 3834).                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Sender authentication  | REQUIERE CONFIGURACIÓN: SPF, DKIM and DMARC for the sending domain at the provider, before the first message; without them messages are spoofable and land in spam.                                                                                                                                                                                                                                                                                                                                                                                     |
| Retention              | Finished outbox rows (metadata: kind, status, attempts, timestamps, error category, keyed hash) are deleted after 30 days; a failed message's address is cleared after 7; a message never sent a day past its validity (email turned off since) is dropped and its address cleared. The sweep runs whether email is on or off.                                                                                                                                                                                                                          |

Development uses Mailpit, which accepts anyone's mail without authentication: it is published on
127.0.0.1 only and is never part of a deployment.
<!-- prometeo:begin mobile -->

## Push notifications

OPTIONAL infrastructure of the mobile app ([architecture.md](architecture.md#push-notifications),
[ADR 0011](adr/0011-push-notifications-outbox.md)). Notifications go through Expo's push service,
which hands them to Apple (APNs) and Google (FCM).

| Concern                 | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who can send to a phone | Expo accepts a request for a token from anyone who knows it, unless the Expo account turns on enhanced push security: then only requests carrying `EXPO_ACCESS_TOKEN` (`Authorization: Bearer`, over HTTPS) are delivered. REQUIERE CONFIGURACIÓN in production: the token and the setting at expo.dev/settings/access-tokens.                                                                                                                                                                                    |
| Tokens                  | A push token identifies a device: it is stored (`devices`, unique) but never logged, put in a metric or returned; a device is named by its id. The app sends its token only to the API, with the session's access token.                                                                                                                                                                                                                                                                                          |
| Registrations           | `PUT` and `DELETE /api/mobile/devices/{installationId}` need a session of the mobile app (a browser is refused, and so is a web app's access token); the installation id is a UUID the app made. A registration moves the installation to the caller's account and takes the token from any other installation: a phone holds one account's notifications at a time. Only the caller's own installation can be removed; another account's answers 404, like a missing one ([authorization.md](authorization.md)). |
| Sign-out                | The app removes its installation before revoking the session, so the next person on a shared phone does not get the previous account's notices. Best effort: offline, the registration stays until another account registers on that phone (what is still queued for the previous account is then dropped unsent), the token dies or 270 days pass; what it can receive is the templates' text, which names no one.                                                                                               |
| Content                 | Title, body and an internal `data.url` from a template, rendered at send time: never personal data or a secret (lock screens, three intermediaries). The app opens `data.url` only through its link allowlist, and only once signed in.                                                                                                                                                                                                                                                                           |
| What the outbox stores  | Kind, account, device, ids, status and the category of the last failure (`DeviceNotRegistered`, `http_503`), never the service's text.                                                                                                                                                                                                                                                                                                                                                                            |
| Retention               | Finished notifications are deleted after 30 days; a device whose token died, 30 days after; one not registered for 270 days. An account's devices and notifications go with it (cascade). The sweep runs whether push is on or off.                                                                                                                                                                                                                                                                               |

<!-- prometeo:end mobile -->

## Dependencies

Every app and library lives in the repository's one lockfile and passes the same supply-chain
controls, on every install and in `pnpm security` (part of `pnpm verify` and CI):

| Control                     | What it stops                                                                                                                         | Where                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Frozen lockfile             | Installing anything the reviewed `pnpm-lock.yaml` does not list, with its sha512 integrity                                            | `.github/actions/setup` (`--frozen-lockfile`)                         |
| Registry sources only       | A dependency from a git repository, a tarball URL or a folder (no registry integrity, no release delay)                               | `blockExoticSubdeps` (transitive), `pnpm deps:check` (direct)         |
| Release delay (seven days)  | A hijacked release, usually detected and unpublished within days; exemptions are exact versions that expire                           | `minimumReleaseAge`, Dependabot `cooldown`, `pnpm deps:check`         |
| Trust downgrade refused     | A new version published with weaker evidence than earlier ones (provenance lost: a stolen token)                                      | `trustPolicy: no-downgrade`                                           |
| Install scripts allowlisted | Code running at install time without a reviewed decision (only the APIs' argon2 and Prisma's engines build)                           | `allowBuilds`                                                         |
| One version per dependency  | Apps drifting apart on a shared dependency: its version lives once, in pnpm's catalog (`catalog:`), not in each `package.json`        | `pnpm-workspace.yaml`, `pnpm deps:check`                              |
| License policy              | A license the product cannot ship: production dependencies need a permissive license, tools may also use weak copyleft; unknown fails | `pnpm deps:check`, `scripts/dependency-policy.json`                   |
| Known vulnerabilities       | High and critical advisories                                                                                                          | `pnpm audit --audit-level=high`, Trivy on the images                  |
| Weakened settings           | Lowering the delay, dropping the trust policy or the block on exotic sources, allowing every install script                           | `pnpm deps:check` (floors in `scripts/dependency-policy.json`)        |
| Release sets on one version | Packages published as one release drifting apart (Prisma's CLI and client; OpenTelemetry's stable and experimental lines)             | `pnpm deps:check` (`releaseSets` in `scripts/dependency-policy.json`) |

An advisory in a package a dependency pins, or a transitive one `pnpm update` does not move (it
updates direct dependencies only), is handled in the open, with a scoped override in
`pnpm-workspace.yaml` that names it, never by lowering the audit level; an urgent fix younger than
the release delay is exempted as that exact version, recorded with its expiry. The procedure, the
policy in full and the advisories handled today: [SECURITY.md](../SECURITY.md#dependency-policy),
[Known advisories](../SECURITY.md#known-advisories).

Dependabot proposes the updates (`.github/dependabot.yml`): npm (the catalog included), GitHub
Actions, the Dockerfiles' base images, the images of `docker-compose.yml`, the tool images CI runs
(`scripts/tool-images/Dockerfile`) and the Terraform providers, after the same seven days; security
updates are not delayed ([ci-cd.md](ci-cd.md#dependency-updates)). Some majors move by hand with
what depends on them ([ci-cd.md](ci-cd.md#keeping-the-stack-current)): the Node.js base image
follows `.nvmrc`, and PostgreSQL and Redis move in CI and Compose together (PostgreSQL with its
data).

## Container images

- **Non-root, nothing extra.** The images run as a non-root user. The API (`runtime`) and migration
  (`migrate`) images of each API's `Dockerfile` contain no Node.js package manager: npm, corepack
  and yarn are removed from the Node.js base (unused attack surface with advisories of their own);
  the operating system's package manager stays (apt in the Debian base; a distroless base would
  remove it too, OPCIONAL). The runtime image holds the production dependencies and the compiled
  API; the migration image the production dependencies (the Prisma CLI is one), the CLI's schema
  engine and the migrations, with no source code and no development tools. That engine is the one
  built for OpenSSL 3 and links Debian's `libssl3`, so the TLS of the migrations gets the system's
  fixes and the image scan sees it (the engine Prisma picks on a system without OpenSSL carries its
  own copy, out of reach of both: the build refuses it). The Prisma CLI's update check and usage
  data are off there (`CHECKPOINT_DISABLE=1`), in the image builds and in CI.
- **The nginx images** (nginx-unprivileged) hold the built pages and their configuration, nothing
  else. Their runtime settings are checked before nginx starts (`18-validate-runtime-config.sh`):
  a malformed one stops the container and names the variable, never its value. They write only to
  `/tmp`, so they run on a read-only root filesystem.
- **Operating system fixes** published after a base was built are applied in every build
  (`apt-get upgrade` in the API images, `apk upgrade` in the nginx ones), so a fixed advisory in
  the base does not wait for the next base release. CI passes the day as `OS_UPGRADE_DATE`, part of
  that step's cache key: the build cache replays an upgrade for one day at most, never until the
  base digest changes.
- **Hardened on the server.** The files of an image belong to root: the user it runs as can read
  and run them, never change them. On the reference server (the deployment's `compose.yaml`,
  [deploy-vps.md](deploy-vps.md)) every container also runs with a read-only root filesystem, with
  a small `tmpfs` only where the process writes (`/tmp`, nginx's generated configuration,
  PostgreSQL's socket directory), emptied at every restart, and the data of PostgreSQL, its
  backups and Redis on their own volumes; with no Linux capability (`cap_drop: [ALL]`), except
  Caddy's `NET_BIND_SERVICE` for ports 80 and 443; with `no-new-privileges`, so a setuid binary
  grants nothing; and with limits on processes and memory, so one runaway container cannot take
  the server down. An intruder in a container therefore cannot change the application, plant a
  persistent tool or gain privileges inside it. Another orchestrator should apply the same
  (REQUIERE CONFIGURACIÓN).
- **Scanned.** CI's Images job builds the images of the apps the repository holds and scans each
  one with Trivy (`.github/workflows/docker-images.yml`, [ci-cd.md](ci-cd.md#images)); CI never
  pushes them. A deployment pushes them for the server target and scans the digest it pushed, the
  one it deploys ([ci-cd.md](ci-cd.md#deployment)). A HIGH or CRITICAL advisory **with a published
  fix** fails the build. Fix it by rebuilding (newer base patches), updating the base image
  (Dependabot proposes it weekly) or updating the dependency; unfixed advisories are reported by the
  tool but cannot be acted on.
- **Pinned bases.** Base images are pinned by tag and digest in the Dockerfiles: a tag moved on the
  registry changes nothing until Dependabot proposes the new digest in a pull request that runs the
  full CI. They come from registries without Docker Hub's anonymous pull limit: Node.js from ECR
  Public's mirror of Docker's official images (`public.ecr.aws/docker/library/node`), nginx from
  NGINX's own registry (`ghcr.io/nginx/nginx-unprivileged`), the same images and digests as on
  Docker Hub; CI pulls them through `mirror.gcr.io` where it has them (`scripts/tool-image.mjs`),
  since runners share their addresses.

To scan an image you built locally:
`docker run --rm -v /var/run/docker.sock:/var/run/docker.sock "$(node scripts/tool-image.mjs trivy)" image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed <image>`.

## Repository and delivery

- **Rulesets** (`.github/rulesets/`): `main` takes changes through reviewed pull requests only
  (linear history, stale approvals dismissed, the last push approved by someone else, code owners'
  approval once `CODEOWNERS` is filled in), and the **CI passed** and **Conventions** checks count
  only when GitHub Actions reports them (`integration_id`), not a status anyone with a token can
  post. Release tags `v*` cannot be moved or deleted.
- **CODEOWNERS** lists the security-sensitive paths of each app (authentication, the guards and the
  HTTP pipeline, redaction and error tracking, configuration, what a client stores) next to the
  gates' (`.github/`, hooks, scripts): owning the checks is what keeps them from being edited away
  in the same pull request.
- **Deployments** (`deploy-server.yml`, called by each platform's own workflow) resolve the
  requested ref to a commit, refuse one that is not on `main`, re-run every gate on that exact
  commit and release that commit only, with the image digests their own build reported or an
  earlier run of it from `main` recorded: never the registry tag `<image>:<sha>`, which any
  workflow with `packages: write` can push from any branch (`scripts/recorded-images.mjs`). The
  workflow file's own checks can be edited on a branch, so the GitHub environments must also allow
  deployments from `main` only ([ci-cd.md](ci-cd.md#environments)).

Each platform deploys through its own workflow and environments.
<!-- prometeo:begin api -->

The product: `deploy.yml`, to the `staging` and `production` environments.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub: `deploy-audit.yml`, to the `audit-staging` and `audit-production` environments, apart
from the product.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The mobile app's store builds and OTA updates: [ci-cd.md](ci-cd.md#what-protects-production).
<!-- prometeo:end mobile -->

## Static analysis

| Layer                          | Runs                                          | Blocks | Catches                                                                                                                                                 |
| ------------------------------ | --------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint `strictTypeChecked`     | `pnpm verify`, pre-commit, CI                 | yes    | unsafe `any` flows, floating promises; `eval`/`new Function`, raw-SQL `*Unsafe` calls, `dangerouslySetInnerHTML`, `process.env` outside an API's `env/` |
| Semgrep (`pnpm sast`)          | CI on every pull request; locally with Docker | yes    | OWASP Top 10 patterns in TypeScript, Node.js, Express, React and JWT code; hard-coded secrets; Dockerfile and nginx misconfiguration                    |
| zizmor (`pnpm lint:workflows`) | CI on every pull request; locally with Docker | yes    | GitHub Actions: excessive permissions, template injection, unpinned or impostor actions, persisted credentials                                          |
| CodeQL                         | CI, opt-in (`ENABLE_CODEQL=true`)             | no     | Cross-file data flow (taint) from requests to dangerous sinks; results in the Security tab                                                              |

**Semgrep** runs Semgrep's curated rulesets (`scripts/sast.mjs`) on everything `.semgrepignore`
does not exclude, tests included: the files git tracks plus the new ones it does not ignore, copied
to a temporary directory first, so a local run never walks `node_modules` or build output through
Docker's file sharing. Symbolic links are not followed. An nginx template (`*.conf.template`) is
copied under the name nginx renders it to: the nginx rules only read `*.conf` files, and would
otherwise skip the configuration the images run. Any finding fails. A false positive is suppressed
on its line with the reason, which review sees: `// nosemgrep: <rule-id> -- why it is safe`. The
rulesets are fetched from the Semgrep registry at each run, so a new rule can flag existing code;
fix or suppress it in its own pull request.

**CodeQL** (OPCIONAL) adds the cross-file analysis Semgrep's open-source engine does not do. It
needs a public repository or GitHub Advanced Security: enable it with the repository variable
`ENABLE_CODEQL=true`. Dependency review on pull requests works the same way
(`ENABLE_DEPENDENCY_REVIEW=true`).

## Dynamic analysis

`.github/workflows/dast.yml` runs **OWASP ZAP** against each public surface the repository holds
(ADVISORY: not a required check):

- **Weekly and on demand, against a throwaway stack** built from the production images on the CI
  runner (each surface's Compose profile): after the smoke test, the baseline scan (passive:
  headers, cookies, disclosures) on its public pages, and the API scan (active: injection, XSS,
  path traversal) on every operation of its API's contract.
- **On demand against staging** (REQUIERE CONFIGURACIÓN: a staging URL per surface, below): the
  baseline scan only, which sends nothing a normal visitor would not. Never run active scans
  against a shared environment without its owners' agreement.

Rule levels live in a file per surface: FAIL for what the design guarantees (security headers, no
version or error disclosure, no injection), WARN for what depends on the deployment (HSTS at the
edge) or deserves a look, IGNORE for informational noise, each with its reason. Reports are kept 30
days as the `zap-reports-*` artifact. The scans are unauthenticated: they reach what an anonymous
visitor reaches; authenticated scanning is per project (OPCIONAL: a ZAP context with a test
account).
<!-- prometeo:begin api -->

The product's surface: the public web image (`docker compose --profile stack`) and the API behind
it, the contract `openapi/api.json`, the rules `.github/zap-rules.tsv`, the staging URL in the
repository variable `DAST_STAGING_URL`. A cookie without `HttpOnly` fails the scan.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

With the web app, that rule is a warning: its `has_session` cookie is readable on purpose (it holds
no secret, [Browser sessions](#browser-sessions)).
<!-- prometeo:end web -->
<!-- prometeo:begin audit -->

Audit Hub's surface: its panel image (`docker compose --profile audit-stack`) and its API, the
contract `openapi/audit-api.json`, the rules `.github/zap-rules-audit.tsv`, the staging URL in
`AUDIT_DAST_STAGING_URL`.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The mobile app itself is not in reach of ZAP: its own checks are in [SECURITY.md](../SECURITY.md)
(MASVS).
<!-- prometeo:end mobile -->

## Artifact integrity

| What                                    | Status                              | How                                                                                                                                                                                                        |
| --------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lockfile integrity                      | Obligatorio                         | sha512 per package, frozen installs, registry sources only ([Dependencies](#dependencies))                                                                                                                 |
| SBOM of each release                    | Obligatorio                         | CycloneDX of the npm packages the production dependencies resolve to at the tag, attached to the GitHub release by `release.yml` (`pnpm sbom:generate` locally)                                            |
| Scanned image = shipped image           | Obligatorio                         | A server deployment scans the digest it pushed and deploys that digest from the run's record; production reuses staging's record, never the mutable tag, and scans it again                                |
| SBOM and provenance of published images | Obligatorio once images are pushed  | BuildKit attestations (`sbom: true`, `provenance: mode=max`) on every push (the deployment's publish job, `docker-images.yml` with `push: true`), in the image index whose digest is recorded and deployed |
| Signed attestations (Sigstore)          | OPCIONAL                            | `actions/attest-build-provenance` step ready (commented) in `docker-images.yml`; a deployment's publish job needs the same step after its push. Needs a public repository or GitHub Enterprise Cloud       |
| Verification before deploying           | OPCIONAL (with signed attestations) | `gh attestation verify oci://<image>@<digest> --repo <owner>/<repo>` in the release job of the deployment                                                                                                  |

Signing with a separate tool (cosign with keys) is not included: GitHub attestations are already
Sigstore signatures, verifiable without managing keys. To see what a pushed image carries:
`docker buildx imagetools inspect <image>@<digest> --format '{{ json .Provenance }}'` (or
`.SBOM`).

**Which SBOM describes what runs.** The release's CycloneDX file lists the npm packages of the
lockfile that the production dependencies need, peer dependencies included (so a few build tools
appear): what a review of the code's dependencies needs, the same whenever the tag is built. It
does not list what an image adds (the Debian or Alpine packages, Node.js, nginx), and it names no
image. Each image's own SBOM does: BuildKit scans the image's files when it is built and stores an
SPDX document, with the SLSA provenance of the build (the commit, the Dockerfile, the build
arguments, the base images), in the image index next to the image. The digest a deployment records
and deploys is that index's, so the command above, with the digest of the server's `release.env`
or of the run's summary, shows the SBOM of exactly what runs.

**What an SBOM proves, and what it does not.** It is an inventory: the components a scanner found,
with versions and identifiers, so a new advisory can be matched against what runs and "do we ship
X?" has an answer. It does not prove that the components are free of vulnerabilities (the Trivy
scan covers the known ones that have a fix), nor that the list is complete (code copied outside a
package manager, or linked into a binary, can be missed), nor who built the artifact or from what
(that is the provenance), nor that nobody changed it: BuildKit's attestations are not signed. They
are worth what the digest that leads to them is worth: the digest fixes their content, and it comes
from a deployment's run on `main` (`scripts/recorded-images.mjs`). A signed attestation (above)
lets anyone check where an image comes from without access to that run.

## Known limits

Accepted on purpose, each with its way out:
<!-- prometeo:begin api -->

- **Rate limits are sized for shared addresses:** the per-IP ceilings allow for carrier NAT, so a
  credential-stuffing attack spread over many addresses from one IP can try up to 300 sign-ins a
  minute before the ceiling stops it, and one spread over many IPs is not stopped. Way out: a
  CAPTCHA, MFA, or device attestation with server-side verification.
- **No MFA, no account lockout** in the product API: product work
  ([Authentication](#authentication-and-tokens)). **Sign-up has no CAPTCHA:** automated sign-ups
  are bounded by the per-address limits and the per-IP ceilings and need a working mailbox to
  finish; a project that sees abuse adds a challenge (REQUIERE CONFIGURACIÓN). Someone can keep
  replacing the pending sign-up of an address they do not own (each costs them a request within
  the limits), delaying its owner's sign-up, never taking it.
- **A deleted account survives in backups** until they rotate out
  ([Account deletion](#account-deletion)).

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- **A link stays in the browser's own history** (and its sync): the page removes the token from the
  address bar and the back button, but the browser recorded the visited address with it. On a
  shared computer an unused link could be reopened from there until it expires; a used one is
  worth nothing. Way out: the short validities (30 minutes for a reset), and using links at once.
- **A password change in one tab while another tab renews its session** at that very instant can
  leave the older cookie in the browser: that session ended on the server, so the browser asks to
  sign in again (with the new password). The change takes neither cross-tab lock: an expired access
  token's renewal, which takes the refresh one, would wait on it forever
  (`apps/web/src/auth/session.ts`).
- **A refresh response lost on the network** (the server rotated the token, the connection dropped
  before the answer arrived) looks like theft once 30 seconds have passed: the family ends and the
  user signs in again. That is the price of reuse detection (RFC 9700 accepts it); change
  `REFRESH_REUSE_LEEWAY_SEC` only with a reason. A reload or a closed tab does not lose it: the
  web app sends its refreshes with `keepalive`.
- **Old browsers** without `BroadcastChannel` keep a signed-out tab's access token until it expires
  (15 minutes), and without Web Locks three or more tabs refreshing at the same moment can sign one
  of them out locally (it signs in again; the session itself is fine). The server session is ended
  either way.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **The reuse window** gives a token replayed within 30 seconds of its rotation a pair, until the
  legitimate client's next renewal ends the family ([Mobile sessions](#mobile-sessions)). A renewal
  whose answer was lost and is retried more than 30 seconds later (the phone went offline right
  after sending it) reads as theft: the family ends and the user signs in again. That is the price
  of reuse detection (RFC 9700 accepts it); change `REFRESH_REUSE_LEEWAY_SEC` only with a reason.
- **A password change whose answer is lost** leaves the device with a revoked refresh token (every
  session ended, the new one never arrived): its next renewal answers 401 and the person signs in
  again with the new password.
- **A link stays where it was opened:** the mail client keeps the message, and a browser that opens
  the link instead of the app records the address with its token in its history (and its sync). On
  a shared device an unused link could be reopened from there until it expires; a used one is worth
  nothing. Way out: the short validities (30 minutes for a reset), and using links at once.
- **The minimum app version is not a security control**: any client can claim any version
  ([Minimum app version](#minimum-app-version)). Device attestation with server-side verification
  is the way to a positive app signal ([SECURITY.md](../SECURITY.md#advanced-device-controls)).

<!-- prometeo:end mobile -->

- **Access tokens outlive a session revocation** by up to 15 minutes, except a password change or
  reset, a change of email or its undo (`security_version`) and the deletion of an account, which
  end them at once. Way out: increment `security_version` for the other changes that need that
  (see [Authorization](#authorization)), or a shorter TTL.
- **Rate limits count per instance** with the default memory store (and while a Redis store is
  unreachable). Way out: `RATE_LIMIT_STORE=redis`.
- **Redaction recognizes credential shapes, not all personal data**: an email or a name written into
  a log message stays readable. Way out: log ids (review rule).
- **The per-address email limits can be spent by anyone.** They keep a mailbox from being flooded
  (one message a minute, `MAIL_DAILY_LIMIT_PER_ADDRESS` a day, shared by password recovery and
  sign-up), and so whoever asks for that many messages for an address keeps further ones from it
  until the window passes: its owner's reset link waits too. Way out: a higher daily limit, a
  challenge on the public routes, or an operator-sent link.
- **An undo link outlives the change it undoes for 7 days**, by design (no later change can void
  it): the person who controls the previous mailbox in that window can take the address back.
  After the window, or if that mailbox is lost too, recovery is an operator's job.
- **Provider-specific address forms** (Gmail's dots, other providers' aliases) are different
  mailboxes to the per-address limits; only `+tags` are folded. **No breached-password service:**
  the policy refuses the most used passwords from a local list, so a password leaked elsewhere but
  not common passes. Way out: a k-anonymity range check (OPCIONAL; it sends a hash prefix to a
  third party).
- **Email is delivered at least once**: a worker that dies after the SMTP server accepted a message
  and before recording it sends it again when its lease ends (same `Message-ID`). Each copy's link
  works and the first one used ends the others ([One-time tokens](#one-time-tokens)), so a duplicate
  does no harm beyond the noise.
- **nginx error log lines** (upstream failures) include the full request line, query string
  included; the access logs do not.
- **DAST is advisory and unauthenticated, and there is no penetration test**: the gates find known
  patterns, not logic flaws (an authorization rule that is wrong but consistent passes them). Way
  out: authenticated ZAP scans (OPCIONAL), and an external test before handling sensitive data.
- **Semgrep rules are fetched at each run** from its registry: CI needs it reachable, and a new
  rule can flag existing code (see [Static analysis](#static-analysis)).
- **No WAF or DDoS protection**: the edge's job (REQUIERE CONFIGURACIÓN).
- **Error tracking, tracing and alerting are prepared, not configured**: the alert rules ship as
  code, but without a Sentry project, an OTLP backend that loads them and a routing for their
  notifications, failures are only in the logs ([observability.md](observability.md)).

## Per project (REQUIERE CONFIGURACIÓN)

What every project decides:

- [ ] `SECURITY.md`: a real private contact, and GitHub private vulnerability reporting enabled.
- [ ] TLS and HSTS at the edge; `TRUST_PROXY` (and nginx's realip) for the real topology, and the
      API reachable only through its proxies ([HTTPS](#https)).
- [ ] `APP_ORIGIN` on the https domain the links in emails point to
      ([One-time tokens](#one-time-tokens)).
- [ ] `CORS_ORIGINS` only for a browser client on another origin
      ([CSRF, CORS, XSS](#csrf-cors-xss)).
- [ ] More than one instance: `RATE_LIMIT_STORE=redis` on a Redis they all reach, private,
      authenticated and over TLS ([Rate limiting](#rate-limiting)).
- [ ] Database roles: one for the API, one for the migrations, neither a superuser
      ([Database access](#database-access)); on the reference server, its nightly backups copied
      off the server, with an alert when a copy is missing ([deploy-vps.md](deploy-vps.md#backups)).
- [ ] Error tracking (a Sentry project per API and per client), its access and retention; the
      tracing backend and its credentials in `OTEL_EXPORTER_OTLP_HEADERS`.
- [ ] Production secrets per environment; who can read them; rotation.
- [ ] Data classification: which fields are personal data, retention, backups, encryption at rest
      ([disaster-recovery.md](disaster-recovery.md)).
- [ ] Image pushes and deployments by digest from `main`, the container hardening of another
      orchestrator, signed attestations and their verification where the GitHub plan allows
      ([Container images](#container-images), [Artifact integrity](#artifact-integrity)).
- [ ] A staging URL for the passive DAST scan once staging exists; authenticated scans if the
      product needs them ([Dynamic analysis](#dynamic-analysis)).
- [ ] CodeQL, dependency review and secret push protection, where the GitHub plan allows.
- [ ] The rulesets in `.github/rulesets/` applied, `CODEOWNERS` filled in, and the deployment
      environments deploying from `main` only.
- [ ] Alerts on the signals the API already logs: `Refresh token reuse for user ...` (a stolen
      refresh token), bursts of 401 and 429 on sign-in, any `fatal` line, the 5xx rate.
- [ ] Log retention and access (logs contain client IPs and user ids).

What each part of the project adds:
<!-- prometeo:begin api -->

- [ ] The account lifecycle the product needs (sign-up, MFA, lockout), and how long a deleted
      account survives in the backups, said in the privacy policy
      ([Account deletion](#account-deletion), [SECURITY.md](../SECURITY.md#data-the-api-keeps)).

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- [ ] The web app served on the API's origin; `AUTH_COOKIE_SAMESITE` changed only for a browser
      client on another site ([CSRF, CORS, XSS](#csrf-cors-xss)).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- [ ] `APP_ORIGIN` on the domain the mobile app claims (universal links and App Links), and its
      screens for the emailed links ([One-time tokens](#one-time-tokens)).
- [ ] Push notifications: `EXPO_ACCESS_TOKEN` with enhanced push security turned on in the Expo
      account, before `PUSH_ENABLED` in production ([Push notifications](#push-notifications)).
- [ ] `RATE_LIMIT_MAX` sized for the carrier NAT the users sit behind
      ([Rate limiting](#rate-limiting)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

- [ ] Audit Hub's own keys, roles and retention: [docs/audit/security.md](audit/security.md).

<!-- prometeo:end audit -->
