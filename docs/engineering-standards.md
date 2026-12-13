# Engineering standards

The rules every change follows, in every app of the repository. Most are enforced by tools (column
"Enforced by"); the rest are checked in review. The reasons and details live in the docs each
section links.

## Language and code

| Rule                                                                                                                                 | Enforced by                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| TypeScript everywhere: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch` | `tsconfig.base.json` and each app's `tsconfig`; `pnpm typecheck`                                          |
| The repository's JavaScript tooling (`scripts/`, `tooling/`) type-checked through JSDoc                                              | `tsconfig.json` (root), `pnpm typecheck`                                                                  |
| No `any`, no unsafe member access or calls, no floating promises, no unnecessary conditions or assertions                            | ESLint `strictTypeChecked` (`@prometeo/eslint-config`)                                                    |
| Type assertions (`as`) only where TypeScript cannot know, with a comment                                                             | review                                                                                                    |
| `===` only (`== null` allowed)                                                                                                       | ESLint `eqeqeq`                                                                                           |
| No `// eslint-disable` without the rules it disables and its reason (`-- why`, same line); unused disables are errors                | ESLint `eslint-comments` (`require-description`, `no-unlimited-disable`), `reportUnusedDisableDirectives` |
| One formatting style: Prettier, single quotes, 100 columns                                                                           | `pnpm format:check`, pre-commit                                                                           |
| Zero warnings: every package lints with `--max-warnings=0`                                                                           | `pnpm lint`                                                                                               |
| No `console.log`: each app has its logger (`console.warn` and `console.error` only in the browser apps)                              | ESLint `no-console`                                                                                       |
| No `eval` or `new Function`, no raw HTML in React, no raw-SQL `*Unsafe` calls                                                        | ESLint, Semgrep (`pnpm sast`)                                                                             |
| The Rules of React and of hooks                                                                                                      | ESLint (React hooks)                                                                                      |
| Code, comments, commits and docs in English (except the Spanish manual and step-by-step guide, and each product's own texts)         | review                                                                                                    |
| Comments explain why, not what; names say what things are; files are named after their main export                                   | review                                                                                                    |

## The monorepo

The layout, targets, profiles and markers: [docs/monorepo.md](monorepo.md).

| Rule                                                                                                                                                                | Enforced by                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Apps (`apps/`, unscoped names) are never imported by another package; shared code lives in `packages/` as `@prometeo/*`, declared as `workspace:*`                  | review                                      |
| A package exposes whichever of `generate`, `build`, `typecheck`, `lint`, `test`, `test:coverage`, `test:integration` and `perf:check` apply, under those names only | `turbo.json`, review                        |
| Each package has its own `eslint.config.mjs`, composed from `@prometeo/eslint-config`; a rule changes there                                                         | `pnpm lint`                                 |
| A dependency two or more packages use is declared once, in the catalog of `pnpm-workspace.yaml`, and as `catalog:` in each `package.json`                           | `pnpm deps:check` (`scripts/catalog.mjs`)   |
| A script or workflow never assumes an app exists: it asks `scripts/lib/workspace.mjs`                                                                               | `pnpm prometeo check`, the registry's tests |
| What applies to some targets only carries their markers; a file of one target is in the registry's `OWNERSHIP`                                                      | `pnpm prometeo check`, `pnpm test:scripts`  |
| Significant decisions are recorded as ADRs ([docs/adr/](adr/README.md)); an accepted one is never rewritten                                                         | review                                      |

## Architecture

Each app has its own layers and import rules, enforced by its lint configuration.
<!-- prometeo:begin api,audit -->

| The APIs                                                                                                                       | Enforced by                       |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `process.env` only in `src/env/env.ts`, validated at boot by `src/env/env.schema.ts`                                           | ESLint `no-restricted-properties` |
| Thin controllers; rules and queries in services; Zod schemas in `dto/`                                                         | review                            |
| The infrastructure adapters (cache, locks, idempotency, error tracking), never Redis, Sentry or the OpenTelemetry SDK directly | ESLint `no-restricted-imports`    |
| Raw SQL only through the `$queryRaw` and `$executeRaw` tagged templates                                                        | ESLint                            |

The modules and the request pipeline: [docs/architecture.md](architecture.md).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin web,audit -->

| The browser apps (the web app, Audit Hub's panel)                                                      | Enforced by                    |
| ------------------------------------------------------------------------------------------------------ | ------------------------------ |
| The API only through `src/api/client.ts`, every result folded with `call()` (`src/api/errors.ts`)      | review                         |
| The access token in the session module's memory, never in browser storage or a readable cookie         | review                         |
| No `process.env`: the settings come from the runtime configuration (`src/monitoring/runtimeConfig.ts`) | ESLint                         |
| Sentry only through `src/monitoring`, loaded only when configured                                      | ESLint `no-restricted-imports` |

<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

| The mobile app ([its layers](mobile-architecture.md#layers-and-dependency-rules))                    | Enforced by                      |
| ---------------------------------------------------------------------------------------------------- | -------------------------------- |
| Routes (`apps/mobile/src/app`) do not reach the API or storage                                       | ESLint `no-restricted-imports`   |
| `fetch` and `openapi-fetch` only in `apps/mobile/src/api`                                            | ESLint                           |
| Storage modules only through `apps/mobile/src/lib/storage`                                           | ESLint                           |
| Sentry only through `apps/mobile/src/lib/observability`                                              | ESLint                           |
| Text, inputs, buttons, touchables, images only from `apps/mobile/src/ui`; colors only from the theme | ESLint                           |
| `process.env` only in `apps/mobile/src/config/env.ts`; no JavaScript in `apps/mobile/src/`           | ESLint                           |
| Type-only imports marked (`import { type X }`)                                                       | ESLint `consistent-type-imports` |
| Server data in TanStack Query, client state in Zustand, never copied between them                    | review                           |
| A feature does not import another feature's internals                                                | review                           |
| Native projects are generated, never edited; native configuration in `apps/mobile/app.config.ts`     | `.gitignore`, review             |

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

| The public site                                                                    | Enforced by                                   |
| ---------------------------------------------------------------------------------- | --------------------------------------------- |
| Every text in `apps/landing/src/i18n/en.ts` and `es.ts`                            | `pnpm typecheck`, the build                   |
| No client JavaScript: its budget is 0 kB, and the web server's CSP refuses scripts | `pnpm perf:check` (`performance-budget.json`) |
| Tailwind classes from `apps/landing/src/styles/global.css` only                    | ESLint                                        |
| Settings read at build time, in `apps/landing/astro.config.mjs` only               | ESLint                                        |

<!-- prometeo:end landing -->

<!-- prometeo:begin api,audit -->

## API and data

The rules of every HTTP API in the repository and of the clients that call it.

- Each API generates its contract (`openapi/*.json`) and its clients' types with the code that
  needs them (`pnpm contract`), committed and drift-checked on both sides
  ([openapi/README.md](../openapi/README.md)). Changes are additive: the clients already deployed
  or installed keep the old contract ([docs/api-conventions.md](api-conventions.md)).
- The `{ data, message }` envelope, `errors[]` on a 400 that names its fields; every input
  validated by a Zod schema with bounds, every output built from an explicit `select`; errors
  through the standard filter, never leaking internals ([docs/error-handling.md](error-handling.md)).
- `@Auth(...)` on every route that is not deliberately public; ownership checked in the service's
  query, so another user's record answers 404; lists bounded
  ([docs/authorization.md](authorization.md)).
- Every schema change is a committed migration, compatible with the running version (expand and
  contract); snake_case tables, UUIDv7 keys, `timestamptz`, explicit `onDelete`
  ([docs/database.md](database.md)).
- Email goes through an outbox, queued in the transaction of the change it reports.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin web,audit -->

- The browser apps read every response through the types generated from the contract and show a
  failure with `describeFailure()`.

<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

- The mobile app validates every response with Zod before use (`unwrapWith`, schemas that
  `satisfies` the generated types), every form with a Zod schema and every stored value read back
  through a schema; its errors are `AppError`s, and users see `userMessage()`
  ([docs/mobile-architecture.md](mobile-architecture.md#errors)).

<!-- prometeo:end mobile -->

## User interface

- Every screen handles its loading, empty, error and offline states.
- Accessibility: every control has a role and an accessible name; state is announced (busy,
  disabled, checked, alerts); contrast meets WCAG AA.
- Copy is short and specific; an error message says what happened and what to do.
  <!-- prometeo:begin web,audit,landing -->
- In the browser: usable with the keyboard alone, focus visible, a label on every field, layouts
  that hold from a narrow phone to a wide screen and with the text zoomed to 200 %.
  <!-- prometeo:end web,audit,landing -->
  <!-- prometeo:begin mobile -->
- In the mobile app: touch targets of at least 48 dp, text that scales with the system font size,
  light and dark themes from tokens (contrast tested in both), screens usable with TalkBack and
  VoiceOver ([docs/accessibility.md](accessibility.md)).
  <!-- prometeo:end mobile -->

## Security and privacy

- No secret in a client or in git: whatever a browser or a phone receives can be read.
- Authorization happens on the server, in every query; a client hides what a user may not do, it
  never decides it.
- Rate limits count a person or an account, never an address alone.
- Credentials only where scripts and other apps cannot read them; no personal data in logs,
  analytics or error reports.
- Links, notifications, API responses and every request are untrusted input, validated before use;
  a link never acts by itself.
- No security finding is silenced without its reason on the same line (`nosemgrep`,
  `eslint-disable`), visible in review.
- The full policy: [SECURITY.md](../SECURITY.md).

## Supply chain

| Rule                                                                                   | Enforced by                                                           |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Dependencies from the registry, locked with integrity hashes                           | frozen installs, `pnpm deps:check`                                    |
| A release must be seven days old; a version with weaker publishing evidence is refused | `minimumReleaseAge`, `trustPolicy`, Dependabot, `pnpm deps:check`     |
| No install script runs unless reviewed                                                 | `allowBuilds`, `pnpm deps:check`                                      |
| One version of each shared dependency; packages released together move together        | `pnpm deps:check` (`scripts/catalog.mjs`, `scripts/release-sets.mjs`) |
| Allowed licenses; exceptions recorded with a reason                                    | `pnpm deps:check` (`scripts/dependency-policy.json`)                  |
| No high or critical advisory in the dependencies or the server images                  | `pnpm audit`, Trivy                                                   |
| Actions pinned by SHA, tool images by digest; workflows with least privilege           | zizmor, actionlint (`pnpm lint:workflows`)                            |

The settings and their checks are in [SECURITY.md](../SECURITY.md#dependency-policy).
<!-- prometeo:begin mobile -->

| The mobile app                                            | Enforced by        |
| --------------------------------------------------------- | ------------------ |
| SDK-managed packages at the versions the Expo SDK expects | `pnpm expo:doctor` |

<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

## Operations and observability

| Rule                                                                                                    | Enforced by                     |
| ------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Every log line is redacted (credentials in keys and in text); logs carry ids, never personal data       | each app's logger and its tests |
| Unexpected errors reach the error tracker through the app's own reporter, never an SDK directly         | ESLint `no-restricted-imports`  |
| Metric attributes are low-cardinality: never user ids, emails or raw paths                              | review                          |
| Every optional dependency degrades instead of failing the boot, and its degraded behavior is documented | integration tests, review       |
| Every cache entry has a TTL; sensitive data and authorization decisions are never cached                | `CacheService`, review          |
| Configuration validated at boot; one set of secrets per environment                                     | each app's env schema, review   |
| A new alert comes with its runbook                                                                      | `pnpm observability:check`      |

Details: [docs/observability.md](observability.md), [docs/environment.md](environment.md).

<!-- prometeo:end api,audit -->

## Performance

- Every built app stays within its budget, checked after the build by `pnpm perf:check`
  ([testing.md](testing.md#performance-budget)).
- An optimization comes with a measurement, on a production build.
  <!-- prometeo:begin web,audit -->
- The browser apps load the pages few visits need on demand (lazy routes).
  <!-- prometeo:end web,audit -->
  <!-- prometeo:begin mobile -->
- The mobile app virtualizes its lists and renders images through `Image`
  ([docs/performance.md](performance.md)).
  <!-- prometeo:end mobile -->

## Testing

- Unit and component tests next to the code (`*.spec.ts(x)`); each API's integration tests on a
  real PostgreSQL (`*.int.spec.ts`), with the authorization matrix of every owned record; browser
  and device end-to-end suites for the critical journeys ([docs/testing.md](testing.md)).
- Tests query the interface by role and label, and stub the network, not the code.
- Coverage thresholds are a ratchet: never lowered silently ([testing.md](testing.md#coverage)).
- Every bug fix starts with a failing test.

## Workflow

- Short-lived branches, Conventional Commits, pull requests only, squash merge
  ([CONTRIBUTING.md](../CONTRIBUTING.md)).
- Hooks on commit and push ([git-hooks.md](git-hooks.md)); every gate in CI, behind the required
  checks ([docs/ci-cd.md](ci-cd.md)).
- One semantic version for the repository, from the commit titles; deployments, builds and updates
  are started by people, from `main`, through protected workflows.
- Done means [definition-of-done.md](definition-of-done.md).

## The pipeline

```
code → format → lint → typecheck → test → coverage → build → budgets → security → CI → review → merge
       └─ pre-commit: staged files ─┘ └ pre-push ┘ └──────────────── pnpm verify ──────────────┘
          CI adds: the integration and end-to-end suites, SAST, the workflow audit, gitleaks on
          the history, the images (Trivy), the docs' links

merge → release pull request → tag → deployments (staging, then production), store builds, updates
```
