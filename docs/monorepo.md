# Prometeo: the monorepo, its targets and profiles

Prometeo is one template for three kinds of project that used to be three templates
(project-template-web, project-template-app and project-template-audit). One repository keeps
them in step: a dependency update, a security setting, a CI gate or a fix to the shared API is made
once and reaches every kind of project. A project created from Prometeo keeps only what its profile
needs, and works exactly as if it had been made for that profile alone. Why this shape, and what
was ruled out: [ADR 0015](adr/0015-one-monorepo-for-every-profile.md).

- [Layout](#layout)
- [Targets](#targets)
- [Profiles](#profiles)
- [The `pnpm prometeo` CLI](#the-pnpm-prometeo-cli)
- [Target markers](#target-markers)
- [The registry](#the-registry)
- [Rules every change follows](#rules-every-change-follows)
- [Local ports](#local-ports)

## Layout

Deployables live in `apps/` (unscoped package names: `pnpm --filter <name> <script>`), libraries
and shared configuration in `packages/` (scoped `@prometeo/*`). The root holds what applies to the
whole repository and runs every command.

```
packages/eslint-config/  @prometeo/eslint-config: the ESLint building blocks each package composes
e2e/                     Playwright: playwright.config.ts, one folder per suite, support/ helpers
openapi/                 the contracts the APIs generate (openapi/README.md)
deploy/                  server deployments and the images built outside an app's folder
infra/                   Terraform for the reference server (optional)
observability/           metric catalogs, dashboards, SLOs and alert rules as tested code
scripts/                 repository tooling, hooks and CI checks (profile-aware: scripts/lib/)
tooling/prometeo/        the `pnpm prometeo` CLI: init, remove, status, check
docs/                    standards and guides; docs/adr/: the decisions
prometeo.json            the profile and targets this project keeps
```

<!-- prometeo:begin api -->

```
apps/api/                api: the product API (NestJS, PostgreSQL), identity and push
openapi/api.json         its contract, the source of the clients' types
deploy/vps/              its server: Caddy, the public web image, the API, PostgreSQL, Redis
```

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

```
apps/web/                web: the React SPA (Vite), served under /app/
e2e/web/                 its browser suite, with the product API
```

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

```
apps/mobile/             mobile: the Expo app for Android and iOS (EAS builds and updates)
```

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

```
apps/landing/            landing: the public site (Astro), English and Spanish
e2e/landing/             its browser suite
```

<!-- prometeo:end landing -->
<!-- prometeo:begin landing,web -->

```
deploy/web-image/        the public web image: the landing at /, the SPA at /app/, /api proxied
```

<!-- prometeo:end landing,web -->
<!-- prometeo:begin audit -->

```
apps/audit-api/          audit-api: Audit Hub's API (ingestion, integrity, rules, alerts)
apps/audit-panel/        audit-panel: Audit Hub's admin panel (React SPA), with its own image
packages/audit-contract/ @prometeo/audit-contract: the event contract (JSON Schemas)
packages/audit-nestjs/   @prometeo/audit-nestjs: the connector for a NestJS API
packages/audit-web/      @prometeo/audit-web: the connector for a browser SPA
packages/audit-expo/     @prometeo/audit-expo: the connector for an Expo app
openapi/audit-api.json   Audit Hub's API contract, the source of the panel's types
e2e/audit/               its browser suite
deploy/audit-vps/        its server, apart from the product's
docs/audit/              its operations, security, runbooks, connection guide, ADRs, privacy
```

<!-- prometeo:end audit -->

An app is never imported by another package; shared code lives in `packages/` and is declared as
`workspace:*`. Each target's docs: the documentation map of the [README](../README.md#documentation).

## Targets

A target is a unit a project can keep or drop. Each owns its folders outright and, in shared files,
the blocks marked for it ([Target markers](#target-markers)). The ones this project keeps are
listed in `prometeo.json`; `pnpm prometeo status` prints them.

<!-- prometeo:begin api -->

- **`api`**: `apps/api`, `openapi/api.json`, the product's server deployment (`deploy/vps`, the
  `deploy.yml` workflow), the API's signals in `observability/`, `/api` in the public web image and
  the landing's account deletion page. Needs `web` or `mobile` (`requiresOneOf`): its sessions are
  its clients', and with neither no one could sign in.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- **`web`**: `apps/web`, `e2e/web`, the SPA's routes and headers in the public web image, the Web
  Vitals signals, and the landing's way into the web app. Needs `api`.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **`mobile`**: `apps/mobile`, the EAS and Android end-to-end workflows, the app's link files and
  open-in-app page in the public web image, the landing's store badges and picture of the app, the
  agents' Expo tooling, the mobile docs, and the product API's code for the app (mobile sessions,
  devices and push notifications, the minimum app version) with its signals. Needs `api` and
  `landing` (the stores require a public privacy policy and account deletion page).

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

- **`landing`**: `apps/landing`, `e2e/landing`, its routes in the public web image: a home page
  that leads into each client the project keeps (with none, to the project's contact address), the
  privacy policy, the account deletion page (with `api`) and the app's link files and open-in-app
  page (with `mobile`) ([how-to.md](how-to.md#the-clients-on-the-landing)). Needs nothing: alone,
  it is a public site on its own.

<!-- prometeo:end landing -->
<!-- prometeo:begin marketing -->

- **`marketing`**: the landing's presentation: the home page's sections that say what the product
  does and how it works, and its closing call (`Capabilities.astro`, `HowItWorks.astro`,
  `CallToAction.astro` and their texts). Needs `landing`. Without it, the landing keeps the pages
  a published app needs: the stores require a public privacy policy and account deletion page.

<!-- prometeo:end marketing -->
<!-- prometeo:begin audit -->

- **`audit`**: `apps/audit-api`, `apps/audit-panel`, `packages/audit-*`, `openapi/audit-api.json`,
  `e2e/audit`, `docs/audit`, its server (`deploy/audit-vps`, the `deploy-audit.yml` workflow) and
  its signals. Needs nothing: Audit Hub is an independent deployable with its own database.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **`site`**: `apps/site` (its image included), `e2e/site`, `docs/site.md` and the
  `deploy-site.yml` workflow (GitHub Pages). Needs nothing: it is a project of its own.

<!-- prometeo:end site -->

The public web image (`deploy/web-image`) belongs to `landing` and `web` together: it goes only
when both are dropped, and it forwards `/api` only with `api`. A path shared by several targets
goes only when every one of them is.

<!-- prometeo:begin api,audit -->

**Observability follows the targets.** `observability/` holds one set of files per signal source
(`SETS` in `scripts/check-observability.mjs`): a metric catalog, dashboards, alert rules and their
tests, named after the set. Each set's files are its target's in `OWNERSHIP`, never split by
markers (dashboards and catalogs are JSON, and an alert's rule group, test and dashboard go
together), so a profile keeps exactly the signals of the code it keeps. A client whose signals the
product API records has its own set on the API's job: its catalog lists the metrics its code in
the API records (marked in the API's `src/observability/metrics.ts`), and its panels and alerts
live in its own dashboard and rule files. Docs about them are marked for the target.
`pnpm observability:check` refuses a set's file whose app is gone, and the registry's tests run
its checks (without Docker) on every shaped profile
([observability.md](observability.md#dashboards-and-alerts-as-code)).

<!-- prometeo:end api,audit -->

## Profiles

A profile is a named set of targets: the sets a project usually keeps, each one the menu of
`pnpm prometeo init` can make and each checked by the template's CI. `pnpm prometeo profiles` prints
them all, whatever this project keeps.

| Profile                  | Targets                                     | For                                                    |
| ------------------------ | ------------------------------------------- | ------------------------------------------------------ |
| `web`                    | api, web                                    | a web product, no public site (`/` opens the app)      |
| `app`                    | api, mobile, landing                        | a mobile product, with the pages the stores require    |
| `platform`               | api, web, mobile, landing                   | a product on the web and on phones: one API            |
| `landing`                | landing, marketing                          | a public site on its own                               |
| `web-landing`            | api, web, landing, marketing                | a web product with its public site                     |
| `app-landing`            | api, mobile, landing, marketing             | a mobile product with its public site                  |
| `platform-landing`       | api, web, mobile, landing, marketing        | a product on the web and on phones, with its site      |
| `web-audit`              | api, web, audit                             | a web product with its own Audit Hub                   |
| `app-audit`              | api, mobile, landing, audit                 | a mobile product with its own Audit Hub                |
| `platform-audit`         | api, web, mobile, landing, audit            | a product on the web and on phones, with Audit Hub     |
| `landing-audit`          | landing, marketing, audit                   | a public site and an Audit Hub instance                |
| `web-landing-audit`      | api, web, landing, marketing, audit         | a web product with its site and its own Audit Hub      |
| `app-landing-audit`      | api, mobile, landing, marketing, audit      | a mobile product with its site and its own Audit Hub   |
| `platform-landing-audit` | api, web, mobile, landing, marketing, audit | both clients, their site and their own Audit Hub       |
| `audit`                  | audit                                       | an Audit Hub instance, for one or several applications |
| `site`                   | site                                        | a static portfolio site, on its own                    |
| `full`                   | every target                                | the template itself                                    |

The product's clients combine: the web app, the mobile app or both, always with the product API.
The mobile app keeps the landing's pages the stores require (its privacy policy, its account
deletion page, its link files); `-landing` adds the landing's presentation, and the landing can
stand alone. Audit Hub runs alone, or embedded in any of them, where its connectors can audit the
product's own apps. Embedded, it keeps the connectors of the product's own clients
(`packages/audit-web` with the web app, `packages/audit-expo` with the mobile app); alone, all of
them, for the products it connects to. The portfolio site (`site`) stands alone: a person's or a
studio's portfolio, unrelated to the product and to Audit Hub.

`--targets` takes any set, and brings the targets each one needs (`web` brings `api`, `mobile`
brings `api` and `landing`, `marketing` brings `landing`); a set that matches no profile is recorded
as `custom`. Only `api` cannot be completed by itself: with neither client it is refused. Every set
the requirements allow (`pnpm prometeo check --all` lists how many) leaves nothing that refers to
what it dropped.
<!-- prometeo:begin template -->

Choosing one, shaping a copy and checking it: the template guide,
[docs/template/bootstrap.md](template/bootstrap.md).

<!-- prometeo:end template -->

## The `pnpm prometeo` CLI

`tooling/prometeo/cli.mjs`, run as `pnpm prometeo <command>` (or `node tooling/prometeo/cli.mjs`,
which needs no install):

| Command                                | Does                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm prometeo profiles`               | the profiles and the targets, with what each needs                                          |
| `pnpm prometeo status`                 | this project's name, profile, targets, the targets it dropped, and whether it is consistent |
| `pnpm prometeo init`                   | a menu: choose what the project keeps (below), then the plan, then apply it                 |
| `pnpm prometeo init --profile <name>`  | keeps the profile's targets and drops the rest (below)                                      |
| `pnpm prometeo init --targets <a,b>`   | the same, with an explicit list of targets and the ones they need                           |
| `pnpm prometeo remove <target>...`     | drops more targets from a project already shaped, and the targets that need them            |
| `pnpm prometeo check`                  | every finding in this project: what still refers to a dropped target, malformed markers     |
| `pnpm prometeo check --profile <name>` | the same for a throwaway copy shaped to a profile; this project is left alone               |
| `pnpm prometeo check --targets <a,b>`  | the same, for an explicit list of targets                                                   |
| `pnpm prometeo check --all`            | the same, for every set of this project's targets that the requirements allow               |

**The menu.** `pnpm prometeo init` without `--profile` or `--targets` asks what the project will
have: the mobile app, the web app, the landing page, Audit Hub, the portfolio. Move with the arrow
keys, select with the space bar (or a choice's number), confirm with Enter, leave with Esc. Each
choice brings what it needs: the mobile app the API and the landing's required pages, the web app
the API; the landing page is the landing with its presentation. The line under the choices shows
the targets kept and the profile. Then it asks the project's name (the root package's; Enter keeps
it), prints a summary of the plan with the same command without the menu, and asks before applying.
Where the terminal cannot read single keys (input piped in), it asks for the numbers on one line
and applies only with `--yes`.

| Chosen                   | Keeps                                | Profile            |
| ------------------------ | ------------------------------------ | ------------------ |
| Mobile app               | api, mobile, landing                 | `app`              |
| Web app                  | api, web                             | `web`              |
| Landing page             | landing, marketing                   | `landing`          |
| Mobile app, web app      | api, web, mobile, landing            | `platform`         |
| Mobile app, landing page | api, mobile, landing, marketing      | `app-landing`      |
| Web app, landing page    | api, web, landing, marketing         | `web-landing`      |
| All three                | api, web, mobile, landing, marketing | `platform-landing` |
| Any of them, Audit Hub   | the same, and audit                  | `<profile>-audit`  |
| Audit Hub                | audit                                | `audit`            |
| Portfolio                | site                                 | `site`             |

Options of `init` and `remove`: `--dry-run` prints the plan, every path included, and changes
nothing; `--yes` applies without asking; `--force` runs on a working tree with uncommitted changes
(refused otherwise, so `git` can undo the result); `--no-install` skips the `pnpm install` that
updates the lockfile afterwards, and the `pnpm contract` that follows it; `--name <package name>`
(`init` only) renames the root package.

What `init` and `remove` do, in order:

1. Delete the folders of the dropped targets' apps (`apps/<app>`) and every path the registry
   gives them (`OWNERSHIP`), unless a kept target shares it.
2. Strip every marked block whose targets are all dropped, in every text file git tracks.
3. Remove the root scripts that run a dropped target (`start`, `android`, `ios`, `prebuild`,
   `expo:doctor` and the mobile end-to-end scripts with `mobile`; `connector`, `dev:demo` and
   `dev:totp` with `audit`), and the dropped apps' entries of the JSON files that list them
   (`.github/release-please-config.json`).
4. The first time a target is dropped, delete what only the template uses (`TEMPLATE_ONLY`: the
   workflow `profiles.yml` and `pnpm profiles:check`, which check every profile of the template;
   the template guide, `docs/template/`; and every block marked `template`).
5. Write the profile and the targets kept to `prometeo.json`; with `--name`, rename the root
   package.
6. Run `pnpm install`, then `pnpm contract`: the APIs kept no longer serve what was dropped (the
   mobile sessions' routes without `mobile`), so their OpenAPI documents and the clients' types are
   regenerated.
7. Format the files it rewrote with Prettier (a stripped block can leave a blank line too many),
   so `pnpm verify` starts clean; without the dependencies installed, it says to run `pnpm format`.
   Then `pnpm prometeo check`: it fails, listing each finding, when anything still refers to what
   was dropped.

`remove` takes away with a target every target that needs it, and the plan says so: removing
`landing` drops `marketing` and `mobile` too, and removing the last client drops `api`. A dropped
target cannot be added back: start again from the template. Run `pnpm verify` after
shaping, then commit the result.

`pnpm prometeo check` reports, per file and line: a malformed marker (unclosed, nested, an `end`
that does not repeat its `begin`, an unknown target), a block of a dropped target, a path the
registry gives a dropped target, an app folder whose target is not kept (or a kept target without
its app), any line outside the registry's exemptions that names a dropped app
(`apps/<app>`, `--filter <app>`, `--filter=<app>`), and any line of a Markdown file that names a
file or folder the registry gives a dropped target (a reader would look for it). This guide, the
changelogs, and Audit Hub's connection guide and design records (`docs/audit/connection-guide*`,
`docs/audit/design/`, which describe the files of the project a connector goes into) may name
them.

## Target markers

Content of a shared text file that applies to some targets only is wrapped in markers, in the
file's own comment syntax, each on a line of its own. A block is kept when at least one of the
targets it lists is kept:

```md
The product has these clients:
<!-- prometeo:begin web -->

- The web app, in the browser.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- The mobile app, on Android and iOS.

<!-- prometeo:end mobile -->

Next paragraph.
```

```ts
// prometeo:begin audit
import { AuditModule } from './audit/audit.module.js';
// prometeo:end audit
```

`#` (YAML, shell, `.env`), `//` (TypeScript, JavaScript), `--` (SQL), `/* */` (CSS) and
`{/* */}` (JSX) work the same way. The rules (`tooling/prometeo/markers.mjs`):

- The `end` line repeats the `begin` line's list; blocks do not nest.
- In Markdown, fenced code blocks are text: a marker shown in a fence, as above, is never one. A
  fence that names a target's paths goes inside that target's block, whole.
- `template` is not a target: a block marked `template` holds what only the template's own copy
  needs (how to choose a profile, the check of every profile). It stays while the project keeps
  every target, and goes with the first one dropped, like the paths of `TEMPLATE_ONLY`.
- Markdown blocks follow one layout, so that the file passes `pnpm format:check` whichever blocks
  a profile drops (Prettier merges or splits blank lines otherwise). A group of adjacent blocks
  starts on the line right after a paragraph, with no blank line between them; each block holds
  a blank line, its content and a blank line; the next block's `begin` follows the previous `end`
  directly; one blank line follows the group. Before a heading, a table, a list or a fence, write
  a sentence for the group to follow.
- Inside a tight bullet list, the marker lines are indented as continuation lines of the item
  before them. Never mark an item of a numbered list but the last ones: Prettier renumbers the
  rest.
- A Markdown table cannot be split by a comment line: give each target its own table, in its block.
- A file that belongs to one target as a whole does not use markers: it goes in the registry's
  `OWNERSHIP` instead.
- JSON holds no comments: the CLI edits the JSON files it knows from the registry.

## The registry

`tooling/prometeo/targets.mjs` says what each target owns. Change it with the code it describes:

| Export             | Holds                                                                                                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TARGETS`          | each target's description, the targets it needs (`requires`, `requiresOneOf`), its apps and its root scripts                                                                           |
| `OWNERSHIP`        | paths outside the apps' folders and who owns them: a path goes when every listed target is dropped, or, with `all: true`, when any of them is; a `*` in the last segment matches names |
| `TEMPLATE_ONLY`    | paths, root scripts and the `template` marker only the template uses, deleted the first time a project drops a target                                                                  |
| `JSON_EDITS`       | JSON files that list per-app paths, and how to drop a target's entries from each                                                                                                       |
| `REFERENCE_EXEMPT` | files never searched for references to a dropped app (their markers are still checked): the CLI itself, the CI planner and the decision records (below)                                |
| `PROFILES`         | each profile's targets, with `PROFILE_DESCRIPTIONS`                                                                                                                                    |
| `CHOICES`          | the menu of `pnpm prometeo init`: each choice's label and the targets it keeps; `withRequirements` adds the ones they need, `profileOf` names the set                                  |

`REFERENCE_EXEMPT` holds files that name every target by design or as a record of the past: the
CLI and the CI planner (`scripts/ci/plan.mjs` maps every app the template knows to its jobs and
plans only those present), and the numbered ADRs of `docs/adr/` and `docs/audit/adr/`
(history: an accepted ADR is never rewritten, and names what existed when it was decided). A
link from an exempt file to a dropped one still fails `pnpm docs:check`: mark it.

The registry's tests (`tooling/prometeo/project.test.mjs`, in `pnpm test:scripts` and so in CI)
check that every owned path exists, and shape a copy of the project to each profile it can still
reach and run the same check there: a change that leaves a reference to a target behind fails CI.

## Rules every change follows

- **Deployables and libraries.** Apps are unscoped and never imported by another package; shared
  code lives in `packages/` under `@prometeo/*` and is declared as `workspace:*`.
- **One task contract.** Every package exposes whichever of `generate`, `build`, `typecheck`,
  `lint`, `test`, `test:coverage`, `test:integration` and `perf:check` apply, and nothing else
  under those names. The root scripts call `turbo run <task>`, and Turborepo runs each package's
  script in dependency order (`turbo.json`: a package's `build` of the libraries it uses first,
  its `generate` before its type checks and tests). A package never relies on another one's
  script having run except through `dependsOn`. `pnpm --filter <name> <script>` runs one
  package's script.
- **One version of each shared dependency.** A dependency that two or more packages use (the root
  included) is declared once, in the default catalog of `pnpm-workspace.yaml`, and each
  `package.json` refers to it as `catalog:`; one edit updates it everywhere. `pnpm deps:check`
  fails on a shared dependency outside the catalog; `node scripts/catalog.mjs` reports them and
  `--write` moves them. Left out, each with its reason in `scripts/catalog.mjs`: the mobile app's
  dependencies whose versions `expo install` dictates for the Expo SDK, and the ones whose users
  cannot share a version yet.
- **Lint per package.** Every app and package has its own `eslint.config.mjs`, composed from
  `@prometeo/eslint-config` (`base`, `javascript`, `typescript`, `node`, `nest-api`, `react-spa`,
  `astro`, `tests`, `prettier`), and its own `lint` script. The root `eslint.config.mjs` lints the
  repository's own files only (`scripts/`, `tooling/`, `e2e/`, the root configuration):
  `pnpm lint` runs every package's, then the root's (`pnpm lint:root`). ESLint 10 everywhere,
  except the mobile app, which stays on ESLint 9 until `eslint-plugin-react` supports 10.
- **Profile-aware tooling.** A script or workflow never assumes an app exists: it asks
  `scripts/lib/workspace.mjs` (`apps()`, `hasApp('mobile')`, `appHasScript(...)`), so it keeps
  working after a target is dropped. `pnpm dev`, `pnpm contract`, `pnpm db:*`, `pnpm verify`
  and the CI plan (`scripts/ci/plan.mjs`) act on the apps present.
- **Target markers and the registry** for everything that belongs to some targets only (above);
  `pnpm prometeo check` passes on every change.
- **Nothing ready-made in the database.** The product API ships identity only (sign-in and what
  supports it) and push notifications; there is no example business feature, table or seed beyond
  the development accounts. Audit Hub's tables are its product, not an example.

## Local ports

Each one can be moved from the root `.env` (`.env.example` lists the variables). They differ from
the three original templates' ports, so all can run side by side.

| What                                           | Port             |
| ---------------------------------------------- | ---------------- |
| PostgreSQL (development and test databases)    | 5470             |
| Redis                                          | 6470             |
| Mailpit: SMTP, web UI                          | 1070, 8070       |
| OpenTelemetry (OTLP/HTTP), Grafana, Prometheus | 4378, 3072, 9170 |

<!-- prometeo:begin api -->

| The product                                                                        | Port |
| ---------------------------------------------------------------------------------- | ---- |
| The API (`pnpm dev`)                                                               | 3070 |
| The production-like stack: the public web image (`docker compose --profile stack`) | 8090 |
| End-to-end: the API                                                                | 3100 |

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

| The web app                    | Port |
| ------------------------------ | ---- |
| Vite dev server (`pnpm dev`)   | 5170 |
| End-to-end: its preview server | 4173 |

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

| The landing                   | Port |
| ----------------------------- | ---- |
| Astro dev server (`pnpm dev`) | 4370 |

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

| Audit Hub                                                                           | Port       |
| ----------------------------------------------------------------------------------- | ---------- |
| Its API (`pnpm dev`)                                                                | 3071       |
| Its panel, Vite dev server (`pnpm dev`)                                             | 5171       |
| The production-like stack: the panel image (`docker compose --profile audit-stack`) | 8091       |
| End-to-end: its API, its panel's preview server                                     | 3300, 4273 |

<!-- prometeo:end audit -->

The databases on the development PostgreSQL: `app` (the product API) and `audit` (Audit Hub), each
with its integration suites' `<db>_test` and its browser suite's `<db>_e2e`.
