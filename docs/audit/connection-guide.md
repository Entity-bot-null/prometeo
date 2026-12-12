# Connecting a project to Audit Hub

Versión en español: [connection-guide.es.md](connection-guide.es.md). Both versions describe the
same steps and commands; a change to one goes to the other in the same pull request.

How to install the NestJS connector (`packages/audit-nestjs`) in the API of a project created from
Prometeo (or from the former web/app templates), record its flows, and run it; and the Expo
connector (`packages/audit-expo`) in its mobile app ([The mobile app](#the-mobile-app)), and the
SPA connector (`packages/audit-web`) in its web app ([The web app](#the-web-app)). Each connector
is copied into the project as source
([ADR 0009](adr/0009-distribute-connectors-as-vendored-source.md)): after `add` it is the
project's code, covered by its own lint, types, tests and coverage. `pnpm connector:check` installs
each one into a temporary copy of Prometeo's own product apps (its API, web app and mobile app)
and runs their typecheck and tests
([ADR 0017](adr/0017-check-the-connectors-against-the-product-apps.md)).

## Contents

- [What the connector does](#what-the-connector-does)
- [Which applications to register](#which-applications-to-register)
- [Install](#install)
- [Wire it](#wire-it)
- [Variables](#variables)
- [Recording events](#recording-events)
- [Integration points](#integration-points)
- [Your own actions](#your-own-actions)
- [Webhooks, "Was it you?" and the account's activity](#webhooks-was-it-you-and-the-accounts-activity)
- [A user's data: erasure and blocking](#a-users-data-erasure-and-blocking)
- [Response actions](#response-actions)
- [Push notifications](#push-notifications)
- [Observability](#observability)
- [Tests](#tests)
- [Updating](#updating)
- [Turning it off](#turning-it-off)
- [The mobile app](#the-mobile-app)
- [The web app](#the-web-app)

## What the connector does

- **Records** each audit event in the project's own database, in the transaction of the change it
  describes (a transactional outbox, table `audit_outbox`): a change that rolls back records
  nothing, one that commits always has its event.
- **Forwards** the queue to Audit Hub every 2 seconds, one instance at a time, in signed batches,
  numbered without gaps (`sourceSeq`, so Audit Hub can tell when one is missing). An event leaves
  the queue only once Audit Hub has answered for it; an outage or a refusal leaves it there, and
  the forwarder retries with backoff (doubling to a minute while Audit Hub is out of reach,
  `Retry-After` on 429 and 503, 5 minutes after refused credentials). Waiting out an outage counts
  no attempt, so the whole queue drains as soon as Audit Hub is back; a batch Audit Hub fails on
  (a 500) backs off on its own, up to an hour, and never holds up the rest.
- **Checks every event** against the contract and the catalog, even while it is off: a wrong
  call fails the project's tests, not production.
- **Turns emails into pseudonyms** (HMAC with the application's own key) before they leave the
  project, and takes the client's address only through `clientIp(req)`, so `TRUST_PROXY`
  decides, never a header read directly.
- **Adds routes:** `POST /api/audit/client-events` (the apps' own events, through the API),
  `POST /api/audit/webhooks` (Audit Hub's signed webhooks), `GET /api/account/activity`,
  `GET /api/account/security-prompts` and `POST /api/account/security-prompts/:id/answer` (the
  account's security, for the signed-in person).
- **Reports** its heartbeat when it starts and every minute after (version, catalog, queue, the
  events phones discarded at sign-out), and four metrics.

Unset variables mean off: nothing is queued, no worker starts, its routes answer 404, and the
project passes every gate as before.

## Which applications to register

One application in Audit Hub per backend and per environment: the connector lives in the API,
and an application is what has its key.

| You have                                                     | Applications in Audit Hub                                |
| ------------------------------------------------------------ | -------------------------------------------------------- |
| One API with a web app and a mobile app on top               | **One.** Each event says which client it came from       |
| The same project in production and in staging                | **One each**, with their own keys: test data never mixes |
| Two backends, each with its database (a shop, a back office) | **One each**, with correlation enabled on both           |

- **The web and mobile apps never talk to Audit Hub.** They talk to their API, as they always do.
  What a device itself has to say (a session expired, a blocked script, where the phone is, with
  consent) goes to `POST /api/audit/client-events` on that API, which forwards it. Every event
  names its client (`web`, `ios`, `android`, the app's version, the installation): the explorer
  filters by it.
- **One history per person.** A person who signs in on the web and in the app is one account of
  one application, so "new device" and "impossible travel" compare all their devices: a sign-in
  on the web in Mexico City and in the app in Madrid five minutes later is caught. Split into two
  applications, each would see half of it.
- **Audit Hub never connects to a project's database.** It would need credentials to every one
  of them; it would not know who acted, from where, or that a sign-in failed; and records the
  application can still change prove nothing. What the connector sent is sealed in Audit Hub,
  with emails already pseudonymized and sensitive values redacted at the origin.
- **Correlation** (the application's settings in Audit Hub) links what one address or one person
  does across applications: an attack on the shop and the back office from one address is one
  alert. Enable it on the applications that share people.

## Install

A project whose connector is already installed (one created from a former template with Audit
Hub's patches applied, [ADR 0010](adr/0010-generate-the-example-projects-in-ci.md)) skips this
section and the next: it sets the [variables](#variables), and later keeps the connector current
with [`update`](#updating).

Otherwise, from a checkout of Prometeo at a release tag, with the project's dependencies
installed (`--target` is the project's root; the connector goes into its API, in a project
created from Prometeo as in one from the former templates):

```sh
pnpm connector add --target ../my-project
```

`add`:

- copies the connector to the API's `src/audit/` and the contract it is built on to
  `src/audit/contract/`, with their specs;
- creates the project's own adapters once, never overwritten afterwards:
  - `host.ts`: what the connector uses of the project (guards, decorators, `clientIp`);
  - `audit.wiring.ts`: the store (Prisma), the transport (`createExternalHttpClient`), the lock
    (`LockService`), and what the project does when Audit Hub asks;
  - `app-catalog.ts`: the project's own actions;
  - `audit.push.ts`: "Was it you?" on the user's phones, through the project's push outbox, with
    its spec ([Push notifications](#push-notifications)); in an API without one (a project
    without the mobile app), the push turned off;
  - `audit.int.spec.ts`: the integration spec of all of it, against the project's database and an
    Audit Hub of its own on a local port;
- adds the connector's models to the API's `prisma/schema.prisma` between
  `// audit-connector:begin` and `// audit-connector:end`, and one line in `model User` marked
  `// audit-connector` (the relation Prisma requires on both sides);
- writes the migration (`prisma migrate diff`, no database needed). Without the project's
  dependencies installed, run `pnpm connector migration --target ../my-project` after
  `pnpm install`;
- records the version and each file's SHA-256 in `audit-connector.json`, and a pristine copy of
  each file in `.audit-connector/`, for `update`. Commit both.

It prints the remaining steps. Then, in the project: `pnpm db:migrate`.

## Wire it

In a project created from Prometeo, `add` makes edits 1 to 3 and 5 itself (and registers the
push template, [Push notifications](#push-notifications)) and lists the files it edited: the API
is wired, and `pnpm contract` gives the contract the connector's routes (`--no-wire`
leaves them to you). It makes all of them or none: in a project whose files are not where
Prometeo has them (one from the former templates, or one that moved them), it says so and prints
the steps, and you make these edits by hand:

1. `src/env/env.schema.ts`: spread the connector's variables into the schema and check them
   together:

   ```ts
   import { AUDIT_ENV_SHAPE, checkAuditEnv } from '../audit/audit-env.js';

   export const EnvSchema = z
     .object({ ...theProjectsVariables, ...AUDIT_ENV_SHAPE })
     .superRefine((values, ctx) => {
       checkAuditEnv(values, ctx);
       // ...the project's own checks
     });
   ```

2. `src/app.module.ts`: `AuditModule.forRoot(auditConfigFromEnv(env))` in `imports`, after
   `MailModule`. The module is global: every service can inject `AuditService`.
3. `src/openapi/openapi.spec.ts`: `/api/audit/webhooks` in the public routes (Audit Hub signs
   it; it has no user).
4. The API's `.env.example`: the variables below, commented out.
5. `src/auth/auth.module.ts`, in an API with the authentication events port
   (`src/auth/auth-events.ts`; Prometeo's from connector 0.5.0 on): the connector's
   `AuditAuthEvents` as `AUTH_EVENTS`, instead of `noAuthEvents`, so sign-ins and sign-outs
   are recorded ([Integration points](#integration-points)):

   ```ts
   import { AuditAuthEvents } from '../audit/auth-events.service.js';
   import { AUTH_EVENTS, type AuthEvents } from './auth-events.js';
   // in providers:
   {
     provide: AUTH_EVENTS,
     useFactory: (events: AuditAuthEvents): AuthEvents => events,
     inject: [AuditAuthEvents],
   },
   ```

   An API without that port (one from before it, or from the former templates) records them by
   hand, as the next section says.

## Variables

All five connection variables or none; Audit Hub shows them once, when the application is
registered.

| Variable                            | What it is                                                                                           |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `AUDIT_HUB_URL`                     | Audit Hub's origin (`https://audit.example.com`, no path); https in production                       |
| `AUDIT_HUB_APP`                     | the application's slug in Audit Hub                                                                  |
| `AUDIT_HUB_KEY_ID`                  | the signing key's id (a UUID)                                                                        |
| `AUDIT_HUB_KEY_SECRET`              | the signing key's secret (base64url)                                                                 |
| `AUDIT_HUB_PSEUDONYM_KEY`           | the key that turns emails into pseudonyms; the same for the application's whole life                 |
| `AUDIT_HUB_WEBHOOK_SECRET`          | verifies Audit Hub's webhooks; without it, `/api/audit/webhooks` answers 404                         |
| `AUDIT_HUB_WEBHOOK_SECRET_PREVIOUS` | the previous one, during a rotation                                                                  |
| `AUDIT_HUB_RESPONSE_ACTIONS`        | the response actions the project runs, comma-separated (`revoke_sessions`); needs the webhook secret |
| `AUDIT_HUB_QUEUE_ALERT`             | queued events above which the log says the queue backed up (default 10000)                           |

The connector reports `APP_RELEASE` as its application's version in the heartbeat. Changing
`AUDIT_HUB_PSEUDONYM_KEY` breaks the link between an address's old and new events: never rotate
it unless Audit Hub's operators ask.

## Recording events

Inject `AuditService` and record where the change happens:

- **`record(tx, input)`**: in the transaction of the change, after the write. It commits with the
  change or not at all. Use it for everything that succeeds.
- **`recordAlone(input)`**: in a transaction of its own, for what happens outside one: a refused
  sign-in, a wrong password. Call it before throwing the error. It never throws for the database
  (the caller's 401 or 403 must not become a 500; the failure is logged), only for an invalid
  event.
- **`recordSampled(input, req)`**: `recordAlone` for what anyone can cause at will, as often as
  they like (a refused cross-origin request, a rate limit): only the first per action, address
  and route each minute, and at most 100 a minute per instance.
- **`change(action, before, after)`**: the `change` of an event: the action's declared fields of
  the record as read in the transaction before the write, and after it. Sensitive fields arrive
  as `[REDACTED]`, yet still count as changed.
- **`emailPseudonym(email)`**: an address as Audit Hub knows it, for a `change` about emails.

The request (address, user agent, route, method, request id, trace id, the signed-in user) comes
from the request's scope: an interceptor sets it for every handler. A guard runs before
interceptors: pass it `req`.

```ts
await this.prisma.$transaction(async (tx) => {
  const before = await tx.user.findUniqueOrThrow({ where: { id }, select: { role: true } });
  const after = await tx.user.update({ where: { id }, data: { role }, select: { role: true } });
  await this.audit.record(tx, {
    action: 'iam.user.role_changed',
    resource: { type: 'user', id },
    change: this.audit.change('iam.user.role_changed', before, after),
  });
});
```

An input has `action` (from the catalog), and optionally `outcome` (default `success`),
`severity` (default: the catalog's), `reason` (a code: `invalid_credentials`), `actor` (default:
the request's user, else anonymous), `resource`, `change`, `details` (only the catalog's fields)
and `status`. An actor with an `email` gets its pseudonym, never the address. Give a person's
`name` (`actor: { type: 'user', id, role, email, name }`) and it is their label in Audit Hub, the
name its explorer shows; without one, the label is the email masked (`a***@e***.com`). An account
with a phone linked (optional: many have only an email) can give its `phone`: only its last four
digits leave the application (`•••• 1234`, `maskPhone`). Each request's client hints go with its
events on their own (the browser's real brand, the system's version, a phone's model: Chromium
browsers send them; the full ones once the project's web server asks for them with `Accept-CH:
Sec-CH-UA-Full-Version-List, Sec-CH-UA-Platform-Version, Sec-CH-UA-Model`, the contract's
`ACCEPT_CLIENT_HINTS`). Never put a secret, a token or a password in an event; nothing outside the
declared fields is accepted.

## Integration points

Sign-ins and sign-outs reach the connector through the product API's own port,
`src/auth/auth-events.ts` (`AuthEvents`, provided as `AUTH_EVENTS` in `AuthModule`; by default
`noAuthEvents`, which records nothing). Wired as above (edit 5), `AuditAuthEvents` records, for a
browser's session (`/api/auth/*`) and the mobile app's (`/api/mobile/*`) alike:

| The API reports                                       | Where                                                                                                                                                                                         | The connector records                                                                                                                                                                                               |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `signedIn(tx, { userId, client, sessionId, method })` | `SessionsService.create`, in the transaction that writes the session: a password sign-in, a sign-up's confirmation, an accepted invitation (not a password change)                            | `auth.session.signed_in` with `method` (`password`, `sign_up`, `invitation`), in that transaction (`record`)                                                                                                        |
| `signInFailed({ reason, client, ... })`               | `AuthService.signIn`, before its 401: an unknown address (with the address), a wrong password, a password changed meanwhile (with the user's id); never the password                          | `auth.session.sign_in_failed`, outcome `failure`, reason `invalid_credentials` (`credentials_changed` for the last), its own transaction (`recordAlone`): actor anonymous with the address's pseudonym, or the user |
| `signedOut(tx, { userId, client, sessionId })`        | `SessionsService.retire` and `retireNamed`, in the logout's transaction, when it ends a live session of its own client (not a retried logout, a stolen token, nor a browser signing in again) | `auth.session.signed_out`, in that transaction                                                                                                                                                                      |

The address, route and client of each come from the request (the connector's request scope,
`TRUST_PROXY` applied). The session's id is not sent (the catalog has no field for it). Prometeo's
API has no route that ends every session of a user; `SessionsService.revokeAll`, when a project
adds one, records `auth.session.revoked_all` by hand, as below.

Where to record the rest of the template's flows (base catalog, `catalog/base-catalog.ts`), under
the API's `src/`. `AuditService` is each service's last constructor parameter.

| File                                    | Event                                                                            | How                                                                                                           |
| --------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `auth/auth.service.ts`                  | `auth.session.sign_in_failed`, `auth.session.signed_in`                          | through `AUTH_EVENTS` (above); by hand only in an API without that port                                       |
| `auth/sessions.service.ts`              | `auth.session.reuse_detected`, `auth.session.revoked_all`                        | in the rotation's and `revokeAll`'s transactions (`auth.session.signed_out` through `AUTH_EVENTS`)            |
| `auth/password-reset.service.ts`        | `auth.password_reset.requested`, `auth.password_reset.completed`                 | in their transactions; requested for an unknown address too                                                   |
| `auth/sign-up.service.ts`               | `auth.sign_up.requested`, `.confirmed`, `.confirm_failed`; signed in (`sign_up`) | requested rolls back with a held-back message                                                                 |
| `invitations/invitations.service.ts`    | `iam.invitation.created`, `.revoked`, `.accepted`; signed in (`invitation`)      | `revoke` runs in a transaction for it                                                                         |
| `users/users.service.ts`                | `iam.users.listed`, `iam.user.viewed`                                            | `recordAlone`; viewed only for another person's record                                                        |
| `users/create-user.cli.ts`              | `iam.user.created`                                                               | the account and its event in one transaction; actor `system`                                                  |
| `account/account.service.ts`            | `auth.password.change_failed`, `auth.password.changed`                           | failed before the 403                                                                                         |
| `account/email-change.service.ts`       | `account.email.change_requested`, `.changed`, `.reverted`, `.change_failed`      | the change as pseudonyms: `{ emailHmac: audit.emailPseudonym(address) }`                                      |
| `common/guards/fetch-metadata.guard.ts` | `http.request.cross_origin_refused`                                              | `recordSampled(input, req)`; `canActivate` becomes async                                                      |
| `common/guards/rate-limit.guard.ts`     | `http.request.rate_limited`                                                      | `recordSampled` in `throwThrottlingException`; injected with `forwardRef` (an import cycle through `host.ts`) |

The former template patches ([ADR 0010](adr/0010-generate-the-example-projects-in-ci.md)) added
the flows the rest of the base catalog names, and recorded them as below; Prometeo's API has one of
them, the account's own deletion (`AccountService.deleteAccount`):

| File                         | Event                                                            | How                                                                                                                                |
| ---------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `users/users.service.ts`     | `iam.user.role_changed`, `iam.user.disabled`, `iam.user.enabled` | in `update`'s transaction (`PATCH /api/users/:id`); the role as a change (`audit.change`)                                          |
|                              | `auth.password.change_required`                                  | in `requirePasswordChange`'s (`POST /api/users/:id/require-password-change`)                                                       |
|                              | `account.user.deleted`                                           | in `remove`'s (`DELETE /api/users/:id`), after the row: Audit Hub erases the subject when it ingests it                            |
| `account/account.service.ts` | `account.user.deleted`                                           | in `deleteAccount`'s (`POST /api/account/deletion`), the person's own                                                              |
| `auth/auth.service.ts`       | `auth.session.sign_in_failed`, outcome `denied`                  | the right password for a disabled account (`account_disabled`) or one that must choose a new password (`password_change_required`) |

A project without those flows records these events where it adds them.

## Your own actions

`app-catalog.ts` holds the project's actions, next to the base catalog:

```ts
export const APP_ACTIONS = {
  'billing.invoice.paid': {
    category: 'audit',
    severity: 'info',
    description: 'An invoice was paid.',
    source: 'server',
    resourceType: 'invoice',
    details: { fields: { amountCents: { type: 'integer', min: 0 } } },
  },
} satisfies Record<string, ActionSpec>;
```

- **Name:** `domain.entity.verb`, lowercase; the base catalog's names are taken.
- **`category`:** `security`, `audit`, `access` or `system`; it sets the minimum retention
  (730, 365, 180, 30 days). An action never moves to a category kept for less time.
- **`source`:** `server`; `client` or `both` for the apps' events (they arrive through
  `/api/audit/client-events`).
- **`tags`:** what Audit Hub's detection rules understand (`auth.sign_in_failed`,
  `data.bulk_export`...: `TAGS` in the contract).
- **`userVisible`:** shown in "My account's security".
- **Fields** (`details`, `change`): a type (`string`, `integer`, `number`, `boolean`, `enum`,
  `uuid`, `datetime`, `id`, `ip`, `country`, `string[]`) and its limits; `required`; `personal`
  (kept apart, with a shorter retention, erased on request); `sensitive` (always `[REDACTED]`).

The catalog's version is a hash of the catalog itself, not the project's release: it changes when
an action does. The forwarder publishes it before the first events, and again if Audit Hub does
not know it.

## Webhooks, "Was it you?" and the account's activity

With `AUDIT_HUB_WEBHOOK_SECRET`, Audit Hub sends signed webhooks to `/api/audit/webhooks`
(verified over the body and the path, within five minutes; each delivery handled once):

- `security.sign_in_suspicious`: stores a "Was it you?" prompt for the user (7 days).
  `GET /api/account/security-prompts` lists the open ones; answering `not_me` runs
  `handlers.onNotMe` (in `audit.wiring.ts`: every session ended, `securityVersion` raised) and
  records `account.security_prompt.answered`.
- `alert.created`: `handlers.onAlert`, when the project defines one.
- `response_action.requested`: see below.

`GET /api/account/activity` asks Audit Hub for the signed-in person's own user-visible events,
without addresses; it answers 503 while Audit Hub cannot be reached.

## A user's data: erasure and blocking

Audit Hub keeps the project's events as its processor: when a user exercises their rights, the
project tells it ([docs/audit/privacy/](privacy/README.md) has the whole procedure).

- **An account deleted:** record `account.user.deleted` with the user as the resource (in
  `AccountService.deleteAccount` of a project created from Prometeo, and in `UsersService.remove`
  where an administrator deletes accounts, as the former template patches did). When Audit
  Hub ingests it, it erases the user's personal data (`personal` below), whatever else happens.
- **An erasure asked for** (a cancellation request, the end of a blocking period): inject
  `AuditErasureService` and call `erase(userId, scope)`:
  - `'personal'` (the default) deletes the personal data of the user's events (addresses,
    devices, labels, places); the events stay, pseudonymous, until their retention;
  - `'events'`, once the project cancelled the person's data, deletes their events too: the
    sealed ones at once (`eventsDeleted`), the rest within a day once sealed (`eventsPending`).

  It answers what was erased (`personalDeleted`, `locationDeleted`, `held`: what a legal hold
  keeps), `null` while the connector is off, and 503 while Audit Hub cannot be reached or refuses:
  ask again. The request is signed with the application's key:
  `POST /api/connector/subjects/:subject/erasure` with `{ "scope": "personal" | "events" }` (no
  body: `personal`).

- **Blocking:** after an erasure, Audit Hub keeps what is left of the events that occurred up to
  it but never answers anything of them for that person: `GET /api/account/activity` (and the
  right of access's export) leave them out (for a deleted account, an empty page), and its own
  explorer leaves them out of the per-person views. What the user does afterwards, when the
  account stays, is new data and shows as usual; an event of before that reaches Audit Hub later
  (it waited in the queue) loses its personal data there. An active legal hold that names the user
  lifts the block while it lasts.
- **The end of the application's service:** an administrator of Audit Hub suspends the
  application, then deletes its whole log
  ([operations.md](operations.md#privacy-requests-accounts-and-the-end-of-an-application));
  from then on the application is retired and its keys are gone: unset the `AUDIT_HUB_*`
  variables ([Turning it off](#turning-it-off)).

## Response actions

Audit Hub may ask the project to act on one of its users
([ADR 0013](adr/0013-deliver-webhooks-and-response-actions-through-an-outbox.md)). The project
runs an action only when it is listed in `AUDIT_HUB_RESPONSE_ACTIONS` **and** has a handler in
`audit.wiring.ts`; anything else is answered `unsupported`. Each handler runs in the webhook's
transaction, with its outcome recorded there (`audit.response_action.executed`):

```ts
const handlers: AuditHandlers = {
  responseActions: {
    revoke_sessions: endSessions, // (tx, userId) => 'succeeded' | 'failed' | 'refused'
    require_password_change: requirePasswordChange,
    disable_account: disableAccount,
  },
  onNotMe: async (tx, userId) => {
    await endSessions(tx, userId);
  },
};
```

- **A project with the flows of the former template patches** has all three, as above: each does
  what an admin does there, under the same rules (`endSessionsLocked`;
  `users.password_change_required_at`; `users.disabled_at`, refused for the last admin who may sign
  in, under the admins' locks).
- **The adapter `pnpm connector add` creates** has `revoke_sessions` only, which any project
  from the template can run: add the other two when the project has their flows (a disabled
  account that sign-in, refresh and the guard refuse; a new password required at the next
  sign-in).

## Push notifications

A "Was it you?" prompt reaches the user's phones as a push notification through the project's own
devices and push outbox (Prometeo's `src/infrastructure/push`, which sends through Expo's push
service), queued in the transaction that stores the prompt
([ADR 0013](adr/0013-deliver-webhooks-and-response-actions-through-an-outbox.md)). It is on when
the project's push is (`PUSH_ENABLED`); without it, the prompt still appears in the app the next
time it is opened.

- **The app's own devices.** The phones are the ones the app registers for its own
  notifications (`/api/mobile/devices/{installationId}`); the connector keeps no tokens of its
  own (connector 0.4.0 dropped `audit_push_tokens`).
- **The push carries only the screen it opens.** Its data is `{ url: "/security/prompts/<id>" }`;
  the user answers in the app, signed in, never from the notification. Its text is the
  template's, `src/audit/audit.push.ts` (created by `add`, the project's own: its words are yours),
  registered as the push kind `security_prompt` (added to `PushKind` in the Prisma schema, the line
  marked `// audit-connector`) in `src/infrastructure/push/push.templates.ts`.
- **What the outbox does.** Dead tokens, retries, expiry (seven days, the prompt's) and the
  notices' logs are the project's push outbox's. `handlers.onSecurityPrompt` runs after the
  commit.

In a project created from Prometeo, `add` registers the template and the push kind; elsewhere,
implement `AUDIT_PUSH` in `audit.push.ts` with the project's own push (`AuditPromptPush`), or
leave it `null`. An API without push notifications (a project created without the mobile app)
gets an `audit.push.ts` that leaves it `null`: the prompts wait on the account's security screens.

## Observability

The connector's metrics, over the project's OpenTelemetry:

| Prometheus series                            | What                                                                                                                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_audit_outbox_waiting`                   | events in the queue                                                                                                                                                           |
| `app_audit_outbox_oldest_age_seconds`        | the oldest one's age                                                                                                                                                          |
| `app_audit_events_total{outcome}`            | events Audit Hub answered for: `accepted`, `duplicate`, `rejected`, `retry`                                                                                                   |
| `app_audit_hub_requests_total{kind,outcome}` | requests to Audit Hub by kind (`events`, `catalog`, `heartbeat`, `activity`, `erasure`) and outcome (`ok`, `rate_limited`, `unavailable`, `refused`, `failed`, `unreachable`) |

In a project created from Prometeo (or from the former templates), each step:

1. `observability/api-metrics.json`: the four series.
2. The API's `src/observability/metrics-catalog.spec.ts`: record each once
   (`recordEvents`, `recordHubRequest`, `observeQueue`).
3. `observability/prometheus/rules/api-alerts.yaml`: `ApiAuditBacklog` (the oldest event older
   than 15 minutes, for 10), `ApiAuditRejections` (events Audit Hub rejected one by one, which
   never reach it) and `ApiAuditHubRefused` (credentials refused for 10 minutes), with their tests
   in `observability/prometheus/tests/api-alerts.test.yaml`.
4. `docs/incident-response.md`: the runbook "Audit Hub connector behind".

## Tests

- The connector's unit specs come with it and run in the project's suite. They use only
  `describe`, `it`, `expect` and the doubles in `audit.testing.ts` (`MemoryStore`,
  `FakeTransport`, `TEST_CONFIG`).
- A spec that builds one of the project's services passes a real `AuditService`:

  ```ts
  const store = new MemoryStore();
  const service = new UsersService(prisma, new AuditService(TEST_CONFIG, store, () => NOW));
  // ...
  expect(store.rows.map((row) => row.draft.action)).toEqual(['iam.users.listed']);
  ```

- `audit.int.spec.ts` runs with the project's integration suite: a rolled-back change sends
  nothing, the sign-ins and sign-outs (through `AUTH_EVENTS`) arrive with their request, an outage
  loses and duplicates nothing, a forged `X-Forwarded-For` changes nothing, webhooks and prompts
  work end to end, and with no variables every route answers 404. Its sign-in specs need the
  authentication events wired (edit 5, or recorded by hand).
- The project's coverage thresholds stay as they are. `audit.wiring.ts`, like the project's other
  wiring, is covered by the integration spec.

## Updating

```sh
pnpm connector status --target ../my-project   # installed and available versions, local edits
pnpm connector diff   --target ../my-project   # what update would change
pnpm connector update --target ../my-project
```

`update` replaces each file the project left alone and merges each file it edited
(`git merge-file` against the pristine copy), leaving conflict markers where both sides
changed. It never touches the adapters; `status` says when their templates changed, so the
project can compare by hand (the next `update` records the templates they now compare to).
`pnpm connector status --check` in the project's CI fails on unexplained edits. `update` never
wires a new integration point either: after updating to 0.5.0, an API created from Prometeo
with the authentication events port needs [edit 5](#wire-it) by hand.

A version that changes the connector's tables also refreshes its models in `schema.prisma` and
writes the migration of the change (`<stamp>_update_audit_connector`), with the SQL Prisma
cannot express (checks, from `prisma/sql/<version>.sql`) for each version in between. It needs
the project's dependencies installed: without them it changes nothing and says so. Apply the
migration with `pnpm db:migrate`.

## Turning it off

Unset the `AUDIT_HUB_*` variables and redeploy: nothing is queued from then on; events already
queued stay in `audit_outbox` until it is turned on again. For good (the application's service
ended in Audit Hub, [above](#a-users-data-erasure-and-blocking)), also empty that queue: its events
would never be accepted again.

## The mobile app

The app never talks to Audit Hub: it talks to its API, which has the NestJS connector. The Expo
connector (`packages/audit-expo`, installed into `src/lib/audit/`) gives the app its side:

- **The device's own events**, the ones only the phone knows, recorded with `audit.record()`: a
  session that began (`client.session.started`, after a sign-in or when the app opens with the
  session it kept, with the phone's approximate position when the user consented), a session the
  server ended (`client.session.expired`) and a link the app refused (`client.link.rejected`). The
  API's base catalog declares them; a project's own client actions go in its `app-catalog.ts` with
  `source: 'client'`.
- **Offline, per user.** Events wait in their own SQLite file and go to
  `POST /api/audit/client-events` when the network returns, the app comes back to the foreground,
  or every 30 seconds, at most 50 a request. Network failures, timeouts, 5xx and 429 are retried;
  other 4xx drop the batch. At sign-out the queue is sent for up to three seconds, then discarded:
  never sent with the next user's session, and the next batch says how many were dropped
  (`discardedAtSignOut`, in the API's heartbeat).
- **Every request says which app sent it**: `X-App-Version`, `X-App-Build`, `X-App-Platform` and
  `X-Device-Id` (a random id of the installation). The API's connector puts them in its own events,
  so a sign-in from an installation the account never used is "new device".
- **The account's security**, for the app's screens: `useAccountActivity`, `useSecurityPrompts`,
  `useSecurityPrompt` and `useAnswerSecurityPrompt` (TanStack Query, no UI of their own).
- **"Was it you?" as a push**, through the API's push outbox to the phones the app registers for
  its own notifications ([Push notifications](#push-notifications)): nothing of its own to
  register.

### Install it

From a checkout of Prometeo at a release tag:

```sh
pnpm connector add --kind expo --target ../my-project
```

On a Prometeo project's root, `add` finds its Expo app by itself; `--target` may also be the Expo
app's own folder. In a project created from the former app template, whose Expo app is at its
root: `--target ../my-app`. The paths below are the app's own (under its folder in a project
created from Prometeo).

`add` copies the connector to `src/lib/audit/` with its specs, and the part of the contract it uses
to `src/lib/audit/contract/` with theirs: the app's coverage counts every file under `src/`, so it
gets no module it does not import. The specs use only `describe`, `it`, `expect` and injected
fakes: the same files run under Vitest in Audit Hub and under Jest in the app; the queue's SQL runs
on Node's own SQLite there. It creates the adapters once:

| Adapter                           | What it is                                                                                                                 |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `src/api/audit.ts`                | the API's routes through the app's `api` client: the session's token, the timeout, the request id                          |
| `src/lib/storage/auditQueue.ts`   | the queue's own SQLite file, `audit-queue.db`, and the installation id in `persistentStorage`                              |
| `src/lib/audit/audit.wiring.ts`   | the client over the Expo modules, the hooks, `signOut()`, `recordRejectedLink()`, the connector's headers on every request |
| `src/lib/audit/audit.int.spec.ts` | the integration spec of all of it, against the app's stubbed API                                                           |

### Wire it

In a project created from Prometeo, `add` makes edits 1 to 3 itself, all or none, and lists the
files it edited (`--no-wire` leaves them to you); in an app whose files are not where Prometeo has
them, it prints them instead. The others are the app's own code, by hand:

1. `package.json`: `expo-crypto` at the app's SDK (by hand, `pnpm expo install expo-crypto`), then
   `pnpm install`: a native module, so the next store build carries it.
2. `src/lib/storage/index.ts`: `auditInstallation: 'audit.installation'` in `STORAGE_KEYS`.
   `src/api/http.ts`: an `extraHeaders` option of `createHttp`, added to every request (the
   client's own headers win). `src/api/client.ts`: `setRequestHeaders()`, through which the wiring
   gives every request the connector's headers, the sign-in's included (it is where a new device
   shows).
3. `src/test/setup.ts`: `expo-crypto` and `expo-sqlite` (Node's SQLite, in memory), and the
   connector's fake transport for `@/api/audit`, so the app's own specs need no audit routes.
4. `openapi/api.json` (`openapi/openapi.json` in a project from the former templates): the API's
   own contract, with the routes its connector adds; then `pnpm contract`.
5. `src/app/_layout.tsx`: `useEffect(() => audit.start(), [])`; `audit.bindUser(user.id)` in
   `session.onSignIn`; `audit.sessionEnded(useSessionStore.getState().endedBy)` in
   `session.onSignOut`.
6. `src/app/(app)/_layout.tsx`: `audit.bindUser(id)` once `useMe` knows the user (a restored
   session).
7. Sign out through `signOut()` from the wiring: the queue goes while the session is still valid
   (`session.signOut()` clears the token before its listeners).
8. `src/app/+native-intent.tsx`, and where `src/lib/notifications` opens a tapped notification:
   `recordRejectedLink()` for a link the allowlist refuses.
9. `src/lib/links.ts`: `/security/prompts/<uuid>` in the allowlist, with its App Links prefix; the
   screen asks, the link never answers.
10. The screens: the question (`/security/prompts/[id]`) and the account's activity, each in
    `src/a11y.spec.tsx`; the data inventory of `SECURITY.md` and the store forms.

### Location (optional)

Impossible travel needs to know where the phone is. With `expo-location` (`pnpm expo install
expo-location` in the app's folder), only for sign-in
alerts:

- a consent of its own in the preferences (`locationConsent`, default `unknown`), turned on in
  Settings, which then asks the foreground permission: the system's dialog lets the person choose
  precise or approximate (Android 12+, iOS 14+);
- `app.config.ts`: the plugin with only `locationWhenInUsePermission`,
  `android.blockedPermissions` with `ACCESS_BACKGROUND_LOCATION`, and
  `ios.infoPlist.NSLocationDefaultAccuracyReduced: false`;
- in the wiring, `location: { provider: { lastKnown, current }, consented, precise }`:
  `lastKnown` reads the position the system already knows (`getLastKnownPositionAsync`, never the
  GPS); `precise` reads the permission (`android.accuracy === 'fine'` or `ios.accuracy ===
'full'`); `current` takes one fresh fix (`getCurrentPositionAsync` with `Accuracy.High`, 10
  seconds at most), only when precise is allowed.

The connector (0.2.0 and later) sends it only with `client.session.started`. Approximate: the last
known position, rounded to 0.01° on the device. Precise: the fresh fix, to five decimals (about a
metre), with the accuracy it was measured with. Audit Hub rounds again by the same rule (a
position measured worse than 1 km is approximate) and keeps device locations 30 days. The data
inventory and the store forms say which one the app asks for.

### The API's side

- The catalog: the base catalog declares the three client actions; the API refuses any other
  device action (`action_not_allowed`) unless the project declares it with `source: 'client'` or
  `'both'`.
- Push: the project's own (`PUSH_ENABLED`), see [Push notifications](#push-notifications).
- One application in Audit Hub for the API and every client of it
  ([Which applications to register](#which-applications-to-register)).

`pnpm connector update --kind expo --target ../my-project` works as for the API: the queue's
tables change only through the connector's own migrations (`PRAGMA user_version`), run when the
app opens the queue.

## The web app

The SPA never talks to Audit Hub either. The SPA connector (`packages/audit-web`) reports what only
the page sees, through the app's own API:

- `client.security.csp_violation`: the browser blocked something the Content Security Policy
  forbids (the directive, and the blocked thing's origin or CSP keyword: never a path or a query),
  once a page for each;
- `client.navigation.return_path_rejected`: `returnPath()` refused an open-redirect attempt
  (never the value);
- `client.session.expired`: the server ended the page's session; sent if the same person signs in
  again on that page.

It costs little while the API's connector is off: a buffer of at most 20 events in the initial
bundle (`src/audit/report.ts`, a few hundred bytes), and the reporter in a lazy chunk that
`src/main.tsx` loads after the first render; the API's connector refuses its events (404) while
it is off, and they are dropped. The reporter keeps the events in memory, per user, and sends them every
30 seconds and when the page is hidden (`keepalive`, it may be closing): never one person's
events with another's session. The account page lists the person's own activity.

```sh
pnpm connector add --kind spa --target ../my-project
```

It installs into the web app's own directory, with a manifest of its own (the project's root has
the API's): the reporter in `src/audit/` with its specs, the part of the contract it uses in
`src/audit/contract/`, and the adapter `src/audit/audit.wiring.ts` (the app's `api` client and
session) with its spec. In a project created from Prometeo, `add` makes edits 1 to 3 itself, all or none,
and lists the files it edited (then `pnpm install`); elsewhere, by hand:

1. `zod` among the web app's development dependencies: the contract's types and specs. The bundle
   gets none of it: the reporter imports only types and the UUIDv7 module (`connector.test.mjs`
   checks it).
2. `src/main.tsx`: after the first render, import `./audit/audit.wiring` and call `startAudit()`.
3. `reportAudit()` in `src/auth/return-path.ts` (a refused path, once for each navigation: the
   guard reads it on every render) and `src/auth/session.ts` (a refresh the server refused, with
   the user's id, before the session is cleared).

Then, by hand in every project:

4. `src/pages/AccountPage.tsx`: "Recent activity" from `GET /api/account/activity`, with the
   geolocation database's attribution when the answer has one.
5. `performance-budget.json`: the connector adds 1.7 kB to the total and nothing to the initial
   JavaScript (the reporter's chunk 1.3 kB, the activity 0.4 kB): give the reporter a budget of its
   own and raise the total by 1 kB, with the reason.
