# API conventions

REST over JSON, everything under `/api`. Each API generates its contract from its controllers and
Zod schemas, and commits it under `openapi/` (the workflow:
[openapi/README.md](../openapi/README.md); below: [The contract](#the-contract)). Paths in this
document start at an API's folder (`src/...`, `test/...`).
<!-- prometeo:begin api -->

The product API is `apps/api`, its contract `openapi/api.json`, and its clients are the project's
apps.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app (`apps/web`) is served from the API's origin and ships with it, from the same commit.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app (`apps/mobile`) is installed on phones and updated on its own schedule: the API
keeps serving its older versions ([Versioning and compatibility](#versioning-and-compatibility)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's API (`apps/audit-api`, contract `openapi/audit-api.json`) follows the same conventions
for its panel; what it adds (a second factor, panel roles, the connected applications' signed
routes) is in [docs/audit/security.md](audit/security.md) and
[docs/audit/connection-guide.md](audit/connection-guide.md).
<!-- prometeo:end audit -->

## Shape of every response

```json
{ "data": <payload or null>, "message": "Operation successful" }
```

- Controllers return plain values; `TransformInterceptor`
  (`src/common/interceptors/transform.interceptor.ts`) wraps them. Return `{ data, message }`
  yourself only to choose the message (`'Signed in'`, `'Invitation accepted'`).
- `204 No Content` has no body.
- Every response carries `X-Request-Id`. A client may send its own; the API keeps it when it is
  valid (`[A-Za-z0-9._-]`, at most 128 characters) and makes a UUID otherwise. Quote it in bug
  reports.
- Every response carries `Cache-Control: no-store` (`src/app.setup.ts`): responses hold tokens and
  personal data. A route whose answer is public and the same for everyone may set its own caching
  header, in review.

Errors use the same envelope with `data: null` and the HTTP status
([error-handling.md](error-handling.md)).
<!-- prometeo:begin api -->

In the product API, a 400 that names its fields also lists them in `errors: [{ path, message }]`
([error-handling.md](error-handling.md#field-errors)).
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

The mobile app sends its own request id with every request and keeps it on its errors
(`AppError.details.requestId`).
<!-- prometeo:end mobile -->

## Routes

| Rule                       | Example                                                                                                                                         |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Plural nouns, kebab-case   | `/api/users`, `/api/auth/password-resets`                                                                                                       |
| Nest by ownership only     | `/api/projects/:projectId/tasks` (not deeper than one level)                                                                                    |
| Actions as sub-resources   | `POST /api/auth/password-resets/confirm`, `POST /api/auth/email-changes/revert`, `POST /api/account/email`                                      |
| `/api/auth/` is anonymous  | what is used without a session (sign-up, recovery, emailed links): clients send no access token there (`src/openapi/openapi.spec.ts` checks it) |
| ids are UUIDs              | `@Param('id', ParseUUIDPipe)`; params named `id`/`…Id` are documented as `uuid`                                                                 |
| `camelCase` JSON fields    | `createdAt`, `accessToken`                                                                                                                      |
| Timestamps in ISO 8601 UTC | `2026-01-31T12:00:00.000Z`                                                                                                                      |
| Public routes              | under `/api/auth/` (used without a session) or `/api/health/` (probes), each one a decision                                                     |

A public route is a decision: the contract spec (`src/openapi/openapi.spec.ts`) fails on any route
without the bearer requirement that it does not list, with its reason.
<!-- prometeo:begin web -->

The web app's Web Vitals (`POST /api/telemetry/web-vitals`) are public too: the browser sends them
signed in or not.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's session routes live under `/api/mobile/auth/`, anonymous like `/api/auth/`: the
app calls them through `publicApi`, which sends no token (`apps/mobile/src/api/client.ts`). Every
route under `/api/mobile/` is the app's alone ([Routes for one client](#routes-for-one-client)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub adds the connected applications' routes, authenticated by a signature with the
application's key instead of a session
([docs/audit/connection-guide.md](audit/connection-guide.md)).
<!-- prometeo:end audit -->

## Methods and status codes

| Method   | Use                            | Success                                                                                                                                                                                                                 |
| -------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | read, never changes state      | `200`                                                                                                                                                                                                                   |
| `POST`   | create, or run an action       | `201` (create), `200` (an action with a result: sign-in, password change), `202` (accepted, the outcome follows by email: sign-up, change of email), `204` (an action with nothing to return: logout, account deletion) |
| `PATCH`  | partial update                 | `200` with the updated record                                                                                                                                                                                           |
| `PUT`    | full replacement (rarely used) | `200`, or `204` when there is nothing to return                                                                                                                                                                         |
| `DELETE` | delete, idempotent             | `204` (`DELETE /api/admin/invitations/{id}`)                                                                                                                                                                            |

Errors:

| Status      | Meaning                                                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`       | validation failed (body, query, path parameter or header); the message names every field                                                                                |
| `401`       | not authenticated: a missing, invalid or expired access token, or a refresh token that no longer works                                                                  |
| `403`       | not allowed: a role, a wrong current password on a route that already has a session, a request another site made a browser send, a feature closed here (public sign-up) |
| `404`       | not found, also for records the caller may not see ([authorization.md](authorization.md))                                                                               |
| `409`       | conflict with the current state: the password changed meanwhile, the only administrator, an address that has an account                                                 |
| `413`       | body too large (over 100 kB)                                                                                                                                            |
| `415`       | a body that is not `application/json`                                                                                                                                   |
| `422`       | well-formed but not processable as sent                                                                                                                                 |
| `429`       | rate limit, with `Retry-After` in seconds ([security.md](security.md#rate-limiting))                                                                                    |
| `502`/`504` | an external service failed or did not answer in time                                                                                                                    |
| `503`       | a dependency is down, or this deployment does not offer the feature (no email configured)                                                                               |

A wrong current password answers 403, not 401: the session itself is fine, and a 401 would make the
client renew its session and send the request again.
<!-- prometeo:begin mobile -->

`426`: this version of the mobile app is no longer supported
([Minimum app version](#minimum-app-version)).
<!-- prometeo:end mobile -->

Document each route's errors with `@ApiErrors(...)`. It takes the statuses that have a description
in `ERROR_DESCRIPTIONS` (`src/common/openapi/api.decorators.ts`) and throws on any other when the
module loads: add the description there first. `@Auth()` documents 401, and 403 when it names
roles; the document builder (`src/openapi/openapi.ts`) adds 429 to every route but the health
probes. 413, 415, 502 and 504 can reach any route and are not listed per route.
<!-- prometeo:begin mobile -->

The product API's document builder also adds 426 to every route but the probes.
<!-- prometeo:end mobile -->

## Validation

- Bodies: `@ZodBody(Schema)` with a bare `@Body()`. Queries: `@ZodQuery(z.object(...))` with a bare
  `@Query()`; numeric query fields use `z.coerce.number()`. The same schema validates the request
  and documents it in the contract, so the two cannot drift apart.
- Unknown keys are stripped, defaults applied; the handler receives the parsed value.
- Bound everything: string `max`, array `max`, numeric ranges. The request body limit is 100 kB
  (Express default) unless a route needs more.
- Bodies are JSON only (`Content-Type: application/json`); anything else answers 415. A route that
  must take another type (a file upload) is exempted explicitly in
  `src/common/http/json-only.middleware.ts`, in review.
- A refusal names every problem with its path in `message`:
  `name: Name is required, password: Password is required`. Nested paths are joined with dots
  (`items.0.title`); a problem with the whole value (not an object) is named by its target
  (`body`, `query`).

Write a refusal's text for the person typing, short and plain, never internal: a client may show it
under the field ([error-handling.md](error-handling.md#from-a-field-error-to-a-form-field)).
<!-- prometeo:begin api -->

The product API adds, in `apps/api/src/common/`:

- **`errors`:** the refusal also lists every problem as `{ path, message }`
  ([error-handling.md](error-handling.md#field-errors)).
- **`fieldError(path, message)`** (`errors/validation-failed.exception.ts`): checks a schema cannot
  make answer the same way: the password policy (`password`, `newPassword`), a new address equal to
  the current one (`newEmail`).
- **`freeText()`** (`free-text.ts`) for text people type (a title, a description, a name, a
  search), with its bounds: trimmed, and a NUL (U+0000), which PostgreSQL text cannot hold, is a
  field error instead of a database failure (a 500).

<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

The mobile app's forms use their own `freeText()` (`apps/mobile/src/lib/forms.ts`) with the same
bounds.
<!-- prometeo:end mobile -->

## Responses (output validation)

- Response shapes are Zod schemas in `dto/*.schemas.ts`, documented with `@ApiData(Schema)`.
- Select columns explicitly (`USER_SELECT`, `INVITATION_SELECT`) and map the row to the response
  (`toResponse` in `src/invitations/invitations.service.ts`): a new database column stays private
  until added to the select and the schema. Never return a whole Prisma model.

An optional value that is not there is left out, not sent as `null`, as its schema's `.optional()`
says.
<!-- prometeo:begin web -->

The web app reads responses through the types generated from the contract and checks the envelope
of every answer (`call()`, [error-handling.md](error-handling.md#browser-apps)).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app checks what it reads against its own Zod schemas (`unwrapWith`), each of which
`satisfies` its generated type: an answer that does not match never reaches a screen.
<!-- prometeo:end mobile -->

## The contract

`pnpm contract` (`scripts/contract.mjs`) runs each API's `openapi:export`, which writes its contract
from the Nest application, then each client's `api:types`, which writes the client's
`src/api/schema.d.ts` from it; commit them all. The export builds the API and creates the
application without initializing it: it opens no database connection, but needs a valid
environment (the API's `.env`). Drift fails two checks: the API's `src/openapi/openapi.spec.ts`
(the document the controllers produce against the committed file, in `pnpm test` and CI's unit
job) and each client's `scripts/api-types.mjs --check` (its generated types against the file, in
`pnpm typecheck`).

- **Named schemas.** A Zod schema with `.meta({ id: 'User' })` becomes `#/components/schemas/User`,
  referenced wherever it appears (`src/common/openapi/zod-schema.ts`); a client's generated types
  call it by that name (`components['schemas']['User']`). Name the resources a client works with,
  not every body.
- **One name, one schema.** A name given to two different schemas, or to one whose input and output
  differ (a default, for instance), fails the document build and its spec, never the API's boot:
  give each its own id.

The contract spec also requires the bearer requirement on every route but the public ones it lists,
and a documented success and 429 on every route but the probes.
<!-- prometeo:begin api -->

The product API's named schemas today: `User`, `UserPage`, `SessionUser`, `Invitation`,
`InvitationPage`, `Capabilities`, and the error envelope's `ErrorResponse` and `FieldError`.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app's session: `BrowserSession` (no refresh token in it: the contract spec checks that no
web route mentions one, [ADR 0014](adr/0014-one-api-for-browser-and-mobile-sessions.md)).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's: `Session` and `DeviceRegistration`; the contract spec also requires the browser
refusal (403) on every route under `/api/mobile/`.
<!-- prometeo:end mobile -->

## Pagination

List routes take `limit` (1 to 100, default 20) and `offset` (default 0) through `PageQuerySchema`
(`src/common/pagination.ts`) and answer `{ items, total }` (`pageOf(UserSchema)`); a value out of
range is a 400. Order by a unique key last so pages never overlap
(`orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]`), with an index in that order. The total uses
the same filter as the page, in the same transaction. A route's own filters extend the schema.
Pages never overlap while the collection stays as it is; a row created meanwhile moves every row
down one, so the next page starts with one already listed. For very large or fast-moving
collections, switch that route to cursor pagination (OPCIONAL).
<!-- prometeo:begin web -->

The web app's user list asks for one page of 50 and says how many there are in all
(`apps/web/src/pages/AdminUsersPage.tsx`).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app asks for the next page with `offset` set to the items it has loaded, until it
reaches `total` (`useUsers` in `apps/mobile/src/features/admin/api.ts`).
<!-- prometeo:end mobile -->

## Idempotency

No route the template ships takes an `Idempotency-Key` header. A create that may be retried
takes one: the key and the hash of the body on the row under a unique constraint first, the claim
(`IdempotencyService`, [architecture.md](architecture.md#locks-and-idempotency)) second.
<!-- prometeo:begin audit -->

Audit Hub's event ingestion is idempotent by design: every event carries its id (`eventId`), unique
per application, and a repeat is answered `duplicate` without being stored twice
([ADR 0005](audit/adr/0005-define-the-integration-contract-and-idempotency.md)).
<!-- prometeo:end audit -->

## Authentication and authorization

Every route is protected with `@Auth()` (any signed-in user) or `@Auth('admin', ...)` unless it is
deliberately public (the contract spec lists every public route). The access token travels as
`Authorization: Bearer <token>`. Object-level checks live in the service: see
[authorization.md](authorization.md). Every route, public ones included, also passes the global
Fetch Metadata guard: a request a browser makes for a page on another origin is refused with 403
unless that origin is in `CORS_ORIGINS` (empty by default)
([security.md](security.md#csrf-cors-xss)).
<!-- prometeo:begin web,audit -->

A browser keeps its refresh token in an httpOnly cookie: `POST /api/auth/refresh` and
`POST /api/auth/logout` read it from the cookie, never from a body field, and no answer ever
carries it.
<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

The mobile app's refresh token travels in the body of `POST /api/mobile/auth/refresh` and
`POST /api/mobile/auth/logout`, never in a header or a cookie
([ADR 0007](adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md)). The app sends neither
`Sec-Fetch-Site` nor `Origin`, and passes the Fetch Metadata guard.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Routes for one client

One API serves both clients on routes of their own
([ADR 0014](adr/0014-one-api-for-browser-and-mobile-sessions.md)). Every access token carries the
client its session started on (claim `cl`), and a route that only one client may use declares it
with `@SessionClientOnly('browser' | 'mobile')` (`apps/api/src/auth/jwt-auth.guard.ts`): an access
token of the other client answers 403. Every other route serves both.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app's session routes are `/api/auth/sign-in`, `/refresh`, `/logout`, `/sign-ups/confirm`,
`/invitations/accept` and `POST /api/account/password`, which takes browser tokens only.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's routes are `@MobileOnly()` controllers under `/api/mobile`
(`apps/api/src/auth/mobile-client.guard.ts`): a request with `Origin`, a Fetch Metadata header or a
refresh cookie is a browser's and answers 403, and behind `@Auth()` only the app's access tokens
pass. A new route for the app goes there.
<!-- prometeo:end mobile -->

## Versioning and compatibility

During a deployment the old and the new API run side by side on one database, and a rollback runs
the old one on the new schema: every migration suits both
([database.md](database.md#expand-and-contract)). Additive changes (new routes, new optional
request fields, new response fields) are always safe.
<!-- prometeo:begin web -->

The web app ships with the API, so the contract evolves in place: a change that breaks it is made
in the same pull request as the web app's fix. A page opened before a deployment keeps its old
bundle until it reloads, so prefer additive changes there too.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app is different: the API serves app versions that are already installed. A store
release takes days to reach users, some never update, and an OTA update cannot replace a binary.
Every contract change must keep working for the app versions still in use, not only for the one
built from the same commit.

- **Additive changes are safe:** the app's Zod schemas drop keys they do not know.
- **Incompatible for installed versions:** removing or renaming a field they read; making a response
  field they require optional or nullable; a new value of an enum they validate (a role:
  `SessionUserSchema` in `apps/mobile/src/auth/schemas.ts` refuses it, and sign-in fails); a new
  required input; a stricter rule on an existing input; a changed status or meaning.
- **Deprecate before removing:** keep serving the field or the route, mark it in the contract
  (`@ApiOperation({ deprecated: true })` for a route, `.meta({ deprecated: true })` on a Zod field),
  and remove it only once no supported app version uses it.
- **An incompatible change** goes to a new route served next to the old one (a versioned path,
  `/api/v2/users`), or ships together with a raised minimum app version, once the version that no
  longer needs the old shape has reached most users
  ([releases.md](releases.md#minimum-supported-version)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's connectors are copied into other projects and updated on their own: the event contract
they send (`packages/audit-contract`) stays compatible
([docs/audit/design/contract.md](audit/design/contract.md)).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

## Minimum app version

Stores cannot force an update, so the API refuses versions it no longer serves
(`apps/api/src/common/http/app-version.middleware.ts`, decided in
[ADR 0010](adr/0010-minimum-supported-app-version.md)):

- A request with `X-App-Platform: ios` or `android` (any letter case) whose `X-App-Version` is below
  `MOBILE_MIN_VERSION_IOS` or `MOBILE_MIN_VERSION_ANDROID` gets `426`:

  ```json
  {
    "data": null,
    "message": "This version of the app is no longer supported: update it to continue"
  }
  ```

- The middleware runs right after the `Cache-Control` header (`app.setup.ts`), before any other
  check: authentication, rate limits (a 426 is not counted against them), validation.
- Each minimum is `major.minor.patch`, validated at boot; unset (the default), that platform is not
  checked.
- Versions are read as the stores show them: 1 to 3 numbers (`2`, `2.1`, `2.1.3`, the missing ones
  0), with an optional pre-release or build suffix that is ignored (`2.1.3-rc.1`, `2.1.3+45`). A
  request with `X-App-Platform` but without a readable version is refused once a minimum is set.
- Exempt: `/api/health/*`, and requests without `X-App-Platform` (curl, probes, the web app).
- Every refusal is counted: `app.client.outdated`, attribute `app.platform`
  ([observability.md](observability.md#metric-catalog)).
- Every route but the probes documents 426 in the contract.
- It is a compatibility gate, not a security control: any client can send any header.

The app sends `X-App-Platform`, `X-App-Version` and `X-App-Build` with every request
(`apps/mobile/src/api/http.ts`); a 426 shows its update screen
([releases.md](releases.md#minimum-supported-version)).
<!-- prometeo:end mobile -->
