# Testing

What is tested where in each app, how to run every level and what each one needs, and the checks
that hold coverage, bundle sizes and deployments in place.

- [Levels](#levels)
- [Commands](#commands)
- [Writing tests](#writing-tests)
- [Each app's tests](#each-apps-tests)
  <!-- prometeo:begin api,audit -->
- [Integration tests](#integration-tests)
  <!-- prometeo:end api,audit -->
- [Coverage](#coverage)
- [Performance budget](#performance-budget)
- [End-to-end](#end-to-end)
- [Smoke test](#smoke-test)
- [The repository's own checks](#the-repositorys-own-checks)
- [Manual testing on devices](#manual-testing-on-devices)
- [Upgrade testing](#upgrade-testing)
- [Flaky tests](#flaky-tests)

## Levels

Each app has a unit suite that needs no services; each API has an integration suite on real
services; the end-to-end suites run what ships, built. The levels, per app:
<!-- prometeo:begin api -->

The product API (`apps/api`):

| Level       | Tool               | What it proves                                                                                                                      | Where                                  |
| ----------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Unit        | Vitest             | one service, guard, pipe, filter or utility, its dependencies faked                                                                 | `apps/api/src/**/<name>.spec.ts`       |
| Integration | Vitest + supertest | the real API over HTTP on a real PostgreSQL; the Redis adapters on a real Redis; the email outbox through a real Mailpit            | `apps/api/src/**/*.int.spec.ts`        |
| Contract    | Vitest             | the controllers and Zod schemas still produce the committed `openapi/api.json` (`pnpm contract` regenerates it when they change it) | `apps/api/src/openapi/openapi.spec.ts` |

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app (`apps/web`):

| Level              | Tool                              | What it proves                                                                         | Where                                                         |
| ------------------ | --------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Unit and component | Vitest + Testing Library (jsdom)  | a function, a hook, a component or a page, through the DOM as a user reaches it        | `apps/web/src/**/*.spec.ts(x)`                                |
| Routes             | Testing Library + the real routes | a page at its address, behind its guards (`renderRoute`)                               | `apps/web/src/auth/guards.spec.tsx`, the page specs           |
| Contract           | typecheck script                  | `apps/web/src/api/schema.d.ts` matches `openapi/api.json`                              | `apps/web/scripts/api-types.mjs --check`, in `pnpm typecheck` |
| Browser            | Playwright (Chromium)             | the built app and the built API: sign-in, sessions across tabs, the email flows, admin | `e2e/web/` ([below](#browser-end-to-end))                     |

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app (`apps/mobile`):

| Level         | Tool                                   | What it proves                                                                                                                            | Where                                                                        |
| ------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Unit          | Jest (jest-expo)                       | logic: errors, links, redaction, env schema, session, flags, storage                                                                      | `apps/mobile/src/**/<name>.spec.ts`                                          |
| Component     | React Native Testing Library (RNTL 14) | a component renders, is accessible, reacts to the user                                                                                    | `apps/mobile/src/ui/components/components.spec.tsx`                          |
| Integration   | RNTL + stubbed `fetch`                 | screen → hook → TanStack Query → API client → (stubbed) API, and back                                                                     | `apps/mobile/src/features/**/*.int.spec.tsx`                                 |
| Navigation    | RNTL + the real routes (`renderApp`)   | guards, redirects, deep links, not-found, error boundary, flows interrupted mid-request                                                   | `apps/mobile/src/navigation.int.spec.tsx`, `apps/mobile/src/routes.spec.tsx` |
| Accessibility | RNTL                                   | every screen's controls have a role and a label, and its text its contrast                                                                | `apps/mobile/src/a11y.spec.tsx`                                              |
| Contract      | typecheck script                       | `apps/mobile/src/api/schema.d.ts` matches `openapi/api.json`                                                                              | `apps/mobile/scripts/api-types.mjs --check`, in `pnpm typecheck`             |
| Push (API)    | Vitest                                 | the API's push outbox and its worker on the real database, against a fake of Expo's push service                                          | `apps/api/src/infrastructure/push/push-outbox.int.spec.ts`                   |
| End-to-end    | Maestro on an emulator or simulator    | the release build works for a user: the critical journeys, and their failures on a device (offline, 429, 5xx, a session the server ended) | `apps/mobile/.maestro/` ([below](#mobile-end-to-end))                        |

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

The public site (`apps/landing`):

| Level   | Tool                           | What it proves                                                                                                                | Where                                         |
| ------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Pages   | Vitest + Astro's container API | every page in both languages: its texts, its links for search engines, its accessibility basics; the dictionaries and helpers | `apps/landing/src/**/*.spec.ts`               |
| Browser | Playwright (Chromium)          | the built site as visitors and search engines see it                                                                          | `e2e/landing/` ([below](#browser-end-to-end)) |

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

Audit Hub (`apps/audit-api`, `apps/audit-panel`, `packages/audit-*`):

| Level           | Tool                             | What it proves                                                                                                                                                      | Where                                                                                          |
| --------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| API unit        | Vitest                           | one service, guard or utility of Audit Hub's API, its dependencies faked                                                                                            | `apps/audit-api/src/**/<name>.spec.ts`                                                         |
| API integration | Vitest + supertest               | the real API over HTTP on a real PostgreSQL: ingestion signed as a connector signs it, the jobs that wait (events moved back in time), webhooks to a local receiver | `apps/audit-api/src/**/*.int.spec.ts`                                                          |
| Contract        | Vitest spec, typecheck script    | the controllers, `openapi/audit-api.json` and the panel's types agree                                                                                               | `apps/audit-api/src/openapi/openapi.spec.ts`, `apps/audit-panel/scripts/api-types.mjs --check` |
| Panel           | Vitest + Testing Library (jsdom) | a page or a component of the panel, through the DOM as a user reaches it                                                                                            | `apps/audit-panel/src/**/*.spec.ts(x)`                                                         |
| Connectors      | Vitest                           | the event contract, and the NestJS, web and Expo connectors                                                                                                         | `packages/audit-*/`, next to the code                                                          |
| Browser         | Playwright (Chromium)            | the built panel and API: sign-in with the second factor, accounts, an application registered and its events, live alerts                                            | `e2e/audit/` ([below](#browser-end-to-end))                                                    |
| Connector check | `pnpm connector:check`           | the connectors, installed in this repository's product apps, pass those apps' gates                                                                                 | `scripts/connector-check.mjs` ([below](#the-repositorys-own-checks))                           |

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

The portfolio site (`apps/site`):

| Level   | Tool                           | What it proves                                                                                                                                       | Where                                      |
| ------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Pages   | Vitest + Astro's container API | every page in both languages: its texts, its links for search engines, its accessibility basics; the dictionaries, the project rules and the helpers | `apps/site/src/**/*.spec.ts`               |
| Browser | Playwright (Chromium)          | the built site as visitors and search engines see it, with no script and nothing from another origin                                                 | `e2e/site/` ([below](#browser-end-to-end)) |

<!-- prometeo:end site -->

Across the repository:

| Level   | Tool                            | What it proves                                                       | Where                                                                                  |
| ------- | ------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Scripts | node:test (`pnpm test:scripts`) | the repository's tooling, hooks and image scripts, on the real files | `scripts/`, `tooling/` and the apps' `scripts/` ([below](#the-repositorys-own-checks)) |
| Smoke   | `pnpm smoke` (read-only)        | a deployment, or a local stack, answers as it should                 | `scripts/smoke-test.mjs` ([below](#smoke-test))                                        |

<!-- prometeo:begin api,audit -->

And the servers':

| Level          | Tool                                  | What it proves                                                                                                   | Where                                                                                                        |
| -------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Deployment     | node:test, the real shell scripts     | `deploy.sh` and `rollback.sh` against a stand-in for Docker; the server's files against the apps they configure  | `scripts/deploy-vps.test.mjs` ([deploy-vps.md](deploy-vps.md#how-it-works))                                  |
| Infrastructure | `pnpm iac:check` (Docker)             | Terraform's own tests (provider mocked), TFLint, Trivy, cloud-init, the database roles on a real PostgreSQL      | `infra/terraform/digitalocean/tests/`, `scripts/check-iac.mjs` ([ci-cd.md](ci-cd.md#infrastructure-as-code)) |
| Alert rules    | promtool (`pnpm observability:check`) | every alert fires on the series it is for, and not on the ones it must ignore; dashboards read only real metrics | `observability/prometheus/tests/` ([observability.md](observability.md#dashboards-and-alerts-as-code))       |
| DAST           | OWASP ZAP (advisory, weekly)          | the production images, started on the runner, answer no attack the rules fail on                                 | `.github/workflows/dast.yml` ([security.md](security.md#dynamic-analysis))                                   |

<!-- prometeo:end api,audit -->

The bulk is unit and integration tests: fast, deterministic, and run in CI on every pull request
(the unit suites also before every push, by the `pre-push` hook). End-to-end tests cover the
critical journeys only: each one costs minutes of CI time and can become flaky.

## Commands

From the repository root:

```sh
pnpm test                    # every unit and component suite, once (no services)
pnpm test:coverage           # the same, with each app's coverage thresholds (CI, pnpm verify)
pnpm test:e2e                # the browser suites, against the built apps (built first; see Browser end-to-end)
pnpm perf:check              # the bundle budgets, after pnpm build (see Performance budget)
pnpm test:scripts            # the repository scripts' own tests (node --test)
pnpm smoke --url <url>       # the smoke test of a deployment or a local stack (see Smoke test)
```

<!-- prometeo:begin api,audit -->

With an API:

```sh
pnpm test:integration        # each API on PostgreSQL, Redis and Mailpit (pnpm services:up first)
pnpm iac:check               # Terraform, TFLint, Trivy, cloud-init, the database roles (Docker)
pnpm observability:check     # the dashboards and alert rules, and the rules' unit tests (Docker)
```

<!-- prometeo:end api,audit -->

`pnpm --filter <package> <script>` runs one package's script; per app:
<!-- prometeo:begin api -->

```sh
pnpm --filter api test:watch                     # the product API's unit tests, again on every change
pnpm --filter api exec vitest run src/users      # the unit tests under a folder
pnpm --filter api test:integration               # its integration suite alone
pnpm --filter api exec vitest run --config vitest.config.int.ts src/users   # one integration folder
```

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

```sh
pnpm --filter web test:watch                     # the web app's tests, again on every change
pnpm --filter web exec vitest run src/pages      # the tests under a folder
E2E_SUITES=web pnpm test:e2e                     # its browser suite alone
```

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

```sh
pnpm --filter mobile test:watch                  # the mobile app's tests, again on every change
pnpm --filter mobile test features/admin         # the tests under a folder (a pattern of their path)
pnpm --filter mobile test -t "cannot be loaded"  # the tests whose name matches
pnpm test:e2e:mobile                             # the Maestro flows, on a running emulator or simulator
pnpm test:e2e:mobile:stack                       # the flows that need email, through Mailpit
```

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

```sh
pnpm --filter landing test:watch                 # the site's tests, again on every change
E2E_SUITES=landing pnpm test:e2e                 # its browser suite alone
```

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

```sh
pnpm --filter audit-api test:watch               # Audit Hub's API unit tests, again on every change
pnpm --filter audit-api test:integration         # its integration suite alone
pnpm --filter audit-panel test:watch             # the panel's tests, again on every change
pnpm --filter @prometeo/audit-contract test      # one package's tests (also audit-nestjs, audit-web, audit-expo)
E2E_SUITES=audit pnpm test:e2e                   # the panel's browser suite alone
pnpm connector:check                             # the connectors in the product apps (see below)
```

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

```sh
pnpm --filter site test:watch                    # the site's tests, again on every change
E2E_SUITES=site pnpm test:e2e                    # its browser suite alone
```

<!-- prometeo:end site -->

`pnpm test` runs every package's `test` script through Turborepo.
<!-- prometeo:begin api,audit -->

`pnpm test:integration` runs one API after the other (`--concurrency=1`).
<!-- prometeo:end api,audit -->

## Writing tests

Test behavior the user or the caller can observe, never implementation details:

- **Query like a user**: by role and accessible name (`getByRole('button', { name: 'Sign in' })`),
  label (`getByLabelText('Email')`) or text, in Testing Library and in Playwright alike. A test
  that cannot find a control by its role usually found an accessibility defect.
- **Interact like a user**: `userEvent` (`await user.type(...)`, `await user.click(...)` or
  `user.press(...)`), which runs the events a real click, key press or touch would; `fireEvent`
  only for what `userEvent` does not cover.
- **Stub the network, not the code**: the apps' tests replace `fetch`, nothing else. The page,
  its hooks, the query client, the API client and response validation all run for real, so the
  test breaks when any of them does. A request no stub expects fails the test.
- **One reason to fail per test**, named after the behavior
  (`'answers 404 for another user's record'`), with the arrange, act and assert steps visible.
- **Test the unhappy paths**: offline, timeouts, 401 and renewal, 4xx with field errors, 5xx,
  empty lists, malformed responses.
- **No snapshots** of component trees: they fail on every harmless change and pass on real bugs.
- **Every bug fix starts with a failing test** that reproduces it.
- **Fixtures are typed from the generated contract**: a contract change breaks a stale fixture at
  compile time, not at run time.

## Each app's tests

Unit and component tests live next to the code they test, as `<name>.spec.ts` or
`<name>.spec.tsx`; the APIs' integration tests are `<name>.int.spec.ts`. No app's runner collects `*.test.*` files, so one named that way
never runs; the repository's own scripts are the exception, `*.test.mjs` run by `node --test`
([below](#the-repositorys-own-checks)).
<!-- prometeo:begin api -->

### The product API

Unit tests construct the class with fakes (`new UsersService(fakePrisma)`) rather than a Nest
testing module; `vi.fn()` for spies; `vi.mock('../../env/env.js', ...)` to vary the
configuration; a real `JwtService` and real argon2 where they are cheap. The order of the
decisions (what is checked, what is written, under which lock) is the unit test's subject; the
SQL, the locks and the races are the integration test's. Telemetry specs use in-memory exporters
or a loopback collector, error tracking specs a stubbed `fetch`: nothing leaves the machine.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

### The web app

`apps/web/src/test/` holds the setup and the helpers (never shipped, excluded from coverage):

| Helper                                                       | What it does                                                                                                                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stubFetch(handlers)`                                        | replaces `fetch` with a router keyed by method and path: `stubFetch({ 'GET /api/users': () => ok({ items: [], total: 0 }) })`; a request no key matches throws `Unexpected request <key>`; `calls` records what was sent |
| `ok(data)`, `failure(status, message)`, `json(status, body)` | the API's envelopes                                                                                                                                                                                                      |
| `session(accessToken, user?)`                                | the answer of a sign-in or a renewal                                                                                                                                                                                     |
| `deferred()`                                                 | a response the test resolves when it wants: assert the loading state in between                                                                                                                                          |
| `setSessionHint()`, `clearSessionHint()`                     | the readable cookie that tells the app, at boot, to ask the server for a session                                                                                                                                         |
| `renderRoute(path)`                                          | renders the real route tree at a path (a memory router): guards, redirects and lazy pages included                                                                                                                       |
| `fixtures.ts`                                                | `member` and `admin`, typed from the contract                                                                                                                                                                            |

`setup.ts` adds jest-dom's matchers and cleans the DOM after each test.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

### The mobile app

`apps/mobile/src/test/` holds the setup and the helpers (never shipped, excluded from coverage):

| Helper                                          | What it does                                                                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `renderWithProviders(ui)`                       | renders with the app's providers (theme, safe area, a fresh `testQueryClient()`)                                                                          |
| `renderApp(url)`                                | renders the real routes of `apps/mobile/src/app` at a URL, as the app starts: guards and redirects included                                               |
| `stubFetch(routes)`                             | replaces `fetch` with a router: `{ 'GET /api/users/me': () => ok(account) }`; a request no route expects fails the test; `requests` records what was sent |
| `ok(data)`, `failure(status, message, fields?)` | API envelopes                                                                                                                                             |
| `deferred()`                                    | a response the test resolves when it wants: assert the loading state in between                                                                           |
| `bodyOf(request)`                               | the parsed JSON body of a recorded request                                                                                                                |
| `signInForTest(stub)`, `endTestSession(stub)`   | a signed-in session (tokens in the mocked secure storage) and its clean end                                                                               |
| `inaccessibleControls`, `contrastProblems`      | what `a11y.spec.tsx` checks on every screen: controls without a role or a label, text below its contrast                                                  |
| `fixtures.ts`                                   | `user`, `account`, `session()`, `capabilities`, typed from the contract                                                                                   |

Example, from `apps/mobile/src/features/home/home.int.spec.tsx`:

```tsx
fetchStub.on('GET /api/users/me', () => ok({ ...account, name: '  ' }));
await renderWithProviders(<HomeScreen />);
expect(await screen.findByRole('header', { name: 'Hello' })).toBeOnTheScreen();
```

Everything is async in RNTL 14: `await render(...)`, `await renderHook(...)`,
`await fireEvent(...)`, `await rerender(...)`. `renderApp` exists because expo-router's own
`renderRouter` targets RNTL 13 (synchronous render, fake timers); revisit it when expo-router's
testing library supports RNTL 14. `testID` is for Maestro and for elements without an accessible
name.

Jest runs in Node: there is no native side. `jest-expo` mocks the Expo SDK's native modules, and
`apps/mobile/src/test/setup.ts` adds stateful in-memory mocks where tests need behavior, not just
a stub: `expo-secure-store` and `expo-sqlite/kv-store` are real key-value maps, reset before each
test; `expo-network`, `expo-notifications`, `expo-updates`, `expo-splash-screen`,
`expo-system-ui`, `@sentry/react-native` and the safe area are controllable mocks.
`apps/mobile/src/test/env.ts` sets the public environment (`https://api.example.com`) before any
module loads. A new native module gets its mock in `setup.ts` (shared) or in the spec that needs
it (`jest.mock(...)`), never a real native call. Time: `jest.useFakeTimers()` only in the tests
that need it, restored at the end; the session takes a `now` function, so expiry is tested without
waiting.

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

### The public site

The page specs render each page with Astro's container API, in both languages, and read the HTML
the build would write: its texts, its links for search engines (canonical and alternate
languages), its accessibility basics. The dictionaries' spec checks that every text exists in
English and Spanish and that the Spanish one is not the English one copied. Specs never go under
`apps/landing/src/pages/`, where every file becomes a page.

<!-- prometeo:end landing -->
<!-- prometeo:begin site -->

### The portfolio site

The page specs (`apps/site/src/components/pages.spec.ts`) render each page with Astro's container
API, in both languages, and read the HTML the build would write: its texts, its links for search
engines, its accessibility basics. The other specs cover the dictionaries (every text in both
languages, every list the same length), the project rules (a project in every language, a cover
that fits) and the helpers (addresses under the site's folder, `robots.txt`). Specs never go under
`apps/site/src/pages/`, where every file becomes a page.

<!-- prometeo:end site -->
<!-- prometeo:begin audit -->

### Audit Hub

`apps/audit-panel/src/test/` holds the panel's helpers: `stubFetch` (a `fetch` keyed by method and
path, which throws `Unexpected request <key>` on any other request), the API's envelopes,
`deferred()`, `renderRoute(path)` (the real route tree at a path), the second factor's steps
(`mfa.ts`: `enterCode`, `setUpSecondFactor`), and typed events and alerts (`events.ts`,
`alerts.ts`). The connectors' packages test themselves with Vitest; the connector check runs the
connectors again inside the product's apps ([below](#the-repositorys-own-checks)).

<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

## Integration tests

`pnpm test:integration` runs each API's integration specs: the real application, with its
production HTTP pipeline, over HTTP (supertest), on a real PostgreSQL, and on a real Redis and
Mailpit where the spec is about them. Start the services first: `pnpm services:up`. The suites
run one file at a time on a database of their own, `<db>_test`, on the server the API's
`DATABASE_URL` names (the variable, as in CI, or the API's `.env`); the global setup creates and
migrates it. Never point them at a database you care about.

- **Redis and Mailpit**: the development ones, or `REDIS_TEST_URL`, `MAIL_TEST_SMTP_URL` and
  `MAILPIT_TEST_URL` (CI starts throwaway ones). Each spec writes under its own key prefix or
  addresses and deletes only those. Without them, the specs that need them are skipped locally
  and fail in CI, where skipping would hide a broken adapter.
- **Limits**: the integration environment (`vitest.config.int.ts` of each API) loosens the global
  rate limit, so suites can send many requests from one address; the route limits keep theirs and
  have their own specs.
- **Plumbing**: each API's `test/` folder: `createTestApp(customize)` (each suite its own app, so
  in-memory counters never cross suites; `customize` overrides providers, such as the Redis or
  mail options), `resetDatabase`, `auth.ts` (`seedUser` with a real argon2 hash, `signIn`,
  `asUser` minting a token without a sign-in), `access.ts` (`expectRecordAccess`, the
  object-level authorization matrix of a route on one record), `mailpit.ts`, `redis.ts`.

Rules on top of [Writing tests](#writing-tests): test through HTTP, never the private details;
for every protected route, the allowed role, a forbidden role, anonymous and another user's
record; every race the code claims to handle has a test that runs it for real.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product API** (`apps/api`): `app_test` with the example's `DATABASE_URL`. Before the
suites, the global setup also replays every migration on an empty `<db>_shadow` and compares the
result with `schema.prisma`: a schema change without its migration fails there
([database.md](database.md#test-databases)). The authorization matrix:
[authorization.md](authorization.md#tests).

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The browser sessions (the httpOnly refresh cookie, its renewal and its end) have their own spec,
`apps/api/src/auth/browser-sessions.int.spec.ts`.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

For the mobile app, the integration environment serves Android 2.0.0 and up, so the
minimum-version spec has a floor to test. `push-outbox.int.spec.ts` runs the push outbox and its
worker on the real database against a fake of Expo's push service on loopback (a `node:http`
server of the spec): a send and its receipt, a dead token (`DeviceNotRegistered`) at the send and
at the receipt, a 429 and its backoff, several instances on one queue. Nothing reaches Expo; real
delivery needs a phone ([manual.md](manual.md#59-push-notifications)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub's API** (`apps/audit-api`): `audit_test` with the example's `DATABASE_URL`. Its
plumbing adds a connected application as the suites drive one (`test/ingest.ts`: registered
through the service, then calling the ingestion API with requests signed as a connector signs
them), a webhook receiver on `127.0.0.1` that checks every delivery's signature
(`test/webhook-receiver.ts`), and `test/time-travel.ts`, which moves events back in time as the
database's superuser instead of waiting for the jobs that read old events (sealing, the real-time
rules, retention). Its Redis specs need `REDIS_URL` in `apps/audit-api/.env` (commented out in the
example) and a running Redis: `pnpm services:up` starts one only with the product API; otherwise
`docker compose up --detach --wait redis`.

<!-- prometeo:end audit -->

## Coverage

`pnpm test:coverage` (in `pnpm verify` and CI) fails when a package's coverage falls below its
thresholds. Each package's HTML report is in its `coverage/index.html` (CI uploads them).

The thresholds are a **ratchet**: set to the coverage measured when the template was built,
rounded down, and raised since with the coverage. New code comes with its tests, so the numbers
hold; raise them in the pull request that raises coverage, and never lower them to make a pull
request pass (a reviewer of the configuration file decides). Coverage measures what ran, not what
was checked: a test without meaningful assertions raises it and proves nothing. Critical areas
can get stricter numbers of their own with glob keys, such as
`thresholds: { 'src/auth/**': { lines: 98 } }`.
<!-- prometeo:begin api -->

The product API (V8, `apps/api/vitest.config.ts`):

| Lines | Statements | Functions | Branches |
| ----- | ---------- | --------- | -------- |
| 95 %  | 94 %       | 91 %      | 87 %     |

It measures the logic: services, guards, pipes, filters, utilities, the environment schema.
Controllers and modules are excluded: they are wiring, proven by the integration suite, which
needs a database and is not part of the fast coverage gate. A new module does not lower coverage
by its controller, but it does by any service method without a unit test.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app (V8, `apps/web/vite.config.ts`):

| Lines | Statements | Functions | Branches |
| ----- | ---------- | --------- | -------- |
| 95 %  | 93 %       | 93 %      | 87 %     |

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app (`apps/mobile/jest.config.js`):

| Lines | Statements | Functions | Branches |
| ----- | ---------- | --------- | -------- |
| 97 %  | 96 %       | 94 %      | 90 %     |

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

The public site (`apps/landing/vitest.config.ts`): 100 % of every kind. Its TypeScript is small
(the dictionaries, the language helpers, the store links, `robots.txt`), and its pages are rendered
by the page specs.

<!-- prometeo:end landing -->
<!-- prometeo:begin site -->

The portfolio site (`apps/site/vitest.config.ts`): 100 % of every kind. Its TypeScript is small
(the dictionaries, the language and address helpers, the project rules, `robots.txt`), and its
pages are rendered by the page specs.

<!-- prometeo:end site -->
<!-- prometeo:begin audit -->

Audit Hub (V8, each package's `vitest.config.ts` or `vite.config.ts`):

| Package                   | Lines | Statements | Functions | Branches |
| ------------------------- | ----- | ---------- | --------- | -------- |
| `apps/audit-api`          | 95 %  | 94 %       | 91 %      | 87 %     |
| `apps/audit-panel`        | 95 %  | 93 %       | 93 %      | 87 %     |
| `packages/audit-contract` | 97 %  | 96 %       | 94 %      | 90 %     |
| `packages/audit-nestjs`   | 99 %  | 99 %       | 99 %      | 98 %     |

The connectors of the clients (the web app's, the mobile app's) hold 100 % on every measure.

The API's measures the logic (services, guards, pipes, filters, utilities); its controllers,
modules and entry points are left to the integration and browser suites.

<!-- prometeo:end audit -->

## Performance budget

`pnpm perf:check`, after `pnpm build` (in `pnpm verify` and CI's "Build and budgets" job), fails
when a build outgrows its budget. Every web build is measured file by file, in gzip kB (what
browsers download), the bundler's files and those copied from `public/` alike, against its
`performance-budget.json`; a budget whose pattern matches no file fails too (`NO MATCH`), so a
renamed chunk cannot slip out of its budget. Every stylesheet is read as a browser tokenizes it,
for what the web server's Content-Security-Policy refuses: an `@import`, a `url()` or an
`image-set()` candidate from another origin (a web font's stylesheet: self-host it), or a `data:`
URL that is not an image. The preview servers send no CSP: only this check sees these before
production.

A budget is raised in a reviewed pull request that says why, never to make a build pass. Each
project sets its own from its targets (device class, network, Core Web Vitals goals).
<!-- prometeo:begin api,audit -->

Load testing of an API is optional and project-specific: [load-testing.md](load-testing.md).
<!-- prometeo:end api,audit -->
<!-- prometeo:begin web -->

The web app (`apps/web/performance-budget.json`), its measured build rounded up: the initial
JavaScript 111 kB, the lazy error tracking chunk 35 kB, the lazy Web Vitals chunks 5 kB, the lazy
account and admin pages 13 kB, all JavaScript 160 kB, CSS 5 kB. The initial JavaScript is what
`index.html` loads before the app starts: its entry script and every chunk it preloads, so code the
bundler moves into a shared chunk still counts, whatever its name. A page that is not needed at
start is a lazy route (`apps/web/src/router.tsx`).

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

The public site (`apps/landing/performance-budget.json`): 0 kB of JavaScript (the pages are HTML
and CSS; a script added to one, from `public/` too, fails the check until a reviewer raises the
budget on purpose) and 6 kB of CSS. Astro writes no processed script into a page
(`assetsInlineLimit: 0`: it becomes a file the budget counts; an `is:inline` one stays inline), and
the same check reads every built page as browsers with and without JavaScript parse it (parse5,
which follows the HTML standard), for what the web server's Content-Security-Policy refuses: an
inline script or event handler, a `<style>` element or a style attribute, a `javascript:` URL, an
object or an embed, a base or a form pointing elsewhere, a file from another origin, and any of
these in an iframe's `srcdoc`.

<!-- prometeo:end landing -->
<!-- prometeo:begin site -->

The portfolio site (`apps/site/performance-budget.json`): 0 kB of JavaScript (no page runs a
script, and its Content-Security-Policy says `script-src 'none'`), 8 kB of CSS and 240 kB of fonts
(its two variable typefaces, served by the site itself). The same check reads every built page for
what that policy refuses: anything inline, anything from another origin.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

The mobile app (`apps/mobile/bundle-budget.json`, checked by
`apps/mobile/scripts/check-bundle-size.mjs`): the Hermes bundle and its assets per platform
([performance.md](performance.md#bundle-budget)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

The Audit Hub panel (`apps/audit-panel/performance-budget.json`): the initial JavaScript 110 kB,
error tracking 35 kB, Web Vitals 5 kB, the account and admin pages 15 kB, the second factor's step 3 kB, the
admin pages of Audit Hub 66 kB, their charts 2 kB, all JavaScript 230 kB, CSS 5 kB. The file's
`$comment` records each raise and why.

<!-- prometeo:end audit -->

## End-to-end

End-to-end tests run what ships, built, against a real API and its database where the app has
one: the browser suites
with Playwright ([below](#browser-end-to-end)).
<!-- prometeo:begin mobile -->

The mobile app's flows run with Maestro on an emulator or a simulator
([below](#mobile-end-to-end)).

<!-- prometeo:end mobile -->

### Browser end-to-end

`pnpm test:e2e` runs Playwright (`e2e/playwright.config.ts`) with one suite per folder of `e2e/`,
each with the servers it needs, which Playwright starts and stops; a project keeps the suites of
its apps. The suites:
<!-- prometeo:begin landing -->

- **`landing`** (`e2e/landing/landing.e2e.ts`): the built site on its preview server,
  `http://localhost:4370`, as visitors and search engines see it: the home page and its way into
  each client the project has, both languages, the privacy and account deletion pages, the skip link, the
  not-found page, `robots.txt` and the sitemap.

<!-- prometeo:end landing -->
<!-- prometeo:begin site -->

- **`site`** (`e2e/site/site.e2e.ts`): the built portfolio site on its preview server,
  `http://localhost:4371`: the home page and its way into the work, a project and the next one,
  the work index, both languages, the email link, the skip link, the sample site kept out of search
  results, and every page running no script and loading nothing from another origin.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

- **`app-links`** (`e2e/landing/app-links.e2e.ts`): the public web image a project without a web
  app gets (landing and open-in-app page), built from `deploy/web-image/Dockerfile` and run with a
  made-up app identity on `http://localhost:8092` (`E2E_WEB_IMAGE_PORT` moves it;
  `e2e/support/web-image.ts`): the link files, an emailed link opened without the app (the
  open-in-app page at the link's address, its token kept out of every request), the security
  headers, the API's envelope while the API is down, the release served. It needs Docker: the
  image builds on the first run (minutes) and from Docker's cache after.

<!-- prometeo:end mobile -->
<!-- prometeo:begin web -->

- **`web`** (`e2e/web/`): the built web app on its preview server, `http://localhost:4173/app/`,
  with `/api` forwarded to the built product API on port 3100: sign-in and its errors, sessions
  across a reload and across tabs, the admin area, password recovery and change, sign-up, the
  change of email, invitations, account deletion.

<!-- prometeo:end web -->
<!-- prometeo:begin audit -->

- **`audit`** (`e2e/audit/`): the built panel on its preview server, `http://localhost:4273`, with
  `/api` forwarded to Audit Hub's built API on port 3300: sign-in with the second factor (its
  set-up and a recovery code), the panel closed to members, accounts (invitations, disabling,
  removal, email and password), an application registered and its events in the explorer, an
  alert arriving live.

<!-- prometeo:end audit -->

`E2E_SUITES` (comma-separated) runs some suites only, and starts only their servers:

```sh
pnpm exec playwright install chromium   # once: the browser
pnpm test:e2e                           # every suite of this project, its apps built first
E2E_SUITES=<suite>,<suite> pnpm test:e2e
```

<!-- prometeo:begin api,audit -->

The suites with an API need PostgreSQL and Mailpit first: `pnpm services:up`.
<!-- prometeo:end api,audit -->

The suites serve each app's build (its `dist/`): `pnpm test:e2e` (`scripts/e2e.mjs`) first builds,
with Turborepo, the apps the selected suites serve and what they import, and replays the cache when
nothing changed, so a suite never tests a previous build. A name that is not a suite of this project
fails at once (`E2E_SUITES: no suite <name> in this project (<the suites>)`). Results go to
`test-results/` and the HTML report to `playwright-report/`, at the repository root; a failure
keeps its trace and screenshot. In CI, `forbidOnly` refuses a committed `test.only`, and a failed
test is retried up to twice ([Flaky tests](#flaky-tests)).
<!-- prometeo:begin web,audit -->

**The suites with an API** prepare `<db>_e2e` on the server the API's `DATABASE_URL` points to
(created when missing, migrated, emptied and seeded with the development accounts on every run),
then run the **built** API on it in production mode, with links in messages pointing at the
preview server. The suites run with one worker: one database, so tests never see each other's
writes mid-run. A spec that changes an account creates its own (`support/accounts.ts` in the
suite's folder, through the built `user:create` CLI, a new address per attempt), so the seeded
accounts other specs sign in with never change. Every spec imports `test` from
`e2e/support/fixtures.ts`, which gives each test its own client address (`X-Forwarded-For` from
the benchmarking range, trusted from the preview server's proxy on loopback only): the per-IP
limits apply per test, as they do per person. The email flows (`with email`) read their links
from Mailpit (`MAIL_TEST_SMTP_URL` and `MAILPIT_TEST_URL`, or the API's `.env`): without Mailpit
they are skipped locally; in CI a missing Mailpit fails the run.

<!-- prometeo:end web,audit -->

In CI, each suite runs in a job of its own, which uploads the report and the traces of a failure:
<!-- prometeo:begin landing,mobile -->

- "End-to-end tests (public site)": the public suites the project has, after
  `pnpm --filter landing build`: `landing`, and `app-links` with the mobile app (its web image's
  base images come from the mirror, `TOOL_IMAGE_MIRROR`).

<!-- prometeo:end landing,mobile -->
<!-- prometeo:begin web -->

- "End-to-end tests (web app)": `E2E_SUITES=web`, with PostgreSQL and Mailpit as services, after
  building the API and the web app.

<!-- prometeo:end web -->
<!-- prometeo:begin audit -->

- "End-to-end tests (Audit Hub panel)": `E2E_SUITES=audit`, with PostgreSQL and Mailpit as
  services, after building Audit Hub's API and panel.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- "End-to-end tests (portfolio site)": the `site` suite.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

### Mobile end-to-end

[Maestro](https://maestro.mobile.dev) drives a **release build of the `e2e` variant**: the same
optimized JavaScript and native code as production, with its own application id
(`com.example.templateapp.e2e`), plain HTTP allowed to `localhost:4010` only, and OTA updates off.
It runs against the real API with PostgreSQL, Redis and Mailpit, seeded (`pnpm db:seed`), through
the **e2e proxy** on `localhost:4010` (`apps/mobile/scripts/e2e-proxy.mjs`): the proxy passes
every request and every answer through unchanged, and fails on demand what a healthy API never
fails (failures on demand, below). The API is the app's only backend
([adr/0013-real-api-only.md](adr/0013-real-api-only.md)). `pnpm test:e2e:mobile` and
`pnpm test:e2e:mobile:stack` start the proxy (in front of `http://127.0.0.1:3070`, the API of
`pnpm dev`), check that the API answers, run Maestro and stop the proxy with it; its log is
`apps/mobile/.maestro/results/e2e-proxy.log` (`results/stack/` for the stack suite). Two suites
run on that build:

- **the main suite** (`apps/mobile/.maestro/flows/`, `pnpm test:e2e:mobile`): the app's critical
  journeys, with failures on demand;
- **the stack suite** (`apps/mobile/.maestro/stack/`, `pnpm test:e2e:mobile:stack`): the account
  journeys that need email, with the links read from Mailpit.

The main suite's flows (run in order by `apps/mobile/.maestro/config.yaml`, each continuing the
previous one's state like a user's first session):

| Flow                          | Covers                                                                                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `01-onboarding-and-sign-in`   | clean install, onboarding, on-device validation, wrong password, too many attempts (429), a connection dropped before the answer, sign-in                                                                    |
| `02-session-survives-restart` | the session restored from secure storage after the app is killed                                                                                                                                             |
| `04-server-errors`            | a 5xx when the app starts: the home screen's error state after the automatic retries, and a retry that recovers                                                                                              |
| `05-offline`                  | airplane mode: the offline banner (below the status bar) over the data the app has, in every tab, gone once the device is back online                                                                        |
| `06-session-ends`             | the server expires the access token (renewed, and the refused password change sent again with its body), revokes the session in use (sign-in screen with the reason), and revokes it while the app is closed |
| `07-deep-links`               | an accepted link opens its screen; an unknown route or one the allowlist refuses lands on home; a link that starts the app opens its screen with the home screen below it                                    |
| `08-sign-out`                 | sign-out with confirmation, still signed out after a restart, and a link into the app lands on sign-in                                                                                                       |

The stack suite is one flow, `apps/mobile/.maestro/stack/account-journeys.yaml`, run after the
main suite: it starts from a clean install, signs up a new address on every run, and runs the
journeys of `stack/journeys/` in order on that account as subflows (Maestro keeps the values a
flow sets, such as the address and the password, only within one flow and the flows it runs):

| Journey                | Covers                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `01-sign-up`           | sign-up from the sign-in screen, the link from the email opened on the phone, the password chosen then, the account signed in |
| `02-change-email`      | a change of email from Settings, confirmed from the link to the new address; every session ends; sign-in with the new address |
| `03-password-recovery` | signed out, a link asked from sign-in, a new password chosen on the phone, sign-in with it                                    |
| `04-delete-account`    | deletion from Settings with the password and the destructive confirmation; the account can no longer sign in                  |

`apps/mobile/.maestro/scripts/mailpit-link.js` reads the newest message to an address from
Mailpit's API at `MAILPIT_URL`, Mailpit's web port (8070 unless `MAILPIT_UI_PORT` of the root
`.env` moves it; pass it with `-e MAILPIT_URL=http://localhost:8070`), and hands the flow its link,
rewritten to the e2e variant's scheme (the e2e build claims no https domain; the token travels in
the fragment either way). `stack/helpers/open-emailed-link.yaml` looks once a second, for up to 30
seconds: the API's outbox sends within a few. The API sends an address one message a minute at
most and holds back the rest: before asking for another message to an address that just got one,
`stack/helpers/wait-for-mail-window.yaml` waits out that minute.

**Failures on demand.** The e2e proxy fails when a flow asks it to, through control endpoints
outside the contract (listed at the top of `apps/mobile/scripts/e2e-proxy.mjs`), which
`apps/mobile/.maestro/scripts/e2e-proxy.js` calls from a flow:

- a status for one route (429, a 5xx, or no answer at all), answered by the proxy instead of the
  API until the faults are cleared;
- expiring every session: the access tokens issued so far reach the API replaced with one it never
  issued, so the API refuses them (401) and the app renews its session with the API;
- revoking every session: the proxy ends every session it has seen on the API (a logout of each
  refresh token) and expires their access tokens, so the API refuses the app's next request and
  then its renewal.

Every 401 and every refused renewal comes from the API. The same endpoints show an error state by
hand while developing: run the proxy on its own (`node apps/mobile/scripts/e2e-proxy.mjs`, until
Ctrl+C; `E2E_PROXY_PORT` and `E2E_API_URL` move it), point the development build at it
(`EXPO_PUBLIC_API_URL=http://localhost:4010` in `apps/mobile/.env`, `adb reverse tcp:4010 tcp:4010`,
`pnpm start` again), then:

```sh
curl -X POST localhost:4010/__e2e/faults -d '{"route":"GET /api/users/me","status":503}'
curl -X POST localhost:4010/__e2e/faults/clear
curl -X POST localhost:4010/__e2e/sessions/revoke   # the app's session ends at its next request
```

A failure goes into a flow when only a device can prove it: the device's network stack, its
connection state, the release build's request replay. Where the stubbed `fetch` of a Jest test
proves it as well, the Jest test is the better place (milliseconds, and exact about what was
sent):

| Failure                                            | Proven by                                                                                                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wrong password, too many attempts (429), no answer | `01-onboarding-and-sign-in`; `SignInScreen.int.spec.tsx` (wrong password, field errors, offline)                                                                           |
| Offline, back online                               | `05-offline`; `query.spec.ts` (online and focus wiring), `components.spec.tsx` (offline banner), `session.spec.ts` (offline restore)                                       |
| Session expired or revoked while in use            | `06-session-ends`; `http.spec.ts` (one replay after a 401), `session.spec.ts` (shared renewal, refused renewal), `navigation.int.spec.tsx` (sign-in once the session ends) |
| Server errors (5xx)                                | `04-server-errors`; `home.int.spec.tsx` (error with a retry that recovers)                                                                                                 |
| Unknown or hostile link                            | `07-deep-links`, `08-sign-out`; `links.spec.ts` (the allowlist), `routes.spec.tsx`, `navigation.int.spec.tsx`                                                              |
| App killed and restored                            | `02-session-survives-restart`, `06-session-ends`, `07-deep-links`, `08-sign-out`; `session.spec.ts`                                                                        |
| A response that breaks the contract                | `unwrap.spec.ts`, `session.spec.ts`: the API answers by the contract it generates, so only a stubbed `fetch` breaks it on purpose                                          |

**In CI**: the "E2E (Android)" workflow (`.github/workflows/e2e-android.yml`) builds the APK with
Gradle, starts the API with its services (`pnpm services:up`, the migrations, `pnpm db:seed`, the
built API in development mode, as `pnpm dev` runs it, on the port of `apps/api/.env`) and an
Android emulator, and runs the main suite, then the stack suite, each through the e2e proxy
(`pnpm test:e2e` and `pnpm test:e2e:stack` in `apps/mobile`, the device's `localhost:4010`
forwarded to it), on every pull request that touches the app or the API; screenshots, logs, the
proxy's log and JUnit reports are uploaded. The API runs in development mode because the `stack`
profile of `docker-compose.yml` runs it in production mode, which refuses an SMTP server without
TLS and so sends no email to Mailpit. The NDK React Native builds with (`ndkVersion` in
`apps/mobile/node_modules/react-native/gradle/libs.versions.toml`) is not on the runner image: the
workflow installs it with `sdkmanager` before the build, verified and with retries. The emulator
is a current phone (the `pixel_7` profile: 1080 × 2400 at 420 dpi): on the small default profile,
an element drawn under the status bar still showed below it, and its flow passed. It runs the
Android version the app targets (API 36, React Native's `targetSdk`) with the AOSP system image
(`target: default`), without Google Play services: no flow needs them, and on a fresh Google image
they spend the first minutes syncing and restarting processes, which cut Maestro's connection to
the device mid-flow (`DeviceServerDiedException`). A flow that needs them (push notifications, for
example) needs the `google_apis` image and a wait for the device to settle.

The build is the slow part, and is kept short:

- **One architecture**, the emulator's (`x86_64`): a quarter of the native code of a store build.
- **No lint vital checks** (`-x lintVitalRelease`): they analyse every module for minutes, and the
  store builds on EAS still run them.
- **Caches, saved from `main` and read by pull requests:** Gradle's dependencies, wrapper and build
  cache (`gradle/actions/setup-gradle`, `--build-cache`), saved even when a build fails; and the C
  and C++ compiles of the native modules (ccache), which Gradle's build cache does not cover. A
  first run downloads and compiles everything (about 20 minutes); later runs reuse what did not
  change. Every step has its own time limit, so a hang fails early.
- **Disk space**: the runner image leaves about 12 GB free, less than the build, its caches and
  the emulator's system image need. The job first removes toolchains it never uses (.NET, Haskell,
  Swift, Boost, CodeQL) and the image's other Android NDKs.
- **Memory for Gradle's JVMs** comes from `apps/mobile/app.config.ts`, written into the generated
  `apps/mobile/android/gradle.properties`, so local builds get it too. Expo's defaults (512 MB of
  metaspace) run out while the release build compiles Kotlin:
  `java.lang.OutOfMemoryError: Metaspace`, then "Gradle build daemon disappeared unexpectedly".

**Locally, Android** (Android SDK with an emulator, JDK 17, Maestro):

```sh
pnpm dev --only api                             # terminal 1: PostgreSQL, Redis, Mailpit, the API on :3070
# terminal 2, with the emulator running:
pnpm db:migrate --app api                       # once, on a new database: its tables
pnpm db:seed --app api                          # before every run: the example accounts
export APP_VARIANT=e2e EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_API_URL=http://localhost:4010
pnpm --filter mobile exec expo prebuild --platform android --clean --no-install
(cd apps/mobile/android && ./gradlew assembleRelease -PreactNativeArchitectures=x86_64)
adb reverse tcp:4010 tcp:4010                   # the emulator's localhost:4010 → the e2e proxy
adb shell settings put secure stylus_handwriting_enabled 0   # see below
adb shell settings put global hide_error_dialogs 1           # see below
adb shell 'am force-stop "$(cmd package resolve-activity --brief -c android.intent.category.HOME -a android.intent.action.MAIN | tail -n 1 | cut -d/ -f1)"'
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
pnpm test:e2e:mobile                            # the proxy in front of the API, then the flows
```

`pnpm db:seed` resets the example accounts (name, role, password), so every run starts from the
same accounts. The variables are exported for both commands: `./gradlew` bundles the JavaScript,
with the same configuration as the prebuild. In PowerShell use `$env:APP_VARIANT='e2e'` and so on.
Afterwards `apps/mobile/android/` holds the `e2e` variant: `pnpm prebuild` before going back to
`pnpm android`. Local requirements that CI (Linux) already meets:

- **JDK 17**, the version React Native supports: with JDK 24 or newer, the native modules' CMake
  configuration fails on a "restricted method" warning.
- **Stylus handwriting off on the emulator** (the first `adb shell settings` line): on recent
  Android images, Gboard's stylus tutorial can open over the keyboard and swallow the text Maestro
  types.
- **Error dialogs off on the emulator** (the second `adb shell settings` line): a slow emulator can
  leave a system process unresponsive for a while, and its "isn't responding" dialog covers the app.
  Without dialogs, Android kills the process that stopped responding instead: an app that stops
  responding still fails its flow. The setting does not close a dialog already on the screen, so
  the next line restarts the launcher (the HOME app): ending its process closes its dialogs.
- **On Windows**, more requirements (the C++ parts of the native modules are compiled with CMake
  and ninja):
  - a short project path (for example `C:\dev\<app>`) with Windows long paths enabled: CMake
    refuses object files whose full path exceeds 250 characters ("CMAKE_OBJECT_PATH_MAX"
    warnings, then a "broken" C++ compiler check);
  - a `node_modules` without directory junctions: with pnpm's isolated layout, ninja loops on
    "manifest 'build.ninja' still dirty after 100 tries". Set the user environment variable
    `pnpm_config_node_linker=hoisted` on that machine and run `pnpm install` again. Nothing changes
    in the repository, and CI keeps checking the isolated layout;
  - or avoid all of this: build in WSL 2, or with EAS (`eas build --profile e2e --platform android`
    in `apps/mobile`), and run only the emulator and Maestro on Windows.

**On an Android phone** instead of an emulator: USB debugging on, the phone connected (`adb devices`
lists it) and unlocked, and the release build for its architecture, `arm64-v8a` on almost every
phone (`-PreactNativeArchitectures=arm64-v8a`); `adb reverse` gives the phone the same
`localhost:4010`. Leave out the two `adb shell settings` lines and the launcher restart, which are
for emulators. On a machine short of memory, build with `--max-workers=2`: in parallel, the Kotlin
compiler and the C++ compilers of the native modules take several gigabytes at once.

**The stack suite locally**, on the same build and with the API still running, after the main suite
(or instead of it): `pnpm test:e2e:mobile:stack -e MAILPIT_URL=http://localhost:8070`. It signs up
a new address on every run, so it needs no seed beyond the first.

**Locally, iOS** (macOS, Xcode, a simulator): build the `e2e` variant for the simulator, with
`APP_VARIANT=e2e` and the variables above,
`pnpm --filter mobile exec expo run:ios --configuration Release`, or `eas build --profile e2e --platform ios` in `apps/mobile`, and install the result; the
simulator reaches the Mac's `localhost` directly. Then, with the API running and seeded,
`pnpm test:e2e:mobile`.

**Writing flows**: target `testID`s (`id:`) and visible text; wait with `extendedWaitUntil`, never
fixed sleeps; keep the seed's accounts (`member@example.com` / `member-password`,
`apps/api/src/seed/seed.ts`) as the fixtures. `maestro studio` inspects the screen and records
commands.

<!-- prometeo:end mobile -->

## Smoke test

`pnpm smoke` checks a deployment, a restored one or a local stack, read-only: it signs nobody in
and writes nothing, so it is safe against production. Every check prints `ok` or `FAIL` with its
reason, and any failure exits 1.

```sh
pnpm smoke --url <public URL> --api <API URL> [--release <commit SHA>] [--require-app-links] [--platform product|audit|site]
```

Either URL may be left out to check one side only. `--release` makes another release a failure, as
the deploy workflows run it after a rollout. What the public URL serves depends on the apps of the
checkout: run it from the commit that was deployed. `--api` checks the API's own probes,
`/api/health/live` and `/api/health/ready` (a `degraded` readiness, an optional dependency down,
passes), from inside the server's network: the probes are not public.
<!-- prometeo:begin site -->

**`--platform site`**: the portfolio site's image, with no API (leave `--api` out). The web
server's health (`/healthz`), the release it serves (`/release.json`), the home page and the
Spanish one (`/es/`), and an unknown address answered 404 with the site's not-found page. After a
deployment of the image: `pnpm smoke --url <address> --platform site --release <commit SHA>`.
GitHub Pages serves no `/healthz`: check a site published there by opening it.

<!-- prometeo:end site -->
<!-- prometeo:begin api -->

**`--platform product`**, the default: the public web image and the product API. Through the public
URL, always: the web server's health (`/healthz`), the release it serves (`/release.json`), an
unknown API path answered in the API's envelope (the web server reaches the API), a route that
reaches its handler (`GET /api/auth/capabilities`), and the probes kept private. Against the local
stack (Compose's `stack` profile): `pnpm smoke --url http://localhost:8090`.

<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

With the public site: the home page with its security headers, its links and share picture on the
deployment's origin, the picture itself (`/og.png`), the Spanish home page (`/es/`) and the
not-found page.

<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

With the web app: its shell at `/app/` with its headers, its runtime configuration
(`/app/app-config.json`, whose release `--release` checks too), and an emailed link's address
(`/app/reset-password`) answered by the shell at that address, without a redirect: the link's token
rides in its fragment.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

With the mobile app: the two link files (`/.well-known/apple-app-site-association` and
`/.well-known/assetlinks.json`), JSON claiming `/app/*`, never a redirect; 404 while the app's
identity is not set, which `--require-app-links` makes a failure. Without the web app, an emailed
link's address answers the open-in-app page, without a redirect.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**`--platform audit`**: Audit Hub's panel image and its API. Through the public URL: the web
server's health, the panel with its security headers, its runtime configuration
(`/app-config.json`, whose release `--release` checks), an unknown API path in the API's envelope,
and the probes kept private. Against the local stack (Compose's `audit-stack` profile):
`pnpm smoke --platform audit --url http://localhost:8091`.

<!-- prometeo:end audit -->

## The repository's own checks

`pnpm test:scripts` runs the tests of the repository's tooling with `node --test`:
`scripts/**/*.test.mjs`, `tooling/**/*.test.mjs` (the `pnpm prometeo` CLI and its markers), and
the `*.test.mjs` next to an app's or a package's scripts. They run the real scripts on real files:
the hooks, the gates, the dependency policy, the deployment scripts and the development servers.
A script without its test is not done.
<!-- prometeo:begin site -->

The portfolio site's image (its not-found pages, its placeholder origin, its Content-Security-Policy,
its pinned base images): `scripts/site-image.test.mjs`.
<!-- prometeo:end site -->
<!-- prometeo:begin landing,web,audit -->

The nginx images' configuration checks: `scripts/validate-runtime-config.test.mjs`.

<!-- prometeo:end landing,web,audit -->
<!-- prometeo:begin landing,web -->

The public web image's routes against the apps it serves: `scripts/web-server-routes.test.mjs`.

<!-- prometeo:end landing,web -->
<!-- prometeo:begin mobile -->

The mobile app's link files and the web image's answers at its links:
`scripts/app-links.test.mjs`; the e2e proxy: `apps/mobile/scripts/e2e-proxy.test.mjs`.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

`pnpm connector:check` (CI's "Connector check" job) installs Audit Hub's connectors into this
repository's own product apps, as `pnpm connector add` installs them in a project, in a throwaway
copy of the repository: the API's connector, the web app's and the mobile app's, whichever apps
the project has. It regenerates the contract and the clients' types there, then runs each app's
lint, typecheck and tests with coverage, with that app's own thresholds. It runs every step, then
prints a summary (`ok` or `FAIL` per app and step) and exits 1 when one failed. With Audit Hub
alone, it has nothing to check.

```sh
pnpm connector:check                       # every connector whose app this project has
node scripts/connector-check.mjs --kind api,spa,expo --keep   # some kinds; keep the copy to inspect
node scripts/connector-check.mjs --integration                # also the API's integration suite (DATABASE_URL)
```

`--integration` fails until the product API records the flows the connector's own integration
spec expects: that wiring is left to each project
([connection-guide.md](audit/connection-guide.md)). The decision:
[ADR 0017](audit/adr/0017-check-the-connectors-against-the-product-apps.md).

<!-- prometeo:end audit -->
<!-- prometeo:begin template -->

`pnpm profiles:check` (CI's "Profiles" workflow) proves that every profile a project can be
created with keeps working: for each one, a throwaway copy of the repository is shaped with
`pnpm prometeo init`, installed, and put through the gates that need no services: the
consistency check (`pnpm prometeo check`), the docs' links (`pnpm docs:check`), `pnpm lint`,
`pnpm typecheck`, `pnpm test` and `pnpm test:scripts`. A profile stops at its first failing gate, and the summary says which
(`FAILED at <gate>`). A marker in the wrong place, an import of a dropped app or a test that
assumed every app was there fails here, not in the first project that hits it. Only the template
has this check.

```sh
pnpm profiles:check                               # every profile but full (minutes each)
node scripts/ci/profiles.mjs --profile web,audit --keep   # some profiles; keep the copies to inspect
pnpm prometeo check --all                         # the consistency check of every target set (seconds each)
```

Both this check and `pnpm connector:check` install copies of the repository, about a gigabyte
each: they go to `~/.cache/prometeo/` (`$XDG_CACHE_HOME/prometeo/`, or `PROMETEO_WORK_DIR`), on
disk, and not to the system's temporary folder, which many Linux systems keep in memory. A copy is
deleted when its check ends, unless `--keep`.

<!-- prometeo:end template -->

## Manual testing on devices

Automated tests do not replace a person using the product on real hardware before a release. The
[Definition of Done](definition-of-done.md) lists what each change is checked against; before a
release, also:
<!-- prometeo:begin web -->

- **The web app**: a current desktop browser of each engine (Chromium, Firefox, Safari) and a
  phone's browser; keyboard only (every control reachable, the focus visible); a screen reader;
  200 % zoom; a slow or lost connection (the browser's network throttling, offline during a
  request).

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

- **The public site**: both languages, on a phone and a desktop, with the browser's JavaScript off
  (the pages need none).

<!-- prometeo:end landing -->
<!-- prometeo:begin site -->

- **The portfolio site**: both languages, on a phone and a desktop, light and dark, with reduced
  motion on and off, the browser's zoom at 200 %, and every project's cover where it shows.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

- **The mobile app**: release builds on a small Android phone and a recent iPhone; the largest font
  size, dark mode, TalkBack and VoiceOver; a slow or lost connection (airplane mode during a
  request), backgrounding during a request, rotating if supported. The accessibility pass follows
  [accessibility.md](accessibility.md#manual-testing).

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

- **The Audit Hub panel**: a current desktop browser of each engine (Chromium, Firefox, Safari),
  signed in with a real authenticator app (the second factor); the live alerts with the browser's
  notifications allowed, then refused.

<!-- prometeo:end audit -->

## Upgrade testing

When a new version ships, people keep running what they already have for a while, and it must keep
working with what changed:
<!-- prometeo:begin api -->

- **The product API** serves the clients already out there, not only the ones built from the same
  commit: contract changes stay additive, and an incompatible one goes to a new route
  ([api-conventions.md](api-conventions.md#versioning-and-compatibility)). During a deployment,
  the old and the new API share one database, so every migration suits both
  ([database.md](database.md#expand-and-contract)).

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- **The web app**: a tab opened before a deployment keeps running the previous build until it
  reloads, against the new API. Use one through a deployment of the change (or a run of the new
  API locally): its requests still succeed, or fail with a message the user can act on.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **The mobile app**: users upgrade from whatever store version they have, with their data on the
  device. Before a store release, and before an OTA update that changes stored data, the checklist
  of [releases.md](releases.md#upgrade-testing): the session and the stored data survive, links and
  notifications still open the right screens.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

- **Audit Hub**: connected applications keep the connector version they installed, and send to the
  new Audit Hub with it; [contract.md](audit/design/contract.md#versions-and-compatibility) says
  what each side keeps accepting.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **The portfolio site**: a page already open keeps the styles and pictures it loaded, whose names
  change with each build; a published project keeps its file name, which is its address in the
  links people saved and shared.

<!-- prometeo:end site -->

## Flaky tests

A test that sometimes fails is a defect: fix it or delete it, never retry it into passing. In CI,
Playwright retries a failed test up to twice (`retries` in `e2e/playwright.config.ts`); a test that
passes on a retry is marked flaky in the report: fix it as if it had failed. Usual causes:

- an assertion before the data arrives: wait for it (`findBy*` or `waitFor` in Testing Library,
  `await expect(locator).toBeVisible()` in Playwright), never with a fixed sleep;
- a missing `await` on an interaction or a render;
- state leaking between tests: a store, a stub of `fetch`, a database row, a cookie; each test
  creates what it needs and leaves nothing behind;
- real timers in time-dependent logic: fake timers in the tests that need them, restored at the
  end;
- in the integration and browser suites, data another spec wrote: each spec uses its own
  addresses, key prefix and accounts.
  <!-- prometeo:begin mobile -->
- In Jest for the mobile app: RNTL 14 is async (`await render(...)`, `await user.press(...)`);
  the mocked storage is reset in `apps/mobile/src/test/setup.ts`, and a spec resets the stores it
  uses, as in `usePreferences.setState(DEFAULT_PREFERENCES)`.
- In Maestro: a fixed wait instead of `extendedWaitUntil`, or a flow that depends on data another
  flow did not create.
  <!-- prometeo:end mobile -->
