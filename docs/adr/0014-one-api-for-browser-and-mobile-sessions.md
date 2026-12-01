# 0014. Serve browser and mobile sessions from one API, each on routes of its own

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** template maintainers

## Context

Prometeo merges the web template, whose API keeps the refresh token in an httpOnly cookie, and the
app template, whose API returns it in the response body for the mobile app to keep in the device's
secure storage ([ADR 0007](0007-mobile-sessions-with-refresh-tokens-in-the-body.md)). One API
(`apps/api`) now serves both clients, on the same deployment and the same database, and neither
may lose a property it had:

- **Browsers.** The refresh token must stay out of reach of the page's scripts: in an httpOnly,
  Secure (in production), SameSite cookie, `__Host-refresh_token` on `Path=/` in production. Tabs
  share one cookie jar, so two of them renewing at once is a race, not a theft: the loser is told
  no without touching the session (the web template's 30-second window). Cookies are ambient
  credentials, so cross-site request forgery must stay closed (Fetch Metadata guard, JSON bodies
  only, SameSite). If any route of the API ever put a refresh token in a body for a browser, an
  injected script could take a 90-day session out of the browser, and the cookie's httpOnly would
  protect nothing.
- **Phones.** The app has no cookie jar it controls and keeps the refresh token in the Keychain or
  the Keystore; renewals lose their answers to dropped connections, so a token presented again
  within 30 seconds while its successor is unused is a retried renewal and gets a new pair
  (ADR 0007). A cookie must never authenticate any of this: the app's renewal, its sign-out, its
  push registrations (an installation registered to an account receives that account's
  notifications).
- **The two windows disagree.** The browser's race answer (401, session kept) would sign a phone
  out after every lost answer; the phone's retry answer (a new pair, the successor superseded)
  would sign a browser out when two tabs race, because the jar can keep the superseded answer.
  Each client needs its own rule for the same 30 seconds.
- **The contract is generated** (`openapi/api.json`) and each client gets typed paths from it: a
  response that is sometimes a cookie and sometimes a body cannot be typed honestly.

## Options

1. **Pick the transport by detection** (a request with `Origin` or `Sec-Fetch-*` is a browser,
   anything else gets the body). One set of routes; but it fails open: a browser or an embedded
   view that sends neither header on some request would get a refresh token in a body, and a
   native client would get one for any request it sends without them.
2. **Pick the transport with a client header** (`X-Session-Transport: body`) on shared routes. One
   set of routes; but the header is chosen by whoever sends the request, a script in the page
   included, so the body transport would still need a browser check; every session response becomes
   a union in the contract, and every handler branches on it.
3. **Separate routes per transport, each refusing the other client, the session bound to the
   client that started it, and the access token carrying it.**
4. **Cookies for phones too** (the platform's cookie store): the token leaves secure storage, and
   the retry window would have to work through a jar the app does not manage (rejected in ADR 0007).
5. **Two APIs** (the web template's beside the app template's): two deployments, two copies of
   every fix, and accounts that must be shared anyway.

## Decision

Option 3. The transport is chosen by the route, never by the request, and each side refuses what
belongs to the other.

**Browser routes** (the web template's, unchanged): `POST /api/auth/sign-in`,
`POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/sign-ups/confirm`,
`POST /api/auth/invitations/accept` and `POST /api/account/password` answer a `BrowserSession`
(`{ accessToken, expiresIn, sessionId, user }`: never a refresh token) and set the refresh token as
an httpOnly cookie, with the readable `has_session` hint (`auth/session-cookies.ts`). Refresh and
logout read the cookie only: no body field is a refresh token there. Sign-in (and a confirmation,
an acceptance) ends the session the browser's cookie already held: one family per browser. A logout
may name the sessions it ends (`sessionIds`) so a session started meanwhile survives. Two refreshes
of one token within 30 seconds: the second answers 401 and keeps the cookies (the race window).
Cookie name, path, `Secure` and `SameSite` (`AUTH_COOKIE_SAMESITE`, `strict` by default) as in the
web template (`auth/auth.constants.ts`). No cookie parser runs for the whole API (the web template
had `cookie-parser`): only these routes read the `Cookie` header (`auth/session-cookies.ts`), so
no other route can be authenticated by a cookie, even by mistake.

**Mobile routes**, the same flows under `/api/mobile`: `POST /api/mobile/auth/sign-in`,
`/api/mobile/auth/refresh`, `/api/mobile/auth/logout`, `/api/mobile/auth/sign-ups/confirm`,
`/api/mobile/auth/invitations/accept` and `/api/mobile/account/password` answer a `Session`
(`{ accessToken, refreshToken, expiresIn, user }`) and take `{ refreshToken }` in the body, as
ADR 0007 describes, retry window included; they set no cookie and read none. The app's push
registrations moved with them: `PUT` and `DELETE /api/mobile/devices/{installationId}`.

**Every `/api/mobile` route refuses browsers** (`MobileClientGuard`, 403): a request carrying
`Origin`, `Sec-Fetch-Site`, `Sec-Fetch-Mode` or `Sec-Fetch-Dest`, or a refresh cookie. Browsers
add those headers themselves and no script can remove them (forbidden header names), so no page,
an injected script included, can make a browser obtain a refresh token in a body or register a
device; native code sends none of them. Mobile-only code lives in files of its own
(`auth/mobile-sessions.controller.ts`, `auth/mobile-client.guard.ts`, `devices/`), which a
project without the app drops.

**A session belongs to the client that started it.** `sessions.client` (`browser` or `mobile`) is
written at sign-in and kept by every rotation. A refresh token presented on the other client's
routes (a browser's token in a body, a phone's in a cookie) is treated as stolen: its family ends,
the API logs `Refresh token of a <client> session presented by a <other> client for user <id>`,
and the request answers 401 (a logout, 204). The retry window applies to `mobile` families only,
the race window to `browser` ones.

**The access token says which client it belongs to** (claim `cl`, next to `sub`, `role` and `sv`;
`RequestUser.client`). Routes that only one client may use declare it (`@SessionClientOnly`), and
the auth guard refuses (403) an access token of the other client: the mobile routes behind
`@Auth()` (devices, the password change) take mobile tokens only, `POST /api/account/password`
browser tokens only. An access token taken from a page (15 minutes) therefore cannot register a
device or mint a mobile session, even replayed from outside the browser. Every other route serves
both.

**Shared, unchanged for both:** `GET /api/auth/capabilities`, sign-up requests, password resets,
the change-of-email links, `/api/account/email`, `/api/account/deletion`, `/api/users`,
`/api/admin/invitations`, health. CSRF defenses stay global (Fetch Metadata guard, JSON bodies
only); CORS, when `CORS_ORIGINS` is set, allows credentials, for a web app served from another
origin. The minimum app version (ADR 0010) still applies to requests that say they come from the
app.

## Consequences

- **Easier:** each client's contract is exact (a browser's types have no `refreshToken`, a
  phone's no cookie); each transport keeps the window its client needs; the browser-only and
  mobile-only code can be dropped with its target (`pnpm prometeo init`).
- **Harder:** session-issuing flows exist twice (thin controllers over the same services);
  documentation must say which routes a client uses. A new client-specific route must declare its
  client (`@MobileOnly()` controllers under `/api/mobile`, `@SessionClientOnly('browser')`).
- **Done now:** migration `bind_sessions_to_their_client` adds `sessions.client` (required, no
  default: no release before it wrote sessions); integration specs for both transports, the
  refusals and the cross-client token response (`auth/browser-sessions.int.spec.ts`,
  `auth/mobile-sessions.int.spec.ts`, `auth/session-clients.int.spec.ts`); the web app keeps its
  routes, the mobile app moved to `/api/mobile`.
- **Not covered:** a native client that sends `Origin` (an embedded WebView calling the API) is
  refused on the mobile routes: such a client is a browser and uses the browser routes. A stolen
  refresh token still works on its own client's routes until its owner's next renewal detects the
  reuse (ADR 0007's trade-off).
- **Wrong if** legitimate app requests are refused as browsers (a platform HTTP stack starts
  sending `Origin` or Fetch Metadata): then require a positive app signal instead (an attested
  key, RFC 9449 DPoP) rather than loosening the check.
