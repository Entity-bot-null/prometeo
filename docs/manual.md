# Manual

Versión en español: [manual.es.md](manual.es.md). Both versions say the same; a change to one goes
to the other in the same pull request.

How this project works and every command it ships, area by area. It explains; to know **what to do
next**, in order, follow the step-by-step guide: [step-by-step.md](step-by-step.md) (Spanish:
[step-by-step.es.md](step-by-step.es.md)). The other pages of `docs/` hold the details.

Conventions:

- Commands run from the project's root; on Windows, in Git Bash. `pnpm <script>` runs a root
  script; `pnpm --filter <package> <script>` runs one of a package's own scripts.
- `<angle brackets>` are values you replace. `OWNER/REPO` is your GitHub repository.
- **REQUIERE CONFIGURACIÓN** marks what only your project can decide or provide: search the
  repository for it (`git grep -n "REQUIERE CONFIGURACIÓN"`) to see what is still open.

## Contents

- [What this project is](#what-this-project-is)
- [Before you start](#before-you-start)
- [Create a project from the template](#create-a-project-from-the-template)
- [Daily work](#daily-work)
  <!-- prometeo:begin api -->
- [The product API](#the-product-api)
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- [The web app](#the-web-app)
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- [The mobile app](#the-mobile-app)
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- [The landing](#the-landing)
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- [Audit Hub](#audit-hub)
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- [The portfolio site](#the-portfolio-site)
  <!-- prometeo:end site -->
  <!-- prometeo:begin api,audit -->
- [Environment and configuration](#environment-and-configuration)
  <!-- prometeo:end api,audit -->
- [Deployment](#deployment)
  <!-- prometeo:begin api,audit -->
- [Operations](#operations)
  <!-- prometeo:end api,audit -->
- [Repository settings](#repository-settings)
- [CI/CD](#cicd)
- [Keeping the project up to date](#keeping-the-project-up-to-date)
- [Command reference](#command-reference)
- [When something fails](#when-something-fails)
- [Appendix: ports, accounts and documents](#appendix-ports-accounts-and-documents)

## What this project is

A pnpm and Turborepo monorepo created from Prometeo, a template for web, mobile, audit and
portfolio projects. A project keeps only the apps of the profile it was created with; `pnpm prometeo status`
prints that profile and its targets. This project holds:

- **Shared tooling** at the root: the Git hooks, the quality gates, CI/CD, the supply-chain
  settings, the browser suites (`e2e/`) and the `pnpm prometeo` command (`tooling/prometeo/`).
  <!-- prometeo:begin api,audit -->
- **The server side**, shared by the APIs: the contracts (`openapi/`), the server deployments
  (`deploy/`), Terraform (`infra/`), dashboards and alert rules (`observability/`), the
  development services (`docker-compose.yml`).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin api -->
- **The product API**, the package `api` in `apps/api`: NestJS, PostgreSQL and Redis. Identity
  only (accounts, sessions, sign-up, password recovery, roles, invitations, account deletion);
  your features add modules to it. It generates the contract `openapi/api.json`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- **The web app**, the package `web` in `apps/web`: a React single-page app (Vite, React Router)
  served under `/app/`, typed from `openapi/api.json`.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- **The mobile app**, the package `mobile` in `apps/mobile`: an Expo (SDK 58) app for Android and
  iOS, typed from `openapi/api.json`, built and released with EAS; the API sends its push
  notifications.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- **The landing**, the package `landing` in `apps/landing`: the public site (Astro), in English and
  Spanish, without client JavaScript; served by the public web image (`deploy/web-image/`).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- **Audit Hub**: its API (`audit-api` in `apps/audit-api`), its admin panel (`audit-panel` in
  `apps/audit-panel`), the event contract and the connectors (`packages/audit-*`). It generates
  `openapi/audit-api.json`. Its own guides start at [audit/operations.md](audit/operations.md).
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- **The portfolio site**, the package `site` in `apps/site`: a static portfolio (Astro), in English
  and Spanish, without client JavaScript; published on GitHub Pages or served by its own nginx
  image. A project of its own, with no API and no server.
  <!-- prometeo:end site -->

The layout, the targets, the profiles and the rules every change follows:
[monorepo.md](monorepo.md).
<!-- prometeo:begin mobile -->

What the mobile app's stack includes and leaves out on purpose:
[adr/0001-stack.md](adr/0001-stack.md).

<!-- prometeo:end mobile -->

## Before you start

The tools, with the version the project expects:

- **Node.js** 24.15 or later, or 26 and later (`.nvmrc`): nvm, fnm or the official installer.
- **pnpm** 12.5.1 (`packageManager`): `corepack enable` once; from Node.js 25, install Corepack
  first (`npm install -g corepack`).
- **Git**, current. On Windows, Git for Windows: it brings Git Bash and `openssl`.
- **Docker**: the production images, `pnpm sast` and `pnpm lint:workflows`.
  <!-- prometeo:begin api,audit -->
- **Docker Compose** v2: the development services, `pnpm iac:check` and
  `pnpm observability:check`.
  <!-- prometeo:end api,audit -->
- **GitHub CLI** (`gh`): the repository settings and the workflows.
- **Chromium for Playwright**, for the browser suites: `pnpm exec playwright install chromium`,
  once per machine.
  <!-- prometeo:begin api,audit -->
- **Terraform** 1.17 (optional): only to build the servers on DigitalOcean.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin mobile -->
- **Android Studio** with the Android SDK, an emulator and **JDK 17**: Android builds.
- **Xcode** (macOS only), the version the Expo SDK requires: iOS builds and the simulator.
- **EAS CLI**, `npm install -g eas-cli` (or `pnpm dlx eas-cli`), run in `apps/mobile`: builds,
  credentials, updates. It is not a project dependency (expo-doctor refuses it).
- **Maestro** 2.10, the version CI pins: the mobile end-to-end flows.
  <!-- prometeo:end mobile -->

On Windows, Git Bash rewrites paths that start with `/` when it passes them to `docker`: prefix
such commands with `MSYS_NO_PATHCONV=1`. Docker Desktop must be running before any command that
uses Docker.
<!-- prometeo:begin mobile -->

Native Android builds on Windows also need a short project path, Windows long paths and a hoisted
`node_modules` on that machine ([testing.md](testing.md#end-to-end)); WSL 2 or EAS builds avoid
those.
<!-- prometeo:end mobile -->

## Create a project from the template

Once per project, in this order. The [quick start](quick-start.md) is the short version; the
[step-by-step guide](step-by-step.md) walks through the same with a check after every step.

### Get the code

On GitHub, the Prometeo repository → **Use this template → Create a new repository** (it may be
private), then clone it: `gh repo clone OWNER/REPO`. Keep the template's single commit: the first
push extends it.

### Choose a profile

`pnpm prometeo init` asks in a menu what the project will have, and each choice brings what it
needs: **Mobile app** (with the API and the landing's pages the stores require), **Web app** (with
the API), **Landing page** (the public site with its presentation), **Audit Hub**, **Portfolio**.
Arrow keys to move, space to select (or a choice's number), Enter to confirm, Esc to leave. The
selection is recorded as a profile:

| Profile           | Keeps                     | For                                                                      |
| ----------------- | ------------------------- | ------------------------------------------------------------------------ |
| `app`             | api, mobile, landing      | a mobile app, with the pages the stores ask                              |
| `web`             | api, web                  | a web app, `/` opens it                                                  |
| `landing`         | landing, marketing        | a public site alone                                                      |
| `platform`        | api, web, mobile, landing | one API with both apps                                                   |
| `<app>-landing`   | the same, and marketing   | `web-landing`, `app-landing`, `platform-landing`: with their public site |
| `<profile>-audit` | the same, and audit       | any of those with its own Audit Hub                                      |
| `audit`           | audit                     | an Audit Hub instance, alone                                             |
| `site`            | site                      | a static portfolio, alone                                                |
| `full`            | every target              | the template itself                                                      |

The product's clients combine: the web app, the mobile app or both, always with the product API;
the mobile app always keeps the landing's required pages (privacy policy, account deletion, its
link files), and the landing page adds the presentation (`marketing`). Audit Hub runs alone, or
embedded in a product (the `-audit` profiles), where its connectors can audit the product's own
apps. The portfolio site always runs alone.

```sh
pnpm prometeo init                                       # the menu: choose, review the plan, apply
pnpm prometeo profiles                                   # the profiles and their targets
pnpm prometeo check --profile <profile>                  # what a project of that profile would still refer to
pnpm prometeo check --all                                # the same, for every set the requirements allow
pnpm prometeo init --profile <profile> --name <package> --dry-run   # what it would delete
pnpm prometeo init --profile <profile> --name <package>  # shape the project without the menu
pnpm prometeo status                                     # this project's profile and targets
pnpm prometeo check                                      # anything that still refers to a dropped target
pnpm prometeo remove <target>...                         # drop more targets later
```

`init` runs on a clean working tree (commit or stash first, or `--force`). The menu then asks the
project's name (the root package's; Enter keeps it) and prints a summary of the plan with the same
command without the menu; `--profile` and `--targets` list every path. It asks before it applies
anything (`--yes` skips the question). Then it deletes the apps, folders, root scripts and marked
blocks of every target left out, renames the root package (`--name`), writes `prometeo.json`, runs
`pnpm install` to update the lockfile and, with an API, `pnpm contract` to regenerate the contracts
and the clients' types (unless `--no-install`), formats the files it changed with Prettier, and
ends with `The project is consistent.` Commit the result. `--targets mobile,web` takes an explicit list instead of a profile, and brings what
each target needs (`web` and `mobile` bring `api`, `mobile` brings `landing`, `marketing` brings
`landing`); only `api` without a client is refused. `remove` takes away with a target the ones that
need it. A dropped target cannot be added back. Details: [monorepo.md](monorepo.md#profiles).

### Rename it (REQUIERE CONFIGURACIÓN)

What carries the template's name or a placeholder:

- The root `package.json`: `name` (done by `--name`) and `description`.
- `README.md`: the title and the first paragraph.
- `SECURITY.md`: the private contact for vulnerability reports and the response times.
- `.github/CODEOWNERS`: real users or teams instead of the placeholders, uncommented.
- `LICENSE`: Prometeo's MIT license; replace it with your project's.
  <!-- prometeo:begin api -->
- `apps/api/src/openapi/openapi.ts`: the API's title (`.setTitle('API')`), then `pnpm contract`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- `apps/web/index.html`: the `<title>`, the meta description and `lang`.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- `apps/mobile/app.config.ts`, the `APP` block: name, slug, identifier, URL scheme, colors (the EAS
  project and the link domain come later); the Maestro flows' `APP_ID` and `SCHEME`
  (`apps/mobile/.maestro/`); the icons and splash in `apps/mobile/assets/images/`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- `apps/landing/src/lib/site.ts`: `SITE_NAME` and `PRIVACY_EMAIL`; `apps/landing/public/`: the icon
  (`favicon.svg`) and the share picture (`og.png`, 1200 × 630).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- Audit Hub keeps its own names (the packages, the panel's and the API's titles): change only the
  contacts above.
  <!-- prometeo:end audit -->

The workspace packages keep their names (the apps unscoped, the libraries `@prometeo/*`): they are
private and need no rename.

### Install

```sh
corepack enable        # once per machine (Node.js 25 or later: npm install -g corepack first)
pnpm install
```

It installs every package and the Git hooks (Husky sets `core.hooksPath` to `.husky/_`), and
generates the code the packages need (each API's Prisma client). It refuses Node.js versions outside
`engines`, packages published less than seven days ago (`minimumReleaseAge`) and install scripts
nobody reviewed ([When something fails](#when-something-fails)).

<!-- prometeo:begin api,audit -->

### Create the environment files

Every `.env` stays on your machine: `.gitignore`, the pre-commit hook and the secret scans refuse
them. Each `.env.example` documents every variable of its file.

```sh
cp .env.example .env   # the ports Docker Compose publishes; the defaults are fine
```

Then one file per app that needs one.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

The product API needs one value to start, its token signing secret:

```sh
cp apps/api/.env.example apps/api/.env
openssl rand -hex 32   # paste it after JWT_ACCESS_SECRET= in apps/api/.env
```

The file already points the API at the local PostgreSQL, Redis and Mailpit, with public sign-up on.
Without Redis, delete `REDIS_URL`, `REDIS_REQUIRED`, `RATE_LIMIT_STORE` and `CACHE_STORE`; without
email, `MAIL_SMTP_URL` and `SIGN_UP_ENABLED` (sign-up needs email).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's API needs a token signing secret of its own:

```sh
cp apps/audit-api/.env.example apps/audit-api/.env
openssl rand -hex 32   # paste it after JWT_ACCESS_SECRET= in apps/audit-api/.env
```

Outside production `AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` are derived from it, with a
warning; a server needs its own ([audit/operations.md](audit/operations.md#environment-variables)).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The mobile app reads its public configuration from `apps/mobile/.env`; the example points it at the
local API (`EXPO_PUBLIC_API_URL=http://localhost:3070`):

```sh
cp apps/mobile/.env.example apps/mobile/.env
```

Every `EXPO_PUBLIC_*` value is compiled into the app and readable by anyone: never a secret.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

The other apps need no `.env`: nothing reads one. Their `.env.example` lists the few settings they
take from the command's environment instead ([Environment and configuration](#environment-and-configuration)).

### Create the databases

One PostgreSQL in Docker holds every database of the project; Mailpit and Redis are shared too.

```sh
pnpm services:up       # the services the APIs need, on 127.0.0.1 only, waiting until healthy
```

It starts PostgreSQL and Mailpit, which every API uses.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

With the product API it also starts Redis, which the API's `.env` turns on.
<!-- prometeo:end api -->

<!-- prometeo:begin api,audit -->

Then each API's database.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

<a id="51-first-time"></a>The product API's database (`app`), with the two development accounts:

```sh
pnpm db:migrate --app api
pnpm db:seed --app api
```

The seed prints `admin admin@example.com` and `member member@example.com`; their passwords are
`admin-password` and `member-password`. They are public: the seed refuses production and any
database outside this machine, and nothing else is seeded (the API ships identity only).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's database (`audit`; `db:migrate` creates it when missing), with its development
accounts:

```sh
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

The seed prints four accounts, one per role (`admin@example.com` / `admin-password`, `auditor@…`,
`viewer@…`, `member@…`), and the second factor they share: the key
`JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP`, for an authenticator app ("enter a key", time-based), or
`pnpm dev:totp` for the current code.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

`--app` names the API; with one API in the project it may be left out. The PostgreSQL volume is
created with the development and test databases (`deploy/local/db-init.sh` lists them); the
end-to-end ones (`<db>_e2e`) are created by their suites. A volume
created before a database was added lacks it: `docker compose down --volumes` (it deletes the
development data) or create it by hand,
`docker compose exec db psql -U app -c 'CREATE DATABASE <name> OWNER app'`.

<!-- prometeo:end api,audit -->

### Run it

```sh
pnpm dev
```

It starts the services the APIs need if they are stopped, then the dev servers of this project's
apps with live reload, and prints a box with their addresses under the logs, again after every
restart of an API. `pnpm dev --only <app>[,<app>]` starts some of them only (and the services only
when one is an API); `--no-services` skips Docker. `Ctrl+C` stops the servers. The addresses:
<!-- prometeo:begin api -->

**The product API**: `http://127.0.0.1:3070/api`, its documentation (Swagger UI, never in
production) at `/api/docs`, its probes at `/api/health/live` and `/api/health/ready`. Its first log
line says which integrations are on:
`Starting release unversioned in development: tracing and metrics off, error tracking off, Redis on, email on`.
Sign in with the accounts above.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app**: `http://localhost:5170/app/`. Its dev server forwards `/api` to the API, so the
browser talks to one origin, as in production.
<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

**The landing**: `http://localhost:4370`, in Spanish at `/es/`.
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

**Audit Hub**: the panel at `http://localhost:5171`, its API at `http://127.0.0.1:3071/api`
(Swagger at `/api/docs`). Sign in with a seeded account and the code of the shared key. The admin
pages stay empty until applications send events: `pnpm dev:demo`, once, while `pnpm dev` runs,
registers three demo applications and sends three weeks of their activity, with a few attacks that
raise alerts within five minutes.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

**The mobile app** runs apart, because Metro is interactive: [Run it on a device](#run-it-on-a-device).
<!-- prometeo:end mobile -->
<!-- prometeo:begin site -->

**The portfolio site**: `http://localhost:4371`, in Spanish at `/es/`, reloaded on every change
([The portfolio site](#the-portfolio-site)).

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

Every email an API sends locally lands in **Mailpit**, `http://localhost:8070`; nothing leaves
the machine. `pnpm db:down` stops the services (their data stays in Docker volumes).

<!-- prometeo:end api,audit -->

### Check that every gate passes

Once now, so you know the machine is set up like CI:

```sh
pnpm verify              # format, lint, types, tests with coverage, build, budgets, security
pnpm test:scripts        # the repository scripts' own tests
pnpm test:e2e            # the browser suites, on the built apps (it builds them first)
pnpm sast                # Semgrep (Docker)
pnpm lint:workflows      # actionlint, zizmor, shellcheck (Docker)
```

What each command prints when it passes:
[step-by-step.md](step-by-step.md#prove-every-gate-passes).
<!-- prometeo:begin api,audit -->

The server side's own, then the production-like stacks
([below](#the-production-like-stacks)):

```sh
pnpm test:integration    # each API against PostgreSQL, Redis and Mailpit (services up)
pnpm observability:check # dashboards and alert rules, promtool tests (Docker)
pnpm iac:check           # Terraform, TFLint, Trivy, cloud-init, the database roles (Docker)
```

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

The mobile app's end-to-end flows run on an emulator: [The mobile app's tests](#the-mobile-apps-tests).
<!-- prometeo:end mobile -->

## Daily work

### Start the day

```sh
git switch main && git pull
pnpm install             # when the lockfile changed
pnpm dev
```

<!-- prometeo:begin api,audit -->

When someone added a migration, apply it before `pnpm dev`: `pnpm db:migrate --app <api>`.

<!-- prometeo:end api,audit -->

### From a branch to main

1. A branch: `git switch -c <type>/<description>` (types: `feat`, `fix`, `chore`, `docs`,
   `refactor`, `test`, `ci`, `build`, `perf`, `hotfix`, `release`).
1. The change, code and tests together, following the recipe of [how-to.md](how-to.md) for its
   kind.
1. `pnpm verify` (and `pnpm test:integration`, when the project has an API and it changed).
1. Commit with a Conventional Commits message, `feat(<area>): <what>`
   ([CONTRIBUTING.md](../CONTRIBUTING.md#commits)). The hooks: `pre-commit` (staged files: no
   `.env`, secret scan, lint with fixes, format), `commit-msg` (commitlint), `pre-push` (no pushes
   to `main`, the branch name, `pnpm typecheck`, `pnpm test`).
1. `git push -u origin HEAD`, `gh pr create --fill`: the pull request template asks what and why,
   how it was tested and the release impact.
1. **Squash and merge** once **CI passed** and **Conventions** are green and a reviewer approved.

<!-- prometeo:begin api,audit -->

### Databases and migrations

Each API owns its database and its Prisma schema; the root commands take `--app`:

```sh
pnpm db:migrate --app <api> --name <name>   # a migration from the schema's changes, applied; client regenerated
pnpm db:deploy --app <api>                  # the committed migrations only, as a release does
pnpm db:seed --app <api>                    # the development accounts (local databases only)
pnpm db:up                                  # PostgreSQL alone
pnpm db:down                                # stop every service (the data stays)
```

`<api>` is the API's package; with one API in the project, `--app` may be left out.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

`api` is the product API: its schema `apps/api/prisma/schema.prisma`, its database `app`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

`audit-api` is Audit Hub's: its schema `apps/audit-api/prisma/schema.prisma`, its database `audit`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Commit each migration; never edit one that was applied, and a step that drops or renames what the
running version reads needs its `-- contract:` reason
([database.md](database.md#expand-and-contract)).

### The contracts

The APIs generate their contracts from their controllers and Zod schemas, and each client
generates its types from its API's contract. After a change to an API's routes or schemas:

```sh
pnpm contract
```

It regenerates, for each API of the project, its OpenAPI document, then its clients' types
(`src/api/schema.d.ts` in each client app).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

The product API's document is `openapi/api.json`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's is `openapi/audit-api.json`, after its event contract's JSON Schemas
(`packages/audit-contract/schema/`).
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Commit what changed; never edit them by hand. Each API's drift spec and each client's typecheck fail on a
contract that no longer matches ([openapi/README.md](../openapi/README.md)). Changes stay
additive: older clients keep working ([api-conventions.md](api-conventions.md)).

<!-- prometeo:end api,audit -->

### Tests

The suites, each next to its code ([testing.md](testing.md) says how to write them):

- `pnpm test` (Vitest, or Jest where a package uses it): every package's unit and component tests,
  the OpenAPI drift specs included. `pnpm test:coverage` adds the thresholds, reports in
  `apps/*/coverage/`.
  <!-- prometeo:begin api,audit -->
- `pnpm test:integration`: each API over HTTP against PostgreSQL, Redis and Mailpit, on its test
  database (`<db>_test`); the services up.
  <!-- prometeo:end api,audit -->
- `pnpm test:e2e`: the browser suites (Playwright), each with the servers it needs, on the
  apps it builds first; with the services up for the suites with an API. `E2E_SUITES=<suite>[,<suite>]`
  runs some only.
- `pnpm test:scripts`: the tests of the repository's scripts (`scripts/`, `tooling/`, the apps'
  and packages' `scripts/`).
- `pnpm --filter <package> test:watch`: one package in watch mode;
  `pnpm --filter <package> exec vitest run <path>` one folder.
  <!-- prometeo:begin api -->
- Product API: `apps/api/src/**/*.spec.ts` (no database), `*.int.spec.ts` (integration, with the
  authorization matrix of every owned record).
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- Web app: `apps/web/src/**/*.spec.ts(x)`; its browser suite, `E2E_SUITES=web` (the built app on
  `vite preview` at 4173 and the built API on 3100, on `app_e2e`, reseeded every run).
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- Mobile app: `apps/mobile/src/**/*.spec.ts(x)` and `*.int.spec.tsx` (screen to API), and the
  Maestro flows on a device ([The mobile app's tests](#the-mobile-apps-tests)); the web image's
  app links, `E2E_SUITES=app-links` (Docker).
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- Landing: `apps/landing/src/**/*.spec.ts`; its browser suite, `E2E_SUITES=landing` (the built
  pages on Astro's preview server, 4370).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- Audit Hub: `pnpm --filter audit-api test`, `pnpm --filter audit-panel test`; its browser suite,
  `E2E_SUITES=audit` (the built API on 3300 and the built panel on 4273, on `audit_e2e`); after a
  change to a connector, `pnpm connector:check`.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- Portfolio site: `apps/site/src/**/*.spec.ts` (100 % coverage); its browser suite,
  `E2E_SUITES=site` (the built pages on Astro's preview server).
  <!-- prometeo:end site -->
- `pnpm smoke`: read-only checks of a deployment or a local stack
  ([testing.md](testing.md#smoke-test)).

### Lint, types and the local gate

- `pnpm lint` / `pnpm lint:fix`: ESLint in every package (each composes its config from
  `@prometeo/eslint-config`), then the root's own files; zero warnings.
- `pnpm typecheck`: contract drift, generated types and `tsc` in every package, then the root's
  tooling.
- `pnpm format` / `pnpm format:check`: Prettier.
- `pnpm verify`: everything above that needs no service, with coverage, the build, the budgets
  and the security checks. Run it before every pull request.

Turborepo runs each package's tasks in dependency order and caches them (`turbo.json`).

### Dependencies

A dependency goes to the package that uses it, and the pull request says why:

- an app's or a library's: `pnpm --filter <package> add <dependency>`;
- the repository's tooling: `pnpm add -D -w <dependency>`;
- one that two or more packages share lives once in pnpm's catalog (`catalog:` in each
  `package.json`); `node scripts/catalog.mjs` reports what should move there.
  <!-- prometeo:begin mobile -->
- the mobile app's, always with `pnpm --filter mobile exec expo install <dependency>`: the version
  the Expo SDK expects. Those stay out of the catalog.
  <!-- prometeo:end mobile -->

Releases younger than seven days, unreviewed install scripts and licenses outside the policy are
refused ([CONTRIBUTING.md](../CONTRIBUTING.md#adding-a-dependency)).
<!-- prometeo:begin api -->

## The product API <a id="5-running-the-api"></a>

The API of the product's clients, in `apps/api`: identity only, with the routes each client needs.
There is no example business feature, table or seed beyond the development
accounts: your features add modules ([how-to.md](how-to.md#add-an-api-module)), and the contract
follows. There is no stand-in API either: every client and suite uses this one. Its modules and
layers: [architecture.md](architecture.md).

### Accounts and administrators <a id="56-accounts-and-administrators"></a>

Two roles, `admin` and `member`. An administrator lists, changes and removes users and invites
people by email; a member manages their own account. Public sign-up (`SIGN_UP_ENABLED`, off by
default; the local `.env` turns it on) creates members only, confirmed by email. Every account can recover
and change its password, change its email (confirmed by the new address, revertible from the old
one) and delete itself with its password (`POST /api/account/deletion`), with everything it owns;
the only administrator cannot delete theirs ([adr/0012-account-deletion.md](adr/0012-account-deletion.md)).

The seed's accounts are for development only. Anywhere else, create an account with its password
on standard input, never on the command line:

```sh
printf '%s' "$PASSWORD" | pnpm --filter api user:create --email <email> --name <name> --role admin
```

That is the way to the first administrator; administrators invite the rest. On a server, the same
command runs in the API's image ([Create the first administrator](step-by-step.md#create-the-first-administrator)).

### Sessions

Each kind of client the project has signs in on routes of its own, and the API keeps only the
routes of the clients the project has
([adr/0014-one-api-for-browser-and-mobile-sessions.md](adr/0014-one-api-for-browser-and-mobile-sessions.md)):

- Each session belongs to the client that started it: a refresh token presented by another
  client ends its session family. Access tokens carry their client (`cl`), so a route meant for one
  client refuses another's.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- **Browsers** use `/api/auth/*`: the access token in the response body, the refresh token in an
  httpOnly cookie (`__Host-refresh_token` in production), never readable by the page's scripts.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- **Phones** use `/api/mobile/*`: the refresh token in the body, kept by the app in the Keychain
  or the Keystore. Those routes refuse browsers (`MobileClientGuard`, 403).
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin api -->
- Every other route serves any client: capabilities (`GET /api/auth/capabilities`), sign-up
  requests, password resets, email changes, account deletion, users, invitations, health.

Refresh tokens rotate on every renewal; access tokens last 15 minutes. The details, the rate
limits and the CSRF defenses: [security.md](security.md#authentication-and-tokens).

### Email <a id="53-email"></a>

Sign-up confirmations, password resets, email changes, invitations and the security notices go
through an outbox in the database, sent by a worker with retries. Locally every message lands in
Mailpit (`http://localhost:8070`). Without `MAIL_SMTP_URL` email is off and the routes that need it
answer 503; `GET /api/auth/capabilities` tells a client which are available. The outbox's commands:

```sh
pnpm --filter api mail test --to you@example.com   # queue a test message and wait for it
pnpm --filter api mail status [--to <address>]     # the queue, or one address's messages
pnpm --filter api mail retry --id <id> | --failed  # send failed messages again
```

A retry starts a message's attempts again, each with a new validity; `--id` fails when that message
is not failed or has lost its address. A dropped (`expired`) message's last error says why:
`expired` (too late), `not_applicable` (no longer applies), `superseded` (an undone change of email
made it moot); `:held` after it means a worker was sending it at that moment and records the
outcome (it may still have gone out).

The links in those messages are `<APP_ORIGIN>/app/<screen>#token=…` (`APP_BASE_PATH`, `/app` by
default).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

The web app serves those screens. Locally `APP_ORIGIN` is the landing's address: open the link's
path and fragment on the web app's dev server instead (`http://localhost:5170/app/<screen>#token=…`).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

On a phone, the mobile app opens them once the domain proves it is the app's
([The app's links](#the-apps-links)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

A real SMTP server, the sender and the limits: [environment.md](environment.md#api-variables); how
the outbox works: [architecture.md](architecture.md#email).
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

### Push notifications <a id="59-push-notifications"></a>

The API sends push notifications through Expo's push service, to every phone of the account that
allowed them, through an outbox like email's. One kind ships: the security notice of a changed
password ("Your password was changed", opening Settings). Off by default: `PUSH_ENABLED=true` turns
it on, and `EXPO_ACCESS_TOKEN` (an access token of the Expo account, with enhanced push security
turned on at expo.dev → Settings → Access tokens) keeps anyone who learns a phone's token from
sending to it ([environment.md](environment.md#api-variables)). The app registers the phone at
`PUT /api/mobile/devices/{installationId}` once the user allows notifications in Settings, and
removes it at sign-out ([mobile-architecture.md](mobile-architecture.md#notifications)).

To receive them you need a real phone with a development or release build, built with an EAS
project and its credentials (REQUIERE CONFIGURACIÓN; step by step in
[step-by-step.md](step-by-step.md#push-and-error-reporting-services)): on Android, the Firebase
project's `google-services.json` as the file-type EAS variable `GOOGLE_SERVICES_JSON` and its FCM
V1 key; on iOS, an APNs key. Emulators and simulators get no push token: the app registers nothing
there. The outbox's command:

```sh
pnpm --filter api push status   # whether push is on, the queue, the devices, the latest failures
```

A notification of your own: [how-to.md](how-to.md#send-a-push-notification); how the outbox works:
[architecture.md](architecture.md#push-notifications); when notifications do not arrive:
[incident-response.md](incident-response.md#19-push-notifications-not-delivered).
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### The product API's commands

`pnpm --filter api <script>`, besides `dev`, `build`, `start`, `typecheck`, `lint`, `test`,
`test:coverage` and `test:integration`: `openapi:export` (part of `pnpm contract`), `db:migrate`,
`db:deploy`, `db:seed` (what the root `pnpm db:*` run), `user:create` and `mail` (above).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

`e2e:server` runs the built API for the web app's browser suite, on its own database.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

`push status` reports the push outbox (above).
<!-- prometeo:end mobile -->
<!-- prometeo:begin web -->

## The web app

A React single-page app in `apps/web`, served under `/app/` of the product's origin, next to the
landing at `/` and the API at `/api`: one origin for the browser, so the refresh cookie stays
same-origin and no CORS is involved. Its pages: sign-in, sign-up and its confirmation, password
recovery, the invitation and email-change links, home, the account (profile, email, password,
deleting the account) and, for administrators, users and invitations. React Router routes them
under the `/app` basename; the API's emailed links (`APP_BASE_PATH`) follow it.

- **Run it:** `pnpm dev` (or `pnpm dev --only api,web`), then `http://localhost:5170/app/`. Its dev
  server and `vite preview` forward `/api` to `API_PROXY_TARGET` (`http://127.0.0.1:3070`).
- **Data:** a typed client from `openapi/api.json` (`apps/web/src/api/`); the session in
  `apps/web/src/auth/` keeps the access token in memory and renews it with the cookie.
- **Runtime configuration:** the app reads `/app/app-config.json` at start (`APP_ENVIRONMENT`,
  `APP_RELEASE`, `WEB_SENTRY_DSN`, `WEB_SENTRY_SAMPLE_RATE`, `WEB_VITALS_SAMPLE_RATE`): locally the
  dev server writes it from its own environment (`WEB_VITALS_SAMPLE_RATE=0 pnpm dev`, for example),
  in production the web image from `web.env`. Public values only
  ([environment.md](environment.md#web-variables)).
- **Web Vitals:** every page load reports them to the API by default; the dashboards and alerts of
  `observability/` read them ([observability.md](observability.md)).
- **Build:** `pnpm --filter web build` (types, then Vite into `apps/web/dist/`), checked against
  its budget by `pnpm perf:check`; `pnpm --filter web preview` serves the build.
- **Tests:** `pnpm --filter web test`; the browser suite `E2E_SUITES=web pnpm test:e2e`.

A new page, a role, a variable: [how-to.md](how-to.md). Error handling end to end:
[error-handling.md](error-handling.md).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

## The mobile app

An Expo (SDK 58) app for Android and iOS in `apps/mobile`: file-based navigation with protected
route groups, a typed API client from `openapi/api.json`, a secure session (the refresh token in the
Keychain or the Keystore), offline awareness, a design system with light and dark themes, error
reporting, analytics with consent, feature flags, push notifications, accessibility checks and
end-to-end flows. Its layers and rules: [mobile-architecture.md](mobile-architecture.md).

**Native code is generated.** `apps/mobile/android/` and `apps/mobile/ios/` are produced by
`expo prebuild` from `apps/mobile/app.config.ts` and never committed or edited by hand. There is no
Expo Go: the app runs as a **development build**, your own binary with developer tools.

**Build variants.** One codebase, four variants (`APP_VARIANT`): `development`, `preview`, `e2e`,
`production`, each with its own application id (`APP.identifier` + `.dev`, `.preview`, `.e2e`, or
nothing) and URL scheme (`APP.scheme` + `-dev`, `-preview`, `-e2e`), so they install side by side
([releases.md](releases.md#build-variants-and-profiles)).

### Run it on a device

| Goal                                                | Commands                                                                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First time on Android                               | the API running (`pnpm dev`), `apps/mobile/.env` created, then `adb reverse tcp:3070 tcp:3070` and `pnpm android` in a second terminal                           |
| First time on iOS (macOS)                           | the same with `pnpm ios` (the simulator reaches `localhost` directly)                                                                                            |
| Every other day                                     | `pnpm dev` and `pnpm start`, then open the installed app                                                                                                         |
| After a native change                               | `pnpm prebuild`, then `pnpm android` / `pnpm ios` (they regenerate nothing while `apps/mobile/android/` and `apps/mobile/ios/` exist)                            |
| A development build without Android Studio or Xcode | `eas build --profile development --platform android` (or `development-simulator` for the iOS simulator) in `apps/mobile`, and install it from the link it prints |

The app talks to the real API with the seed's accounts. In the running app: `r` in the `pnpm start`
terminal reloads, `j` opens React Native DevTools, `m` opens the developer menu on the device. Run
`adb reverse tcp:3070 tcp:3070` again after every emulator restart.

To see an error state by hand, put the e2e proxy between the app and the API: run
`node apps/mobile/scripts/e2e-proxy.mjs` (port 4010, in front of the API on 3070), set
`EXPO_PUBLIC_API_URL=http://localhost:4010` and `adb reverse tcp:4010 tcp:4010`, then fail what you
want to see: `curl -X POST localhost:4010/__e2e/sessions/revoke` ends the session at the app's next
request, `curl -X POST localhost:4010/__e2e/sessions/expire` makes the app renew it,
`curl -X POST localhost:4010/__e2e/faults -H 'Content-Type: application/json' -d '{"route":"GET /api/users/me","status":500}'`
fails the home screen, and `curl -X POST localhost:4010/__e2e/faults/clear` lets every request
through again ([testing.md](testing.md#end-to-end)).

### The app's links

The API's emailed links (`<APP_ORIGIN>/app/<screen>#token=…`) open the app's screens once
`APP.linkDomain` is that domain and the web image serves the app's identity
(`APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS`,
[environment.md](environment.md#web-variables)) in `/.well-known/apple-app-site-association` and
`/.well-known/assetlinks.json`. Until then a link opens in the browser, on the page the web image
serves at that address. Accepted paths live in
`apps/mobile/src/lib/links.ts`; a link never performs an action by itself
([mobile-architecture.md](mobile-architecture.md#deep-links)).

A development build claims no domain: open a link with its scheme instead, keeping the screen and
the fragment: `adb shell am start -a android.intent.action.VIEW -d 'templateapp-dev://reset-password#token=…'`
(`xcrun simctl openurl booted '…'` on the iOS simulator).

### The mobile app's tests

- `pnpm --filter mobile test` (Jest): unit, component and screen-to-API integration tests;
  `pnpm --filter mobile test features/admin` runs one folder.
- `pnpm test:e2e:mobile`: the Maestro flows (`apps/mobile/.maestro/flows/`) on an emulator or a
  phone with a release build of the `e2e` variant installed, against the real API (`pnpm dev`, after
  `pnpm db:seed --app api`), through the e2e proxy on `127.0.0.1:4010` it starts and stops
  (`adb reverse tcp:4010 tcp:4010`; its log: `apps/mobile/.maestro/results/e2e-proxy.log`).
- `pnpm test:e2e:mobile:stack`: the flows that need email, read from Mailpit (sign-up, change of
  email, password recovery, account deletion), on the same build and setup.
- `pnpm expo:doctor`: expo-doctor, every check; dependency versions against the installed SDK's
  manifest.

The commands to build the `e2e` variant: [step-by-step.md](step-by-step.md#the-end-to-end-flows-on-an-emulator).

### Builds, stores and OTA updates

EAS builds, signs, submits and updates the app; EAS CLI runs in `apps/mobile`, where `eas.json` and
the app config are.

- **Versions:** `apps/mobile/package.json` holds the version users see (release-please bumps it
  with the repository's version); EAS increments the build numbers of production builds.
- **Builds:** development builds by developers; `preview` and `production` through the **EAS
  build** workflow from a commit on `main` (production: a release tag).
- **Stores:** production builds go to Google Play's internal track (as a draft) and TestFlight;
  releasing to the public happens in Play Console and App Store Connect, with a staged or phased
  rollout.
- **OTA updates:** the **EAS update** workflow ships JavaScript and assets to installed builds of
  the same runtime version (native fingerprint) without a store release; a native change always
  needs a new build.
- **Rollback:** the **EAS rollback** workflow republishes an earlier update or goes back to the
  embedded bundle; a store release is halted in the store and fixed with an update or a new build.
- **Minimum supported version:** the API's `MOBILE_MIN_VERSION_IOS` and `MOBILE_MIN_VERSION_ANDROID`
  answer 426 to older apps, which show the update screen with the store links
  (`EXPO_PUBLIC_STORE_URL_*`) ([releases.md](releases.md#minimum-supported-version)).

EAS commands (`eas <command>`): `login`, `init`, `build`, `build:list`, `submit`, `update`,
`update:list`, `update:edit`, `update:republish`, `update:roll-back-to-embedded`, `channel:list`,
`channel:protect`, `credentials`, `env:create`, `env:list`, `device:create`, `fingerprint:compare`.
All of it in detail: [releases.md](releases.md); what the stores require:
[store-compliance.md](store-compliance.md).

### Monitoring a released app

- **Sentry** (when `EXPO_PUBLIC_SENTRY_DSN` is set): crashes and errors with the release, build,
  update id and channel; source maps uploaded by builds and by the EAS update workflow.
- **The stores:** Play Console → Android vitals (crashes, ANRs); App Store Connect / Xcode
  Organizer (crashes, energy, hangs); ratings and reviews.
- **EAS:** `eas update:insights`, `eas channel:insights` (adoption and crash rates per update).
- **Settings → About** in the app shows the version, build and update a user runs: ask for it in
  bug reports.
- **The API:** the alert `ApiClientsRefusedAsOutdated` warns when a minimum version locks most
  installs of a platform out.

The app's own commands, `pnpm --filter mobile <script>`: `start`, `android`, `ios`, `prebuild`
(the root runs these four as `pnpm start`, `pnpm android`, `pnpm ios`, `pnpm prebuild`),
`types:generate` (Expo's types, typed routes), `api:types`, `build` (the production bundles of both
platforms), `bundle:check`, `perf:check`, `test`, `test:e2e`, `test:e2e:stack`, `expo:doctor`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

## The landing <a id="57-the-landing"></a>

The public site in `apps/landing` (Astro): the home page, privacy, account deletion and a not-found
page, in English (`/`) and Spanish (`/es/`), with no client JavaScript (the CSP has
`script-src 'none'` and the budget is 0 kB). It offers the product's clients, and only those: what
the project drops goes from the site too ([how-to.md](how-to.md#the-clients-on-the-landing)).
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

With the web app its actions open it at `/app/` (the header's "Sign in", the home page's "Start in
your browser") and the home page shows it in a browser window.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

With the mobile app it also says where to download it (the store badges, the phone on the home
page) and serves the page its links show where
the app does not open them; the account deletion page is the URL Google Play's Data safety form
asks for.
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

`pnpm dev` serves it at `http://localhost:4370`; `pnpm --filter landing build` (`astro check`
first) then `pnpm --filter landing preview` show the built pages on the same port.

What a product changes (REQUIERE CONFIGURACIÓN):

- **The name**: `SITE_NAME` in `apps/landing/src/lib/site.ts`.
- **The address for privacy and deletion**: `PRIVACY_EMAIL` in the same file; someone must read
  it.
- **The texts**: `apps/landing/src/i18n/en.ts` and `es.ts`, in the same change (a missing text
  fails the build).
- **The privacy policy**: `privacy` in both dictionaries: the legal text, the providers, the
  retention periods; then drop its template notice.
- **The picture and the icon**: `apps/landing/public/og.png` (1200 × 630) and `favicon.svg`.
- **The colors and type**: `apps/landing/src/styles/global.css` (light and dark); Tailwind classes
  from there only (lint).
  <!-- prometeo:end landing -->
  <!-- prometeo:begin mobile -->
- **The store pages** (the badges): `apps/landing/src/lib/stores.ts` once the listings exist;
  empty, the badges stay hidden. The name is the same as `APP.name` in `apps/mobile/app.config.ts`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->

How to change it, and how the public web image serves it:
[how-to.md](how-to.md#change-the-landing).
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

## Audit Hub

A self-hosted audit-log and security service: the applications you connect send it their security,
audit, access and system events through a connector, and it seals them, runs detection rules,
raises alerts and gives administrators, auditors and viewers their own pages. Every account signs
in with a second factor (an authenticator app); there is no public sign-up.

- **Run it:** `pnpm dev` (or `pnpm dev --only audit-api,audit-panel`): the panel at
  `http://localhost:5171`, the API at `http://127.0.0.1:3071/api`. `pnpm dev:totp` prints the
  development accounts' current code; `pnpm dev:demo` fills the admin pages with demo applications.
- **Its commands:** `pnpm --filter audit-api <script>`: `user:create`, `user:reset-mfa`, `mail`,
  `audit` (integrity, retention, exports, the end of an application).
- **Connectors:** `pnpm connector <add|status|diff|update|migration> --target <project> [--kind api|spa|expo]`
  installs and updates a connector in a project's API, web app or mobile app;
  `pnpm connector:check`, when the repository also holds the product, installs each one in a
  throwaway copy of the product's apps and runs their gates there.
- **The production-like stack:** [The production-like stacks](#the-production-like-stacks).

Its guides: running and operating it, every variable, email, alert channels, IP geolocation, the
first administrator, the admin pages: [audit/operations.md](audit/operations.md). Connecting an
application: [audit/connection-guide.md](audit/connection-guide.md). Its security design:
[audit/security.md](audit/security.md); its runbooks:
[audit/incident-response.md](audit/incident-response.md); the legal documents:
[audit/privacy/README.md](audit/privacy/README.md).
<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

## The portfolio site

A static portfolio for a person or a small studio, in `apps/site`: their name, their selected
work, who they are, what they offer and how to write to them, in English and Spanish. Astro builds
it into plain HTML and CSS; no page runs JavaScript, and its Content-Security-Policy says so. It
has no API, no database and no server of its own to look after.

```sh
pnpm --filter site dev        # http://localhost:4371, reloaded on every change
pnpm --filter site build      # checks the types and the content, writes apps/site/dist
pnpm --filter site preview    # serves the build on http://localhost:4371
pnpm --filter site test       # the specs, 100 % coverage
E2E_SUITES=site pnpm test:e2e # the browser suite on the built pages
```

- **Make it yours** (REQUIERE CONFIGURACIÓN): the template ships a sample person and four sample
  projects. Replace the name, the texts in both languages, the projects and their covers, the
  share picture and the icon, then set `SAMPLE` to `false` in `apps/site/src/lib/site.ts`: until
  then every page asks search engines to leave it out. Every file, and the rules for texts,
  projects, pictures and typefaces: [site.md](site.md#make-it-yours).
- **The look**: colours, typefaces, sizes and spacing are tokens at the top of
  `apps/site/src/styles/global.css`, light and dark.
- **What the pages may load**: this origin only, no script, no inline style; `pnpm perf:check`
  holds the JavaScript budget at 0 kB and reads every page for anything the policy refuses
  ([site.md](site.md#what-the-pages-may-load)).
- **Publishing**: the **Deploy the site** workflow publishes it on GitHub Pages; the image
  (`apps/site/Dockerfile`) serves it from a server of your own, checked after each deployment with
  `pnpm smoke --url <origin> --platform site` ([site.md](site.md#publish-it)).

<!-- prometeo:end site -->

<!-- prometeo:begin api,audit -->

## Environment and configuration

Where configuration lives:

- `.env` (root, from `.env.example`): the ports Docker Compose publishes and the production-like
  stacks' secrets. Never committed.

<!-- prometeo:end api,audit -->
  <!-- prometeo:begin api -->

- `apps/api/.env` (from `apps/api/.env.example`): the product API's settings (database, secrets,
  email, Redis, limits, optional integrations). The API reads them only in
  `apps/api/src/env/env.ts` and refuses to boot with an invalid one, naming it. Every variable, its
  default and its rules: [environment.md](environment.md#api-variables).
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- The web app reads no `.env`: its dev server takes `API_PROXY_TARGET` and the runtime settings of
  `/app/app-config.json` from the command's environment (`apps/web/.env.example` lists them); in
  production, the web image's `web.env`. Public values only.
  <!-- prometeo:end web -->
  <!-- prometeo:begin mobile -->
- `apps/mobile/.env` (from `apps/mobile/.env.example`): the app's public configuration
  (`EXPO_PUBLIC_*`), compiled into the app and readable by anyone: never a secret.
  `apps/mobile/src/config/env.schema.ts` validates it when the app config is evaluated (a bad
  value fails the build) and at start. For builds, the EAS environment variables of each
  environment ([releases.md](releases.md#environment-variables)).
- `apps/mobile/app.config.ts` → `APP`: name, slug, identifier, URL scheme, EAS project id and
  owner, link domain, colors (REQUIERE CONFIGURACIÓN); `apps/mobile/eas.json`: build profiles and
  store submission. Committed.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin landing -->
- The landing reads no `.env` either: `PUBLIC_URL`, the origin of its canonical links, goes in the
  build command's environment (`apps/landing/.env.example`); the web image writes the real origin
  into every page it serves.
  <!-- prometeo:end landing -->
  <!-- prometeo:begin audit -->
- `apps/audit-api/.env` (from its example): Audit Hub's API, with variables of its own
  (`AUDIT_SECRETS_KEY`, `AUDIT_INTEGRITY_KEY`, alert webhooks, IP geolocation):
  [audit/operations.md](audit/operations.md#environment-variables). The panel reads no `.env`:
  its dev server takes its settings from the command's environment
  (`apps/audit-panel/.env.example`).
  <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

- On a server: one file per container in the deployment folder (`api.env`, `migrate.env`, …),
  copied from the `*.env.example` files of `deploy/`; in GitHub, the environments' variables and
  secrets ([Repository settings](#repository-settings)).

Every port of the development services moves from the root `.env` (`DB_PORT`, `REDIS_PORT`,
`MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`, `OTLP_HTTP_PORT`, `GRAFANA_PORT`, `PROMETHEUS_PORT`): change
one, and the matching URL in the APIs' `.env` files (`pnpm dev` points out a mismatch). The full
list: [Appendix](#appendix-ports-accounts-and-documents).

### Optional infrastructure

Each API runs without these and keeps working when one is down ([architecture.md](architecture.md#optional-infrastructure)):

- **Redis**: shared rate limits, cache, locks and idempotency across instances. On with
  `REDIS_URL`, `RATE_LIMIT_STORE=redis` and `CACHE_STORE=redis` (`REDIS_REQUIRED=true` makes
  readiness depend on it); without it, in-process stores for one instance.
- **Sentry**: `SENTRY_DSN` for an API, and a DSN of its own for each app; without them, errors go
  to the logs only ([step-by-step.md](step-by-step.md#error-reports-sentry)).
- **OpenTelemetry**: `OTEL_EXPORTER_OTLP_ENDPOINT` exports traces and metrics. A local backend
  (collector, Prometheus, Tempo, Loki and Grafana with every dashboard of `observability/`):
  `docker compose --profile observability up -d`, then
  `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4378` and Grafana at `http://localhost:3072`
  ([observability.md](observability.md#local-backend)).

<!-- prometeo:end api,audit -->

## Deployment

<!-- prometeo:begin site -->

The portfolio site is published by hand from the Actions tab (**Deploy the site**, on GitHub
Pages), or served by its own image from a server of yours: [site.md](site.md#publish-it).

<!-- prometeo:end site -->

<!-- prometeo:begin api,audit -->

Each API of the project deploys with its images to a Linux server of its own, with Docker: the
reference target ([deploy-vps.md](deploy-vps.md)). Each server holds Caddy for TLS, the images, PostgreSQL with a nightly
backup (or a managed one) and Redis. A workflow started by a person publishes the images once per
commit, checks the server's files, migrates, rolls out, runs the smoke test and rolls back by
itself; staging first, then the same commit to production after a reviewer approves. On
DigitalOcean, Terraform builds each server (`infra/terraform/digitalocean`, `pnpm iac:database`).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product's server** (`deploy/vps`, on the server `/srv/app`): the API, its migration job and
the public web image, deployed by the **Deploy** workflow (`deploy.yml`) to the GitHub environments
`staging` and `production`.

The public web image (`deploy/web-image/`) serves the product's origin and forwards `/api` to the
API.
<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

It serves the landing at `/`.
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

It serves the web app under `/app/`, with its runtime configuration.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

It serves the mobile app's link files, and a page at the app's links for a browser that opens
them.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

Its settings are `web.env` ([environment.md](environment.md#web-variables)).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub's server** (`deploy/audit-vps`, on the server `/srv/audit-hub`): its API, its
migration job and the panel's image, deployed by the **Deploy Audit Hub** workflow
(`deploy-audit.yml`) to the environments `audit-staging` and `audit-production`. Even when the
repository holds a product, Audit Hub runs apart from it: its own server, database, images and
reviewers.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Where each part is explained:

- Set up a server: [deploy-vps.md](deploy-vps.md); step by step, with a check after each step:
  [step-by-step.md](step-by-step.md#the-servers).
- Deploy, roll back: [deploy-vps.md](deploy-vps.md#operations), [ci-cd.md](ci-cd.md#deployment). A
  rollback is a deployment of an earlier commit or tag, or `./rollback.sh` on the server.
- Builds of the stack's images and their scans: [ci-cd.md](ci-cd.md#images).

### The production-like stacks

Docker Compose builds the production images from their Dockerfiles and runs them with production
settings on your machine: not a deployment (no TLS, local credentials, loopback only).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

<a id="55-the-production-like-stack"></a>The product:
`docker compose --profile stack up --build` applies the migrations and serves everything at
`http://localhost:8090` (the public web image in front of the API, at `/api`), with Redis. It needs
`JWT_ACCESS_SECRET` in the root `.env`. `pnpm smoke --url http://localhost:8090` checks it.
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

To try the app's update screen, start it with `STACK_MOBILE_MIN_VERSION_ANDROID=99.0.0` (or `_IOS`)
in the root `.env`: every request from the app then answers 426.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub: `docker compose --profile audit-stack up --build` serves its panel's image, with the API
at `/api`, at `http://localhost:8091`. It needs `AUDIT_JWT_ACCESS_SECRET`, `AUDIT_SECRETS_KEY` and
`AUDIT_INTEGRITY_KEY` in the root `.env` (each its own `openssl rand -hex 32`).
`pnpm smoke --platform audit --url http://localhost:8091` checks it.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Each uses the development database. Stop with `Ctrl+C`, then
`docker compose --profile <profile> down`.

## Operations

- **Smoke test:** `pnpm smoke --url <public URL> [--api <API URL>] [--release <commit>]` checks a
  deployment or a local stack, read-only, so it is safe against production; the deployment
  workflows run it after every rollout ([testing.md](testing.md#smoke-test)).

<!-- prometeo:end api,audit -->
  <!-- prometeo:begin audit -->

`--platform audit` checks Audit Hub's.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin mobile -->

`--require-app-links` fails while the mobile app's link files are missing.
  <!-- prometeo:end mobile -->
<!-- prometeo:begin api,audit -->

- **Backups and restores:** with the database on the server, a nightly backup kept on it and
  copied off it; with a managed database, the provider's backups and point-in-time recovery
  ([deploy-vps.md](deploy-vps.md#backups), [disaster-recovery.md](disaster-recovery.md)). A restore
  drill every quarter.
- **Dashboards and alerts:** the metric catalogs, dashboards, SLOs and alert rules of
  `observability/`, loaded into your backend ([observability.md](observability.md#dashboards-and-alerts-as-code),
  [alerting.md](alerting.md)); `pnpm observability:check` tests them locally as CI does. The uptime
  checks: [observability.md](observability.md#uptime-monitoring).
- **Incidents:** the runbooks, one per alert, in [incident-response.md](incident-response.md).

<!-- prometeo:end api,audit -->
  <!-- prometeo:begin audit -->

- **Audit Hub's operations:** its runbooks ([audit/incident-response.md](audit/incident-response.md)),
  the integrity checkpoints kept outside it, privacy requests and the end of an application
  ([audit/operations.md](audit/operations.md#privacy-requests-accounts-and-the-end-of-an-application)).
  <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

- **The servers:** old images removed and a reboot when needed, every month
  ([deploy-vps.md](deploy-vps.md#keep-the-server-healthy)); a setting or a secret changed
  ([deploy-vps.md](deploy-vps.md#change-a-setting-or-a-secret)); a server lost
  ([deploy-vps.md](deploy-vps.md#recover-a-lost-server)).

`pnpm iac:check` and `pnpm observability:check` check the servers' code locally (Docker), as CI
does.

<!-- prometeo:end api,audit -->

## Repository settings

Once per repository, after the first push (REQUIERE CONFIGURACIÓN). Step by step:
[step-by-step.md](step-by-step.md#repository-settings); details and reasons:
[ci-cd.md](ci-cd.md#setting-up-the-repository).

- **Pull requests:** squash merging only, the pull request title as the default message, head
  branches deleted after merge (Settings → General).
- **Workflow permissions:** read-only by default, and "Allow GitHub Actions to create and approve
  pull requests" for the release pull request (Settings → Actions → General).
- **Rulesets:** `gh api repos/OWNER/REPO/rulesets --method POST --input .github/rulesets/main.json`
  (pull requests, **CI passed** and **Conventions**, code owners, linear history, no force pushes)
  and `.github/rulesets/tags.json` (release tags `v*` immutable). They need a public repository or
  GitHub Team; with GitHub Pro, a branch protection rule on `main` instead. On the Free plan with a
  private repository neither exists: `main-guard.yml` then reports a push to `main` that is not a
  merged pull request ([ci-cd.md](ci-cd.md#required-check)).
- **Code security:** Dependabot alerts and security updates, secret scanning with push protection,
  private vulnerability reporting (Settings → Code security).
- **Opt-in analysis**, for a public repository or one with GitHub Advanced Security:
  `gh variable set ENABLE_CODEQL --body true` (CodeQL on every pull request and weekly) and
  `gh variable set ENABLE_DEPENDENCY_REVIEW --body true`. A private project without Advanced
  Security leaves them unset: Semgrep (`pnpm sast`) runs in CI either way.
- **Release token** (optional): `gh secret set RELEASE_PLEASE_TOKEN`, a GitHub App token or a
  fine-grained token (contents, pull requests, issues), so the release pull request runs every
  pull request workflow ([ci-cd.md](ci-cd.md#release-pull-requests)).
- **Images:** `gh variable set IMAGE_PREFIX --body ghcr.io/<owner>/<repo>` (lowercase).
- **Passive DAST of staging**, once it exists, with a repository variable naming the staging
  origin.
  <!-- prometeo:begin api -->
  `DAST_STAGING_URL` for the product.
  <!-- prometeo:end api -->
  <!-- prometeo:begin audit -->
  `AUDIT_DAST_STAGING_URL` for Audit Hub.
  <!-- prometeo:end audit -->

The environments and what each holds:

- **Every environment** allows deployments from `main` only; the production ones also require a
  reviewer (tick "Prevent self-review").
  <!-- prometeo:begin api -->
- `staging` and `production`: the product's server. Variables `DEPLOY_HOST`, `PUBLIC_URL`
  (`DEPLOY_USER`, `DEPLOY_PATH` when they differ from `deploy` and `/srv/app`); secrets
  `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`. The repository variable `DEPLOY_TARGET=vps`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- `preview` and `production`: the EAS workflows. Secrets `EXPO_TOKEN` and, with Sentry,
  `SENTRY_AUTH_TOKEN`; repository variables `SENTRY_ORG` and `SENTRY_PROJECT`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- `audit-staging` and `audit-production`: Audit Hub's server. Variables `DEPLOY_HOST`,
  `PUBLIC_URL` (`DEPLOY_USER`, `DEPLOY_PATH` when they differ from `deploy` and `/srv/audit-hub`);
  secrets `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`. The repository variable `AUDIT_DEPLOY_TARGET=vps`
  (`DEPLOY_TARGET` when it is unset).
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- `github-pages`: the portfolio site's publication, created by GitHub when Pages is set to
  **GitHub Actions** (Settings → Pages); add a required reviewer if publishing needs one.
  <!-- prometeo:end site -->

Every secret and variable, where it lives and what reads it:
[ci-cd.md](ci-cd.md#secrets-and-variables).

## CI/CD

- **CI** (every pull request and push to `main`): a plan job (`scripts/ci/plan.mjs`) finds the
  apps present and the ones a change affects, then runs their gates: format, lint, types,
  workflows, Semgrep, infrastructure and observability as code, unit tests with coverage, security,
  build and budgets, each API's integration suite, the browser suites, the images built and
  scanned and `pnpm docs:check`. Required check: **CI passed**.
  <!-- prometeo:begin audit -->
  With Audit Hub, also the connectors' check against the product's apps, when the repository
  holds them.
  <!-- prometeo:end audit -->
- **Conventions** (every pull request, again when its title is edited): the branch name and the
  title. Required check: **Conventions**.
- **Release** (push to `main`): release-please keeps a release pull request; merging it tags
  `v<version>` and publishes the GitHub release with an SBOM. One version for the whole repository.
- **Dependabot auto-merge** and **Main guard**: approved patch and minor updates merge once CI
  passes; a push to `main` that is not a merged pull request opens an issue.
- **CodeQL** (opt-in), **Cerberus** (an advisory security sweep, `CERBERUS_SSH_KEY`), **DAST**
  (weekly, OWASP ZAP on the production images, or a passive scan of staging).
  <!-- prometeo:begin api -->
- **Deploy** (by hand, from `main`): the product's server ([Deployment](#deployment)).
  <!-- prometeo:end api -->
  <!-- prometeo:begin audit -->
- **Deploy Audit Hub** (by hand, from `main`): Audit Hub's server.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin mobile -->
- **E2E (Android)** (pull requests and pushes that touch the app or the API): a release build of the
  `e2e` variant on an emulator, the Maestro flows against the real API.
- **EAS build**, **EAS update**, **EAS rollback** (by hand, from `main`): the gates, then a build of
  `preview` or `production` (optionally submitted), an OTA update (optionally staged), or a
  rollback.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin site -->
- **Deploy the site** (by hand): the site built for its Pages address and published
  ([The portfolio site](#the-portfolio-site)).
  <!-- prometeo:end site -->

No pull request can publish, deploy, sign or release: [ci-cd.md](ci-cd.md#what-protects-production).
Every workflow, its trigger and its secrets: [ci-cd.md](ci-cd.md#workflows).

## Keeping the project up to date

- **Dependabot** (`.github/dependabot.yml`, at the root): npm (the catalog included), the
  workflows' actions, the Docker images and Terraform, every week. Approve its pull requests: patch
  and minor updates merge themselves once CI is green; majors and workflow updates you merge by
  hand ([ci-cd.md](ci-cd.md#dependency-updates)).
- **The catalog:** a version shared by several packages is changed once, in `pnpm-workspace.yaml`
  (`catalog:`), and reaches every package; `pnpm deps:check` checks the policy.
  <!-- prometeo:begin mobile -->
- **Expo SDK upgrades** (about three a year): one SDK at a time, with `expo install --fix`, a new
  build and the upgrade test ([releases.md](releases.md#expo-sdk-upgrades)). The stores' deadlines
  follow them: Google Play's target API level each August, Apple's minimum Xcode/SDK each spring.
  <!-- prometeo:end mobile -->
- **What Dependabot never proposes:** a Node.js LTS major (each October), pnpm, TypeScript,
  PostgreSQL and Redis majors, the pinned tool versions ([ci-cd.md](ci-cd.md#keeping-the-stack-current)).
  <!-- prometeo:begin api,audit -->
- **A PostgreSQL major** is a dump and restore ([ci-cd.md](ci-cd.md#postgresql-and-redis)).
  <!-- prometeo:end api,audit -->
- **Prometeo itself:** a project created from it does not follow it automatically; compare a
  release's changes and bring over what you need.

The maintenance calendar:

| When          | What                                                                                                                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every week    | Dependabot's pull requests; the DAST results (Mondays)                                                                                                                                                                |
| Every quarter | The audit exceptions (`audit.ignore`) and security `overrides` of `pnpm-workspace.yaml` (remove an override once `pnpm why <package>` shows a fixed version without it); the pinned tool versions; tokens that expire |

<!-- prometeo:begin api,audit -->

Each server of the project also:

| When          | What                                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every month   | Remove old images, keeping the running release and the rollback target; reboot when `/var/run/reboot-required` exists ([deploy-vps.md](deploy-vps.md#keep-the-server-healthy))                                                  |
| Every quarter | A restore drill ([disaster-recovery.md](disaster-recovery.md#restore-testing)), a test alert through the routing ([alerting.md](alerting.md#escalation-requiere-configuración)), the copy of the backups off the server checked |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

With the mobile app also: every release, a preview build tested on devices before production;
every year, the Apple Developer membership and the distribution certificate renewed
(`eas credentials -p ios`) before they expire, or the production workflow's iOS build fails.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

With Audit Hub also: every month, the new IP geolocation files on each server; as decided, the last
integrity checkpoint digest copied outside Audit Hub ([audit/operations.md](audit/operations.md)).
<!-- prometeo:end audit -->

## Command reference

Root scripts, `pnpm <script>`. A project has those of its apps only.

### Development

- `pnpm install`: dependencies, the Git hooks, each package's generated code.
- `pnpm dev [--only <app>[,<app>]] [--no-services]`: the services the APIs need, then the dev
  servers, and a box with their addresses.
- `pnpm generate`: each package's generated code (an API's Prisma client, Astro's types).
  <!-- prometeo:begin api,audit -->
- `pnpm services:up`: the services the APIs need (PostgreSQL, Mailpit, Redis), in Docker, waiting
  until healthy.
- `pnpm db:up` / `pnpm db:down`: PostgreSQL alone / stop every service (the data stays).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin mobile -->
- `pnpm start`: Metro for an installed development build. `pnpm android` / `pnpm ios`: compile,
  install and run a development build. `pnpm prebuild`: regenerate `apps/mobile/android/` and
  `apps/mobile/ios/`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- `pnpm dev:demo`: Audit Hub's demo applications and their activity. `pnpm dev:totp`: the
  development accounts' current code.
  <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Databases and contracts

- `pnpm db:migrate [--app <api>] [--name <name>]`: create a migration from the schema's changes,
  apply pending ones, regenerate the client.
- `pnpm db:deploy [--app <api>]`: apply the committed migrations only.
- `pnpm db:seed [--app <api>]`: the development accounts (local databases only).
- `pnpm contract`: the contracts, then the clients' types.

<!-- prometeo:end api,audit -->

### Quality

- `pnpm lint` / `pnpm lint:fix`, `pnpm typecheck`, `pnpm format` / `pnpm format:check`.
- `pnpm build`: every app's production build.
- `pnpm perf:check`: each app's budget, after `pnpm build`.
- `pnpm docs:check`: every relative link and anchor of the Markdown files.
- `pnpm verify`: the local gate: format, lint, types, coverage, build, budgets, security.
  <!-- prometeo:begin mobile -->
- `pnpm expo:doctor`: expo-doctor, every check (`pnpm verify` runs it too).
  <!-- prometeo:end mobile -->

### Tests

- `pnpm test` / `pnpm test:coverage`: unit and component tests.
  <!-- prometeo:begin api,audit -->
- `pnpm test:integration`: each API against PostgreSQL, Redis and Mailpit.
  <!-- prometeo:end api,audit -->
- `pnpm test:e2e`: the browser suites; `E2E_SUITES` picks some.
- `pnpm test:scripts`: the repository scripts' tests.
  <!-- prometeo:begin mobile -->
- `pnpm test:e2e:mobile` / `pnpm test:e2e:mobile:stack`: the Maestro flows, without and with
  email.
  <!-- prometeo:end mobile -->

### Security and supply chain

- `pnpm security`: `pnpm audit` (high), the dependency and license policy, the secret scan.
- `pnpm deps:check` / `pnpm secrets:scan`: the policy and the scan separately.
- `pnpm sast`: Semgrep (Docker). `pnpm lint:workflows`: actionlint, zizmor, shellcheck (Docker).
- `pnpm sbom:generate`: a CycloneDX SBOM of the production dependencies.

### Delivery and operations

- `pnpm smoke`: the read-only smoke test (`--url`, `--api`, `--release`, `--platform`,
  `--require-app-links`).
  <!-- prometeo:begin api,audit -->
- `pnpm iac:check`: Terraform (fmt, validate, tests), TFLint, Trivy, cloud-init, the database roles
  (Docker). `pnpm iac:database`: the managed database's roles, from the server Terraform built.
- `pnpm observability:check`: the dashboards and alert rules against the metric catalogs and the
  runbooks, then promtool (Docker).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin audit -->
- `pnpm connector <command> --target <project>` and `pnpm connector:check`: Audit Hub's
  connectors.
  <!-- prometeo:end audit -->
- `pnpm prometeo <profiles|status|init|remove|check>`: the project's profile and targets.

Each app's own scripts are in its section above; `turbo run <task> --filter <package>` runs one
task of one package with its dependencies.

## When something fails

Every message the tools print, with its fix: [troubleshooting.md](troubleshooting.md); the
end-to-end specifics: [testing.md](testing.md#end-to-end).
<!-- prometeo:begin api,audit -->

When production misbehaves: [incident-response.md](incident-response.md).

<!-- prometeo:end api,audit -->

The most common:

- `ERR_PNPM_NO_MATURE_MATCHING_VERSION`: a release younger than seven days; use the previous one
  or wait.
- `ERR_PNPM_UNSUPPORTED_ENGINE`: Node.js older than 24.15.
  <!-- prometeo:begin api,audit -->
- `pnpm services:up`: "port is already allocated": another project holds it; another port in the
  root `.env`, and the URL in the APIs' `.env` files to match.
- An API stops at boot naming a variable: fix it in its `.env` ([environment.md](environment.md)).
- `Cannot reach PostgreSQL` in `pnpm test:integration`: `pnpm services:up` (or `DATABASE_URL`
  pointing at a server).
  <!-- prometeo:end api,audit -->
- `prometeo: the project still refers to what was dropped`: the lines it lists name a dropped
  app, or (in a doc) a file of a dropped target; mark them for their target or remove them, then `pnpm prometeo check`.
  <!-- prometeo:begin mobile -->
- "You seem to be offline" on the Android emulator: `pnpm dev` running, and
  `adb reverse tcp:3070 tcp:3070` (`tcp:4010 tcp:4010` for the `e2e` build).
- `Invalid app configuration: EXPO_PUBLIC_API_URL…`: set it (`apps/mobile/.env` locally, the EAS
  environment for builds); HTTPS outside localhost.
- `pnpm expo:doctor` reports versions:
  `EXPO_OFFLINE=1 pnpm --filter mobile exec expo install --fix`.
- Android build: "A restricted method in java.lang.System has been called": JDK 17.
- Android build on Windows: `CMAKE_OBJECT_PATH_MAX` or "build.ninja still dirty": a short path and
  a hoisted `node_modules`, or WSL 2 or EAS.
- No EAS project: `eas init`, then `APP.easProjectId` and `APP.owner` in
  `apps/mobile/app.config.ts`.
- The app gets 426 "no longer supported": the API's `MOBILE_MIN_VERSION_*` is above the app's
  version; unset it locally.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub refuses a sign-in code: the authenticator's clock is off, or the key is not the seed's;
  `pnpm dev:totp` prints the current one.
  <!-- prometeo:end audit -->

## Appendix: ports, accounts and documents

### Local ports

<!-- prometeo:begin api,audit -->

The services' move from the root `.env`:

- PostgreSQL 5470; Redis 6470; Mailpit SMTP 1070 and web UI 8070.
- The OpenTelemetry backend: OTLP 4378, Grafana 3072, Prometheus 9170.

<!-- prometeo:end api,audit -->

The apps':

  <!-- prometeo:begin api -->

- The product API 3070; the production-like stack 8090.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- The web app's dev server 5170; end to end, its preview 4173 and the built API 3100.
  <!-- prometeo:end web -->
  <!-- prometeo:begin landing -->
- The landing's dev and preview server 4370.
  <!-- prometeo:end landing -->
  <!-- prometeo:begin mobile -->
- Metro 8081; the e2e proxy 4010; the browser suite's web image 8092.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub's API 3071 and panel 5171; its stack 8091; end to end, the API 3300 and the panel 4273.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- The portfolio site's dev and preview server 4371.
  <!-- prometeo:end site -->

<!-- prometeo:begin api,audit -->

### Development accounts

Local databases only; the seeds refuse any other.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

The product API: `admin@example.com` / `admin-password` and `member@example.com` /
`member-password`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub: `admin@example.com` / `admin-password`, `auditor@example.com` / `auditor-password`,
`viewer@example.com` / `viewer-password`, `member@example.com` / `member-password`, with the
second factor `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP`.
<!-- prometeo:end audit -->

### The other documents

- [step-by-step.md](step-by-step.md): what to do, in order, from nothing to production.
- [monorepo.md](monorepo.md): the layout, the targets and profiles, the rules.
- [engineering-standards.md](engineering-standards.md),
  [definition-of-done.md](definition-of-done.md), [CONTRIBUTING.md](../CONTRIBUTING.md): the
  rules; when a change is done; the workflow.
- [how-to.md](how-to.md): recipes for the usual changes.
  <!-- prometeo:begin template -->
- [template/bootstrap.md](template/bootstrap.md): starting a project from the template and its
  placeholders.
  <!-- prometeo:end template -->
- [testing.md](testing.md), [troubleshooting.md](troubleshooting.md): tests; every error message.
- [SECURITY.md](../SECURITY.md), [ci-cd.md](ci-cd.md): the threat model and the supply chain;
  workflows and settings.
- [adr/](adr/README.md): the decisions and their reasons.
  <!-- prometeo:begin api,audit -->
- [error-handling.md](error-handling.md), [environment.md](environment.md),
  [observability.md](observability.md), [security.md](security.md): errors end to end; variables;
  logs, traces, metrics; the security design.
- [deploy-vps.md](deploy-vps.md), [disaster-recovery.md](disaster-recovery.md),
  [load-testing.md](load-testing.md): the servers; backups and restores; load tests.
- [alerting.md](alerting.md), [incident-response.md](incident-response.md),
  [production-readiness.md](production-readiness.md): SLOs and alerts; the runbooks; the release
  checklist.
  <!-- prometeo:end api,audit -->
- [branching.md](branching.md), [commits.md](commits.md), [code-review.md](code-review.md),
  [git-hooks.md](git-hooks.md), [definition-of-ready.md](definition-of-ready.md): branches,
  commit titles, review, hooks, when a story can start.
- [AGENTS.md](../AGENTS.md): instructions for AI coding agents.
  <!-- prometeo:begin api -->
- [architecture.md](architecture.md), [api-conventions.md](api-conventions.md),
  [authorization.md](authorization.md), [database.md](database.md): the product API.
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- [mobile-architecture.md](mobile-architecture.md), [releases.md](releases.md),
  [store-compliance.md](store-compliance.md), [performance.md](performance.md),
  [accessibility.md](accessibility.md), [localization.md](localization.md): the mobile app.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- [audit/operations.md](audit/operations.md),
  [audit/connection-guide.md](audit/connection-guide.md), [audit/security.md](audit/security.md),
  [audit/incident-response.md](audit/incident-response.md), [audit/adr/](audit/adr/): Audit Hub.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- [site.md](site.md): the portfolio site.
  <!-- prometeo:end site -->
