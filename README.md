# Prometeo

<!-- REQUIERE CONFIGURACIÓN: the project's name and what it is, in place of this title and the
     first paragraph. -->

One monorepo for web, mobile, audit and portfolio projects: a NestJS API with its React web app,
its Expo mobile app and its public site; Audit Hub, an independent audit and monitoring platform the
other apps report to; and a static portfolio site for a person or a studio. The architecture, quality gates, security, observability, testing and
delivery a commercial product needs are wired in from day 0. Every kind of project lives in one
repository so that one change (a dependency update, a security fix, a CI gate, a fix to the shared
API) reaches all of them at once, instead of being copied into three templates that drift apart
([ADR 0015](docs/adr/0015-one-monorepo-for-every-profile.md)). A project keeps only the apps of its
profile and works as if it had been made for that profile alone.

This repository holds:

<!-- prometeo:begin api -->

- **The product API** (`apps/api`): NestJS on PostgreSQL. Identity only, so the product starts
  from a working account system and nothing else: sign-in and sign-out, sessions with rotating
  refresh tokens for browsers and phones on routes of their own, sign-up confirmed by email,
  password recovery and change, change of email confirmed and undoable, roles (`admin`,
  `member`), invitations, user administration, account deletion; and push notifications (off until
  configured). No example business feature: the product's own come next.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- **The web app** (`apps/web`): a React single-page app built with Vite, served under `/app/` on
  the site's origin, with the access token in memory and the refresh token in an httpOnly cookie.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **The mobile app** (`apps/mobile`): Expo and React Native for Android and iOS, with development
  builds, EAS builds, store submissions and over-the-air updates.

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

- **The public site** (`apps/landing`): Astro, static, in English and Spanish, with its privacy
  page, served with the web app by one public web image.

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

- **Audit Hub** (`apps/audit-api`, `apps/audit-panel`, `packages/audit-*`): its own API and
  database, an admin panel for auditors, the event contract and the connectors other projects
  install to send it their security, audit and access events. It keeps them append-only with
  retention and integrity seals, evaluates rules and raises alerts.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **The portfolio site** (`apps/site`): Astro, static, in English and Spanish, with no client
  JavaScript: a person's or a studio's name, selected work, who they are and how to write to them.
  Published on GitHub Pages, or served by its own nginx image.

<!-- prometeo:end site -->

Everything project-specific is a placeholder marked **REQUIERE CONFIGURACIÓN**: `git grep -n
"REQUIERE CONFIGURACIÓN"` lists them. **First time?** The quick start,
[docs/quick-start.md](docs/quick-start.md), gets it running on your computer in a few steps (en
español: [docs/quick-start.es.md](docs/quick-start.es.md)). **Setting it up?** The step-by-step guide,
[docs/step-by-step.md](docs/step-by-step.md), says what to do, in order, with a check after every
step (en español: [docs/step-by-step.es.md](docs/step-by-step.es.md)). **Using it day to day?** The
manual, [docs/manual.md](docs/manual.md), explains how everything works and lists every command (en
español: [docs/manual.es.md](docs/manual.es.md)).
<!-- prometeo:begin template -->

**Creating a project from the template?** Run `pnpm prometeo init` in your copy: a menu asks what
the project will have (the mobile app, the web app, the landing page, Audit Hub, the portfolio) and
shapes the copy to it. The template guide, [docs/template/bootstrap.md](docs/template/bootstrap.md),
covers it. Shaping a copy deletes the guide and this paragraph.

<!-- prometeo:end template -->

- [Profiles and targets](#profiles-and-targets)
- [Stack](#stack)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Project structure](#project-structure)
- [Start a new project](#start-a-new-project)
- [Branding](#branding)
- [Documentation](#documentation)
- [Troubleshooting](#troubleshooting)

## Profiles and targets

A target is a part a project keeps or drops; a profile is a named set of targets
([docs/monorepo.md](docs/monorepo.md)). The template's, as `pnpm prometeo profiles` prints them;
`prometeo.json` records the ones this project keeps, and `pnpm prometeo status` prints them.

| Profile                                          | Targets                                       | For                                                   |
| ------------------------------------------------ | --------------------------------------------- | ----------------------------------------------------- |
| `web`                                            | api, web                                      | a web product: the API and the web app                |
| `app`                                            | api, mobile, landing                          | a mobile product, with the pages the stores require   |
| `platform`                                       | api, web, mobile, landing                     | a product with both clients on one API                |
| `landing`                                        | landing, marketing                            | a public site on its own                              |
| `web-landing`, `app-landing`, `platform-landing` | the same as without `-landing`, and marketing | the same product with its public site                 |
| `<profile>-audit`                                | the same, and audit                           | any of the above with its own Audit Hub               |
| `audit`                                          | audit                                         | an Audit Hub instance, for one application or several |
| `site`                                           | site                                          | a static portfolio for a person or a studio           |
| `full`                                           | every target                                  | the template itself                                   |

| Target      | Apps and packages                                                      | Needs             |
| ----------- | ---------------------------------------------------------------------- | ----------------- |
| `api`       | the product API                                                        | `web` or `mobile` |
| `web`       | the web app                                                            | `api`             |
| `mobile`    | the mobile app                                                         | `api`, `landing`  |
| `landing`   | the public site: home, privacy policy, account deletion, the app links | nothing           |
| `marketing` | the landing's presentation: what the product does, how it works        | `landing`         |
| `audit`     | Audit Hub: its API, its panel, its contract, its connectors            | nothing           |
| `site`      | the portfolio site                                                     | nothing           |

The product's clients combine: the web app, the mobile app or both, always with the API. The mobile
app needs the landing because the stores require a public privacy policy and a page to request
account deletion; without `marketing`, the landing is those pages and a home that leads to the
stores. The landing can also stand alone, a public site whose main action is the project's contact
address. Audit Hub runs alone, or embedded in a product, where its connectors can audit the
product's own apps. The portfolio site stands alone: a project of its own, with no API and no
server.

## Stack

| Area       | Choice                                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| Repository | pnpm workspace with Turborepo, one version of each shared dependency (pnpm catalog), Node.js 24            |
| Language   | TypeScript 6, strict, everywhere                                                                           |
| Quality    | ESLint per package (`@prometeo/eslint-config`), Prettier, Husky, lint-staged, commitlint                   |
| Security   | pnpm supply-chain policies, dependency and license policy, secretlint, gitleaks, Semgrep, Trivy, OWASP ZAP |
| Delivery   | GitHub Actions, release-please (one version for the repository), Docker images                             |

<!-- prometeo:begin api,audit -->

| The server side | Choice                                                                                               |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Observability   | Sentry behind interfaces, OpenTelemetry in the APIs, dashboards, SLOs and alert rules as tested code |
| Hosting         | a reference server (Docker Compose, Caddy), provisioned by Terraform (optional)                      |

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api -->

| The product API | Choice                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------- |
| Framework       | NestJS 12, Zod, OpenAPI generated from the schemas (`openapi/api.json`)                       |
| Data            | Prisma 7 and PostgreSQL 18; Redis 8 optional, behind adapters; email through an outbox (SMTP) |
| Tests           | Vitest, supertest (integration on a real PostgreSQL, Redis and Mailpit)                       |

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

| The web app | Choice                                                                        |
| ----------- | ----------------------------------------------------------------------------- |
| Framework   | React 19, Vite 8, React Router 8                                              |
| API client  | `openapi-fetch` with types generated from the contract (`openapi-typescript`) |
| Monitoring  | Sentry (browser, lazy, off until configured), Web Vitals reported to the API  |
| Tests       | Vitest and Testing Library (jsdom), Playwright                                |

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

| The mobile app | Choice                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------- |
| Platform       | Expo SDK 58, React Native 0.88 (New Architecture only), React 19.3, Hermes               |
| Navigation     | Expo Router (file-based, typed routes, protected route groups)                           |
| Data and forms | TanStack Query (server state), Zustand (client state), Zod, React Hook Form              |
| API client     | `openapi-fetch` with types generated from the contract                                   |
| Device         | `expo-secure-store`, `expo-sqlite` key-value store, `expo-notifications`, `expo-updates` |
| Tests          | Jest (`jest-expo`), React Native Testing Library, Maestro                                |
| Delivery       | EAS Build, EAS Submit, EAS Update                                                        |

Why each one, and what was ruled out: [docs/adr/0001-stack.md](docs/adr/0001-stack.md).

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

| The public site | Choice                                                                 |
| --------------- | ---------------------------------------------------------------------- |
| Framework       | Astro 7, static, Tailwind CSS 4; no client JavaScript                  |
| Served by       | nginx, in the public web image (`deploy/web-image`), with a strict CSP |
| Tests           | Vitest with Astro's container API, Playwright                          |

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

| Audit Hub  | Choice                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------- |
| API        | NestJS 12, Prisma 7 and PostgreSQL (its own database), Zod, OpenAPI (`openapi/audit-api.json`) |
| Panel      | React 19, Vite 8, React Router 8, `openapi-fetch`; its own nginx image                         |
| Connectors | `@prometeo/audit-nestjs`, `-web`, `-expo`, vendored into a project by `pnpm connector add`     |
| Tests      | Vitest, supertest, Testing Library, Playwright                                                 |

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

| The portfolio site | Choice                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Framework          | Astro 7, static, Tailwind CSS 4, content collections in Markdown; no client JavaScript    |
| Served by          | GitHub Pages, or nginx in its own image (`apps/site/Dockerfile`); a strict CSP either way |
| Tests              | Vitest with Astro's container API (100 % coverage), Playwright on the built pages         |

<!-- prometeo:end site -->

## Requirements

- Node.js 24 (`.nvmrc`) and pnpm (`corepack enable`; the version is pinned in `package.json`; from
  Node.js 25, which ships no Corepack, `npm install -g corepack` first).
- Docker: the checks that run in containers (`pnpm sast`, `pnpm lint:workflows`).
  <!-- prometeo:begin api,audit -->
- Docker Compose: the development PostgreSQL, Redis and Mailpit (`pnpm services:up`), and the
  checks of the server side (`pnpm iac:check`, `pnpm observability:check`).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin mobile -->
- Android: Android Studio with the SDK, an emulator and **JDK 17**. Native builds on Windows have
  extra requirements (a short path, long paths enabled, a hoisted `node_modules`:
  [docs/testing.md](docs/testing.md#end-to-end)); WSL 2 or EAS builds avoid them.
- iOS: macOS with Xcode and a simulator.
- An [Expo](https://expo.dev) account for EAS builds and updates. The app uses development builds,
  not Expo Go: it includes native configuration Expo Go cannot load.
  <!-- prometeo:end mobile -->

No external account is needed to run, test or build: Sentry, an OpenTelemetry backend and email
providers are optional and off by default.

## Quick start

A copy of the template is shaped first, with `pnpm prometeo init` (a menu) or
`pnpm prometeo init --profile <profile>` with a profile from
[the table above](#profiles-and-targets); a project created from it already is. Then:

```sh
pnpm install                 # dependencies and Git hooks
```

<!-- prometeo:begin api,audit -->

The development services, with Docker running:

```sh
cp .env.example .env         # optional: the local ports, the production-like stacks' settings
pnpm services:up             # PostgreSQL, Redis and Mailpit, on 127.0.0.1 only
```

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api -->

The product API:

```sh
cp apps/api/.env.example apps/api/.env     # then set JWT_ACCESS_SECRET (openssl rand -hex 32)
pnpm db:migrate --app api                  # its database, from the committed migrations
pnpm db:seed --app api                     # the development accounts
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub:

```sh
cp apps/audit-api/.env.example apps/audit-api/.env   # then set JWT_ACCESS_SECRET (openssl rand -hex 32)
pnpm db:migrate --app audit-api                      # its own database, audit
pnpm db:seed --app audit-api                         # its development accounts
```

<!-- prometeo:end audit -->

Then `pnpm dev`: the services the APIs need, then every dev server this project has, with a box
of their addresses under the logs (`pnpm dev --only <app>[,<app>]` starts some of them).

<!-- prometeo:begin api -->

- The API: http://127.0.0.1:3070/api, its reference at `/api/docs`. Sign in with
  `admin@example.com` / `admin-password` or `member@example.com` / `member-password` (development
  accounts, public: never anywhere else). The email it sends lands in Mailpit,
  http://localhost:8070.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- The web app: http://localhost:5170/app/ (its dev server forwards `/api` to the API).

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

- The public site: http://localhost:4370.

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

- Audit Hub's panel: http://localhost:5171, its API on 3071. Sign in with `admin@example.com` /
  `admin-password` and the code `pnpm dev:totp` prints; `pnpm dev:demo` fills the panel with three
  applications and weeks of activity ([docs/audit/operations.md](docs/audit/operations.md)).

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- The portfolio site: http://localhost:4371, reloaded on every change. Making it yours, page by
  page and file by file: [docs/site.md](docs/site.md#make-it-yours).

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

The mobile app runs against the local API, in a second terminal:

```sh
cp apps/mobile/.env.example apps/mobile/.env   # the API on localhost:3070
pnpm android                                   # compile and run a development build on the emulator
#   or: pnpm ios                               # on macOS, in the simulator
```

On an Android emulator or a USB device, forward the API's port once per session:
`adb reverse tcp:3070 tcp:3070`. After the first native build, `pnpm dev` and `pnpm start` are
enough: JavaScript changes reload instantly. After a native change (a dependency with native code,
a config plugin, `apps/mobile/app.config.ts` native fields, the icons or the splash), run
`pnpm prebuild`, then `pnpm android` / `pnpm ios`: those two generate `apps/mobile/android/` and
`apps/mobile/ios/` only when the folders are missing, so on their own they rebuild the old native
project.

<!-- prometeo:end mobile -->

## Commands

Every command runs from the repository root and acts on the apps this project has. One package's
own script: `pnpm --filter <package> <script>` (the package names are the folder names of
`apps/`, and `@prometeo/*` in `packages/`).

| Command                             | Does                                                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev [--only <apps>]`          | the services the APIs need, then the dev servers, with a box of their addresses                                      |
| `pnpm build`                        | every package's build, in dependency order (Turborepo)                                                               |
| `pnpm lint` / `pnpm lint:fix`       | every package's ESLint, then the root's; zero warnings                                                               |
| `pnpm format` / `pnpm format:check` | Prettier                                                                                                             |
| `pnpm typecheck`                    | every package's type check, then the tooling scripts'                                                                |
| `pnpm test` / `pnpm test:coverage`  | the unit and component suites of every package; with coverage and its thresholds                                     |
| `pnpm test:e2e`                     | the Playwright suites; `E2E_SUITES=<suite>,...` runs some ([docs/testing.md](docs/testing.md#browser-end-to-end))    |
| `pnpm test:scripts`                 | the tests of the repository's scripts and of the `pnpm prometeo` CLI (`node --test`)                                 |
| `pnpm perf:check`                   | every build against its budget (after `pnpm build`)                                                                  |
| `pnpm security`                     | `pnpm audit`, the dependency and license policy (`pnpm deps:check`), the secret scan (`pnpm secrets:scan`)           |
| `pnpm sast` / `pnpm lint:workflows` | Semgrep / actionlint, zizmor and shellcheck (Docker)                                                                 |
| `pnpm docs:check`                   | every relative link and anchor of the Markdown                                                                       |
| `pnpm smoke --url <url>`            | read-only checks of a deployment or the local stack ([docs/testing.md](docs/testing.md#smoke-test))                  |
| `pnpm sbom:generate`                | CycloneDX SBOM of the production dependencies                                                                        |
| `pnpm prometeo <command>`           | the profile and targets of this project: `status`, `check`, `remove <target>` ([docs/monorepo.md](docs/monorepo.md)) |
| `pnpm verify`                       | format, lint, types, coverage, build, budgets, security: the local gates (CI adds the rest)                          |

Run `pnpm verify` before every pull request; CI runs the same gates, and the rest.
<!-- prometeo:begin api,audit -->

| The server side                                 | Does                                                                                                             |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm services:up` / `pnpm db:down`             | PostgreSQL, Redis and Mailpit in Docker / stop them (the data stays)                                             |
| `pnpm db:migrate [--app <api>] [--name <name>]` | create a migration from the schema, apply the pending ones, regenerate the Prisma client (`--app` with two APIs) |
| `pnpm db:deploy` / `pnpm db:seed`               | apply the committed migrations only / the development accounts (`--app` as above)                                |
| `pnpm test:integration`                         | each API against PostgreSQL, Redis and Mailpit (`pnpm services:up` first)                                        |
| `pnpm contract`                                 | each API's OpenAPI document in `openapi/`, then each client's types from it                                      |
| `pnpm iac:check` / `pnpm iac:database`          | Terraform, TFLint, Trivy, cloud-init, the database roles (Docker) / the roles on a managed database              |
| `pnpm observability:check`                      | the dashboards and alert rules of `observability/`, and the rules' unit tests (Docker)                           |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

| The mobile app                        | Does                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `pnpm start`                          | Metro dev server for an installed development build                                                                     |
| `pnpm android` / `pnpm ios`           | compile, install and run a development build locally                                                                    |
| `pnpm prebuild`                       | regenerate `apps/mobile/android/` and `apps/mobile/ios/` from `apps/mobile/app.config.ts` (never edit them)             |
| `pnpm expo:doctor`                    | expo-doctor: dependency versions against the installed SDK, config, native module issues                                |
| `pnpm test:e2e:mobile`                | Maestro flows on a running emulator or simulator, through the e2e proxy ([docs/testing.md](docs/testing.md#end-to-end)) |
| `pnpm test:e2e:mobile:stack`          | the Maestro journeys that go through an email                                                                           |
| `pnpm --filter mobile types:generate` | Expo's generated types (typed routes); run by install, lint and typecheck                                               |

EAS commands use the EAS CLI, installed globally as Expo recommends (`npm install -g eas-cli`, or
`pnpm dlx eas-cli <command>`): `eas <command>`, run from `apps/mobile`, where `eas.json` and the
app config are. The CI workflows pin its version.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

| Audit Hub                                                                  | Does                                                                                               |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm dev:totp`                                                            | the current second-factor code of the development accounts                                         |
| `pnpm dev:demo`                                                            | demo data for the panel: three applications, weeks of activity, a few attacks (`pnpm dev` running) |
| `pnpm connector <add\|status\|diff\|update\|migration> --target <project>` | install or update a connector in a project ([connection guide](docs/audit/connection-guide.md))    |
| `pnpm connector:check`                                                     | each connector installed in a copy of this repository's product apps, through their gates          |

Its own scripts (`pnpm --filter audit-api audit`, `mail`, `user:create`...):
[docs/audit/operations.md](docs/audit/operations.md#commands).

<!-- prometeo:end audit -->

## Project structure

```
package.json          repository scripts (run from the root) and shared tooling
pnpm-workspace.yaml   the workspace, the catalog of shared versions, the supply-chain settings
turbo.json            the task contract Turborepo runs in every package
prometeo.json         the profile and targets this project keeps
packages/eslint-config/   the ESLint building blocks every package composes
e2e/                  the Playwright suites (playwright.config.ts, one folder per suite)
scripts/              the repository's checks, used by hooks and CI; `pnpm dev`; tool images
tooling/prometeo/     the `pnpm prometeo` CLI and its registry of targets
docs/                 standards, guides, decisions (adr/)
.github/              workflows, templates, rulesets, CODEOWNERS, Dependabot, release-please
.husky/               Git hooks
```

<!-- prometeo:begin api,audit -->

```
openapi/              the contracts the APIs generate
deploy/               server deployments and the images built outside an app's folder
infra/terraform/      the reference server on DigitalOcean, as code (optional)
observability/        metric catalogs, Grafana dashboards, Prometheus SLOs and alerts, with tests
docker-compose.yml    the development services; the production-like stacks (profiles)
```

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api -->

```
apps/api/             the product API (package "api")
  src/                modules (auth, account, users, invitations, devices, health), common,
                      infrastructure, observability, telemetry, env, prisma, seed, openapi
  prisma/             schema and migrations
  test/               integration test plumbing
  Dockerfile          the API image and its migration job
openapi/api.json      its contract
deploy/vps/           its server: Caddy, the public web image, the API, PostgreSQL, Redis, scripts
```

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

```
apps/web/             the web app (package "web")
  src/                pages, components, auth (session, guards), api (client, call()), hooks,
                      monitoring (error tracking, Web Vitals), test helpers
e2e/web/              its browser suite
```

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

```
apps/mobile/          the Expo app (package "mobile")
  src/
    app/              routes (Expo Router)
    features/         product areas: screens and their data hooks
    api/              HTTP client, generated contract types
    auth/             session and tokens
    config/           validated public environment
    lib/              errors, observability, storage, query, links, notifications, permissions,
                      analytics, flags
    store/            client state (Zustand)
    ui/               design system: tokens, theme, components
  assets/images/      app icon, adaptive icon, splash, notification icon (neutral placeholders)
  .maestro/           end-to-end flows
  app.config.ts       app identity, variants, native configuration, plugins
  eas.json            build profiles, submission (EAS runs from apps/mobile)
```

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

```
apps/landing/         the public site (package "landing"): pages, components, dictionaries (i18n/)
e2e/landing/          its browser suite
```

<!-- prometeo:end landing -->
<!-- prometeo:begin landing,web -->

```
deploy/web-image/     the public web image: the site at /, the web app at /app/, /api proxied
```

<!-- prometeo:end landing,web -->
<!-- prometeo:begin audit -->

```
apps/audit-api/       Audit Hub's API (package "audit-api"): ingestion, integrity, rules, alerts
apps/audit-panel/     its admin panel (package "audit-panel"), with its own nginx image
packages/audit-*/     the event contract and the connectors (@prometeo/audit-*)
openapi/audit-api.json  its contract
e2e/audit/            its browser suite
deploy/audit-vps/     its server
docs/audit/           its operations, security, runbooks, connection guide, decisions, privacy
```

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

```
apps/site/            the portfolio site (package "site")
  src/                pages, layouts, components, dictionaries (i18n/), helpers (lib/)
  src/content/work/   the projects, one Markdown file per project and language
  src/assets/work/    their covers
  src/styles/         global.css: the design tokens and the Tailwind layers
  nginx/, Dockerfile  its own image, for a server of your own
e2e/site/             its browser suite
.github/workflows/deploy-site.yml   its publication on GitHub Pages
docs/site.md          its guide
```

<!-- prometeo:end site -->

The root holds what applies to the whole repository: hooks, gates, CI, the supply-chain settings,
formatting. Each package holds its own dependencies, configuration, lint rules and tests. The
monorepo's rules: [docs/monorepo.md](docs/monorepo.md).

## Start a new project

The complete sequence, with the accounts, commands and checks, is
[docs/step-by-step.md](docs/step-by-step.md). In short, each item marked REQUIERE CONFIGURACIÓN
where it lives:

- **The project**: the root `package.json` `name` (`pnpm prometeo init --name` sets it), this
  README's title and introduction, `SECURITY.md`'s contact and response times, the owners of
  sensitive paths in `.github/CODEOWNERS`.
- **The repository**: rulesets, environments, secrets and variables
  ([docs/ci-cd.md](docs/ci-cd.md)).

<!-- prometeo:begin api -->

- **The API**: where it runs (staging and production, behind HTTPS), its secrets and settings
  ([docs/environment.md](docs/environment.md)), email (`MAIL_SMTP_URL`, `MAIL_FROM`), the first
  administrator; the server ([docs/deploy-vps.md](docs/deploy-vps.md)).

<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

- **The public site**: its name, privacy address, texts and the privacy policy's legal text, in
  `apps/landing/src/lib/site.ts` and `apps/landing/src/i18n/`.

<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

- **The web app**: its title and description (`apps/web/index.html`), its error tracking
  (`WEB_SENTRY_DSN`, optional).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **The mobile app**: its identity in `apps/mobile/app.config.ts` (`APP`: name, slug,
  identifier, URL scheme; the identifier cannot change after the first store release), the EAS
  project (`eas init` in `apps/mobile`), the EAS environments, Sentry, the link domain, push
  credentials (optional), the store records and credentials
  ([docs/releases.md](docs/releases.md)), `ascAppId` in `apps/mobile/eas.json`.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

- **Audit Hub**: its domain, secrets, first administrator and server, then each application it
  watches ([docs/audit/operations.md](docs/audit/operations.md),
  [docs/audit/connection-guide.md](docs/audit/connection-guide.md)); its legal documents
  ([docs/audit/privacy/README.md](docs/audit/privacy/README.md)).

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **The portfolio site**: the person or studio, every text in both languages, the projects and
  their covers, the share picture and the icon, then `SAMPLE` set to `false`
  ([docs/site.md](docs/site.md#make-it-yours)); its publication
  ([docs/site.md](docs/site.md#publish-it)).

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

- **Operations**: the contacts, RPO and RTO, and escalation
  ([docs/incident-response.md](docs/incident-response.md),
  [docs/disaster-recovery.md](docs/disaster-recovery.md), [docs/alerting.md](docs/alerting.md)),
  and [docs/production-readiness.md](docs/production-readiness.md) signed off before real users.

<!-- prometeo:end api,audit -->
  <!-- prometeo:begin api -->

- **The product's own features** come after: tables, API modules, screens, built with the recipes
  of [docs/how-to.md](docs/how-to.md). The template ships none.
  <!-- prometeo:end api -->

## Branding

The template ships neutral placeholders and a neutral palette: no brand. Replace them with the
product's own.

<!-- prometeo:begin landing -->

- **The public site**: `SITE_NAME` in `apps/landing/src/lib/site.ts`, the icon
  (`apps/landing/public/favicon.svg`), the picture a shared link shows
  (`apps/landing/public/og.png`, 1200 × 630), the colours, type and motion in
  `apps/landing/src/styles/global.css` ([docs/how-to.md](docs/how-to.md#change-the-landing)).

<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

- **The web app**: its title and description in `apps/web/index.html`, its styles in
  `apps/web/src/index.css`.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **The mobile app**: the images below, the palette and semantic colors in
  `apps/mobile/src/ui/theme/tokens.ts` (light and dark) and `APP.colors` in
  `apps/mobile/app.config.ts`. `pnpm test` checks text contrast against WCAG AA in both themes.

| File                                                     | Size and format                                                          | Used for                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `apps/mobile/assets/images/icon.png`                     | 1024 × 1024 PNG, **no transparency**                                     | iOS app icon (the system applies the rounded mask); onboarding                |
| `apps/mobile/assets/images/adaptive-icon-foreground.png` | 1024 × 1024 PNG, transparent; the logo inside the central 66 % safe zone | Android adaptive icon (over `APP.colors.adaptiveIconBackground`)              |
| `apps/mobile/assets/images/adaptive-icon-monochrome.png` | 1024 × 1024 PNG, single color on transparent                             | Android themed (monochrome) icon                                              |
| `apps/mobile/assets/images/splash-icon.png`              | 1024 × 1024 PNG, transparent, shown at 160 dp wide                       | splash screen, over `APP.colors.splashBackground` (and `…Dark`)               |
| `apps/mobile/assets/images/notification-icon.png`        | 96 × 96 PNG, **white** on transparent                                    | Android notification small icon (tinted with `APP.colors.notificationAccent`) |

- Fonts: the app uses the system fonts. A brand font is embedded at build time with the
  `expo-font` config plugin and set in the typography tokens.
- Icons, splash and app name are native: changing them needs a new store build, not an OTA update.
- Store listing assets (screenshots, feature graphic, descriptions) are prepared in the stores'
  consoles; they are not part of the repository.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

- **Audit Hub's panel**: its title in `apps/audit-panel/index.html`, its styles in
  `apps/audit-panel/src/index.css`.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **The portfolio site**: the colours, typefaces, sizes and spacing are tokens at the top of
  `apps/site/src/styles/global.css`, light and dark; the name and its monogram in
  `apps/site/src/lib/site.ts`; the icon (`apps/site/public/favicon.svg`) and the picture a shared
  link shows (`apps/site/public/og.png`, 1200 × 630)
  ([docs/site.md](docs/site.md#make-it-yours)).

<!-- prometeo:end site -->

## Documentation

| Document                                                                                                             | For                                                                                          |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [docs/quick-start.md](docs/quick-start.md), [.es](docs/quick-start.es.md)                                            | the short way to get it running on your computer, step by step                               |
| [docs/step-by-step.md](docs/step-by-step.md), [.es](docs/step-by-step.es.md)                                         | what to do, in order, from zero to production                                                |
| [docs/manual.md](docs/manual.md), [.es](docs/manual.es.md)                                                           | how everything works; every command                                                          |
| [docs/monorepo.md](docs/monorepo.md)                                                                                 | the monorepo: layout, targets, profiles, the `pnpm prometeo` CLI, markers, the task contract |
| [AGENTS.md](AGENTS.md)                                                                                               | AI coding agents (Claude Code, Codex, Cursor…): what to read, commands, rules                |
| [CONTRIBUTING.md](CONTRIBUTING.md)                                                                                   | workflow: branches, commits, hooks, review, dependencies                                     |
| [docs/engineering-standards.md](docs/engineering-standards.md)                                                       | the rules and what enforces them                                                             |
| [docs/definition-of-ready.md](docs/definition-of-ready.md), [docs/definition-of-done.md](docs/definition-of-done.md) | when a story can start; when a change is finished                                            |
| [docs/branching.md](docs/branching.md), [docs/commits.md](docs/commits.md)                                           | branch names and strategy; commit and pull request titles                                    |
| [docs/code-review.md](docs/code-review.md), [docs/git-hooks.md](docs/git-hooks.md)                                   | what authors and reviewers check; what each Git hook runs                                    |
| [docs/testing.md](docs/testing.md)                                                                                   | every suite of every app, how to run it, coverage, budgets, the smoke test                   |
| [docs/how-to.md](docs/how-to.md)                                                                                     | recipes for the usual changes, per app                                                       |
| [docs/troubleshooting.md](docs/troubleshooting.md)                                                                   | the messages the tools print, with their cause and fix                                       |
| [SECURITY.md](SECURITY.md)                                                                                           | reporting, threat model, secrets, storage, the data inventory, supply chain                  |
| [docs/adr/](docs/adr/README.md)                                                                                      | the decisions and why                                                                        |
| [docs/ci-cd.md](docs/ci-cd.md)                                                                                       | workflows, protections, environments, secrets, deployments                                   |

When a doc and the code disagree, the code is right and the doc has a bug: fix it in the same
change.
<!-- prometeo:begin api,audit -->

| The services                                                                                 | For                                                                          |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [openapi/README.md](openapi/README.md)                                                       | the contracts and how they are generated                                     |
| [docs/architecture.md](docs/architecture.md)                                                 | the APIs: modules, request pipeline, email, Redis, degradation, the stacks   |
| [docs/api-conventions.md](docs/api-conventions.md)                                           | routes, envelope, errors, status codes, pagination, contract compatibility   |
| [docs/authorization.md](docs/authorization.md)                                               | roles, object-level authorization, its tests                                 |
| [docs/database.md](docs/database.md)                                                         | PostgreSQL, Prisma, migrations (expand and contract), the seed               |
| [docs/error-handling.md](docs/error-handling.md)                                             | errors from the API to the user, field errors, reports                       |
| [docs/security.md](docs/security.md)                                                         | the security design: sessions, rate limits, passwords, headers, links, email |
| [docs/environment.md](docs/environment.md)                                                   | every variable of the APIs, the images and Docker Compose                    |
| [docs/observability.md](docs/observability.md)                                               | logs, request ids, traces, metrics, error tracking, dashboards and alerts    |
| [docs/deploy-vps.md](docs/deploy-vps.md)                                                     | the server: setting it up, deploying, rolling back, backups                  |
| [docs/production-readiness.md](docs/production-readiness.md)                                 | the checklist before real users                                              |
| [docs/alerting.md](docs/alerting.md), [docs/incident-response.md](docs/incident-response.md) | SLOs and alerts; running an incident, one runbook per alert                  |
| [docs/disaster-recovery.md](docs/disaster-recovery.md)                                       | backups, RPO and RTO, the restore procedure and its drills                   |
| [docs/load-testing.md](docs/load-testing.md)                                                 | when and how to load test an API                                             |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

| The mobile app                                                   | For                                                                                   |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [docs/mobile-architecture.md](docs/mobile-architecture.md)       | layers, navigation, state, API, auth, errors, storage, offline, native code           |
| [docs/performance.md](docs/performance.md)                       | targets, lists, rendering, startup, bundle budget, measuring                          |
| [docs/releases.md](docs/releases.md)                             | variants, environment variables, builds, stores, OTA updates, rollback, SDK upgrades  |
| [docs/store-compliance.md](docs/store-compliance.md)             | App Store and Google Play requirements: privacy labels, Data safety, account deletion |
| [docs/accessibility.md](docs/accessibility.md)                   | the accessibility gate and the per-feature checklist                                  |
| [docs/localization.md](docs/localization.md)                     | translating the app, when the product needs it                                        |
| [apps/mobile/.maestro/README.md](apps/mobile/.maestro/README.md) | the end-to-end flows                                                                  |

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

| Audit Hub                                                                                                  | For                                                                        |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [docs/audit/operations.md](docs/audit/operations.md)                                                       | running it: locally, its variables, email, alerts, accounts, deployment    |
| [docs/audit/security.md](docs/audit/security.md)                                                           | what it adds to the generic controls: second factor, roles, the audit log  |
| [docs/audit/incident-response.md](docs/audit/incident-response.md)                                         | its runbooks                                                               |
| [docs/audit/connection-guide.md](docs/audit/connection-guide.md), [.es](docs/audit/connection-guide.es.md) | connecting an application: the connectors, the events, the variables       |
| [docs/audit/design/README.md](docs/audit/design/README.md)                                                 | its design package                                                         |
| [docs/audit/privacy/README.md](docs/audit/privacy/README.md)                                               | the legal documents: processor contract, privacy notice, impact assessment |
| [docs/audit/adr/](docs/audit/adr/)                                                                         | its decisions                                                              |

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

| The portfolio site           | For                                                                 |
| ---------------------------- | ------------------------------------------------------------------- |
| [docs/site.md](docs/site.md) | running it, making it yours, what its pages may load, publishing it |

<!-- prometeo:end site -->

## Troubleshooting

The most common problems; every message and its fix is in
[docs/troubleshooting.md](docs/troubleshooting.md).

| Problem                               | Fix                                                                                                                                                  |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ERR_PNPM_NO_MATURE_MATCHING_VERSION` | the version is younger than seven days (supply-chain policy): use the previous release, or wait                                                      |
| `pnpm prometeo check` lists findings  | each line names a file that still refers to a dropped target: mark it, or delete the reference ([docs/monorepo.md](docs/monorepo.md#target-markers)) |

<!-- prometeo:begin api,audit -->

| The server side                                 | Fix                                                                                                            |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `pnpm services:up`: "port is already allocated" | another project holds the port: another one in the root `.env`, and the matching URL in the APIs' `.env` files |
| An API stops at boot naming a variable          | fix it in that API's `.env` ([docs/environment.md](docs/environment.md))                                       |

<!-- prometeo:end api,audit -->

A problem not listed here: search [docs/troubleshooting.md](docs/troubleshooting.md) for the exact
message.
<!-- prometeo:begin mobile -->

| The mobile app                                                                          | Fix                                                                                                                                                 |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| The app cannot reach the API on Android ("You seem to be offline")                      | `adb reverse tcp:3070 tcp:3070` (again after restarting the emulator or reconnecting a device)                                                      |
| `Invalid app configuration: EXPO_PUBLIC_API_URL…` when building                         | set the variable (`apps/mobile/.env` locally, EAS environment for builds); HTTPS outside localhost                                                  |
| Android build: `CMAKE_OBJECT_PATH_MAX` warnings, then "CXX compiler … broken" (Windows) | move the project to a short path (`C:\dev\<app>`), enable Windows long paths, `pnpm install` again                                                  |
| Android build: "A restricted method in java.lang.System has been called"                | use JDK 17 (`JAVA_HOME`); JDK 24+ breaks the native CMake step                                                                                      |
| `pnpm expo:doctor` reports version mismatches                                           | `EXPO_OFFLINE=1 pnpm --filter mobile exec expo install --fix` (the versions the installed SDK expects)                                              |
| Native errors after changing dependencies or `apps/mobile/app.config.ts`                | `pnpm prebuild`, then `pnpm android` / `pnpm ios`                                                                                                   |
| The app gets 426 "no longer supported" from the API                                     | `MOBILE_MIN_VERSION_*` is above the app's version: unset it locally                                                                                 |
| Push notifications do not arrive                                                        | a development or release build on a **real device**, permission granted, EAS project id set, FCM/APNs credentials on EAS, `PUSH_ENABLED` on the API |

<!-- prometeo:end mobile -->
