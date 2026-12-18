# Instructions for AI coding agents

This file is the shared context for every agent (Claude Code reads it through `CLAUDE.md`; Codex,
Cursor and other tools read `AGENTS.md`). Tools with their own rules files should point them here
instead of copying it.

## What this repository is

A pnpm + Turborepo monorepo created from Prometeo ([docs/monorepo.md](docs/monorepo.md)). It keeps
the targets listed in `prometeo.json`; the apps live in `apps/` (package names are the folder
names), the libraries in `packages/` (`@prometeo/*`), and the root holds the repository's tooling
(hooks, gates, CI, supply-chain settings) and runs every command. Paths below start at the
repository root.

<!-- prometeo:begin api -->

- **`apps/api`** (package `api`): the product's NestJS API on PostgreSQL. Identity (sessions for
  browsers on `/api/auth/*` with an httpOnly refresh cookie, for phones on `/api/mobile/*` with the
  refresh token in the body, each session bound to its client), roles, invitations, users, account
  deletion, push notifications. Prioritize correctness, authorization and backwards compatibility
  with the clients already deployed or installed. It generates `openapi/api.json`.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- **`apps/web`** (package `web`): the React SPA (Vite, React Router) served under `/app/`, on the
  same origin as the API. Prioritize accessibility, the session's safety in the browser and the
  bundle budget.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **`apps/mobile`** (package `mobile`): the Expo / React Native app for Android and iOS, released
  through the stores. Prioritize mobile-first patterns, performance, accessibility and
  cross-platform behavior.

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

- **`apps/landing`** (package `landing`): the public site, static Astro pages in English and
  Spanish with no client JavaScript.

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

- **Audit Hub**: `apps/audit-api` (package `audit-api`, its NestJS API and its own database),
  `apps/audit-panel` (package `audit-panel`, its admin panel, a React SPA) and `packages/audit-*`
  (the event contract and the connectors other projects install). An independent audit platform:
  prioritize the integrity of the audit log, least privilege for its users and compatibility with
  the connectors already installed. It generates `openapi/audit-api.json`.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **`apps/site`** (package `site`): a static portfolio for a person or a small studio, Astro pages
  in English and Spanish with no client JavaScript, published on GitHub Pages or served by its own
  nginx image. A project of its own, unrelated to the product and to Audit Hub. Prioritize
  accessibility, the Content-Security-Policy and the page budgets.

<!-- prometeo:end site -->

## Read first

[docs/engineering-standards.md](docs/engineering-standards.md), then the doc for the area you
touch. [docs/how-to.md](docs/how-to.md) has the recipe for the usual changes (a table, an API
module, a screen, a variable, a role, a dependency); [docs/testing.md](docs/testing.md) every
suite; [docs/troubleshooting.md](docs/troubleshooting.md) the errors and their fixes;
[docs/manual.md](docs/manual.md) every command. A change is done when it meets
[docs/definition-of-done.md](docs/definition-of-done.md).

- The monorepo, its targets and markers: [docs/monorepo.md](docs/monorepo.md).
  <!-- prometeo:begin api,audit -->
- The APIs: [docs/architecture.md](docs/architecture.md),
  [docs/api-conventions.md](docs/api-conventions.md), [docs/authorization.md](docs/authorization.md),
  [docs/database.md](docs/database.md), [docs/error-handling.md](docs/error-handling.md),
  [docs/security.md](docs/security.md), [docs/observability.md](docs/observability.md),
  [docs/environment.md](docs/environment.md).
- The servers: [docs/deploy-vps.md](docs/deploy-vps.md), [docs/ci-cd.md](docs/ci-cd.md),
  [docs/incident-response.md](docs/incident-response.md), [docs/alerting.md](docs/alerting.md).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- The portfolio site: [docs/site.md](docs/site.md) (running it, making it yours, what its pages
  may load, publishing it); the workflows: [docs/ci-cd.md](docs/ci-cd.md).
  <!-- prometeo:end site -->
- Security and data: [SECURITY.md](SECURITY.md).
  <!-- prometeo:begin mobile -->
- The mobile app: [docs/mobile-architecture.md](docs/mobile-architecture.md) (layers, navigation,
  state, API, auth, storage, errors, native code), [docs/performance.md](docs/performance.md),
  [docs/releases.md](docs/releases.md), [docs/accessibility.md](docs/accessibility.md).
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub: [docs/audit/operations.md](docs/audit/operations.md),
  [docs/audit/security.md](docs/audit/security.md),
  [docs/audit/connection-guide.md](docs/audit/connection-guide.md), its decisions in
  [docs/audit/adr/](docs/audit/adr/).
  <!-- prometeo:end audit -->

When a doc and the code disagree, the code is the source of truth: fix the doc in the same
change.
<!-- prometeo:begin mobile -->

## Expo has changed: do not trust your training data

Expo ships breaking changes every SDK release; APIs you remember may be renamed, moved or removed.
Before writing code that touches an Expo, EAS or React Native API:

1. Read the major version of `expo` in `apps/mobile/package.json` (this template: SDK 58).
2. Use the docs of that version: `https://docs.expo.dev/versions/v58.0.0/` (append `.md` to a docs
   URL for a Markdown version).
3. For anything else, start from `https://docs.expo.dev/llms.txt`, an index of the Expo docs with
   corrections to common LLM misconceptions, and follow it to the page you need. Never answer from
   memory.

Expo's tooling for agents, already configured in this repository:

- **Expo plugin for Claude Code** (Expo Skills: SDK upgrades, EAS, native UI…), enabled in
  `.claude/settings.json`. Install it once: `claude plugin install expo@claude-plugins-official`.
- **Expo MCP server** (`https://mcp.expo.dev/mcp`: live docs, EAS builds and updates), declared in
  `.mcp.json` (Claude Code) and `.cursor/mcp.json` (Cursor); sign in with `/mcp` in Claude Code.
  Codex: `codex mcp add expo --url https://mcp.expo.dev/mcp`.

<!-- prometeo:end mobile -->

## Commands

pnpm only (`pnpm-lock.yaml`); never `npm`, `yarn` or `bunx` for the project. Run commands from the
repository root; `pnpm --filter <package> <script>` runs one package's own script.

```sh
pnpm dev                           # the services the apps need, then every dev server (--only <apps>)
pnpm lint                          # every package's ESLint, then the root's; zero warnings
pnpm typecheck                     # every package, then the tooling
pnpm test                          # every package's unit and component suites
pnpm test:e2e                      # the Playwright suites, their apps built first (E2E_SUITES=<suite>,... for some)
pnpm test:scripts                  # tests of the repository's scripts and of the prometeo CLI
pnpm prometeo check                # nothing refers to a dropped target; markers well formed
pnpm verify                        # the local gates: run before declaring a task done
```

Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before declaring any task done, and
`pnpm verify` before a pull request.
<!-- prometeo:begin api,audit -->

The APIs (PostgreSQL, Redis and Mailpit run in Docker Compose; `pnpm dev` starts them):

```sh
pnpm db:migrate --name <name>      # a migration from schema.prisma, applied, client regenerated (--app with two APIs)
pnpm db:seed                       # the development accounts
pnpm test:integration              # each API against PostgreSQL, Redis and Mailpit (services up)
pnpm contract                      # each API's openapi/*.json, then each client's types
```

Run `pnpm test:integration` too when an API changed.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

The mobile app (EAS CLI is not a project dependency, expo-doctor refuses it: `eas <command>` from a
global install, or `pnpm dlx eas-cli <command>`, run in `apps/mobile`; the CI workflows pin its
version, `EAS_CLI_VERSION`):

```sh
pnpm --filter mobile exec expo install <package>   # ALWAYS to add a dependency to the app: SDK-compatible versions
EXPO_OFFLINE=1 pnpm --filter mobile exec expo install --check   # versions that do not match the installed SDK
pnpm start                         # Metro (needs a development build, not Expo Go)
pnpm android | pnpm ios            # compile and run a development build locally
pnpm prebuild                      # regenerate apps/mobile/android/ and apps/mobile/ios/: after a native change
pnpm expo:doctor                   # expo-doctor
pnpm test:e2e:mobile               # Maestro, on an emulator or simulator, through the e2e proxy
```

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub:

```sh
pnpm db:migrate --app audit-api --name <name>   # its own database
pnpm dev:totp                      # the development accounts' second-factor code
pnpm dev:demo                      # demo data for the panel (pnpm dev running)
pnpm connector:check               # each connector in a copy of the product apps, through their gates
```

<!-- prometeo:end audit -->
<!-- prometeo:begin template -->

This copy is the template itself, with every target: a change must hold for every profile
(`pnpm prometeo profiles`: `web`, `app`, `platform`, `landing`, their `-landing` and `-audit` sets,
`audit`, `site`) and every other set the requirements allow. Check what a profile would leave
behind with `pnpm prometeo check --profile <profile>`, every set with `pnpm prometeo check --all`
(seconds), and every profile's gates with `pnpm profiles:check` (slow: it installs a copy per
profile). What only the template
needs goes in a `template` block or in `TEMPLATE_ONLY` of the registry
([CONTRIBUTING.md](CONTRIBUTING.md#changing-the-template-itself)).

<!-- prometeo:end template -->

## Rules

### Everywhere

- **The task contract.** A package exposes whichever of `generate`, `build`, `typecheck`, `lint`,
  `test`, `test:coverage`, `test:integration` and `perf:check` apply, under those names; the root
  runs them with Turborepo (`turbo.json`). A new package declares its dependencies on others as
  `workspace:*` and never imports an app.
- **Dependencies** go to the package that uses it (`pnpm --filter <package> add <dependency>`), the
  repository's tooling to the root (`pnpm add -D -w <dependency>`). One that another package
  already uses is declared once in the catalog of `pnpm-workspace.yaml` and as `catalog:` in each
  `package.json` (`pnpm deps:check` fails otherwise; `node scripts/catalog.mjs --write` moves it).
  Justify every new dependency in the pull request.
- **Lint per package**: each package has its own `eslint.config.mjs`, composed from
  `@prometeo/eslint-config`; change a rule there, not at the root. Never weaken a rule to pass.
- **Profile-aware tooling**: a script or workflow never assumes an app exists; it asks
  `scripts/lib/workspace.mjs` (`hasApp`, `apps`, `appHasScript`).
- **Target markers**: content of a shared file that applies to some targets only goes between
  `prometeo:begin <targets>` and `prometeo:end <targets>` lines in the file's comment syntax, in
  the layout docs/monorepo.md gives for Markdown; a file of one target goes in `OWNERSHIP` of
  `tooling/prometeo/targets.mjs` ([docs/monorepo.md](docs/monorepo.md#target-markers)).
  `pnpm prometeo check` must pass.

<!-- prometeo:begin api,audit -->

- **Configuration**: an API reads `process.env` only in its `src/env/env.ts` (lint rule); a new
  variable goes in its `src/env/env.schema.ts`, its `.env.example` and docs/environment.md.
  Optional integrations keep working when unconfigured.
- **The APIs generate their contracts**: change the controllers and Zod schemas, run
  `pnpm contract`, commit `openapi/*.json` and the clients' `src/api/schema.d.ts`; never edit
  either by hand. Contract changes are additive ([docs/api-conventions.md](docs/api-conventions.md)).
- **API modules**: Zod schemas in `dto/` with bounds, `@ZodBody`/`@ZodQuery`/`@ApiData`/`@ApiErrors`
  on handlers, `@Auth(...)` on every non-public route, ownership checks in the service's query
  (another user's record answers 404), `fieldError()` for a 400 about one field, an explicit
  `select` on every query, bounded lists ([docs/authorization.md](docs/authorization.md)).
- **Database**: edit the API's `prisma/schema.prisma`, then `pnpm db:migrate --name <name>`
  (`--app api|audit-api` when the project has both APIs); never
  edit a committed migration; a step that drops or renames what the running version reads needs its
  `-- contract:` reason ([docs/database.md](docs/database.md#expand-and-contract)). No
  `$queryRawUnsafe` / `$executeRawUnsafe` (lint rule).
- **Errors and logs** in the APIs: `new Logger(...)` (redacted output: log ids, never personal
  data) and `errorTracker()` for unexpected errors; external services through
  `createExternalHttpClient`; `CacheService`, `LockService` and `IdempotencyService`, never Redis,
  Sentry or the OpenTelemetry SDK directly (lint rule). Never `console.log`, never tokens, passwords
  or personal data in logs, analytics or error reports.

<!-- prometeo:end api,audit -->

- **Tests** next to the code: `*.spec.ts(x)` for unit and component tests, `*.int.spec.ts` for an
  API's integration tests (the real app over HTTP on PostgreSQL, with the authorization matrix of
  every owned record), `e2e/<suite>/*.e2e.ts` for the browser suites. Never weaken a test, a lint
  rule, a type or a threshold to make a check pass; fix the cause.
- **Git**: branches `<type>/<description>`, Conventional Commits, never push to `main`.
- **Never commit** `.env` files, keystores, certificates, service account keys, tokens or personal
  data. Never weaken a supply-chain or security setting to get past a failure
  (`minimumReleaseAge`, `trustPolicy`, `allowBuilds`, `scripts/dependency-policy.json`, workflow
  `permissions`, pins); a `nosemgrep` or `eslint-disable` needs its reason on the same line and a
  human reviewer.
- **Releases** (builds, store submissions, OTA updates, deployments) are started by people through
  the GitHub workflows, never by an agent.
- **Bilingual docs**: `docs/manual.md`/`docs/manual.es.md`, `docs/step-by-step.md`/
  `docs/step-by-step.es.md` and `docs/quick-start.md`/`docs/quick-start.es.md` exist in English and
  Spanish: a change to one (a command, a step, a variable) goes to the other in the same change.

<!-- prometeo:begin api -->

### The product API

- Browser sessions live on `/api/auth/*` (refresh token in an httpOnly cookie), mobile sessions on
  `/api/mobile/*` (refresh token in the body, refused to browsers); each session is bound to its
  client and access tokens carry it
  ([docs/adr/0014-one-api-for-browser-and-mobile-sessions.md](docs/adr/0014-one-api-for-browser-and-mobile-sessions.md)).
  `/api/auth/` is for anonymous routes only: a route that needs a session goes elsewhere.
- Nothing ready-made in the database beyond the development accounts: a product feature brings its
  own tables, module and tests ([docs/how-to.md](docs/how-to.md#add-an-api-module)).
- Email and push go through their outboxes, queued in the transaction of the change they report.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

### The web app

- Call the API only through `apps/web/src/api/client.ts` and fold every result with `call()`
  (`apps/web/src/api/errors.ts`); show failures with `describeFailure()`.
- The access token lives in the session module's memory (`apps/web/src/auth/session.ts`): never in
  `localStorage`, `sessionStorage` or a readable cookie. The refresh token is the API's httpOnly
  cookie.
- The browser has no `process.env`: the app's settings come from its runtime configuration
  (`/app/app-config.json`, `apps/web/src/monitoring/runtimeConfig.ts`); a `VITE_*` value is public.
  Sentry only through `apps/web/src/monitoring` (lint rule); `console.warn`/`console.error` only.
- A new screen: a page in `apps/web/src/pages/`, its route under the guard it needs in
  `apps/web/src/router.tsx` (lazy when few visits need it), its pattern in the API's Web Vitals
  routes, a component test with `fetch` stubbed. The bundle stays within
  `apps/web/performance-budget.json` (`pnpm perf:check`).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

### The mobile app

- **Native projects are generated.** `apps/mobile/android/` and `apps/mobile/ios/` are produced by
  `expo prebuild` (Continuous Native Generation) and never committed or edited by hand. Configure
  native behavior in `apps/mobile/app.config.ts` and config plugins
  ([native code](docs/mobile-architecture.md#native-code)).
- **No Expo Go.** After adding a library with native code, the app needs a new development build.
  A native change also means a new store build: it cannot ship as an OTA update.
- **Dependencies**: prefer Expo SDK modules, then maintained New Architecture libraries
  (reactnative.directory). Add with `pnpm --filter mobile exec expo install`, and never pin an
  older version than the SDK expects. `pnpm expo:doctor` must pass.
- **Routes** live in `apps/mobile/src/app/` (Expo Router): every file there is a route,
  `_layout.tsx` files are navigators. Routes stay thin: they validate parameters and render a
  screen from `apps/mobile/src/features/`. Never navigate after auth events; the `Stack.Protected`
  guards in `apps/mobile/src/app/_layout.tsx` do it.
- **Data**: server data only through TanStack Query hooks in
  `apps/mobile/src/features/<feature>/api.ts`, using `api` from `apps/mobile/src/api/client.ts` and
  `unwrapWith(..., Schema)` (each schema `satisfies` its generated type); never `fetch` directly
  (lint rule), never copy server data into Zustand or React state. The app runs against the real
  API only, locally and in the Maestro flows
  ([docs/adr/0013-real-api-only.md](docs/adr/0013-real-api-only.md)); installed apps keep the old
  contract, so the API's changes stay additive.
- **UI**: components from `apps/mobile/src/ui` only (`Text`, `Button`, `TextField`, `Image`…), theme
  values only (no color literals), every control with an accessible role and label, 48 dp touch
  targets, loading/empty/error/offline states; messages that appear without navigation use
  `AlertText` (announced on both platforms); every new screen goes into
  `apps/mobile/src/a11y.spec.tsx`. Lint enforces the imports;
  [docs/accessibility.md](docs/accessibility.md) has the checklist.
- **Configuration**: the app reads it from `apps/mobile/src/config/env.ts` only; a new variable goes
  in `apps/mobile/src/config/env.schema.ts`, its line in `apps/mobile/src/config/env.ts`,
  `apps/mobile/.env.example` and docs/releases.md#environment-variables. `EXPO_PUBLIC_*` values are
  public: never a secret.
- **Storage**: through `apps/mobile/src/lib/storage` only; credentials in `secureStorage`, nothing
  sensitive in `persistentStorage`, no AsyncStorage. New data the app keeps or sends gets its row in
  the data inventory (SECURITY.md#data-inventory) and, if it belongs to the user, is cleared at
  sign-out.
- **Offline**: online-only writes unless the five requirements of
  docs/mobile-architecture.md#offline are met; never add a generic sync engine.
- **Errors and logs**: `AppError` + `userMessage()` for users, `reportError()` and `logger` for
  developers.
- **Links and notifications** are untrusted input: accepted paths go in
  `apps/mobile/src/lib/links.ts` with a test; a link never performs an action by itself.
- **Tests**: `*.int.spec.tsx` for screen-to-API integration with `fetch` stubbed, queried by role
  and label; Maestro flows in `apps/mobile/.maestro/flows/` for critical journeys.

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

### The landing

- Every text in `apps/landing/src/i18n/en.ts` and `es.ts` in the same change (the build refuses a
  missing one).
- No client JavaScript, no inline style, nothing from another origin: the CSP refuses them and the
  JavaScript budget is 0 kB (`apps/landing/performance-budget.json`).
- Tailwind classes from `apps/landing/src/styles/global.css` only, in Tailwind's order (lint).

<!-- prometeo:end landing -->
<!-- prometeo:begin mobile -->

- The app's links live under `/app/` in three places that change together: the API's
  `APP_BASE_PATH`, `apps/mobile/src/lib/links.ts` and the public web image (`deploy/web-image`);
  tests check they agree.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

### Audit Hub

- It is independent of the product: its own database (`audit`), server, images and contract.
  Never import from the product API or share its tables; `pnpm db:migrate --app audit-api` for its
  migrations.
- The audit log is append-only: its tables (events, catalogs, seals, retention and erasure runs,
  legal holds) refuse UPDATE, and DELETE outside the database's own retention and erasure
  functions, through a trigger and the runtime role's grants
  ([ADR 0007](docs/audit/adr/0007-make-audit-tables-append-only-with-retention-in-the-database.md)).
  Never write code that updates or deletes them, or that widens those grants.
- Every account signs in with a second factor; sensitive actions ask for a recent authentication.
  Never add a route that skips either.
- The event contract (`packages/audit-contract`) and the connectors (`packages/audit-nestjs`,
  `-web`, `-expo`) are installed as source in other projects: keep them compatible with the
  versions already installed, and run `pnpm connector:check` after changing a connector, the
  contract or a product app a connector goes into.
- The panel follows the web app's rules: the API through `apps/audit-panel/src/api/client.ts` and
  `call()`, the access token in memory, Sentry through `src/monitoring` only.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

### The portfolio site

- Every text in `apps/site/src/i18n/en.ts` and `es.ts` in the same change, and every published
  project in both languages under `src/content/work/<language>/` with the same file name (the
  build refuses a missing one).
- No client JavaScript, no inline style, nothing from another origin: the Content-Security-Policy
  (`script-src 'none'`) refuses them and the JavaScript budget is 0 kB
  (`apps/site/performance-budget.json`). Motion is CSS only, and still under
  `prefers-reduced-motion`.
- Tailwind classes from `apps/site/src/styles/global.css` only, in Tailwind's order (lint); the
  look changes through the tokens at the top of that file.
- Covers committed already compressed (WebP or AVIF, about 2000 px wide): no image optimizer runs
  at build time, and the build refuses one narrower than 1600 px.
- `SAMPLE` in `src/lib/site.ts` stays `true` until the sample person and projects are replaced;
  [docs/site.md](docs/site.md) lists every file to change.

<!-- prometeo:end site -->
