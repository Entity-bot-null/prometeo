# Load testing

**OPTIONAL / PROJECT-SPECIFIC.** Prometeo installs no load testing tool and runs no load test in CI:
the numbers only mean something against an environment sized like production, with the product's
own traffic shape. This page says when to do it, what to run against each platform's API, what to
watch with the signals the APIs already export, and what "passed" means. `pnpm perf:check` is not a
load test: it holds the size of what the clients download to their budgets
([testing.md](testing.md#performance-budget)).
<!-- prometeo:begin web -->

The web app itself is not load tested: what its visitors get is measured in their browsers, by its
Web Vitals ([observability.md](observability.md#web-vitals)).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app itself is not load tested: its performance on the device has its own checks
([performance.md](performance.md)).
<!-- prometeo:end mobile -->

## When a project needs it

- Before a launch, a campaign or a contract that brings traffic well above today's.
- When the product commits to latency (an SLA, a latency SLO,
  [alerting.md](alerting.md#slis-and-slos)).
- After changes to hot paths: authentication, queries over large tables, a new cache, a new
  instance size, a different `DB_POOL_MAX`.
- To size capacity: how many instances for the expected peak, where autoscaling should trigger,
  what the database must handle.

An internal tool with a few dozen users does not need it; watching the production metrics does.

## Where to run it

- **Staging sized like production**: the same instance count, CPU and memory limits, database
  class, Redis and `RATE_LIMIT_STORE`, and a production-like data volume (an anonymized copy:
  production data in a test environment needs production's access control).
- **Never production** without an agreement: a load test spends the error budget, fires alerts and
  fills the rate limiters.
- **The generator outside the platform**, where users come from, on a machine that is not the
  bottleneck itself (watch its CPU).
- The production-like stacks of `docker compose` on a laptop are for debugging the scripts, never
  for numbers.

## What skews results

These apply to every API:

- **Rate limits.** Every route allows `RATE_LIMIT_MAX` requests per `RATE_LIMIT_WINDOW_SEC` (100
  per minute by default), and some routes a tighter limit of their own on top
  ([security.md](security.md#rate-limiting)). A generator on one address measures the limiter
  (429): in the test environment only, raise `RATE_LIMIT_MAX`, or spread the load over many
  addresses, with `TRUST_PROXY` set so the API sees them.
- **Refresh tokens are single-use.** Each renewal rotates the refresh token; presenting one again
  more than 30 seconds after its rotation revokes the whole session family and logs
  `Refresh token reuse` (theft detection). Never share a refresh token between virtual users or
  replay one. Each virtual user signs in with its own account and renews with its own token, only
  when its 15-minute access token expires, as the clients do.
- **Sign-in is slow on purpose** (argon2id): its throughput is CPU-bound by design. Test it as its
  own scenario with many accounts and addresses, not mixed with reads.
- **Accounts:** create test accounts in the test environment. The development seed (public
  passwords) refuses `NODE_ENV=production` and any database outside the machine it runs on.
- **Health probes** are not measured (no metrics, no traces): do not use them as load.
- **Caches:** say whether a run is cold or warm; with Redis down the cache falls back to the
  database, which is a scenario of its own ([architecture.md](architecture.md#degradation)).
- **External services:** never load real providers (quotas, costs, terms): stub them or use their
  sandbox. Point `MAIL_SMTP_URL` at a sink, never at real addresses: sign-ups, password resets and
  invitations send messages. What to measure is our side: timeouts, retries,
  `app.dependency.duration`.

What each API and client adds:
<!-- prometeo:begin api -->

The product API's:

- **Its limits count per person.** The global limit counts per signed-in person (a valid access
  token), or per client IP without one. Sign-in allows 10 attempts a minute per address tried and
  renewal 10 per refresh token, each with a ceiling per client IP (300 and 600 a minute), sized for
  many people behind one address (carrier NAT). Give each virtual user its own account.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app's routes (`/api/auth/*`):

- **The refresh token lives in a cookie.** Keep one cookie jar per virtual user; the cookie is
  `__Host-refresh_token`, sent over HTTPS only, in production.
- **Fetch Metadata.** A request with neither `Sec-Fetch-Site` nor `Origin` passes, as a generator's
  does; one that says it comes from another site is refused before any work
  ([security.md](security.md#csrf-cors-xss)).
- **The Web Vitals beacons** (`POST /api/telemetry/web-vitals`, one per sampled page load,
  `WEB_VITALS_SAMPLE_RATE`) are part of the traffic; the SLOs leave them out
  ([alerting.md](alerting.md#slis-and-slos)).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's routes (`/api/mobile/*`):

- **They refuse anything a browser sends:** a request with `Origin` or a `Sec-Fetch-*` header, or a
  browser's refresh cookie, gets 403. The refresh token travels in the body.
- **The app's headers.** The app sends `X-App-Platform` and `X-App-Version` on every request; with
  a minimum version set (`MOBILE_MIN_VERSION_*`), a generator that sends them must send a version
  at or above it, or it measures 426 answers.
- **Push notifications:** leave `PUSH_ENABLED` off in the test environment, or the run sends real
  requests to Expo's push service.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's:

- **Its limits count per client IP**, the connected applications' ingestion included (one
  application's API sends from few addresses); sign-in allows 10 a minute and renewal 30.
- **Ingestion is signed.** Each batch (`POST /api/ingest/events`: at most 100 events and 100 kB)
  carries the application's key id, a timestamp within 300 seconds, a single-use nonce and an
  HMAC-SHA256 signature; its events are numbered in sequence. A generator signs like the connector
  (`packages/audit-nestjs`), with an application and key of the test environment, or it measures
  refusals (`replayed`, `timestamp_skew`, `sequence_conflict`) and opens sequence gaps that raise
  an alert.
- **Its accounts sign in with a second factor** (a TOTP code that works once): a scenario through
  the panel's routes needs one account and one authenticator secret per virtual user.

<!-- prometeo:end audit -->

## Scenarios

| Scenario         | Load                                                                                              | Duration        | What it answers                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------- |
| Normal load      | the expected traffic mix at a constant rate (REQUIERE CONFIGURACIÓN: from analytics or estimates) | 15 to 30 min    | the SLOs hold with headroom                                                              |
| Peak             | the forecast peak (starting point: 2 to 3 times normal), reached in about 5 minutes               | 15 min          | the SLOs hold at peak; autoscaling reacts in time                                        |
| Stress           | increasing until latency or errors break the SLO                                                  | until it breaks | the breaking point and the first bottleneck; failure is graceful (429, 503), not crashes |
| Soak             | normal load                                                                                       | 2 to 8 hours    | leaks, connection exhaustion, slow degradation, log and storage growth                   |
| Spike (optional) | from normal to 5 to 10 times in seconds                                                           | 10 min          | recovery once the spike ends                                                             |

The critical endpoints, to weight by real usage and complete with the project's own:
<!-- prometeo:begin api -->

The product API's:

| Endpoint                        | Why                                                       | Notes                    |
| ------------------------------- | --------------------------------------------------------- | ------------------------ |
| `GET /api/users/me`             | the typical authenticated read: token check and one query | every start of a client  |
| `GET /api/users?limit=&offset=` | a paginated list query (`limit` at most its maximum)      | an administrator's token |

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app's:

| Endpoint                         | Why                                       | Notes                                                    |
| -------------------------------- | ----------------------------------------- | -------------------------------------------------------- |
| `POST /api/auth/sign-in`         | CPU-heavy, rate limited                   | its own scenario, many accounts and addresses            |
| `POST /api/auth/refresh`         | a write with a per-user row lock          | one cookie per virtual user, only when the token expires |
| `POST /api/telemetry/web-vitals` | one beacon per sampled page load          | small; at the share `WEB_VITALS_SAMPLE_RATE` sets        |
| `GET /app/` and `/app/assets/*`  | the web app (the public web image, nginx) | usually served by a CDN in front of the server           |

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's:

| Endpoint                                   | Why                                                        | Notes                                                           |
| ------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------- |
| `POST /api/mobile/auth/sign-in`            | CPU-heavy, rate limited                                    | its own scenario, many accounts and addresses                   |
| `POST /api/mobile/auth/refresh`            | a write with a per-user row lock                           | one refresh token per virtual user, only when the token expires |
| `PUT /api/mobile/devices/{installationId}` | a write at every start of an app that allows notifications | one installation id per virtual user                            |

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

The public site's:

| Endpoint                | Why                                                     | Notes                                          |
| ----------------------- | ------------------------------------------------------- | ---------------------------------------------- |
| `GET /` and `/_astro/*` | the public site (the web image: static files and nginx) | usually served by a CDN in front of the server |

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

Audit Hub's:

| Endpoint                     | Why                                                                 | Notes                                                |
| ---------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------- |
| `POST /api/ingest/events`    | the bulk of Audit Hub's traffic: signed batches, written and sealed | signed per batch; events in sequence per application |
| `POST /api/ingest/heartbeat` | every minute per connector instance                                 | signed like the batches                              |

<!-- prometeo:end audit -->

## Success criteria

Write the targets before the run (REQUIERE CONFIGURACIÓN: they come from the SLOs and the expected
traffic); read the results from the server side as well as from the generator, whose numbers
include the network.

| Measure               | Passes when                                                                                                    | Read from                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| p95 / p99 latency     | within the latency SLO at normal load and at peak, per route class                                             | `http.server.request.duration` by `http.route`; the generator         |
| Error rate            | 5xx below the availability SLO's budget (under 0.1 % for 99.9 %); 429 only where the test meant to hit a limit | `app.server.errors` by `error.origin`; the generator                  |
| CPU and memory        | headroom left at peak (starting point: under 70 % of the limits); memory flat during the soak                  | platform metrics, `process.memory.usage`, `v8js.memory.heap.used`     |
| Event loop            | delay stays low (starting point: p99 under 100 ms)                                                             | `nodejs.eventloop.delay.p99`                                          |
| Database connections  | no waiting for a connection at normal load; instances × `DB_POOL_MAX` within the database's limit              | `db.client.connection.pending_requests`, `db.client.connection.count` |
| Database              | `db.client.operation.duration` p95 stable; no new `Slow query` warnings; CPU and IO headroom on the server     | pg metrics, slow query log, the provider                              |
| Redis                 | command duration well under `REDIS_COMMAND_TIMEOUT_MS`; no `Redis unavailable`; memory under its limit         | node-redis metrics, Redis `INFO`                                      |
| External dependencies | timeouts and retries behave; no retry storm                                                                    | `app.dependency.duration` by outcome                                  |

Turn telemetry on (`OTEL_EXPORTER_OTLP_ENDPOINT`) with the production sampler settings during the
run: the traces of the slowest requests show where the time goes. Record each run: release,
environment sizes, data volume, scenario, results, the bottleneck found and what changes.
<!-- prometeo:begin audit -->

Audit Hub's, besides: ingestion keeps up, and sealing with it.

| Measure          | Passes when                                                  | Read from                                                                    |
| ---------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Ingestion        | no refusal the test did not mean (`outcome="rejected"`)      | `app_ingest_events_total` by `outcome` and `reason`                          |
| Connector queues | the applications' queues drain: size and oldest age flat     | `app_connected_app_queue_size`, `app_connected_app_queue_oldest_age_seconds` |
| Sealing          | the oldest unsealed event stays within the sealing's minutes | `app_integrity_unsealed_age_seconds`                                         |

<!-- prometeo:end audit -->
<!-- prometeo:begin api -->

## Example (reference only)

k6 is one common choice; it is not part of Prometeo. If a project adopts it, its image goes in
`scripts/tool-images/Dockerfile`, pinned by digest like the other tools. A read scenario against
the product API at a constant rate, with the token obtained once per run:

```js
// load/read.js
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    normal: {
      executor: 'constant-arrival-rate',
      rate: 50, // requests per second: the expected normal load
      timeUnit: '1s',
      duration: '15m',
      preAllocatedVUs: 50,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{route:me}': ['p(95)<250', 'p(99)<1000'],
  },
};

// One sign-in before the load: sign-in is rate limited and slow on purpose. The access token
// lasts 15 minutes; a longer run signs in again (one account per virtual user) or renews with
// its own refresh token, as the clients do.
export function setup() {
  const res = http.post(
    `${__ENV.BASE_URL}${__ENV.SIGN_IN_PATH}`,
    JSON.stringify({ email: __ENV.EMAIL, password: __ENV.PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  return { token: res.json('data.accessToken') };
}

export default function ({ token }) {
  const res = http.get(`${__ENV.BASE_URL}/api/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { route: 'me' },
  });
  check(res, { 'status 200': (r) => r.status === 200 });
}
```

`SIGN_IN_PATH` is the sign-in route of one of the project's clients.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app's is `/api/auth/sign-in`: the refresh token stays in k6's cookie jar.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app's is `/api/mobile/auth/sign-in`: the refresh token comes in the body, as
`data.refreshToken`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

```
docker run --rm -i -e BASE_URL=<staging URL> -e SIGN_IN_PATH=<sign-in route> \
  -e EMAIL=<test account> -e PASSWORD=<its password> grafana/k6 run - < load/read.js
```

From one address this run needs `RATE_LIMIT_MAX` raised in the test environment (50 requests per
second is 3000 per minute, and the product API counts this run's token as one person).
<!-- prometeo:end api -->
