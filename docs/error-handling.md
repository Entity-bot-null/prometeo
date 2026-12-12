# Error handling

One shape, one place per side, no leaks. Paths start at an app's folder (`src/...`).
<!-- prometeo:begin audit -->

Audit Hub's API and panel follow the same rules; where they differ, this page says so, and its own
errors (the second factor, the connected applications' signed requests) are in
[docs/audit/security.md](audit/security.md).
<!-- prometeo:end audit -->

## API

Every error leaves as `{ "data": null, "message": "..." }` with its HTTP status, produced by the
API's `AllExceptionsFilter` (`src/common/filters/all-exceptions.filter.ts`).
`normalizeException()` turns what was thrown into the answer:

| Thrown                                                | Status     | Message sent                                                                |
| ----------------------------------------------------- | ---------- | --------------------------------------------------------------------------- |
| Zod validation (`@ZodBody`, `@ZodQuery`)              | 400        | every invalid field with its path                                           |
| `HttpException` (`NotFoundException`, ...)            | its status | its message                                                                 |
| Malformed JSON body                                   | 400        | `The request body is not valid JSON`                                        |
| Body too large (the parser's limit)                   | 413        | the parser's safe message                                                   |
| Rate limit (`ThrottlerException`)                     | 429        | `Too many requests, retry later`, with `Retry-After`                        |
| Prisma `P2002` unique violation                       | 409        | `A record with this value already exists` (no column names)                 |
| Prisma `P2003` foreign key                            | 409        | `The record is referenced by another record`                                |
| Prisma `P2025` record not found                       | 404        | `Record not found`                                                          |
| Any other Prisma known error                          | 500        | `An unexpected error occurred`                                              |
| `ExternalServiceError` (external HTTP client)         | 502 / 504  | `An upstream service failed` / `An upstream service did not answer in time` |
| `RedisUnavailableError` (a feature that fails closed) | 503        | `Service temporarily unavailable, retry later`                              |
| Anything else                                         | 500        | `An unexpected error occurred`                                              |

One answer leaves before any handler, with the same envelope: 415 for a body that is not JSON
(`src/common/http/json-only.middleware.ts`, `Request bodies must be application/json`).
<!-- prometeo:begin mobile -->

In the product API, a second one does: 426 for a mobile app version below the minimum
(`apps/api/src/common/http/app-version.middleware.ts`,
[api-conventions.md](api-conventions.md#minimum-app-version)).
<!-- prometeo:end mobile -->

Rules:

- **Throw, do not return errors.** Services throw Nest exceptions with a message written for the
  client developer (English, no internals).
- **Never leak internals.** Stack traces, SQL, file paths, library messages and secrets stay in
  the log. A 5xx is logged with method, path (no query string), status, origin and the request id
  the client received in `X-Request-Id`; 4xx are expected and not logged as errors (the access log
  line of every request has its status).
- **404 over 403 for records the caller may not see** ([authorization.md](authorization.md)).
- **403, not 401, for a wrong current password** on routes that already have a session (change of
  password or email, account deletion): a 401 tells the client its session ended, and it would
  renew the session and send the request again.
- **Fail fast at boot on configuration.** A missing or invalid environment variable stops the
  process with the variable's name (`src/env/env.ts`, [environment.md](environment.md)). A database
  that is down does not: the API starts, its readiness answers 503 until the database is back, and
  liveness stays 200, so the orchestrator holds traffic back without restarting it in a loop
  ([database.md](database.md#connections)).
- **Non-JSON bodies** are refused with 415 before any parsing.

Errors outside a request (an uncaught exception, an unhandled rejection) are logged at `fatal`,
sent to the error tracker, and stop the process, which the orchestrator restarts (`src/main.ts`,
[observability.md](observability.md#error-tracking)).
<!-- prometeo:begin api -->

### Field errors

In the product API, a 400 that names its fields carries `errors`, one entry per invalid field
(`ValidationFailedException`, `apps/api/src/common/errors/validation-failed.exception.ts`), and its
`message` joins them, for clients that read only that:

```json
{
  "data": null,
  "message": "name: Name is required, password: Password is required",
  "errors": [
    { "path": "name", "message": "Name is required" },
    { "path": "password", "message": "Password is required" }
  ]
}
```

- **Validation** (`ZodValidationPipe`, through `@ZodBody` and `@ZodQuery`) names every issue: nested
  fields joined with dots (`items.0.title`), a problem with the whole value (not an object) named by
  its target, `body` or `query`.
- **Services** raise one with `fieldError(path, message)` for what a schema cannot check: the
  password policy (`password`, `newPassword`), a new address equal to the current one (`newEmail`).
- Other 400s carry no `errors`: a malformed id in the path (`ParseUUIDPipe`), a body that is not
  valid JSON.
- In the contract: `ErrorResponse.errors`, optional, items `FieldError` (`path`, `message`).

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's API answers a refused field with the message alone, `path: message` joined with
commas, and no `errors` list; its panel reads the field from the message
([From a field error to a form field](#from-a-field-error-to-a-form-field)).
<!-- prometeo:end audit -->

### Server errors

`classifyFailure()` gives every 5xx an origin, the first question of an incident: our code, our
database, or someone else's service.

| Origin        | From                                                                                               | Sent to the error tracker |
| ------------- | -------------------------------------------------------------------------------------------------- | ------------------------- |
| `database`    | a Prisma error (known, unknown, initialization, engine panic), or a lost connection (driver error) | yes                       |
| `dependency`  | `ExternalServiceError` (with the service's name), `RedisUnavailableError` (`redis`)                | yes                       |
| `unavailable` | a deliberate 5xx other than 500 (readiness 503, a feature this deployment does not offer)          | no                        |
| `application` | anything else, an explicit 500 included                                                            | yes                       |

Every 5xx is logged (`GET /api/users -> 500 (request <id>, database)`, with the stack), counted
(`app.server.errors`, attributes `error.origin` and `http.route`), and, unless it is a deliberate
answer, sent to the error tracker with the request id, method, route pattern (no ids in it), status
and user id ([observability.md](observability.md#error-tracking)).
<!-- prometeo:begin api -->

The product API logs and reports a Prisma error without its message, which can quote the query's
arguments (an address, a name): its class, code and frames only (`loggableStack`,
`reportableError` in `apps/api/src/common/logging/error-summary.ts`).
<!-- prometeo:end api -->

### Request ids

Every response carries `X-Request-Id`. The API keeps an incoming id made of `[A-Za-z0-9._-]`, at
most 128 characters, and replaces anything else, or a missing one, with a UUID
(`src/common/logging/request-context.middleware.ts`), so the header can never inject text into the
logs. The same id is on the API's access log line, on every log line and the trace of the request,
and on its error report: from an error report, that id leads to the request's lines in the
server's logs.
<!-- prometeo:begin mobile -->

The mobile app sends a random id with every request (32 hex characters,
`apps/mobile/src/api/http.ts`) and keeps it on the `AppError` (`details.requestId`) and on the
breadcrumb of the failed request, which travels with the app's next error report.
<!-- prometeo:end mobile -->
<!-- prometeo:begin web,audit -->

## Browser apps

A browser app (its `src/api/errors.ts`) turns every answer into a result its screens switch on;
there is no try/catch around API calls.
<!-- prometeo:end web,audit -->
<!-- prometeo:begin web -->

The web app (`apps/web`) works this way.
<!-- prometeo:end web -->
<!-- prometeo:begin audit -->

Audit Hub's panel (`apps/audit-panel`) works this way, and also reads the reason the API gives in
the `Audit-Error` header (`reauthentication_required`: the action needs a recent second factor,
[docs/audit/security.md](audit/security.md#second-factor-and-recent-authentication)).
<!-- prometeo:end audit -->
<!-- prometeo:begin web,audit -->

- **API calls:** `call(api.GET(...))` turns every outcome into
  `{ ok: true, data } | { ok: false, failure: { status, message, retryAfterSec? } }`. Network
  failures and timeouts are `status: 0`. A success answer without the `{ data, message }` envelope
  (other than a bodyless `204`), or a body that is not JSON, did not come from the API (a proxy, a
  captive portal): it fails with `status: 502`, never reaching a screen as data.
- **User-facing text:** a screen maps the statuses it expects (sign-in maps 401 to "Invalid email
  or password."); everything else goes through `describeFailure(failure)`. The server's `message`
  is for developers and logs, never shown as it is.
- **Loading and retry:** `useLoader(fetcher)` (`src/hooks/useLoader.ts`) gives
  `loading | loaded | failed` and a `retry()`; `LoadFailed` renders the message and a retry button.
- **Session errors:** a 401 to a request that carried a token triggers one refresh and one replay;
  a second 401 signs the user out (`src/auth/middleware.ts`). A refresh that fails on the server or
  on the network, or gets no answer within 10 seconds (it holds a cross-tab lock meanwhile), keeps
  the session for the next attempt: the request answers 503 ("The session could not be renewed
  right now"), never "session ended". A sign-out the server could not confirm is shown on the
  sign-in page with a retry.
- **Render errors:** the root route's `errorElement` (`RouteErrorPage`) catches anything thrown
  while rendering, logs it, sends it to the error tracker when the deployment has one (a not-found
  page excepted: a wrong link is no bug) and offers a way home
  ([observability.md](observability.md#error-tracking)).
- **Forms:** `noValidate`, checks on the device for quick feedback (`src/auth/validation.ts`),
  inline messages tied to their field with `aria-describedby`; the server's answer is final
  ([below](#from-a-field-error-to-a-form-field)).

<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

## Mobile app

The app's side is described in [mobile-architecture.md](mobile-architecture.md#errors); this is
what it does with the API's answers.

- **API calls:** `unwrap(call)` and `unwrapWith(call, Schema)` (`apps/mobile/src/api/unwrap.ts`)
  return the envelope's `data`, or throw an `AppError` (`apps/mobile/src/lib/errors.ts`). An error
  status becomes `errorFromResponse()`: the kind from the status (`kindForStatus`: 400 and 422
  `validation`, 401 `unauthenticated`, 403 `forbidden`, 404 `notFound`, 409 `conflict`, 426
  `upgradeRequired`, 429 `rateLimited`, 5xx `server`, any other `unknown`), with `details.status`,
  `details.requestId`, `details.serverMessage` (the envelope's `message`) and
  `details.fieldErrors` (its `errors`). A success without the expected body, or `data` that does
  not match the schema, is a `server` error: it never reaches a screen as data. Network failures,
  timeouts (15 s) and cancellations get kinds of their own in `apps/mobile/src/api/http.ts`.
- **User-facing text:** `userMessage(error)` gives one message per kind. The server's `message` is
  for developers and logs (`serverMessage`), never shown as it is. A screen may map a kind it
  expects: sign-in shows "Wrong email or password." for `unauthenticated`.
- **Retries:** queries retry the kinds that may succeed later (`isRetryable`: `network`, `timeout`,
  `rateLimited`, and `server` except 501); mutations are never retried automatically.
- **Session errors:** a 401 to a request that carried the session's token triggers one renewal and
  one replay. A 401 on renewal ends the session, and the sign-in screen says why; a renewal that
  fails on the network or the server keeps the session for the next attempt
  ([mobile-architecture.md](mobile-architecture.md#authentication)).
- **Reporting:** `reportError()` sends the unexpected kinds (`server`, `unknown`) to the error
  tracker and records the expected ones as a breadcrumb, redacted either way.
- **A version the API no longer serves:** every request carries `X-App-Platform`, `X-App-Version`
  and `X-App-Build`; a 426 is `upgradeRequired`, expected and never retried, and the root layout
  leaves the update screen as the only one
  ([releases.md](releases.md#minimum-supported-version)).
- **Statuses without a kind:** 413 and 415 arrive as `unknown`, reported as a bug, with "Something
  went wrong. Try again.".

<!-- prometeo:end mobile -->

## From a field error to a form field

A refusal about one field is shown under that field, in words written for the person typing; the
form checks the field on the device first for quick feedback, and the server's answer is final.
<!-- prometeo:begin web,audit -->

In a browser app, `failedField(failure)` (`src/api/errors.ts`) reads the field a 400 is about from
the start of its message (`password: Use at least 15 characters.`). The page compares it with its
own fields: one of them gets its own text under the input (`aria-invalid`, `aria-describedby`),
anything else goes through `describeFailure()` above the form:

```ts
if (failedField(result.failure) === 'email') {
  setError('Enter a valid email.');
  return;
}
setFailure(describeFailure(result.failure));
```

`src/pages/ForgotPasswordPage.tsx` is the reference. The page writes the field's text itself, so
the API's field names are the form's (`email`, `password`, `newPassword`, `newEmail`): renaming one
renames the other.
<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

The mobile app reads the field errors the product API lists in `errors`:

1. The API refuses the request: 400 with
   `errors: [{ "path": "email", "message": "Invalid email address" }]`.
2. `errorFromResponse()` reads `errors` (checked with a schema: a malformed list is ignored, the
   error keeps its kind) into an `AppError` of kind `validation` with `details.fieldErrors`.
3. The form's submit handler catches it (`toAppError(error)`), keeps the field errors whose `path`
   names one of its fields, and puts each under its field with React Hook Form's
   `setError(path, { message })`. `TextField` shows it under the field in an `AlertText`, which
   screen readers announce, and makes it the input's accessibility hint, so a field the user comes
   back to is read with what is wrong with it.
4. Anything else (no field errors, or none naming a field of the form, such as `body`) shows
   `userMessage(error)` in an `AlertText` above the submit button, which screen readers announce.

`apps/mobile/src/features/auth/ForgotPasswordScreen.tsx` is the reference (`showFieldErrors` in
`apps/mobile/src/lib/forms.ts` keeps the field errors the form has and sets them):

```ts
const appError = toAppError(error);
if (!showFieldErrors(appError, ['email'], setError)) setFormError(userMessage(appError));
```

What follows from it:

- The form's fields and the request's fields share their names (`name`, `email`, `password`,
  `newPassword`, `newEmail`): renaming one renames the other, in the API's schema, the contract and
  the form.
- A field error's `message` is the one text from the API the app shows as it is, in English: the
  API writes it for the person typing (`Name is required`, `Invalid email address`), never
  internal. A translated app maps the path to its own text instead
  ([localization.md](localization.md)).
- The form validates on the device first, with its own Zod schema (the app's `SignUpSchema` has the
  bounds of the API's `SignUpSchema`), for quick feedback; the server's answer is final.

<!-- prometeo:end mobile -->
