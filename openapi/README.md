# API contracts

The contracts between the clients and the APIs: the endpoints, their inputs and their responses.
Each API generates its own from its controllers and Zod schemas; its clients' types are generated
from it, so a call that does not match the contract does not compile. They are committed and
reviewed like code, and never edited by hand.
<!-- prometeo:begin api -->

`api.json` is the product API's (`apps/api`), for its clients:

```
apps/api/src/**                      ← controllers and Zod schemas: the source of truth
        │  pnpm contract (pnpm --filter api openapi:export)
        ▼
openapi/api.json                     ← the OpenAPI document, committed, reviewed
        │  pnpm contract (pnpm --filter <client> api:types, for each client)
        ▼
apps/<client>/src/api/schema.d.ts    ← generated types (never edited)
        │
        ▼
apps/<client>/src/api/client.ts      ← the client, typed by the contract
```

Each client generates its types from the contract.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app (`apps/web`): its client is openapi-fetch (`apps/web/src/api/client.ts`), and its
screens call it through `call()` ([docs/web-architecture.md](../docs/web-architecture.md)).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app (`apps/mobile`): `api` and `publicApi` in `apps/mobile/src/api/client.ts`, and above
them the query and mutation hooks of `apps/mobile/src/features/*/api.ts`, which validate the
responses with Zod.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

`audit-api.json` is the Audit Hub API's (`apps/audit-api`), for its panel (`apps/audit-panel`):

```
packages/audit-contract/src/**           ← the event contract (what connected apps send)
        │  pnpm contract (pnpm --filter @prometeo/audit-contract schemas)
        ▼
packages/audit-contract/schema/v1/*.json ← its JSON Schemas, committed
apps/audit-api/src/**                    ← controllers and Zod schemas: the source of truth
        │  pnpm contract (pnpm --filter audit-api openapi:export)
        ▼
openapi/audit-api.json                   ← the OpenAPI document, committed, reviewed
        │  pnpm contract (pnpm --filter audit-panel api:types)
        ▼
apps/audit-panel/src/api/schema.d.ts     ← generated types (never edited)
        │
        ▼
apps/audit-panel/src/api/client.ts       ← the panel's client (openapi-fetch), typed by the contract
```

The event contract itself (the events, the catalog, request signing, the ingestion routes):
[docs/audit/design/contract.md](../docs/audit/design/contract.md).
<!-- prometeo:end audit -->

## Workflow

1. **Change the API**: the route, its Zod schemas (`@ZodBody`, `@ZodQuery`, `@ApiData`) and its
   tests ([docs/api-conventions.md](../docs/api-conventions.md)).
2. **Generate**: `pnpm contract` (`scripts/contract.mjs`) regenerates every contract the project
   has, in order, then each client's `src/api/schema.d.ts`.
3. **Fix what no longer compiles**: every call, fixture and schema of the clients affected by the
   change shows up in `pnpm typecheck`.
4. **Commit every generated file.** The checks fail on drift: each API's
   `src/openapi/openapi.spec.ts` (the document its controllers produce against the committed one,
   in `pnpm test`) and each client's `pnpm typecheck` (its `schema.d.ts` against the contract).

The schemas a client works with have names in the contract (`.meta({ id: 'User' })` →
`#/components/schemas/User`): `components['schemas']['User']` in a client. One name for two
different schemas fails the document build.
<!-- prometeo:begin audit -->

For Audit Hub, `pnpm contract` writes the event contract's JSON Schemas first
(`packages/audit-contract/schema/v1/`, checked by that package's `src/json-schemas.spec.ts`), then
`openapi/audit-api.json`, then the panel's types. A change to the event contract stays compatible
with the connectors already installed in other projects
([docs/audit/design/contract.md](../docs/audit/design/contract.md)).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

For new or changed endpoints, also update the mobile app's Zod schemas of the responses it reads
(`apps/mobile/src/features/*/api.ts`, `apps/mobile/src/auth/schemas.ts`; each `satisfies` its
generated type).

Installed apps are not updated together with the API: a contract change must keep working for the
app versions still in use. Add fields and endpoints; deprecate before removing; an incompatible
change goes to a new route, or ships together with a raised minimum app version
([docs/adr/0010-minimum-supported-app-version.md](../docs/adr/0010-minimum-supported-app-version.md)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

## What the clients expect from the API

These conventions are built into each client's `src/api/` and `src/auth/`, and into the API. Each
client has its own session routes
([docs/adr/0014-one-api-for-browser-and-mobile-sessions.md](../docs/adr/0014-one-api-for-browser-and-mobile-sessions.md)).

| Convention     | Shape                                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Envelope       | success: `{ "data": …, "message": "…" }`; failure: `{ "data": null, "message": "…", "errors": [{ "path": "email", "message": "…" }] }` (`errors` on a 400 that names its fields) |
| Status codes   | 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 422 unprocessable, 429 rate limited, 5xx server ([errors](../docs/error-handling.md))           |
| Renewal        | the old refresh token stops working (rotation); 401 when it is invalid, reused, revoked or another client's                                                                      |
| Authentication | `Authorization: Bearer <accessToken>` on every endpoint but the public ones (`/api/auth/*`, `/api/health/*`, and each client's below)                                            |
| Pagination     | `limit` (1–100, 20 by default) and `offset` query parameters → `{ items, total }`                                                                                                |
| Tracing        | every answer carries `X-Request-Id`: the client's own when it sent a valid one (the mobile app does), else a new one; the API logs it                                            |

On top of these, each client has its session routes.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app's session: `POST /api/auth/sign-in` `{ email, password }` →
`{ accessToken, expiresIn, sessionId, user }` (`BrowserSession`) and the refresh token as an
httpOnly cookie; `POST /api/auth/refresh` and `POST /api/auth/logout` read the cookie, never a body
field. A refresh token presented again within 30 seconds is a race between tabs (401, the session
kept). `/api/telemetry/*` is public. A route for the web app only answers 403 to another client's
token.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's session: `POST /api/mobile/auth/sign-in` `{ email, password }` →
`{ accessToken, refreshToken, expiresIn, user }` (`Session`); `POST /api/mobile/auth/refresh` and
`/logout` take `{ refreshToken }`; every `/api/mobile` route refuses browsers (403), and
`/api/mobile/auth/*` is public. A refresh token presented again within the reuse window is a retry
(a new pair). The API reads `X-App-Platform` (`ios`, `android`) and `X-App-Version`; below
`MOBILE_MIN_VERSION_<PLATFORM>` it answers 426. A route for the mobile app only answers 403 to
another client's token. The design (tokens in the body, rotation, the reuse window, why):
[docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md](../docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md).
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

How the clients share one API:
[docs/adr/0014-one-api-for-browser-and-mobile-sessions.md](../docs/adr/0014-one-api-for-browser-and-mobile-sessions.md).

## One implementation: the API

The clients have one backend, this API: nothing else implements the contract, so nothing else has
to be kept in step with it. In development they talk to `pnpm dev` (`http://localhost:3070`), with the seed's accounts
(`pnpm db:seed`: `member@example.com` / `member-password` and `admin@example.com` /
`admin-password`; the template ships identity only, no example data); the email it sends lands in
Mailpit.
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

Why the mobile app has no mock server of its own:
[docs/adr/0013-real-api-only.md](../docs/adr/0013-real-api-only.md).

The mobile app's end-to-end flows reach the API through the e2e proxy
(`apps/mobile/scripts/e2e-proxy.mjs`): it passes every request and every answer through unchanged,
and fails on demand, through control endpoints under `/__e2e/` that are not part of this contract,
what a healthy API never fails: a status for one route (429, a 5xx, or no answer at all), and
expiring or revoking every session (the API then refuses the tokens itself). The flows use them,
and they show an error state by hand ([docs/testing.md](../docs/testing.md#end-to-end)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin web -->

The web app's browser suite (`e2e/web`) runs a real browser against the built app and the built
API, on a database of its own.
<!-- prometeo:end web -->
<!-- prometeo:begin audit -->

## What the panel expects from Audit Hub's API

The same envelope, status codes, pagination and request ids as every API of the repository
([docs/api-conventions.md](../docs/api-conventions.md)), and the browser session with the refresh
token in an httpOnly cookie (`/api/auth/*`), whose second step is a TOTP code
([docs/audit/security.md](../docs/audit/security.md#authentication)). The connected applications
do not use these routes' bearer tokens: they sign their requests to `/api/ingest/*` and
`/api/connector/*` with their application key (HMAC-SHA256,
[docs/audit/design/contract.md](../docs/audit/design/contract.md)).
<!-- prometeo:end audit -->
