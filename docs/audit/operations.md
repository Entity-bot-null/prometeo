# Audit Hub operations

How to run Audit Hub (`apps/audit-api`, `apps/audit-panel`) on a development machine, its
configuration, and what an operator does with it. Prometeo's generic guides apply to it too:
[environment.md](../environment.md) (the variables both APIs share),
[database.md](../database.md), [observability.md](../observability.md),
[incident-response.md](../incident-response.md). Its runbooks:
[incident-response.md](incident-response.md). Its security: [security.md](security.md). Connecting an application to it:
[connection-guide.md](connection-guide.md).

## Contents

- [Run it locally](#run-it-locally)
- [Commands](#commands)
- [Environment variables](#environment-variables)
- [Email](#email)
- [Alert notifications](#alert-notifications)
- [IP geolocation](#ip-geolocation)
- [Web Vitals](#web-vitals)
- [Create the first administrator](#create-the-first-administrator)
- [Two-step verification, access and exports](#two-step-verification-access-and-exports)
- [The admin pages](#the-admin-pages)
- [Privacy requests, accounts and the end of an application](#privacy-requests-accounts-and-the-end-of-an-application)
- [Deployment](#deployment)

## Run it locally

Audit Hub shares the development services of [docs/monorepo.md](../monorepo.md) with the product
API, with databases of its own on the same PostgreSQL server. Each port can be moved from the root
`.env`:

| What                                | Where                                                                                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Audit Hub API                       | http://127.0.0.1:3071/api; Swagger at `/api/docs`; liveness and readiness at `/api/health/live`, `/ready`                        |
| Admin panel (Vite dev server)       | http://localhost:5171                                                                                                            |
| Admin panel image (production-like) | http://localhost:8091                                                                                                            |
| PostgreSQL                          | 5470, user and password `app`/`app` locally: databases `audit`, `audit_test` (integration specs) and `audit_e2e` (browser suite) |
| Redis                               | 6470                                                                                                                             |
| Mailpit                             | SMTP 1070, web UI http://localhost:8070                                                                                          |
| OTLP/HTTP, Grafana, Prometheus      | 4378, http://localhost:3072, 9170 (`docker compose --profile observability up -d`)                                               |

The first time, from the repository root:

```
pnpm install
cp apps/audit-api/.env.example apps/audit-api/.env
openssl rand -hex 32                     # paste it as JWT_ACCESS_SECRET= in apps/audit-api/.env
pnpm services:up                         # PostgreSQL, Redis and Mailpit, on 127.0.0.1 only
pnpm --filter audit-api db:migrate       # creates the database `audit` if missing, then migrates
pnpm --filter audit-api db:seed          # development accounts (public passwords; local only)
```

`JWT_ACCESS_SECRET` is the only value the API needs to start locally; the file documents every
other variable, and already points email at the local Mailpit ([Email](#email)). Outside
production `AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` are derived from it, with a warning. The
panel needs no `.env`: it calls the API on its own origin, and its dev server forwards `/api` to
3071 (`API_PROXY_TARGET` moves it).

Then, in two terminals:

```
pnpm --filter audit-api dev              # the API on :3071, with live reload
pnpm --filter audit-panel dev            # the panel on :5171
```

Open the panel and sign in with a seeded account and the code `pnpm dev:totp` prints (or your
authenticator app's, with the key below):

| Account                                                           | Notes                                                                         |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `admin@example.com` / `admin-password`                            | development database (`db:seed`) and the browser suite's                      |
| `auditor@example.com` / `auditor-password`                        | the same; signs in once it sees an application (`pnpm dev:demo` assigns them) |
| `viewer@example.com` / `viewer-password`                          | the same; signs in once it sees an application (`pnpm dev:demo` assigns them) |
| `member@example.com` / `member-password`                          | the same; never signs in: it shows the refusal                                |
| Second factor of the four: key `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP` | add it to an authenticator app ("enter a key", time-based)                    |

They are public: never create them anywhere else. The seed is idempotent: run it again whenever
you want them back.

The admin pages are empty until applications send their audit logs. `pnpm dev:demo` fills them,
through Audit Hub's real interfaces: it registers three applications (as the seeded administrator),
sends three weeks of their activity (the alerts it would have raised over those weeks already
reviewed), and stages a few attacks now, so the alerts appear (some at once, the rest within five
minutes). It also assigns those applications to the seeded auditor and viewer, so they can sign
in. Run it once, with the API running; a second run changes nothing else (it gives the seeded
auditor and viewer the demo's applications again if they lost them).

Tests: `pnpm --filter audit-api test` and `pnpm --filter audit-panel test` (unit),
`pnpm --filter audit-api test:integration` (on `audit_test`, services up), and the browser suite,
`E2E_SUITES=audit pnpm test:e2e` (the `audit` project of `e2e/playwright.config.ts`: the built API
on 3300 and the built panel on Vite's preview server on 4273, the API on `audit_e2e`, reseeded every
run; build them first, and install the browser once with `pnpm exec playwright install chromium`). After a change
to the API's contract: `pnpm contract` (also regenerates `openapi/audit-api.json` and the panel's
types). After a change to a connector: `pnpm connector:check`.

## Commands

Audit Hub's API scripts, `pnpm --filter audit-api <script>`, besides `dev`, `build`, `start`,
`typecheck`, `test`, `test:coverage` and `test:integration`:

| Script           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openapi:export` | builds and writes `openapi/audit-api.json` (part of `pnpm contract`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `db:migrate`     | `prisma migrate dev` + `prisma generate` (`scripts/migrate.mjs`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `db:deploy`      | `prisma migrate deploy`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `db:seed`        | builds and runs the seed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `user:create`    | creates one account in the database of `DATABASE_URL`, any environment, the password from stdin: `printf '%s' "$PASSWORD" \| pnpm --filter audit-api user:create --email <email> --name <name> --role admin` (`--role` is required: `admin`, or `auditor` or `viewer`, who sign in once an administrator assigns them an application; [on a server](#create-the-first-administrator))                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `user:reset-mfa` | removes the second factor of one account and ends its sessions, when it lost both its phone and its recovery codes: `pnpm --filter audit-api user:reset-mfa --email <email> --reason "<why>"`; the next sign-in sets a new one up. Recorded in Audit Hub's own log ([security.md](security.md#second-factor-and-recent-authentication))                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `dev:totp`       | the current code of the seed's second factor (`pnpm dev:totp` at the root), or of the base32 key given as its argument                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `mail`           | the email outbox's operator commands ([Email](#email)): `mail test --to <address>` (queue a test message, wait for its delivery), `mail status [--to <address>]`, `mail retry --id <id> \| --failed [--kind <kind>]`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `audit`          | Audit Hub's integrity commands, on the database of `DATABASE_URL` (no `--` before the options): `audit status` (streams, seals, last verifications), `audit verify [--app <slug>] [--since <date>]` (exit code 1 on a failure, named by id), `audit seal`, `audit checkpoint` (prints the digest to keep outside Audit Hub), `audit retention` (the retention sweep now), `audit geoip [--ip <address>]` (the geolocation files loaded, and a lookup), `audit export --app <slug> --from <date> --to <date> [--out <file>]`, `audit verify-export --file <file>` (offline), `audit secrets:reencrypt` (after rotating `AUDIT_SECRETS_KEY`), `audit app:delete --app <slug> --confirm <slug>` (the end of a suspended application's service, [below](#privacy-requests-accounts-and-the-end-of-an-application)) |
| `e2e:server`     | prepares `<db>_e2e` and runs the built API for Playwright (started by `E2E_SUITES=audit pnpm test:e2e`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

At the root: `pnpm dev:totp`, `pnpm dev:demo` (above), `pnpm contract`, `E2E_SUITES=audit pnpm test:e2e`,
`pnpm connector <add|status|diff|update|migration> --target <project> [--kind api|spa|expo]`
([connection-guide.md](connection-guide.md)) and `pnpm connector:check` (each connector against a
temporary copy of the product apps,
[ADR 0017](adr/0017-check-the-connectors-against-the-product-apps.md)).

## Environment variables

The API validates its configuration at boot (`apps/audit-api/src/env/env.schema.ts`) and
`apps/audit-api/.env.example` documents every variable. The ones both APIs share (database,
tokens, CORS and origins, proxies, rate limits, logs, error tracking, OpenTelemetry, Redis,
email) are in [environment.md](../environment.md#api-variables), with these values of Audit
Hub's own:

| Variable            | Audit Hub's value                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`              | `3071` in `apps/audit-api/.env.example` (the product API has 3070); the image listens on 3000                                                                    |
| `DATABASE_URL`      | its own database: `postgresql://app:app@localhost:5470/audit` locally. The integration specs use `audit_test` and the browser suite `audit_e2e`, derived from it |
| `JWT_ACCESS_SECRET` | its own, one per environment; outside production, `AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` are derived from it when unset                                   |
| `APP_ORIGIN`        | the panel's origin, where links in emails point: `http://localhost:5171` locally                                                                                 |
| `SIGN_UP_ENABLED`   | `false`: `true` stops the boot, since its accounts come from invitations or `user:create` and a member could not sign in ([security.md](security.md#sign-up))    |
| `REDIS_KEY_PREFIX`  | `audit:` by default, apart from the product API's keys on a shared Redis                                                                                         |
| `OTEL_SERVICE_NAME` | `audit-api` by default                                                                                                                                           |
| `MAIL_FROM`         | `Audit Hub <no-reply@<your domain>>`                                                                                                                             |

Its own variables:

| Variable                                | Required   | Default                                             | Purpose                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------- | ---------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AUDIT_SECRETS_KEY`                     | production | derived from `JWT_ACCESS_SECRET` outside production | Encrypts (AES-256-GCM) the secrets Audit Hub keeps: applications' signing keys, webhook secrets, pseudonymization keys, second factors. 64+ characters (`openssl rand -hex 32`), one per environment, kept in the secret store: losing it makes them unusable ([ADR 0006](adr/0006-sign-ingestion-requests-with-hmac-sha256.md)). |
| `AUDIT_SECRETS_KEY_PREVIOUS`            | no         |                                                     | During a rotation only: the previous key, which decrypts and never encrypts. Must differ from `AUDIT_SECRETS_KEY` ([security.md](security.md#secret-rotation)).                                                                                                                                                                   |
| `AUDIT_INTEGRITY_KEY`                   | production | derived from `JWT_ACCESS_SECRET` outside production | Signs the audit log's integrity seals and daily checkpoints (HMAC-SHA256). 64+ characters, one per environment, kept in the secret store and never in the database or its backups ([ADR 0008](adr/0008-seal-the-audit-log-in-time-windows.md)).                                                                                   |
| `AUDIT_INTEGRITY_KEY_PREVIOUS`          | no         |                                                     | During a rotation only: verifies seals signed with the previous key, never signs. Must differ from `AUDIT_INTEGRITY_KEY`.                                                                                                                                                                                                         |
| `AUDIT_SLACK_WEBHOOK_URL`               | no         | unset: off                                          | OPTIONAL. The incoming webhook URL of a Slack channel: new alerts from medium severity, with the application, the rule and a link ([ADR 0013](adr/0013-deliver-webhooks-and-response-actions-through-an-outbox.md)). https only; a secret.                                                                                        |
| `AUDIT_TEAMS_WEBHOOK_URL`               | no         | unset: off                                          | OPTIONAL. The same for a Microsoft Teams workflow ("when a Teams webhook request is received"), as an Adaptive Card. https only; a secret.                                                                                                                                                                                        |
| `AUDIT_WEBHOOKS_ALLOW_PRIVATE_NETWORKS` | no         | `false`                                             | `true`: webhooks may reach private, loopback and link-local addresses (applications in the same private network). `false`: a webhook URL that resolves to one is refused when it is sent (SSRF).                                                                                                                                  |
| `GEOIP_CITY_DB_PATH`                    | no         | unset: off                                          | OPTIONAL. A city `.mmdb` file (DB-IP Lite City recommended, CC BY 4.0, [ADR 0011](adr/0011-geolocate-ips-with-an-optional-local-database.md)), mounted read-only: country, subdivision, city and coordinates of public IPs. Set but unreadable: the boot fails.                                                                   |
| `GEOIP_ASN_DB_PATH`                     | no         | unset: off                                          | OPTIONAL. An ASN `.mmdb` file (DB-IP Lite ASN recommended): the network of public IPs.                                                                                                                                                                                                                                            |
| `GEOIP_HOSTING_ASNS_PATH`               | no         | unset: the hosting IP rule is off                   | OPTIONAL. The operator's list of hosting and VPN networks, one ASN per line (`AS` optional, `#` comments).                                                                                                                                                                                                                        |

The panel's image (`apps/audit-panel/Dockerfile`) reads its settings at runtime and serves them as
`/app-config.json`; `apps/audit-panel/nginx/18-validate-runtime-config.sh` checks them before nginx
starts (a bad value stops the container and names the variable). All optional: `API_UPSTREAM`
(where `/api` goes, `http://api:3000` by default), `APP_ENVIRONMENT`, `APP_RELEASE`,
`WEB_SENTRY_DSN` and `WEB_SENTRY_SAMPLE_RATE` (the panel's own Sentry project), and
`WEB_VITALS_SAMPLE_RATE` ([Web Vitals](#web-vitals)). The Vite dev and preview servers read the same
names from their environment, and `API_PROXY_TARGET` (development only) moves their `/api` proxy.
Anything named `VITE_*` is compiled into the public bundle: never a secret.

## Email

The API sends email through an outbox, as the product API does
([architecture.md](../architecture.md#email)): alert notifications, invitations, password recovery
and the account notices. Without `MAIL_SMTP_URL` email is off: nothing is queued, readiness says
`checks.mail: "disabled"`, and the rest of the API works.

**Locally**, the API sends to Mailpit (`MAIL_SMTP_URL=smtp://localhost:1070`, in
`apps/audit-api/.env.example`), nothing leaves the machine, and every message is at
http://localhost:8070. Check the whole path:

```
pnpm --filter audit-api mail test --to you@example.test   # queued, then sent by the running API
```

and the message appears in Mailpit. Messages live in Mailpit's memory: `pnpm db:down` clears them.

**In production**, any provider's SMTP server works (Amazon SES, Postmark, Resend, Brevo...). In
the API's environment:

```
MAIL_SMTP_URL=smtps://<user>:<password, percent-encoded>@<provider host>:465
MAIL_FROM="Audit Hub <no-reply@<your domain>>"
APP_ORIGIN=https://<your domain>
```

or `smtp://...:587`: production requires STARTTLS on it and refuses a server without TLS (Mailpit
among them), except one on the machine itself (`localhost`, `127.0.0.1`, `[::1]`).
`APP_ORIGIN` is where links in messages point: never a request's Host. Before the
first message, authenticate the sending domain at the provider (SPF, DKIM, DMARC): without them
messages land in spam or are refused. Then, from the API image:
`node dist/infrastructure/mail/mail.cli.js test --to <you>`.

**Operating it:** `mail status` shows what waits, what failed and why (never an address: messages
are named by id; `--to <address>` finds one address's messages); `mail retry --failed` sends failed
messages again once the cause is fixed, each with a new validity (an outage longer than it does not
drop them; links still start their own validity when they are sent). The runbook:
[incident-response.md](incident-response.md#16-email-not-delivered). To rotate the SMTP
credentials, create the new ones at the provider, update `MAIL_SMTP_URL`, redeploy, then revoke the
old ones; messages waiting meanwhile go out with their next attempt.

**Password recovery and change.** With email on, the sign-in page offers "Forgot your password?":
the person enters their address, receives a link valid for 30 minutes and once, and chooses a new
password (15 characters or more; the rules: [docs/security.md](../security.md#passwords)). Signed
in, the Account page (top menu) changes it with the current one. Either way every other session of
the account is signed out at once, and the owner gets a "your password was changed" message. Try
it locally: sign out, "Forgot your password?" with `member@example.com`, and open the link from
Mailpit (http://localhost:8070). Without email the link is not shown and the reset routes answer
503; changing it while signed in still works
([security.md](security.md#password-recovery-and-change)).

**No public sign-up.** The template's "Create an account" never opens in Audit Hub: its accounts
come from an administrator's invitation (below) or `user:create`, and `SIGN_UP_ENABLED=true` stops
the boot. The sign-in page offers no link, `/sign-up` says how accounts are made, and
`POST /api/auth/sign-ups` answers 403. Why: [security.md](security.md#sign-up).

**Change of email.** With email on, the Account page also offers "Change your email": a new
address and the current password. A link goes to the new address, and nothing changes until it is
opened; then every session is signed out (sign in with the new address), and the previous address
gets a notice with a link that undoes the change for 7 days, asking for a new password. Try it
locally with any two addresses and Mailpit. The design:
[docs/security.md](../security.md#change-of-email).

**Invitations.** With email on, administrators see "Invitations" in the top menu: an address, a
role (admin, auditor or viewer) and, for an auditor or a viewer, the applications they will see
(at least one: without one they could not sign in) send a link valid for 7 days; the person opens
it, chooses their name and password, sets up their second factor, and is signed in with that role
and those applications. Members are not invited: a member cannot sign in. Pending invitations can
be sent again or revoked; one that no longer gives access (its applications were all retired, or
it invites a member from before) cannot be accepted: revoke it and invite again. Try it locally:
sign in as `admin@example.com`, invite any address, and open the link from Mailpit. The design:
[security.md](security.md#invitations).

## Alert notifications

Detection rules run in every environment ([security.md](security.md#detection-rules)): alerts
appear in the admin pages and go to the application's webhook. Three integrations add to them,
all off until configured:

- **Email:** with email on ([above](#email)), each new alert of high or critical severity is sent
  to the administrators and to the auditors assigned to its application (ids and the rule only);
  one nobody acknowledges is sent again as its severity's escalation says (under Detection rules:
  by default critical after 15 minutes, high after an hour).
- **Slack or Teams:** `AUDIT_SLACK_WEBHOOK_URL` (an incoming webhook of a Slack channel) or
  `AUDIT_TEAMS_WEBHOOK_URL` (a Teams workflow started by "when a Teams webhook request is
  received", which posts the Adaptive Card it gets): new alerts from medium severity, with a link
  to the alert when `APP_ORIGIN` is set, and their escalations. Both are secrets; https only.
- **IP geolocation:** `GEOIP_CITY_DB_PATH` and `GEOIP_ASN_DB_PATH` name `.mmdb` files
  ([below](#ip-geolocation)), and `GEOIP_HOSTING_ASNS_PATH` an optional list of hosting and VPN
  ASNs. Without them the country, travel and hosting rules do not run.

A silence (from an alert's page, [The admin pages](#the-admin-pages)) holds email, chat and
escalation for a while; the alert is still raised, counted and shown. No new variable is needed
for any of this, nor for the panel's live alerts.

An application's webhooks are tested from its page in the admin pages, or with
`POST /api/connected-apps/:id/webhook-test`; every delivery, with its last HTTP status and the
reason it failed, is in `GET /api/connected-apps/:id/webhook-deliveries`. Locally, webhooks to
`localhost` need `AUDIT_WEBHOOKS_ALLOW_PRIVATE_NETWORKS=true` (an address that is not on the
public internet is refused otherwise).

## IP geolocation

Optional ([ADR 0011](adr/0011-geolocate-ips-with-an-optional-local-database.md)): the country,
city and network of public IPs, for the new country, impossible travel and hosting IP rules. Off
until the files and the variables are there. Once a month (DB-IP Lite is monthly, CC BY 4.0:
attribution "IP Geolocation by DB-IP" with a link to https://db-ip.com, which the admin pages
show), in the directory the API's container mounts read-only:

```
curl -fO https://download.db-ip.com/free/dbip-city-lite-$(date +%Y-%m).mmdb.gz
curl -fO https://download.db-ip.com/free/dbip-asn-lite-$(date +%Y-%m).mmdb.gz
gunzip -f dbip-*-lite-*.mmdb.gz
ln -sf dbip-city-lite-$(date +%Y-%m).mmdb dbip-city-lite.mmdb
ln -sf dbip-asn-lite-$(date +%Y-%m).mmdb dbip-asn-lite.mmdb
```

Check the download page (https://db-ip.com/db/lite.php) for the current file names first. Then,
the first time, in the API's environment: `GEOIP_CITY_DB_PATH=/geoip/dbip-city-lite.mmdb` and
`GEOIP_ASN_DB_PATH=/geoip/dbip-asn-lite.mmdb` (and `GEOIP_HOSTING_ASNS_PATH=/geoip/hosting-asns.txt`
with your list of hosting and VPN ASNs, if you keep one), the paths where the directory is
mounted, and restart the API. Locally, point the same variables of `apps/audit-api/.env` at the
files. The log says `IP geolocation on: database built N days ago`; check what is loaded, and what
it says of an address, with `pnpm --filter audit-api audit geoip --ip 8.8.8.8`. The gauge
`app_geoip_database_age_days` warns past 45 days
([runbook 27](incident-response.md#27-ip-geolocation-database-stale)). Delete the files of
earlier months.

## Web Vitals

How fast and stable the panel's pages are for real users, measured in their browsers: the five
metrics of Google's [web-vitals](https://github.com/GoogleChrome/web-vitals) library for each page
load. Sent by default (`WEB_VITALS_SAMPLE_RATE`, 1); recorded only when the API's metrics are on
([OpenTelemetry](../observability.md#opentelemetry)).

| Metric                         | Measures                                    | Good     | Poor above |
| ------------------------------ | ------------------------------------------- | -------- | ---------- |
| LCP, Largest Contentful Paint  | when the main content is painted            | ≤ 2.5 s  | 4 s        |
| INP, Interaction to Next Paint | how long the page takes to respond to input | ≤ 200 ms | 500 ms     |
| CLS, Cumulative Layout Shift   | how much the layout moves unexpectedly      | ≤ 0.1    | 0.25       |
| FCP, First Contentful Paint    | when the first content is painted           | ≤ 1.8 s  | 3 s        |
| TTFB, Time to First Byte       | when the first byte of the page arrives     | ≤ 0.8 s  | 1.8 s      |

LCP, INP and CLS are the Core Web Vitals: a page passes when all three are good for at least 75 %
of its page loads, so the dashboard and the alerts read the 75th percentile.

**From the browser to the metrics:**

1. After the first render, the panel loads `monitoring/webVitals.ts` (a chunk of its own; the
   deployment settings are another, shared with error tracking) and, for the page loads the sample
   rate picks, the library with `monitoring/webVitalsReporter.ts` (3.7 kB gzip). Neither is in the
   initial bundle (budgets in `apps/audit-panel/performance-budget.json`);
   `WEB_VITALS_SAMPLE_RATE=0` loads no library at all.
2. The values are queued and sent in one request when the page is hidden (`visibilitychange`, or
   `pagehide`), the moment the library reports CLS, INP and LCP: with `navigator.sendBeacon`,
   which survives the page closing, or `fetch` with `keepalive` where a beacon is refused. A queue
   of 10 is sent at once. Each metric of a page load is sent once: the library reports CLS and INP
   again when a tab hidden and shown again is hidden once more, and those later values are not
   sent, so a page load is one sample of each metric (CLS and INP as they were when the page was
   first hidden), never one per visit to the tab.
3. `POST /api/telemetry/web-vitals` validates the batch and records two histograms; with metrics
   off it validates and answers 204 all the same, at the cost of a few function calls. The route is
   public and protected like every other ([security.md](security.md#web-vitals)).

| Metric (Prometheus name)                                                           | Attributes                                                                      |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `app.web_vitals.duration` (`app_web_vitals_duration_seconds`): LCP, INP, FCP, TTFB | `web_vital.name`, `web_vital.rating`, `web_vital.navigation_type`, `page.route` |
| `app.web_vitals.cls` (`app_web_vitals_cls`)                                        | `web_vital.rating`, `web_vital.navigation_type`, `page.route`                   |

- `page.route` is the route pattern of the page as loaded (`/admin/users`, `/` for the index, `/*`
  for the not-found page), attributed to the page load like in the Chrome UX Report: never its URL
  or query string. The API accepts only the patterns of the panel's routes (`WEB_VITALS_ROUTES` in
  `apps/audit-api/src/telemetry/web-vitals.schemas.ts`), so no client can create series at will.
  **Adding a page:** add its pattern there and run `pnpm contract`; `webVitalsReporter.spec.ts`
  fails until the panel's routes and the list match.
- `web_vital.rating` (`good`, `needs-improvement`, `poor`) is computed by the API from the value
  with the thresholds above, never taken from the client. The histograms' buckets hold every
  threshold, so a p75 compared with one, and the share of good page loads, are exact.
- `web_vital.navigation_type`: `navigate`, `reload`, `back-forward`, `back-forward-cache` (restored
  from the browser's cache, near-instant: read it apart), `prerender`, `restore`.

```promql
# LCP at the 75th percentile per page, over the last hour
histogram_quantile(0.75, sum by (le, page_route) (rate(app_web_vitals_duration_seconds_bucket{web_vital_name="LCP"}[1h])))
# Share of page loads with a good INP
sum(rate(app_web_vitals_duration_seconds_count{web_vital_name="INP", web_vital_rating="good"}[1h]))
  / sum(rate(app_web_vitals_duration_seconds_count{web_vital_name="INP"}[1h]))
```

Audit Hub's "Web Vitals" dashboard shows them, and three alerts warn when a page's LCP, INP or CLS
p75 stays above "good" (dashboards and alerts as code:
[observability.md](../observability.md#dashboards-and-alerts-as-code)). With a lot of traffic,
lower `WEB_VITALS_SAMPLE_RATE`: a p75 is stable from a few hundred page loads per page and hour,
and the alerts need 100.

**The first report of a new series is not counted.** The API pushes cumulative histograms, and
Prometheus computes `rate()` and `increase()` from the difference between two samples of a
series. A series starts when an API process records the first value of a label set (metric, page,
rating, navigation type): its first export has no sample before it, so the page loads it holds,
those of the first export interval (60 s), are in no `rate()` or `increase()`. Every API process
does this once per label set, and every restart or deployment starts new series (`instance` is new).
With steady traffic the loss is small. With little traffic it is not: a label set seen once per
process, such as a `poor` rating on a quiet page, is never counted, so the page-load counts read
low, the alerts' 100 page loads take longer to reach, and on quiet pages the p75 and the share of
good page loads lean towards good. The alerts and the dashboard are meant for pages with steady
traffic; read a quiet page over a longer range. Prometheus (3.15, the version the checks pin) has
no setting that turns the start of an OTLP series into a zero sample:
`created-timestamp-zero-ingestion` covers the scraped formats only. Every API metric behaves the
same right after a process starts.

## Create the first administrator

Audit Hub has no public sign-up (`SIGN_UP_ENABLED=true` stops the boot), and the development seed
never runs in production. The first account is created with the `user:create` CLI, the password
read from standard input so it never appears in the shell history or the process list. On a
server, run it in Audit Hub's API image (`node dist/users/create-user.cli.js`, with the
deployment's environment); from a checkout, `pnpm --filter audit-api user:create` against the
database of `DATABASE_URL`:

```
read -rs PASSWORD          # type the password (15 characters or more), then Enter
printf '%s' "$PASSWORD" | node dist/users/create-user.cli.js \
  --email owner@your-company.com --name "Owner" --role admin
unset PASSWORD
```

It prints `Created the admin account owner@your-company.com (<id>).` and refuses an email that
already has an account. Sign in to the panel with it: the first sign-in sets up its second factor
(an authenticator app) and shows its recovery codes once; keep them.

When an administrator has lost both their phone and their recovery codes and nobody else can reset
it from the admin pages, the same image resets it; the reason goes to Audit Hub's own log, and
every session of the account ends:

```
node dist/users/reset-mfa.cli.js \
  --email owner@your-company.com --reason "Lost phone and recovery codes, ticket 123"
```

## Two-step verification, access and exports

Every account signs in with its password and a code from an authenticator app (Google
Authenticator, Microsoft Authenticator, 1Password, Bitwarden...). The first sign-in, and the end of
a sign-up or an invitation, set it up: scan the QR code (or type the key shown under "Can't scan
it?"), enter the code, and keep the 10 recovery codes shown once, each good for one sign-in
without the phone
([security.md](security.md#second-factor-and-recent-authentication)).

- **Lost phone:** sign in with a recovery code ("Use a recovery code instead"), then make new ones.
  Without codes either, an administrator resets the factor from the admin pages, or an operator
  on the server: `pnpm --filter audit-api user:reset-mfa --email <email> --reason "<why>"` (in a
  deployment, `node dist/users/reset-mfa.cli.js ...` in the API image, as
  [above](#create-the-first-administrator)).
- **Sensitive actions** (exports, application keys, response actions, legal holds, retention,
  roles and assignments, disabling and removing accounts, erasure, the end of an application's
  service, MFA resets) ask for the password and a fresh code again when the last step-up is older
  than 5 minutes.
- **Who may sign in:** administrators, and auditors and viewers who see at least one application
  still in service. Anyone else (a member, an auditor or a viewer without an application) is told
  "Your account does not have administrative access to this panel" once the password is right,
  before any code; a session already open ends at its next refresh (within 15 minutes) when the
  role becomes member or the last application is unassigned or retired
  ([security.md](security.md#who-may-sign-in)).
- **Who sees what:** administrators see every application; auditors and viewers the ones an
  administrator assigns them (`PUT /api/users/:id/apps`, or with their invitation); members none,
  and they cannot sign in. Roles change with `PATCH /api/users/:id/role`; the last administrator
  who may sign in cannot be demoted. An account is disabled, enabled or removed from its page
  ([below](#privacy-requests-accounts-and-the-end-of-an-application)).
- **Exports** (administrators and auditors): CSV or JSON Lines of the explorer's filters, at most
  100,000 rows, without personal data. Each keeps the SHA-256 of its body:
  `GET /api/exports/<Audit-Export-Id>` gives it, to check a copy later
  (`sha256sum file | xxd -r -p | base64`).
- Every read of audit data (searches, views, exports) is recorded in Audit Hub's own log, under the
  `audit-hub` application.

## The admin pages

What each role sees after signing in
([ADR 0014](adr/0014-build-the-admin-pages-lazily-with-own-svg-charts.md)):

| Page                                                                     | Who                    | What it does                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (`/`)                                                           | viewer, auditor, admin | at a glance: the log's integrity, open alerts, high-risk events in 24 h; quick response actions on an application's user (admin); then every visible application: events in 24 h with their trend, rejections, open alerts, heartbeat, gaps                                                                                                 |
| Events (`/events`)                                                       | viewer, auditor, admin | the explorer: each event at a glance (date and time, actor, action in words, application, outcome, risk) and its whole detail in a side panel, loaded when opened; filters in the URL (risk among them), newest first, a page at a time; export (auditor, admin)                                                                            |
| An event (`/events/:id`)                                                 | viewer, auditor, admin | every section (actor, network and location, request, client, audit and integrity with its content hash and seal, resource), the change and the details as highlighted JSON, the same request                                                                                                                                                |
| A user (`/apps/:app/actors/:id`)                                         | viewer, auditor, admin | what they did and what was done to them; erasure of their personal data or events (admin, step-up)                                                                                                                                                                                                                                          |
| A resource (`/apps/:app/resources/...`)                                  | viewer, auditor, admin | its history                                                                                                                                                                                                                                                                                                                                 |
| Security (`/security`)                                                   | viewer, auditor, admin | failed sign-ins by day, addresses, countries, a day × hour heatmap, open anomalies                                                                                                                                                                                                                                                          |
| Alerts (`/alerts`)                                                       | viewer, auditor, admin | the alert center: search (an id, a rule, words of the title, a user's id), filters (application, status, severity, rule, last seen from and to, silenced), sort and order, all in the URL, a page at a time; who each is about by name, whether it was escalated or is silenced; its whole detail in a side panel; current as alerts change |
| An alert (`/alerts/:id`)                                                 | viewer, auditor, admin | why it fired in words, what its events show (how they ended and why, accounts, countries, devices), who it is about and who works on it by name, the events behind it, its history; acknowledge, review (a reason to close it), reopen and silence it (auditor, admin), ask the application to act (admin); current as it changes           |
| SOC view (`/soc`)                                                        | viewer, auditor, admin | one screen to watch, full screen if asked: unresolved alerts by severity, the critical and high ones waiting, what changed just now, the sources' state, the log's integrity; by application or environment                                                                                                                                 |
| Detection rules (`/detection-rules`)                                     | viewer, auditor, admin | what each rule looks for, its severity, grouping and thresholds, and the escalation by severity; tune them (admin, step-up)                                                                                                                                                                                                                 |
| Response actions, Applications, Retention, Integrity, Users, Invitations | admin                  | approvals, keys and webhooks, the end of a service, retention and legal holds, seals, accounts                                                                                                                                                                                                                                              |
| Exports (`/exports`)                                                     | auditor, admin         | the exports made, with the digest to check a copy                                                                                                                                                                                                                                                                                           |
| Account (`/account`)                                                     | everyone               | password, email, second factor and new recovery codes                                                                                                                                                                                                                                                                                       |
| Notifications (`/account/notifications`)                                 | viewer, auditor, admin | your alert sounds, browser notifications, quiet time and the applications you never hear about                                                                                                                                                                                                                                              |

A sensitive action (an export, a key, a role, an erasure, a legal hold, a response action) asks
for your password and a fresh code again when the last time was more than 5 minutes ago. Values
from the applications' events are always shown as text.

**The overview's figures.** Log integrity is the latest verification that covered your
applications: verified, failed (an administrator opens Integrity), not finished, or not verified
yet. High-risk events are those of the last 24 hours with a risk score of 60 or more (a high
severity's weight: [security.md](security.md#risk-score)); "See them" opens them in the
explorer. Administrators also get **Respond quickly**: an application, a user's id there and a
reason, then "Revoke sessions", "Force a password change" or "Disable the account". It asks for
the step-up, and, where the application requires it (the default), a second administrator
approves it under Response actions.

**An event's detail.** "View details" on a row opens its detail beside the table: who (name, the
email's pseudonym: Audit Hub never keeps addresses, id, role, type), from where (IP address,
place, coordinates, user agent, device, operating system), the request (route, method, status,
duration, request and trace ids), the client, its audit and integrity facts (risk out of 100,
severity, category, the content hash, the seal's hash, signature and key), and the change and
details as highlighted JSON. Escape or Close returns to the row; "Open as a page" gives it its own
address, with the other events of the same request.

What it can say depends on what the application sends
([connection guide](connection-guide.md#recording-events)):

- **Name and phone:** the person's full name when the application gives it (else their email,
  masked); their phone, if their account has one, only as its last four digits (`•••• 1234`).
  Audit Hub never keeps an email address or a phone number.
- **Browser and system:** read from the user agent and, from Chromium browsers (Chrome, Edge,
  Brave, Opera), their client hints: the real brand and version, Windows 11 told from 10, a
  phone's model. Firefox and Safari send no hints: their user agent says less ("Windows 10 or
  11", "macOS 10.15.7 or later": what browsers freeze).
- **Place:** from the IP address, the city and approximate coordinates, once IP geolocation is
  configured ([IP geolocation](#ip-geolocation)); never exact. From a phone, with the person's
  consent, the position when a session starts (at sign-in, or opening the app while signed in):
  precise (five decimals, the accuracy in metres) when they allowed it in the phone's dialog,
  approximate (about 1 km) otherwise. Kept 30 days.

**An alert's detail.** "View details" on an alert opens it beside the list, the same way:

- **Why it fired**, in words: what the rule saw this time ("12 failed sign-ins of Ann Example
  (user-42) within 15 minutes", "New device: one this account had not used before (Microsoft Edge
  on Linux)", "Impossible travel: 9,050 km from where the account was 2 hours before") and what
  the rule looks for, with its threshold.
- **Who and when:** the person it is about by name, then their id; occurrences, first and last
  seen; who it is assigned to and who resolved it, by name.
- **What the events show:** what the events behind it have in common, counted: how they ended and
  why (their reasons, the errors: "invalid credentials × 9, mfa failed × 3"), the actions, how
  many accounts, the countries and the devices.
- **The events behind it** (on its page, as in the explorer, each with its own detail), its
  **history** by name, and what the rule kept, as highlighted JSON.

Reviewing it and asking the application to act are on its page ("Open as a page"). Alerts keep
ids and counts only: the names are looked up when an alert is read, and each read is recorded in
Audit Hub's own log, as a search of events is.

**Live alerts.** Signed in as a viewer, an auditor or an administrator, the panel listens to
Audit Hub (the header says so in words: Live, Connecting…, Reconnecting…, Offline): the counters,
the lists and an alert's page change as alerts do, without a reload. A new alert, one whose
severity rose and one escalated again show a notice at the bottom right (a critical one stays
until dismissed), announced to screen readers too. With the panel open in several tabs, one of
them plays the sound and shows the browser's notice: each alert is heard once
([ADR 0016](adr/0016-deliver-alerts-live-tunable-and-escalating.md)).

- **Sounds:** a different pattern per severity (critical and high sound by default). Browsers
  play sound only after a click or a key on the page: until then the header offers "Enable
  sound". Under Notifications: the severities that sound, the volume, each sound to try, and a
  critical alert's sound again while nobody acknowledges it (every 60 seconds, 3 times by
  default).
- **Browser notifications:** off until you turn them on under Notifications and the browser
  allows them ("Allow browser notifications"); only while a tab of the panel is open, with the
  alert's severity, application and title. Blocked by the browser: allow them in its site
  settings; the panel's own notices keep working.
- **Quiet:** "Quiet for an hour" in the header (or 8 hours, a day, under Notifications) stops
  sounds and notices until then; the applications you never want to hear about are chosen there
  too. Quiet never acknowledges, resolves nor hides an alert.

**Working an alert.** On its page, **Acknowledge** says you took it on (you become its assignee
when nobody is) and stops its escalation; moving it to In review does the same. Resolving it, or
closing it as a false positive, asks how or why (10 characters or more), kept in its history;
**Reopen** brings a closed one back, its escalation starting over. **Silence** holds the
notifications of its rule, or of every rule of its application, for 15 minutes to a week, with a
reason: email, chat, escalation, sounds and browser notices. The silences in force are listed
there, each with **Lift**. A silenced alert still opens, counts and shows ("Silenced" in the
list).

**The SOC view and the sources.** One screen to watch ("Full screen" for a wall): unresolved
alerts by severity (open, in review, silenced, the longest waiting), the critical and high ones
waiting, what changed since the page opened, and each source: Active; Idle (heartbeats, no recent
events: not a problem); Delayed (events queued); Disconnected (no heartbeat within the
application's timeout); Never connected; with its queue, the events refused in 15 minutes and
those missing. A disconnected or delayed source, refused events and missing ones raise alerts
too, resolved by themselves when they clear ([security.md](security.md#the-rules)).

**Detection rules.** Every rule as this instance runs it, and the escalation of each severity. An
administrator, after the step-up, turns a rule off, sets its severity or its thresholds within
their bounds, and sets each severity's escalation: after how long, how often, how many times, by
email and chat (the page says which of those this deployment can send). Changes apply within 30
seconds and are recorded in Audit Hub's own log.

## Privacy requests, accounts and the end of an application

What Audit Hub does with each request a person or a client makes about their data; who answers
them, and in how long, is in [docs/audit/privacy/](privacy/README.md) (the ARCO procedure).

- **A user of an application asks to be erased** (cancellation): the application's connector asks
  for it, or an administrator on the user's page (Right to erasure, with a step-up). "Their
  personal data" deletes the addresses, devices, labels and places of their events and keeps the
  events, pseudonymous, until their retention; "Their events too", once the application cancelled
  their data, deletes the events as well: the sealed ones at once, the rest within a day. What a
  legal hold keeps is never deleted.
- **After an erasure the user is blocked** (LFPDPPP art. 24): their page says since when, and
  their page, a search by their id or email, its export and the application's own activity view
  leave out what occurred up to their last erasure; what they did after it (an account that stays)
  shows as usual. Searches by anything else still find the blocked events, pseudonymous (an
  incident's log stays whole), and an event's page says its user is blocked. A legal hold that
  names them lifts the block while it is active.
- **Someone leaves the team** (or asks to be removed from Audit Hub): on their page under Users,
  "Disable their account…" signs them out everywhere at once and refuses their next sign-in;
  "Enable their account" lets them back. "Remove from Audit Hub…" deletes everything of the person
  (address, name, password, second factor, sessions, applications) and keeps only the account's
  id, so Audit Hub's own log still says who did what; the open alerts assigned to them are
  assigned to nobody. Nobody disables or removes their own account or the last administrator.
- **An application's service ends** (the contract with the client finished, the system was shut
  down): suspend it (its page, Settings), then "End of service" → "Delete its audit log…", type its
  slug and confirm. Each click deletes for up to 10 seconds and goes on by itself; "waiting" means
  events not sealed yet (within 2 minutes), "held" a legal hold to release first. Once nothing is
  left the application is retired: its page says so and nothing it sends is accepted. On the
  server, for a large log: `pnpm --filter audit-api audit app:delete --app <slug> --confirm <slug>`
  (in a deployment, `node dist/integrity/audit.cli.js app:delete ...` in the API image), which
  waits for the seals by itself.

Every one of these is recorded in Audit Hub's own log (`hub.subject.erased`, `hub.user.disabled`,
`hub.user.enabled`, `hub.user.removed`, `hub.app.deleted`) and the integrity verification keeps
passing ([security.md](security.md#audit-log-integrity-retention-and-erasure)).

## Deployment

Audit Hub is an independent platform: its own server, database, Redis, images and GitHub
environments, apart from the product's. The steps are the product's
([deploy-vps.md](../deploy-vps.md)), with these files and names:

- **The server's files:** [`deploy/audit-vps/`](../../deploy/audit-vps), copied to
  `/srv/audit-hub` on the server: `compose.yaml` (the API, its migration job, the panel's web
  server, the edge, Redis, and PostgreSQL with its nightly backup under the `db` profile),
  `deploy.sh`, `rollback.sh`, `backup.sh`, `db-init.sh`, and an example of each settings file
  (`server.env`, `api.env`, `migrate.env`, `panel.env`, `db.env`, `backup.env`, `redis.env`).
  `api.env` must set `AUDIT_SECRETS_KEY`, `AUDIT_INTEGRITY_KEY`, `JWT_ACCESS_SECRET` and
  `APP_ORIGIN` ([environment variables](#environment-variables)); the API refuses to boot in
  production without them.
- **The database:** `audit`, with the roles `app_migrator`, `app_runtime` and `app_backup`
  (`db-init.sh`, or by hand on a managed PostgreSQL). The migrations then take the audit log's
  `UPDATE` and `DELETE` away from `app_runtime` ([security.md](security.md)).
- **Redis:** its ACL user `app` reaches only the keys of the API's `REDIS_KEY_PREFIX`, `audit:` by
  default: change both together (`scripts/deploy-vps.test.mjs` checks they agree).
- **Releases:** the **Deploy Audit Hub** workflow (`.github/workflows/deploy-audit.yml`), started
  by a person, to the environments `audit-staging` and `audit-production` (each with its own
  `DEPLOY_HOST`, `PUBLIC_URL`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` and reviewers). It builds
  the `audit-api`, `audit-api-migrate` and `audit-panel` images and runs `deploy.sh` on the server:
  migrate, then roll out, and back to the running release on failure. A rollback is a deployment
  of an earlier release, or `rollback.sh` on the server.
- **After the first deployment:** [create the first administrator](#create-the-first-administrator).
- **After a restore** ([disaster-recovery.md](../disaster-recovery.md#restore-procedure)): as the
  migrator, `SELECT audit_apply_runtime_privileges('app_runtime');`. The nightly backup has no
  privileges, so the restore leaves the audit log's delete functions open to every role until
  then; the API says so at boot ([security.md](security.md)).
- **Its alerts and runbooks:** [incident-response.md](incident-response.md).
