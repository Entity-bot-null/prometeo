# API conventions

REST over JSON, everything under `/api`, for one client: the mobile app (`apps/mobile`). The
contract is `openapi/api.json`, which the API generates from its controllers and Zod schemas
(see [openapi/README.md](../openapi/README.md) for the workflow, and [The contract](#the-contract)
below).

## Shape of every response

```json
{ "data": <payload or null>, "message": "Operation successful" }
```

- Controllers return plain values; `TransformInterceptor`
  (`apps/api/src/common/interceptors/transform.interceptor.ts`) wraps them. Return
  `{ data, message }` yourself only to choose the message (`'Signed in'`, `'Invitation accepted'`).
- Errors use the same envelope with `data: null` and the HTTP status; a 400 that names its fields
  adds `errors: [{ path, message }]` ([error-handling.md](error-handling.md)).
- `204 No Content` has no body.
- Every response carries `X-Request-Id`. The app sends its own id with every request, and the API
  keeps it when it is valid (`[A-Za-z0-9._-]`, at most 128 characters; a UUID otherwise). Quote it
  in bug reports: the app keeps it on its errors (`AppError.details.requestId`).
- Every response carries `Cache-Control: no-store` (`apps/api/src/app.setup.ts`): responses hold
  tokens and personal data. A route whose answer is public and the same for everyone may set its own
  caching header, in review.

## Routes

| Rule                       | Example                                                                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plural nouns, kebab-case   | `/api/users`, `/api/auth/password-resets`                                                                                                             |
| Nest by ownership only     | `/api/projects/:projectId/tasks` (not deeper than one level)                                                                                          |
| Actions as sub-resources   | `POST /api/auth/sign-in`, `POST /api/auth/invitations/accept`, `POST /api/account/deletion`                                                           |
| `/api/auth/` is anonymous  | sign-in and its session, emailed links; the app calls it through `publicApi`, which sends no token (`apps/api/src/openapi/openapi.spec.ts` checks it) |
| ids are UUIDs              | `@Param('id', ParseUUIDPipe)`; params named `id`/`…Id` are documented as `uuid`                                                                       |
| `camelCase` JSON fields    | `createdAt`, `accessToken`                                                                                                                            |
| Timestamps in ISO 8601 UTC | `2026-01-31T12:00:00.000Z`                                                                                                                            |
| Public routes              | under `/api/auth/` (sessions, account links, capabilities) or `/api/health/` (probes) only                                                            |

## Methods and status codes

| Method   | Use                            | Success                                                                                                                                                                                                                 |
| -------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | read, never changes state      | `200`                                                                                                                                                                                                                   |
| `POST`   | create, or run an action       | `201` (create), `200` (an action with a result: sign-in, password change), `202` (accepted, the outcome follows by email: sign-up, change of email), `204` (an action with nothing to return: logout, account deletion) |
| `PATCH`  | partial update                 | `200` with the updated record                                                                                                                                                                                           |
| `PUT`    | full replacement (rarely used) | `200`                                                                                                                                                                                                                   |
| `DELETE` | delete, idempotent             | `204` (`DELETE /api/admin/invitations/{id}`)                                                                                                                                                                            |

Errors:

| Status      | Meaning                                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`       | validation failed (body, query, path parameter or header); `errors` names the fields                                                                             |
| `401`       | not authenticated: a missing, invalid or expired access token, or a refresh token that no longer works                                                           |
| `403`       | not allowed: a role, a wrong current password on a route that already has a session, a browser request from another site, a feature closed here (public sign-up) |
| `404`       | not found, also for records the caller may not see ([authorization.md](authorization.md))                                                                        |
| `409`       | conflict with the current state: the password changed meanwhile, the only administrator, an address that has an account                                          |
| `413`       | body too large (over 100 kB)                                                                                                                                     |
| `415`       | a body that is not `application/json`                                                                                                                            |
| `422`       | well-formed but not processable as sent                                                                                                                          |
| `426`       | this app version is no longer supported ([Minimum app version](#minimum-app-version))                                                                            |
| `429`       | rate limit, with `Retry-After` in seconds ([security.md](security.md#rate-limiting))                                                                             |
| `502`/`504` | an external service failed or did not answer in time                                                                                                             |
| `503`       | a dependency is down, or this deployment does not offer the feature (no email configured)                                                                        |

A wrong current password answers 403, not 401: the session itself is fine, and a 401 would make the
app renew its session and send the request again.

Document each route's errors with `@ApiErrors(...)`. It takes the statuses that have a description
in `ERROR_DESCRIPTIONS` (`apps/api/src/common/openapi/api.decorators.ts`: 400, 401, 403, 404, 409,
422, 426, 429, 503) and throws on any other when the module loads: add the description there first.
`@Auth()` documents 401, and 403 when it names roles; the document builder
(`apps/api/src/openapi/openapi.ts`) adds 429 and 426 to every route but the health probes. 413, 415,
502 and 504 can reach any route and are not listed per route.

## Validation

- Bodies: `@ZodBody(Schema)` with a bare `@Body()`. Queries: `@ZodQuery(z.object(...))` with a bare
  `@Query()`; numeric query fields use `z.coerce.number()`. The same schema validates the request
  and documents it in the contract, so the two cannot drift apart.
- Unknown keys are stripped, defaults applied; the handler receives the parsed value.
- Bound everything: string `max`, array `max`, numeric ranges. The request body limit is 100 kB
  (Express default) unless a route needs more.
- Text people type (a title, a description, a name, a search) is `freeText()`
  (`apps/api/src/common/free-text.ts`) with its bounds: trimmed, and a NUL (U+0000), which
  PostgreSQL text cannot hold, is a field error instead of a database failure (a 500). The app's
  forms use their own `freeText()` (`apps/mobile/src/lib/forms.ts`).
- Bodies are JSON only (`Content-Type: application/json`); anything else answers 415. A route that
  must take another type (a file upload) is exempted explicitly in
  `apps/api/src/common/http/json-only.middleware.ts`, in review.
- A refusal names every problem with its path, in `errors` and joined in `message`:
  `name: Name is required, password: Password is required`. Nested paths are joined with
  dots (`items.0.title`); a problem with the whole value (not an object) is named by its target
  (`body`, `query`).
- Checks a schema cannot make answer the same way, through `fieldError(path, message)`
  (`apps/api/src/common/errors/validation-failed.exception.ts`): the password policy (`password`,
  `newPassword`), a new address equal to the current one (`newEmail`).
- The app shows a field's `message` as it is, under that field
  ([error-handling.md](error-handling.md#from-a-field-error-to-a-form-field)): write it for the
  person typing, short and plain, never internal.

## Responses (output validation)

- Response shapes are Zod schemas in `dto/*.schemas.ts`, documented with `@ApiData(Schema)`. The
  app checks what it reads against its own schemas (`unwrapWith`), which `satisfies` the generated
  types.
- Select columns explicitly (`USER_SELECT`, `INVITATION_SELECT`) and map the row to the response
  (`toResponse` in `apps/api/src/invitations/invitations.service.ts`): a new database column stays
  private until added to the select and the schema. Never return a whole Prisma model.
- An optional value that is not there is left out, not sent as `null`, as its schema's
  `.optional()` says.

## The contract

`pnpm contract` (`pnpm --filter api openapi:export && pnpm --filter mobile api:types`) writes
`openapi/api.json` from the running Nest application, then `apps/mobile/src/api/schema.d.ts`
from it; commit both. The export builds the API and creates the application without initializing
it: it opens no database connection, but needs a valid environment (`apps/api/.env`). Drift fails
two checks: `apps/api/src/openapi/openapi.spec.ts` (the document the controllers produce against the
committed file, in `pnpm test` and CI's unit job) and `api-types.mjs --check` (the generated types
against the file, in `pnpm typecheck`).

- **Named schemas.** A Zod schema with `.meta({ id: 'User' })` becomes `#/components/schemas/User`,
  referenced wherever it appears (`apps/api/src/common/openapi/zod-schema.ts`); the app's generated
  types call it by that name (`components['schemas']['User']`). Name the resources a client works
  with, not every body. The names today: `User`, `UserPage`, `SessionUser`, `Session`,
  `BrowserSession`, `Capabilities`, `DeviceRegistration`, `Invitation`, `InvitationPage`, and the
  error envelope's `ErrorResponse` and `FieldError`.
- **One name, one schema.** A name given to two different schemas, or to one whose input and output
  differ (a default, for instance), fails the document build and its spec, never the API's boot:
  give each its own id.
- **The contract spec** also requires the bearer requirement on every route outside `/api/auth/`
  and `/api/health/`, a documented success on every route, and 429 and 426 everywhere but the
  probes.

## Pagination

List routes take `limit` (1 to 100, default 20) and `offset` (default 0) through `PageQuerySchema`
(`apps/api/src/common/pagination.ts`) and answer `{ items, total }` (`pageOf(UserSchema)`); a value
out of range is a 400. Order by a unique key last so pages never overlap
(`orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]`), with an index in that order. The total uses
the same filter as the page, in the same transaction. A route's own filters extend the schema. The
app asks for the next page with `offset` set to the items it has loaded, until it reaches `total`
(`useUsers` in `apps/mobile/src/features/admin/api.ts`). Pages never overlap while the collection
stays as it is; a row created meanwhile (on another device) moves every row down one, so the next
page starts with one already listed. For very large or fast-moving collections, switch that route
to cursor pagination (OPCIONAL).

## Idempotency

No route of the template takes an `Idempotency-Key` header. A create that may be retried takes one:
the key and the hash of the body on the row under a unique constraint first, the claim
(`IdempotencyService`, [architecture.md](architecture.md#locks-and-idempotency)) second.

## Authentication and authorization

Every route is protected with `@Auth()` (any signed-in user) or `@Auth('admin', ...)` unless it is
deliberately public (under `/api/auth/` and `/api/health/`; the contract spec fails on any other
route without the bearer requirement). The access token travels as `Authorization: Bearer <token>`;
the app's refresh token travels in the body of `POST /api/mobile/auth/refresh` and
`POST /api/mobile/auth/logout`, never in a header or a cookie
([adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md](adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md)).
Object-level checks live in the service: see [authorization.md](authorization.md). Every route,
public ones included, also passes the global Fetch Metadata guard: a request a browser makes for a
page on another origin is refused with 403 unless that origin is in `CORS_ORIGINS` (empty by
default). The app sends neither `Sec-Fetch-Site` nor `Origin`, and passes
([security.md](security.md#csrf-cors-xss)).

## Versioning and compatibility

The API serves app versions that are already installed: a store release takes days to reach users,
some never update, and an OTA update cannot replace a binary. Every contract change must keep
working for the app versions still in use, not only for the one built from the same commit.

- **Additive changes are safe:** new routes, new optional request fields, new response fields (the
  app's Zod schemas drop keys they do not know).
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
- **The API's own rollout:** during a deployment old and new API versions run side by side on one
  database, so every migration suits both ([database.md](database.md#expand-and-contract)).

## Minimum app version

Stores cannot force an update, so the API refuses versions it no longer serves
(`apps/api/src/common/http/app-version.middleware.ts`, decided in
[adr/0010-minimum-supported-app-version.md](adr/0010-minimum-supported-app-version.md)):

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
- Exempt: `/api/health/*`, and requests without `X-App-Platform` (curl, probes, other clients).
- Every refusal is counted: `app.client.outdated`, attribute `app.platform`
  ([observability.md](observability.md#metric-catalog)).
- Every route but the probes documents 426 in the contract.
- It is a compatibility gate, not a security control: any client can send any header.

The app sends neither header today, so the API never answers it 426; what the app needs (the
headers, an error kind, the update screen) is in
[releases.md](releases.md#minimum-supported-version).
