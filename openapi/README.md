# API contracts

The contracts between the clients and the APIs: the endpoints, their inputs and their responses.
Each API generates its own from its controllers and Zod schemas; its clients' types are generated
from it, so a call that does not match the contract does not compile. They are committed and
reviewed like code, and never edited by hand.

- `api.json`: the product API (`apps/api`), for the web app (`apps/web`) and the mobile app
  (`apps/mobile`).
- `audit-api.json`: the Audit Hub API (`apps/audit-api`), for its panel.

```
apps/api/src/**                    ← controllers and Zod schemas: the source of truth
        │  pnpm contract (pnpm --filter api openapi:export)
        ▼
openapi/api.json                   ← the OpenAPI document, committed, reviewed
        │  pnpm contract (pnpm --filter web api:types, pnpm --filter mobile api:types)
        ▼
apps/web/src/api/schema.d.ts       ← generated types (never edited)
apps/mobile/src/api/schema.d.ts
        │
        ▼
apps/web/src/api/client.ts         ← the web app's client (openapi-fetch), typed by the contract
apps/mobile/src/api/client.ts      ← the mobile app's api / publicApi, typed by the contract
        │
        ▼
apps/mobile/src/features/*/api.ts  ← query and mutation hooks, responses validated with Zod
```

## Workflow

1. **Change the API**: the route, its Zod schemas (`@ZodBody`, `@ZodQuery`, `@ApiData`) and its
   tests ([docs/api-conventions.md](../docs/api-conventions.md)).
2. **Generate**: `pnpm contract` writes `openapi/api.json`, then each client's `schema.d.ts`.
3. **Fix what no longer compiles**: every call, fixture and schema of the clients affected by the
   change shows up in `pnpm typecheck`.
4. **Update the mobile app's Zod schemas** of the responses it reads
   (`apps/mobile/src/features/*/api.ts`, `apps/mobile/src/auth/schemas.ts`; each `satisfies` its
   generated type) for new or changed endpoints.
5. **Commit every generated file.** The checks fail on drift: the API's
   `apps/api/src/openapi/openapi.spec.ts` (the document the controllers produce against
   `api.json`, in `pnpm test`) and each client's `pnpm typecheck` (its `schema.d.ts` against
   `api.json`).

The schemas a client works with have names in the contract (`.meta({ id: 'User' })` →
`#/components/schemas/User`): `components['schemas']['User']` in a client. One name for two
different schemas fails the document build.

Installed apps are not updated together with the API: a contract change must keep working for the
app versions still in use. Add fields and endpoints; deprecate before removing; an incompatible
change goes to a new route, or ships together with a raised minimum app version
([docs/adr/0010-minimum-supported-app-version.md](../docs/adr/0010-minimum-supported-app-version.md)).

## What the clients expect from the API

These conventions are built into `apps/web/src/api/`, `apps/web/src/auth/`,
`apps/mobile/src/api/` and `apps/mobile/src/auth/`, and into the API. Each client has its own
session routes ([docs/adr/0014-one-api-for-browser-and-mobile-sessions.md](../docs/adr/0014-one-api-for-browser-and-mobile-sessions.md)).

| Convention           | Shape                                                                                                                                                                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Envelope             | success: `{ "data": …, "message": "…" }`; failure: `{ "data": null, "message": "…", "errors": [{ "path": "email", "message": "…" }] }` (`errors` on a 400 that names its fields)                                                                         |
| Status codes         | 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 422 unprocessable, 426 app version no longer supported, 429 rate limited, 5xx server ([errors](../docs/error-handling.md))                                              |
| Web app's session    | `POST /api/auth/sign-in` `{ email, password }` → `{ accessToken, expiresIn, sessionId, user }` (`BrowserSession`) and the refresh token as an httpOnly cookie; `POST /api/auth/refresh` and `POST /api/auth/logout` read the cookie, never a body field  |
| Mobile app's session | `POST /api/mobile/auth/sign-in` `{ email, password }` → `{ accessToken, refreshToken, expiresIn, user }` (`Session`); `POST /api/mobile/auth/refresh` and `/logout` take `{ refreshToken }`; every `/api/mobile` route refuses browsers (403)            |
| Renewal              | the old refresh token stops working (rotation); a web app's token presented again within 30 seconds is a race between tabs (401, the session kept), the mobile app's a retry (a new pair); 401 when it is invalid, reused, revoked or the other client's |
| Authentication       | `Authorization: Bearer <accessToken>` on every endpoint but the public ones (`/api/auth/*`, `/api/mobile/auth/*`, `/api/telemetry/*`, `/api/health/*`); a route for one client only answers 403 to the other client's token                              |
| Pagination           | `limit` (1–100, 20 by default) and `offset` query parameters → `{ items, total }`                                                                                                                                                                        |
| Tracing              | the clients send `X-Request-Id`; the API logs it and answers with it                                                                                                                                                                                     |
| Minimum version      | the API reads `X-App-Platform` (`ios`, `android`) and `X-App-Version`; below `MOBILE_MIN_VERSION_<PLATFORM>` it answers 426                                                                                                                              |

The mobile session design (tokens in the body, rotation, the reuse window, why):
[docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md](../docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md);
how both clients share one API: [docs/adr/0014-one-api-for-browser-and-mobile-sessions.md](../docs/adr/0014-one-api-for-browser-and-mobile-sessions.md).

## One implementation: the API

The clients have one backend, this API: nothing else implements the contract, so nothing else has
to be kept in step with it ([docs/adr/0013-real-api-only.md](../docs/adr/0013-real-api-only.md)).
In development they talk to `pnpm dev` (`http://localhost:3070`), with the seed's accounts
(`pnpm db:seed`: `member@example.com` / `member-password` and `admin@example.com` /
`admin-password`; the template ships identity only, no example data); the email it sends lands in
Mailpit.

The mobile app's end-to-end flows reach the API through the e2e proxy
(`apps/mobile/scripts/e2e-proxy.mjs`): it passes every request and every answer through unchanged,
and fails on demand, through control endpoints under `/__e2e/` that are not part of this contract,
what a healthy API never fails: a status for one route (429, a 5xx, or no answer at all), and
expiring or revoking every session (the API then refuses the tokens itself). The flows use them,
and they show an error state by hand ([docs/testing.md](../docs/testing.md#end-to-end)). The web
app's suite runs a real browser against the built API (`e2e/web`).
