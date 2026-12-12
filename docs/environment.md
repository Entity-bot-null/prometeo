# Environment variables and secrets

Where each app of the project reads its configuration, every variable it takes, and where the
values live in development, in CI and in a deployment.

## Rules

- Every app reads its configuration in one place and checks it before it starts or builds: a
  missing or malformed value stops it with the variable's name, never its value.
- `.env` files hold local development values only and are never committed: `.gitignore` excludes
  them, the pre-commit hook refuses them (`scripts/forbid-env-files.mjs`) and the secret scans look
  for leaks. Only `.env.example` files are committed, and each lists its app's variables.
- Variables already set in the environment win over a `.env` file: containers and CI set them
  directly.
- Optional integrations (error tracking, telemetry, Redis, email) stay off until their variables are
  set, and the app works without them. Every default is the safe one: integrations off, nothing
  exposed beyond loopback outside production, no credential in a committed file.
- Whatever reaches a browser or a phone is public: the runtime settings a web image serves,
  anything built into a bundle. Never a secret there.

Where each app reads its configuration, and where a new variable goes, in the same pull request:
<!-- prometeo:begin api -->

The product API: `apps/api/src/env/env.schema.ts` declares and validates every variable, and the
rest of the code imports `env` from `apps/api/src/env/env.ts` (reading `process.env` elsewhere is a
lint error). A new variable goes in the schema, `apps/api/.env.example`, the schema's spec
(`apps/api/src/env/env.schema.spec.ts`) and [API variables](#api-variables).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's API: `apps/audit-api/src/env/env.schema.ts` declares and validates every variable, and
the rest of the code imports `env` from `apps/audit-api/src/env/env.ts`. A new variable goes in the
schema, `apps/audit-api/.env.example`, the schema's spec and
[audit/operations.md](audit/operations.md#environment-variables). Its panel has no build variables:
it reads its deployment settings at runtime ([Audit Hub's panel](#audit-hubs-panel)).
<!-- prometeo:end audit -->
<!-- prometeo:begin web -->

The web app: it has no build variables. It reads its deployment settings at runtime, from
`/app/app-config.json` (`apps/web/src/monitoring/runtimeConfig.ts`), which the public web image and
the dev servers write from their environment. A new setting goes in `apps/web/vite.config.ts`, the
image's route (`deploy/web-image/nginx/routes/web.conf.template`), its check
(`deploy/web-image/nginx/18-validate-runtime-config.sh`) and default (`deploy/web-image/Dockerfile`),
`apps/web/.env.example`, `deploy/vps/web.env.example` and [Web variables](#web-variables).
<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

The landing: `apps/landing/astro.config.mjs` reads two build variables, listed in
`apps/landing/.env.example` ([The landing's build](#the-landings-build)).
<!-- prometeo:end landing -->
<!-- prometeo:begin mobile -->

The mobile app: `apps/mobile/src/config/env.schema.ts` validates its public variables, and the app
reads them from `apps/mobile/src/config/env.ts` only. A new one goes in the schema, its line in
`env.ts`, `apps/mobile/.env.example`, [releases.md](releases.md#environment-variables) and each EAS
environment.
<!-- prometeo:end mobile -->

## API variables

Each API declares every variable it reads in `src/env/env.schema.ts`, in its own folder, and
parses them once, at boot (`src/env/env.ts`): a missing or malformed value stops the process and
names the variable; values are never printed. In development the API loads its `.env` (copied
from its `.env.example`), and so does the Prisma CLI. The tests never load it (`NODE_ENV=test`):
their configurations set fixed values, and the integration specs take only the servers' addresses
from the file ([Tests and CI](#tests-and-ci)).

The variables every API reads:

| Variable                                         | Required   | Default                                    | Purpose                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------ | ---------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                       | yes        |                                            | `development`, `test` or `production`. No default: an unset value stops the boot instead of running production with development settings. Production: JSON logs, no Swagger UI, every interface, `TRUST_PROXY` required, email and error reports encrypted.                                                                                                                                               |
| `HOST`                                           | no         | `127.0.0.1`; every interface in production | Interface to listen on. Loopback outside production: a development API with public seed accounts never reaches the network. Unset in production: every interface, IPv4 and IPv6.                                                                                                                                                                                                                          |
| `PORT`                                           | no         | `3000`                                     | HTTP port (1 to 65535); the images listen on 3000. Each API's `.env.example` sets its local port ([monorepo.md](monorepo.md#rules-every-change-follows)).                                                                                                                                                                                                                                                 |
| `DATABASE_URL`                                   | yes        |                                            | PostgreSQL connection string (`postgres://` or `postgresql://`). The integration specs use `<db>_test` on the same server. Deployed, the runtime role's: it reads and writes data and changes no schema.                                                                                                                                                                                                  |
| `JWT_ACCESS_SECRET`                              | yes        |                                            | Signs access tokens (HS256): 64+ characters (`openssl rand -hex 32`), one per environment and per API. Shorter values stop the boot: a human-chosen secret can be brute-forced offline from any token. Refresh tokens need no secret: they are random values stored hashed.                                                                                                                               |
| `JWT_ACCESS_SECRET_PREVIOUS`                     | no         |                                            | During a planned rotation only: the other secret still accepted when verifying (never used to sign); 64+ characters too. Must differ from `JWT_ACCESS_SECRET` ([security.md](security.md#secret-rotation)).                                                                                                                                                                                               |
| `CORS_ORIGINS`                                   | no         | empty                                      | Comma-separated browser origins (`scheme://host[:port]`, no path, no trailing slash) allowed to call the API cross-origin; the Fetch Metadata guard lets their requests through. Empty: no CORS headers at all, same-origin only. A client served from the API's own origin (`/api` forwarded by its web image) needs none, nor does a native app ([security.md](security.md#csrf-cors-xss)).             |
| `APP_ORIGIN`                                     | no         | unset                                      | The public origin links in emails point to (`https://app.example.com`), never a request's `Host`; the Fetch Metadata guard also accepts it from browsers that send no Fetch Metadata ([security.md](security.md#csrf-cors-xss)). Required with `MAIL_SMTP_URL`, and https in production then (http only on a loopback origin: `localhost`, `127.0.0.1`, `[::1]`). Unset in production: a warning at boot. |
| `TRUST_PROXY`                                    | production | `loopback` outside production              | Proxy hops allowed to set `X-Forwarded-For` (the client IP of rate limits and logs): a hop count (`1` behind one proxy) or addresses and subnets. Required in production, where a wrong value lets clients pick their own IP ([security.md](security.md#https)).                                                                                                                                          |
| `RATE_LIMIT_MAX`                                 | no         | `100`                                      | Requests per window on every route, counted per route. The tighter limits of sign-in, renewal and the other sensitive routes count on top of it; who counts as one client: [security.md](security.md#rate-limiting).                                                                                                                                                                                      |
| `RATE_LIMIT_WINDOW_SEC`                          | no         | `60`                                       | The window of `RATE_LIMIT_MAX`, in seconds.                                                                                                                                                                                                                                                                                                                                                               |
| `LOG_LEVEL`                                      | no         | `log`                                      | `fatal`, `error`, `warn`, `log`, `debug` or `verbose`.                                                                                                                                                                                                                                                                                                                                                    |
| `LOG_FORMAT`                                     | no         | `json` in production, else `text`          | Log line format: `json` or `text`.                                                                                                                                                                                                                                                                                                                                                                        |
| `APP_ENVIRONMENT`                                | no         | `NODE_ENV`                                 | Deployment name on every log line, error report and span: `staging`, `production`... (both run `NODE_ENV=production`). Lowercase letters, digits and `-`, starting with a letter, 32 at most ([observability.md](observability.md#identity)).                                                                                                                                                             |
| `APP_RELEASE`                                    | no         | set by the image build; else `unversioned` | The build (commit SHA) on every log line, error report and span: letters, digits, `.`, `_`, `+`, `-`, 128 at most.                                                                                                                                                                                                                                                                                        |
| `DB_SLOW_QUERY_MS`                               | no         | `500`                                      | Queries slower than this are logged (statement only, never values), 0 to 600000; `0` turns the log off.                                                                                                                                                                                                                                                                                                   |
| `DB_POOL_MAX`                                    | no         | `10`                                       | Database connections one API instance may hold (1 to 100). Instances × this must fit in the database's connection limit ([database.md](database.md#connections)).                                                                                                                                                                                                                                         |
| `DB_STATEMENT_TIMEOUT_MS`                        | no         | `30000`                                    | The database cancels a statement that runs longer (1000 to 600000); the driver gives up 5 s later ([database.md](database.md#connections)).                                                                                                                                                                                                                                                               |
| `SENTRY_DSN`                                     | no         | unset: error tracking off                  | OPTIONAL. The API's Sentry DSN (`https://<public key>@<host>/<project id>`); checked at boot (shape; https in production) ([observability.md](observability.md#error-tracking)).                                                                                                                                                                                                                          |
| `SENTRY_SAMPLE_RATE`                             | no         | `1`                                        | Share of error events sent, 0 to 1.                                                                                                                                                                                                                                                                                                                                                                       |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                    | no         | unset: telemetry off, SDK not loaded       | OPTIONAL. OTLP/HTTP base URL of a collector or provider; traces and metrics go to `/v1/traces` and `/v1/metrics` below it ([observability.md](observability.md#opentelemetry)).                                                                                                                                                                                                                           |
| `OTEL_EXPORTER_OTLP_HEADERS`                     | no         |                                            | Provider credentials (`key=value,...`), read by the exporters only. A secret: secret store, never logged.                                                                                                                                                                                                                                                                                                 |
| `OTEL_SDK_DISABLED`                              | no         | unset                                      | `true` turns telemetry off whatever the endpoint (incident kill switch); `true` or `false` only.                                                                                                                                                                                                                                                                                                          |
| `OTEL_SERVICE_NAME`                              | no         | the API's own name                         | Service name in telemetry and logs: lowercase letters, digits and `-`, starting with a letter, 32 at most. The dashboards and alert rules expect each API's default.                                                                                                                                                                                                                                      |
| `OTEL_TRACES_SAMPLER`, `OTEL_TRACES_SAMPLER_ARG` | no         | every trace                                | Standard sampler settings, validated at boot (a standard sampler name; the argument 0 to 1); production: `parentbased_traceidratio` with a ratio.                                                                                                                                                                                                                                                         |
| `OTEL_METRIC_EXPORT_INTERVAL`                    | no         | `60000`                                    | Metric push interval, ms (1000 to 3600000).                                                                                                                                                                                                                                                                                                                                                               |
| `OTEL_RESOURCE_ATTRIBUTES`                       | no         |                                            | Extra attributes on every span and metric (`key=value,...`), read by the SDK; for example `host.name=<server>`: the API sends no host name or machine id of its own ([observability.md](observability.md#identity)).                                                                                                                                                                                      |
| `REDIS_URL`                                      | no         | unset: Redis off                           | OPTIONAL ([architecture.md](architecture.md#redis)). `redis://` or `rediss://` (TLS), with the password; a secret. In production, a warning at boot when it is unencrypted or has no password. Unset: nothing connects to Redis and every feature uses its in-process implementation.                                                                                                                     |
| `REDIS_KEY_PREFIX`                               | no         | one per API                                | Prefix of every key: lowercase letters, digits, `_` and `-`, 32 at most, then `:`; one per application and environment sharing a Redis.                                                                                                                                                                                                                                                                   |
| `REDIS_REQUIRED`                                 | no         | `false`                                    | `true`: readiness fails while Redis is down ([architecture.md](architecture.md#degradation)). Requires `REDIS_URL`.                                                                                                                                                                                                                                                                                       |
| `REDIS_COMMAND_TIMEOUT_MS`                       | no         | `500`                                      | Longest wait for one Redis command (10 to 60000).                                                                                                                                                                                                                                                                                                                                                         |
| `RATE_LIMIT_STORE`                               | no         | `memory`                                   | `memory` (one instance) or `redis` (shared by every instance; requires `REDIS_URL`).                                                                                                                                                                                                                                                                                                                      |
| `CACHE_STORE`                                    | no         | `memory`                                   | `memory` or `redis` (shared; requires `REDIS_URL`) ([architecture.md](architecture.md#cache)).                                                                                                                                                                                                                                                                                                            |
| `MAIL_SMTP_URL`                                  | no         | unset: email off                           | OPTIONAL ([architecture.md](architecture.md#email)). `smtp://[user:password@]host[:port]` (STARTTLS, 587 by default) or `smtps://...` (TLS, 465), without a path, query or fragment; credentials percent-encoded; a secret. Production refuses a server without TLS, except one on the machine itself (`localhost`, `127.0.0.1`, `[::1]`). Locally `smtp://localhost:1070` (Mailpit).                     |
| `MAIL_FROM`                                      | with email | unset                                      | The sender: `Name <address>` or an address (quoted in a `.env` file); no quotes, angle brackets, commas, semicolons, backslashes or line breaks in the name. Its name is what messages call the product (without one, the host of `APP_ORIGIN`). Required with `MAIL_SMTP_URL`, refused without it.                                                                                                       |
| `MAIL_MAX_ATTEMPTS`                              | no         | `8`                                        | Delivery attempts per message (1 to 50), with backoff from 30 s doubling to an hour, before it is marked failed.                                                                                                                                                                                                                                                                                          |
| `MAIL_DAILY_LIMIT_PER_ADDRESS`                   | no         | `10`                                       | Messages one address may get per day from requests anyone can make (1 to 100), besides one a minute; security notices are never held back.                                                                                                                                                                                                                                                                |

A configuration error stops the boot and names the variable: a missing required value, a malformed
one, or an optional feature asked for without what it needs (`RATE_LIMIT_STORE=redis`,
`CACHE_STORE=redis` or `REDIS_REQUIRED=true` without `REDIS_URL`; `MAIL_SMTP_URL` without
`MAIL_FROM` or `APP_ORIGIN`; `MAIL_FROM` without `MAIL_SMTP_URL`; no `TRUST_PROXY` in production).
An optional integration that is simply not configured never stops anything.

An empty value reads as unset (convenient in `.env` files and compose), except for the variables
that take one of a list of values or a name: `NODE_ENV`, `LOG_LEVEL`, `LOG_FORMAT`,
`RATE_LIMIT_STORE`, `CACHE_STORE`, `REDIS_KEY_PREFIX`, `OTEL_SERVICE_NAME` and the flags with a
default (`REDIS_REQUIRED`, `SIGN_UP_ENABLED`...) refuse an empty value; leave them out instead. The
flags take `true` or `false`, nothing else: a typo never silently means `false`.
<!-- prometeo:begin web,audit -->

An API that keeps a browser's session in a cookie also reads:

| Variable               | Required | Default  | Purpose                                                                                                                                                                                                                                                                     |
| ---------------------- | -------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AUTH_COOKIE_SAMESITE` | no       | `strict` | `SameSite` of the session cookies: `strict`; `lax` when the web app must open signed in from a link on another site; `none` only for a web app on another site (listed in `CORS_ORIGINS`), in production ([ADR 0014](adr/0014-one-api-for-browser-and-mobile-sessions.md)). |

`none` outside production stops the boot: browsers drop a `SameSite=None` cookie that is not
`Secure`, and the cookies are `Secure` in production only. With `CORS_ORIGINS` set, CORS allows
credentials, so a web app on another origin sends its refresh cookie.
<!-- prometeo:end web,audit -->
<!-- prometeo:begin api -->

### The product API

`apps/api/src/env/env.schema.ts` and `apps/api/.env.example`. Besides the API and the Prisma CLI,
`pnpm dev`'s banner reads `apps/api/.env` (to point out a server address that does not match the
root `.env`), and the integration specs take the servers from it: the database, Redis and Mailpit.
Its values:

| Variable                     | The product API's value                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                       | `3070` in `apps/api/.env.example`; the image listens on 3000                                                                                                                                                        |
| `DATABASE_URL`               | its own database: `postgresql://app:app@localhost:5470/app` locally; the integration specs use `app_test`, and replay every migration from nothing on `app_shadow` (`SHADOW_DATABASE_URL`, set by their setup only) |
| `APP_ORIGIN`                 | `http://localhost:4370` in `apps/api/.env.example`: the landing's dev server, the site's single entry in development                                                                                                |
| `MAIL_SMTP_URL`, `MAIL_FROM` | Mailpit (`smtp://localhost:1070`) and `"Project template <no-reply@example.test>"` in `apps/api/.env.example`                                                                                                       |
| `REDIS_URL`                  | `redis://:app@localhost:6470` in `apps/api/.env.example`, with `REDIS_REQUIRED=true`, `RATE_LIMIT_STORE=redis` and `CACHE_STORE=redis`: remove all four to run without Redis                                        |
| `REDIS_KEY_PREFIX`           | `app:` by default                                                                                                                                                                                                   |
| `OTEL_SERVICE_NAME`          | `api` by default                                                                                                                                                                                                    |

Its own variables:

| Variable          | Required | Default | Purpose                                                                                                                                                                                                                                                                                         |
| ----------------- | -------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_BASE_PATH`   | no       | `/app`  | Where the links live under `APP_ORIGIN`: links in emails are `APP_ORIGIN` + `APP_BASE_PATH` + the screen (`https://app.example.com/app/reset-password#token=...`). `/`, or a path of plain segments without a trailing slash.                                                                   |
| `SIGN_UP_ENABLED` | no       | `false` | Public sign-up ([security.md](security.md#sign-up)): `true` lets anyone create a member account by confirming their address with an emailed link. Requires `MAIL_SMTP_URL`. Off: accounts are created with `user:create` or by invitation. `apps/api/.env.example` turns it on for development. |

`SIGN_UP_ENABLED=true` without `MAIL_SMTP_URL` stops the boot: a sign-up is confirmed with an
emailed link.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

With the web app, `APP_BASE_PATH` is also where the web app is served: change it together with
Vite's base (`apps/web/vite.config.ts`), the router's basename and the public web image's routes.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

### Minimum app versions and push notifications

With the mobile app, the product API also reads:

| Variable                     | Required | Default            | Purpose                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | -------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MOBILE_MIN_VERSION_IOS`     | no       | unset: any version | The oldest iOS app version the API serves: `major.minor.patch` (`1.4.0`). A request with `X-App-Platform: ios` and an older or unreadable `X-App-Version` gets 426 before any other check; requests without the header and `/api/health/*` pass ([ADR 0010](adr/0010-minimum-supported-app-version.md), [releases.md](releases.md#minimum-supported-version)). |
| `MOBILE_MIN_VERSION_ANDROID` | no       | unset: any version | The same for Android (`X-App-Platform: android`).                                                                                                                                                                                                                                                                                                              |
| `PUSH_ENABLED`               | no       | `false`            | OPTIONAL ([architecture.md](architecture.md#push-notifications)). `true` queues push notifications (the security notice of a changed password) for every registered phone of the account, sent through Expo's push service by a worker in each instance. Off: nothing is queued and no worker runs; phones register whether it is on or off.                   |
| `EXPO_ACCESS_TOKEN`          | no       | unset              | Expo's enhanced push security: an access token of the Expo account (20 to 200 letters, digits, `_` or `-`), with push security turned on at expo.dev/settings/access-tokens; sent as `Authorization: Bearer`. Without it, anyone who learns a device's push token can send to it through Expo. A secret.                                                       |

For the app to open the links in emails, `APP_ORIGIN` must be its link domain and `APP_BASE_PATH`
the paths it claims (`apps/mobile/app.config.ts`, [architecture.md](architecture.md#email)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

### Audit Hub's API

`apps/audit-api` reads the same variables with values of its own (`PORT` 3071, the `audit`
database, `REDIS_KEY_PREFIX` `audit:`, `OTEL_SERVICE_NAME` `audit-api`), keeps public sign-up
closed (`SIGN_UP_ENABLED=true` stops its boot), and adds its keys, alert webhooks and IP
geolocation: [audit/operations.md](audit/operations.md#environment-variables).
<!-- prometeo:end audit -->

## Docker Compose variables

`docker compose` reads them from a root `.env` (copy `.env.example`); `pnpm dev`'s banner reads the
ports from it too, to point out a URL in an API's `.env` that does not match. Every port is
published on 127.0.0.1 only.

| Variable            | Default | Purpose                                                                                                                                 |
| ------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `DB_PORT`           | `5470`  | Host port of the development PostgreSQL, which holds every database of the project; the same port in each API's `DATABASE_URL`.         |
| `REDIS_PORT`        | `6470`  | Host port of the development Redis; the same port in `REDIS_URL`.                                                                       |
| `REDIS_PASSWORD`    | `app`   | Password of the compose Redis (development and the production-like stacks); the same in `REDIS_URL`. Local development only.            |
| `MAILPIT_SMTP_PORT` | `1070`  | Host port of Mailpit's SMTP server; the same port in `MAIL_SMTP_URL`.                                                                   |
| `MAILPIT_UI_PORT`   | `8070`  | Host port of Mailpit's web UI and API, where every message lands; the integration specs read it too.                                    |
| `APP_RELEASE`       | `local` | The build the production-like stacks' images report, baked in at build time: letters, digits, `.`, `_`, `+`, `-`, such as a commit SHA. |
| `OTLP_HTTP_PORT`    | `4378`  | Host port of the local OpenTelemetry backend's OTLP/HTTP receiver (`docker compose --profile observability up -d`).                     |
| `GRAFANA_PORT`      | `3072`  | Host port of its Grafana (anonymous admin: never deploy this service).                                                                  |
| `PROMETHEUS_PORT`   | `9170`  | Host port of its Prometheus.                                                                                                            |

They differ from the services' usual ports, so the services do not collide with ones installed on
the machine. To move one, set it in the root `.env` and the same port in the apps' `.env` files.
<!-- prometeo:begin api -->

### The product's production-like stack

`docker compose --profile stack up --build`: the migrations, then the API behind the public web
image at `http://localhost:8090` ([architecture.md](architecture.md#local-development)).

| Variable                                      | Default                                                    | Purpose                                                                                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_ACCESS_SECRET`                           | none                                                       | The stack's signing secret (64+ characters, `openssl rand -hex 32`): its API refuses to boot without it. `pnpm dev` reads its own from `apps/api/.env`. |
| `STACK_PORT`                                  | `8090`                                                     | Host port of the stack's public web image: its apps at `/` and `/app/`, the API at `/api`.                                                              |
| `STACK_REDIS_URL`                             | the compose Redis (`redis://:<REDIS_PASSWORD>@redis:6379`) | Another Redis for the stack's API.                                                                                                                      |
| `STACK_RATE_LIMIT_STORE`, `STACK_CACHE_STORE` | `redis`                                                    | `memory`: the stack's API keeps rate limit counters and cache in process.                                                                               |
| `STACK_OTEL_EXPORTER_OTLP_ENDPOINT`           | unset                                                      | `http://otel-lgtm:4318` sends the stack's telemetry to the local backend (with `--profile observability`).                                              |
| `STACK_SENTRY_DSN`                            | unset                                                      | The stack API's Sentry DSN.                                                                                                                             |

The stack's API has fixed values besides: `NODE_ENV=production`, the compose database,
`TRUST_PROXY=1` (one proxy hop: the web container, which replaces `X-Forwarded-For`),
`APP_ENVIRONMENT=stack`, `REDIS_KEY_PREFIX=app:`, `REDIS_REQUIRED=true` and
`OTEL_SERVICE_NAME=api`; without `MAIL_SMTP_URL`, its email is off. It is not published: the web
server reaches it as `http://api:3000`, and gets `APP_ORIGIN=http://localhost:<STACK_PORT>`. The
migration job gets `DATABASE_URL` only.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

With the web app, `STACK_WEB_SENTRY_DSN` is the web app's Sentry DSN in the stack's web image (its
`WEB_SENTRY_DSN`), which runs with `APP_ENVIRONMENT=stack`.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

With the mobile app:

| Variable                                                                                                        | Default                          | Purpose                                                                                                               |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `STACK_APPLE_TEAM_ID`, `STACK_IOS_BUNDLE_ID`, `STACK_ANDROID_PACKAGE`, `STACK_ANDROID_SHA256_CERT_FINGERPRINTS` | unset: the link files answer 404 | The app's identity for the stack's link files ([Web variables](#web-variables)).                                      |
| `STACK_MOBILE_MIN_VERSION_IOS`, `STACK_MOBILE_MIN_VERSION_ANDROID`                                              | unset: any version               | The stack API's minimum app versions; `99.0.0` makes every request from the app answer 426, to try its update screen. |
| `STACK_PUSH_ENABLED`, `STACK_EXPO_ACCESS_TOKEN`                                                                 | `false`, unset                   | The stack API's push notifications, for a phone with a build that points at the stack.                                |

Unset, they leave the stack as an unconfigured deployment: no link files, any app version, no push
notifications.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

### Audit Hub's production-like stack

`docker compose --profile audit-stack up --build`: its migrations, then its API behind the panel's
image at `http://localhost:8091`.

| Variable                                                  | Default           | Purpose                                                                                                                                                                          |
| --------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AUDIT_JWT_ACCESS_SECRET`                                 | none              | The stack API's `JWT_ACCESS_SECRET`: its own, `openssl rand -hex 32`. The API refuses to boot without it.                                                                        |
| `AUDIT_SECRETS_KEY`, `AUDIT_INTEGRITY_KEY`                | none              | The stack API's keys, each its own (`openssl rand -hex 32`): it runs in production mode, which requires them ([audit/operations.md](audit/operations.md#environment-variables)). |
| `AUDIT_STACK_PORT`                                        | `8091`            | Host port of the panel's image: the panel at `/`, Audit Hub's API at `/api`.                                                                                                     |
| `AUDIT_STACK_REDIS_URL`                                   | the compose Redis | Another Redis for the stack's API.                                                                                                                                               |
| `AUDIT_STACK_RATE_LIMIT_STORE`, `AUDIT_STACK_CACHE_STORE` | `redis`           | `memory`: the stack's API keeps rate limit counters and cache in process.                                                                                                        |
| `AUDIT_STACK_OTEL_EXPORTER_OTLP_ENDPOINT`                 | unset             | `http://otel-lgtm:4318` sends the stack's telemetry to the local backend (with `--profile observability`).                                                                       |
| `AUDIT_STACK_SENTRY_DSN`, `AUDIT_STACK_WEB_SENTRY_DSN`    | unset             | The stack API's and the panel's Sentry DSNs.                                                                                                                                     |

The stack's API has fixed values besides: `NODE_ENV=production`, the compose database `audit`,
`TRUST_PROXY=1` (one proxy hop: the panel's container), `APP_ENVIRONMENT=stack`,
`REDIS_KEY_PREFIX=audit:` and `OTEL_SERVICE_NAME=audit-api`. The panel reaches it as
`http://audit-api:3000` and runs with `APP_ENVIRONMENT=stack`.
<!-- prometeo:end audit -->

<!-- prometeo:begin landing,web,audit -->

## Web variables

The web images serve their apps behind nginx and take their settings from the container's
environment when it starts, so one image runs in every environment. A script checks them before
nginx starts (`nginx/18-validate-runtime-config.sh` in each image's folder): a missing or malformed
value stops the container and names the variable, never its value
(`scripts/validate-runtime-config.test.mjs`). They end up in public files: never a secret.

<!-- prometeo:end landing,web,audit -->
<!-- prometeo:begin landing,web -->

### The public web image

`deploy/web-image/Dockerfile`, published as `web`: the project's public apps on one origin, and
`/api` forwarded to the API
([architecture.md](architecture.md#the-public-web-image-deployweb-image)).

| Variable       | Default           | Purpose                                                                                                                                                                                                                                                                                                                                                                         |
| -------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ORIGIN`   | none: required    | The site's public origin (`https://app.example.com`: no path, no trailing slash), written into the landing's absolute links (canonical and alternate links, the share picture, the sitemap, `robots.txt`) as they are served. The same origin as the API's `APP_ORIGIN`, the domain of the links its emails carry.                                                              |
| `API_UPSTREAM` | `http://api:3000` | Where `/api` goes: an origin, `http(s)://host[:port]`, with no path and no trailing slash (nginx would send every call to that path instead of its own); anything else stops the container. Its host is looked up through DNS every 10 seconds (a redeployed API gets a new address), so it must be a DNS name: one only in `/etc/hosts` (`docker run --add-host`) is not seen. |
| `APP_RELEASE`  | from the build    | The build the image holds (CI passes the commit SHA), for `docker inspect`, the deployment's records and `/release.json` (`pnpm smoke --release`). Letters, digits, `.`, `_`, `+` and `-`; never set it by hand in a deployment.                                                                                                                                                |

`WEB_IMAGE_APPS`, a build argument, narrows the apps the image holds, for tests only; deployments
leave it empty. On a server, `web.env` holds the image's settings
([deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)).
<!-- prometeo:end landing,web -->
<!-- prometeo:begin web -->

With the web app, the image also serves its runtime settings as `/app/app-config.json`
(`apps/web/src/monitoring/runtimeConfig.ts` reads them once per page load), and adds the error
tracker's origin to the web app's `connect-src` when `WEB_SENTRY_DSN` is set:

| Variable                 | Default                                        | Purpose                                                                                                                                                                                                                          |
| ------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ENVIRONMENT`        | `production`; `development` on the dev servers | The deployment's name on the web app's error reports: lowercase letters, digits and `-`, starting with a letter, 32 at most.                                                                                                     |
| `WEB_SENTRY_DSN`         | empty: error tracking off                      | OPTIONAL. The DSN of a Sentry browser project (`https://<public key>@<host>/<project id>`; the image takes https only). Empty: the web app never loads its error tracking ([observability.md](observability.md#error-tracking)). |
| `WEB_SENTRY_SAMPLE_RATE` | `1`                                            | Share of the web app's errors reported, 0 to 1.                                                                                                                                                                                  |
| `WEB_VITALS_SAMPLE_RATE` | `1`                                            | Share of page loads that report their Web Vitals to the API, 0 to 1; `0` turns them off and nothing is loaded ([observability.md](observability.md#web-vitals)).                                                                 |

The web app has no build variables: nothing named `VITE_*`, which would be compiled into the public
bundle. Its dev and preview servers (`pnpm dev`, `vite preview`) serve the same file from their own
environment, and `API_PROXY_TARGET` (default `http://127.0.0.1:3070`) moves their `/api` proxy;
`apps/web/.env.example` lists them, and nothing reads an `apps/web/.env`. The design:
[web-architecture.md](web-architecture.md#monitoring).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

With the mobile app, the image also writes the files that let the phones open `/app/*` links in
it, from the app's identity:

| Variable                                              | Default | Purpose                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`                      | unset   | Together: the Team ID of the Apple Developer account (10 characters) and the app's bundle identifier (`com.example.templateapp`; the production variant's, `apps/mobile/app.config.ts`). They write `/.well-known/apple-app-site-association`, claiming `/app/*`; unset, it answers 404 and iPhones open the links in the browser.  |
| `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS` | unset   | Together: the app's application id and the SHA-256 fingerprints of the certificates that sign it (`AB:CD:…`, capitals, comma-separated: Play App Signing's key, and the upload key for builds installed outside Play). They write `/.well-known/assetlinks.json`; unset, it answers 404 and Android opens the links in the browser. |

Half a pair stops the container. The link files are written at start
(`deploy/web-image/nginx/19-app-links.sh`, into `/tmp`, so a read-only root filesystem works),
served as JSON without a redirect and cached for 5 minutes; `pnpm smoke --require-app-links` checks
them on a deployment. The domain the app claims (`APP.linkDomain` in `apps/mobile/app.config.ts`)
must be this origin's host ([mobile-architecture.md](mobile-architecture.md#deep-links)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

### The landing's build

`apps/landing/astro.config.mjs` reads two variables from the environment of the command, listed in
`apps/landing/.env.example`; nothing reads an `apps/landing/.env`:

| Variable           | Default                 | Purpose                                                                                                                                                                                                                                                                         |
| ------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_URL`       | `http://localhost:4370` | The site's public origin, for its canonical and alternate links, the sitemap and `robots.txt`: an origin only, no path, no trailing slash; anything else fails the build. The public web image builds with a placeholder and writes its `APP_ORIGIN` into every page it serves. |
| `API_PROXY_TARGET` | `http://127.0.0.1:3010` | Development only: where the landing's dev server forwards `/api`, as the site's single entry (`http://localhost:4370`).                                                                                                                                                         |

Everything the landing builds is public: never a secret in one of them.
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

### Audit Hub's panel

`apps/audit-panel/Dockerfile`, published as `audit-panel`: the panel, with `/api` forwarded to Audit
Hub's API. It serves its runtime settings as `/app-config.json`, and
`apps/audit-panel/nginx/18-validate-runtime-config.sh` checks them. All optional:

| Variable                 | Default                                        | Purpose                                                                                                                                   |
| ------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `API_UPSTREAM`           | `http://api:3000`                              | Where `/api` goes: an origin, `http(s)://host[:port]`, no path, no trailing slash; its host a DNS name, looked up again every 10 seconds. |
| `APP_ENVIRONMENT`        | `production`; `development` on the dev servers | The deployment's name on the panel's error reports: lowercase letters, digits and `-`, starting with a letter, 32 at most.                |
| `APP_RELEASE`            | from the build                                 | The build the image holds (CI passes the commit SHA).                                                                                     |
| `WEB_SENTRY_DSN`         | empty: error tracking off                      | OPTIONAL. The DSN of the panel's Sentry browser project, https only.                                                                      |
| `WEB_SENTRY_SAMPLE_RATE` | `1`                                            | Share of the panel's errors reported, 0 to 1.                                                                                             |
| `WEB_VITALS_SAMPLE_RATE` | `1`                                            | Share of page loads that report their Web Vitals to Audit Hub's API, 0 to 1; `0` turns them off.                                          |

Its dev and preview servers read the same names from their environment, and `API_PROXY_TARGET`
(default `http://127.0.0.1:3071`) moves their `/api` proxy; `apps/audit-panel/.env.example` lists
them. On a server, `panel.env` holds them
([audit/operations.md](audit/operations.md#environment-variables)).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

## Mobile app variables

The mobile app's configuration holds no secret and nothing of the API's. Its variables are public:
`EXPO_PUBLIC_*` values are inlined into the JavaScript bundle at build time and readable by anyone
who has the app. `apps/mobile/src/config/env.schema.ts` validates them when the app config is
evaluated (a bad value fails the build) and again at startup. Locally they come from
`apps/mobile/.env` (copied from `apps/mobile/.env.example`; `pnpm start` loads it); builds get them
from `apps/mobile/eas.json` and the EAS environment variables.

The one that ties the app to the API is `EXPO_PUBLIC_API_URL`: the API's origin, without `/api` and
without a trailing slash. HTTPS, except plain HTTP for `localhost`, `127.0.0.1`, `10.0.2.2` and
`[::1]` outside production builds. `apps/mobile/.env.example` points it at `pnpm dev`'s API
(`http://localhost:3070`, with `adb reverse tcp:3070 tcp:3070` on Android); the e2e build points it
at the e2e proxy, `http://localhost:4010`, in front of the same API
([architecture.md](architecture.md#how-the-app-reaches-the-api)).

The others are `EXPO_PUBLIC_APP_ENV` (`development`, `staging` or `production`, set per build
profile), `EXPO_PUBLIC_SENTRY_DSN` and `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` (the app's own
Sentry project; default 0), `EXPO_PUBLIC_STORE_URL_IOS` and `EXPO_PUBLIC_STORE_URL_ANDROID` (the
store pages the update screen opens) and `EXPO_PUBLIC_FLAGS` (feature flag overrides, refused in
production). The full table, the build-time variables (`APP_VARIANT`, `SENTRY_ORG`,
`SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, `GOOGLE_SERVICES_JSON`) and where each value lives:
[releases.md](releases.md#environment-variables).
<!-- prometeo:end mobile -->

## Tests and CI

The suites take their servers from these variables; CI sets them, since it has no `.env` file:

| Variable                                 | Read by                         | Purpose                                                                                                                                             |
| ---------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                           | the APIs' integration setup     | The server the specs run on: they use `<db>_test` on it, never the database itself. Locally, from the API's `.env`.                                 |
| `REDIS_TEST_URL`                         | the specs of the Redis adapters | A throwaway Redis (CI's); locally, `REDIS_URL` from the API's `.env`. Every run writes under a key prefix of its own.                               |
| `MAIL_TEST_SMTP_URL`, `MAILPIT_TEST_URL` | the specs that send email       | A throwaway Mailpit, its SMTP server and its API (CI's); locally, `MAIL_SMTP_URL` from the API's `.env` and `MAILPIT_UI_PORT` from the root `.env`. |
| `CI`                                     | the specs                       | `true` (GitHub Actions sets it): a spec whose service is missing fails instead of skipping.                                                         |
| `E2E_SUITES`                             | `pnpm test:e2e`                 | The browser suites to run, comma-separated, and the only servers started; unset: every suite of the project.                                        |

Their values in CI: `.github/workflows/quality-gates.yml`; the suites: [testing.md](testing.md).
<!-- prometeo:begin mobile -->

The mobile app's checks build with a placeholder API (`EXPO_PUBLIC_API_URL=https://api.example.com`).
The browser suite `app-links` runs the public web image on port 8092 (`E2E_WEB_IMAGE_PORT` moves
it).
<!-- prometeo:end mobile -->

## Per environment

Every API:

| Setting                       | development                             | test / CI                                                      | production-like stack | staging                                                | production                           |
| ----------------------------- | --------------------------------------- | -------------------------------------------------------------- | --------------------- | ------------------------------------------------------ | ------------------------------------ |
| `NODE_ENV`                    | `development`                           | `test`                                                         | `production`          | `production`                                           | `production`                         |
| `APP_ENVIRONMENT`             | default                                 | default                                                        | `stack`               | `staging`                                              | `production`                         |
| `APP_RELEASE`                 | `unversioned`                           | `unversioned`                                                  | `local` (root `.env`) | from the image                                         | from the image                       |
| Logs                          | text                                    | text, `warn` (integration)                                     | JSON                  | JSON                                                   | JSON                                 |
| `SENTRY_DSN`                  | unset (or a dev project)                | unset                                                          | from the root `.env`  | the project's DSN                                      | the same DSN                         |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | unset, or the local backend             | unset                                                          | from the root `.env`  | collector or provider                                  | collector or provider, sampled       |
| `REDIS_URL`                   | the compose Redis, when `.env` names it | the throwaway Redis of the integration jobs (`REDIS_TEST_URL`) | the compose Redis     | the server's Redis, or a private one over `rediss://`  | the same                             |
| `MAIL_SMTP_URL`               | Mailpit, `smtp://localhost:1070`        | unset; the outbox specs use the job's Mailpit                  | unset: email off      | the provider (a test sender or sandbox)                | the provider, `smtps://` or STARTTLS |
| `RATE_LIMIT_STORE`            | as `.env` sets it                       | `memory` (the Redis specs override it)                         | `redis`               | `redis`                                                | `redis`                              |
| Secrets                       | the API's `.env`, the root `.env`       | fixed fake values in the test configurations                   | the root `.env`       | the server's env files, or the platform's secret store | the same                             |

Staging and production run the same images with values of their own
([Local, staging and production](#local-staging-and-production)).
<!-- prometeo:begin mobile -->

With the mobile app:

| Setting                         | development                                             | test / CI                                                                                     | production-like stack        | staging                                     | production                            |
| ------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------- | ------------------------------------- |
| `MOBILE_MIN_VERSION_*`          | unset                                                   | Android `2.0.0` in the integration configuration (its spec only)                              | `STACK_MOBILE_MIN_VERSION_*` | the oldest version served                   | the oldest version served             |
| `PUSH_ENABLED`                  | unset: off (a phone with a development build to try it) | unset; the push specs turn it on against a fake push service                                  | `STACK_PUSH_ENABLED`         | `true`, with `EXPO_ACCESS_TOKEN`            | `true`, with `EXPO_ACCESS_TOKEN`      |
| The app's `EXPO_PUBLIC_API_URL` | `http://localhost:3070`                                 | `https://api.example.com` (build job); the e2e proxy in front of the API (Android end-to-end) | `http://localhost:8090`      | the staging API (EAS `preview` environment) | the production API (EAS `production`) |
| The web image's app identity    | —                                                       | made up (`e2e/support/web-image.ts`)                                                          | `STACK_APPLE_TEAM_ID`…       | the preview variant's                       | the production variant's              |

The `STACK_*` values come from the root `.env` ([Docker Compose variables](#docker-compose-variables)).
<!-- prometeo:end mobile -->

## Local, staging and production

**Local.** `pnpm services:up` (or `pnpm dev`) starts PostgreSQL, Redis and Mailpit from
`docker-compose.yml` on Prometeo's ports ([monorepo.md](monorepo.md#rules-every-change-follows)):
PostgreSQL on 5470, Redis on 6470 with the password `app`, Mailpit's SMTP on 1070 and its web UI
on 8070. To move one, set its variable in the root `.env`
([Docker Compose variables](#docker-compose-variables)) and the same port in the APIs' `.env`
files.
<!-- prometeo:begin api -->

The product API: `cp apps/api/.env.example apps/api/.env`, then fill `JWT_ACCESS_SECRET`
(`openssl rand -hex 32`). It listens on 3070.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's API: `cp apps/audit-api/.env.example apps/audit-api/.env`, then fill
`JWT_ACCESS_SECRET`. It listens on 3071, and its panel's dev server on 5171.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The mobile app: `cp apps/mobile/.env.example apps/mobile/.env`.
<!-- prometeo:end mobile -->

**Production-like stacks.** `cp .env.example .env`, fill the secrets of the stack you start, then
start it ([Docker Compose variables](#docker-compose-variables)).

**Staging and production** are separate infrastructure: separate databases, separate secrets,
never shared. Staging mirrors production's settings (`NODE_ENV=production`,
`APP_ENVIRONMENT=staging`) with its own data, never a copy of production personal data.
<!-- prometeo:begin api -->

The product runs on a server of its own, set up from `deploy/vps` and deployed by the workflow
`deploy.yml` to the GitHub environments `staging` and `production`: its variables live in env files
on the server ([deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub runs on a server of its own, set up from `deploy/audit-vps` and deployed by the workflow
`deploy-audit.yml` to the GitHub environments `audit-staging` and `audit-production`
([deploy-vps.md](deploy-vps.md#audit-hubs-server)).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The app's preview builds point at the staging API and its production builds at the production one
(`EXPO_PUBLIC_API_URL` per EAS environment).
<!-- prometeo:end mobile -->

## Secrets

- Deployed values live where the deployment reads them and nowhere else: the env files on the
  server (`chmod 600`, filled in on the server only,
  [deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)), or the secret store of a platform
  that runs the image instead. The workflows' own secrets, such as the SSH key that deploys, live in
  GitHub environments ([ci-cd.md](ci-cd.md#secrets-and-variables)).
- Least privilege: an API gets only what it reads. Its `DATABASE_URL` names the runtime role, which
  changes no schema; the migration job gets only a `DATABASE_URL` with the migrator role (as the
  production-like stacks' migration jobs get only theirs), and the nightly backup a read-only role.
- Nothing a browser or a phone receives is secret. A key a client needs is a public one, restricted
  on the provider's side.
- Rotation: generate, deploy, verify, then revoke the old value. `JWT_ACCESS_SECRET` has its own
  procedure, with or without a grace period ([security.md](security.md#secret-rotation)); it never
  signs anyone out, since sessions do not depend on it: an access token the new secret refuses is
  renewed with the refresh token.

A secret that reached git, a log or a ticket is compromised: rotate it.
<!-- prometeo:begin mobile -->

The mobile app's build secrets (`SENTRY_AUTH_TOKEN`, `GOOGLE_SERVICES_JSON`) are EAS environment
variables of visibility secret, and its release workflows' `EXPO_TOKEN` lives in their GitHub
environments ([releases.md](releases.md#environment-variables)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's `AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` have their own rotation
([audit/security.md](audit/security.md#secret-rotation)). Both live in the secret store: losing the
first makes every secret it encrypts unusable, and the second is never kept in the database or its
backups.
<!-- prometeo:end audit -->
