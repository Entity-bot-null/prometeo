# CI/CD

The GitHub Actions workflows: what each one checks or ships, how they are protected, and how to set
up a new repository.
<!-- prometeo:begin api,audit -->

A deployment of a platform's server side is [Deployment](#deployment), on the server of
[deploy-vps.md](deploy-vps.md).
<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

The portfolio site is published by **Deploy the site** ([The portfolio site](#the-portfolio-site)).
<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

What a release of the mobile app is (profiles, versions, updates, rollbacks) is in
[releases.md](releases.md); its workflows are in [EAS builds](#eas-builds).
<!-- prometeo:end mobile -->

- [Workflows](#workflows)
- [Quality gates](#quality-gates)
- [Dependency updates](#dependency-updates)
- [Required check](#required-check)
- [Release pull requests](#release-pull-requests)
- [What protects production](#what-protects-production)
- [Environments](#environments)
- [Secrets and variables](#secrets-and-variables)
- [Setting up the repository](#setting-up-the-repository)
- [Images](#images)
- [Workflow security](#workflow-security)
  <!-- prometeo:begin api,audit -->
- [Infrastructure as code](#infrastructure-as-code)
- [Deployment](#deployment)
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- [The portfolio site](#the-portfolio-site)
  <!-- prometeo:end site -->
- [Pinning](#pinning)
- [Keeping the stack current](#keeping-the-stack-current)

## Workflows

| Workflow                    | Trigger                                                                   | Secrets                           | Does                                                                                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                    | pull request, push to `main`, manual                                      | none                              | dependency review (opt-in), the quality gates, **CI passed**                                                                                                                                                                        |
| `conventions.yml`           | pull request, again when its title is edited; dispatched by `release.yml` | none                              | branch name and PR title (Conventional Commits); its check **Conventions** is required                                                                                                                                              |
| `quality-gates.yml`         | called by CI and by every workflow that ships a commit                    | none                              | the [gates](#quality-gates) on a given commit, planned per app                                                                                                                                                                      |
| `docker-images.yml`         | called by the quality gates                                               | none                              | builds the server images the plan lists and scans them with Trivy; never pushes ([Images](#images))                                                                                                                                 |
| `codeql.yml`                | pull request, push to `main`, weekly (opt-in)                             | none                              | CodeQL security analysis of the whole workspace (needs a public repo or GitHub Advanced Security)                                                                                                                                   |
| `cerberus.yml`              | pull request                                                              | `CERBERUS_SSH_KEY`                | Cerberus security sweep of the change (stack rules, routes without authentication, learned rules); the engine is checked out from the private `Entity-bot-null/cerberus`; advisory, skipped with a notice while the secret is unset |
| `release.yml`               | push to `main`                                                            | `RELEASE_PLEASE_TOKEN` (optional) | release pull request and CI on it; on merge, tag, GitHub release and SBOM ([Release pull requests](#release-pull-requests))                                                                                                         |
| `main-guard.yml`            | push to `main`                                                            | none                              | checks that each pushed commit is a merged pull request; otherwise fails and opens an issue                                                                                                                                         |
| `dependabot-auto-merge.yml` | approval of a Dependabot pull request                                     | none                              | merges a patch or minor update once **CI passed** (checks the approval and CI itself)                                                                                                                                               |

The workflows of the project's apps:
<!-- prometeo:begin api,audit -->

| Workflow            | Trigger                        | Secrets                                       | Does                                                                                                                                                                                 |
| ------------------- | ------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `deploy-server.yml` | called by the deploy workflows | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` (env.) | one platform's deployment: the commit, its gates, then the server target or the platform's release job ([Deployment](#deployment))                                                   |
| `dast.yml`          | weekly, manual                 | none                                          | OWASP ZAP on each public surface the project holds: its production stack started on the runner, or a passive scan of staging; ADVISORY ([security.md](security.md#dynamic-analysis)) |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

| Workflow          | Trigger                  | Secrets | Does                                                                                                                                                  |
| ----------------- | ------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deploy-site.yml` | manual, from `main` only | none    | the portfolio site to GitHub Pages, through the `github-pages` environment, after the gates on the commit ([The portfolio site](#the-portfolio-site)) |

<!-- prometeo:end site -->
<!-- prometeo:begin api -->

| Workflow     | Trigger                  | Secrets                  | Does                                                                                                                                 |
| ------------ | ------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `deploy.yml` | manual, from `main` only | `DEPLOY_*` (environment) | the product (its API and the public web image) to `staging` or `production`, through `deploy-server.yml` ([Deployment](#deployment)) |

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

| Workflow           | Trigger                  | Secrets                  | Does                                                                                                                                        |
| ------------------ | ------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `deploy-audit.yml` | manual, from `main` only | `DEPLOY_*` (environment) | Audit Hub (its API and its panel's image) to `audit-staging` or `audit-production`, through `deploy-server.yml` ([Deployment](#deployment)) |

<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

| Workflow           | Trigger                                                   | Secrets                    | Does                                                                                                           |
| ------------------ | --------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `e2e-android.yml`  | pull request and push touching the app or the API, manual | none                       | release APK of the `e2e` variant, emulator, Maestro flows against the API (through the e2e proxy) with Mailpit |
| `eas-build.yml`    | manual, from `main` only                                  | `EXPO_TOKEN` (environment) | gates, then an EAS build (and optional submission to internal testing)                                         |
| `eas-update.yml`   | manual, from `main` only                                  | `EXPO_TOKEN` (environment) | gates, then an OTA update to a channel, staged; source maps to Sentry                                          |
| `eas-rollback.yml` | manual, from `main` only                                  | `EXPO_TOKEN` (environment) | republish an earlier update or roll back to the embedded bundle                                                |

<!-- prometeo:end mobile -->

<!-- prometeo:begin template -->

| Workflow       | Trigger                                      | Secrets | Does                                                                                                |
| -------------- | -------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `profiles.yml` | pull request, push to `main`, weekly, manual | none    | Prometeo itself only: each profile a project can be created with keeps working ([below](#profiles)) |

<a id="profiles"></a>**Profiles** (`profiles.yml`, `pnpm profiles:check`, Prometeo itself only). For
each profile, `full` aside (every set the menu of `pnpm prometeo init` can make: `web`, `app`,
`platform`, `landing`, their `-landing` and `-audit` sets, `audit` and `site`;
`pnpm prometeo profiles` lists them, and a test keeps the matrix equal to that list), one job of a
matrix runs `scripts/ci/profiles.mjs`, which shapes a throwaway copy of the repository with
`pnpm prometeo init`, installs it and runs the gates that need no services there: the consistency
check (`pnpm prometeo check`), the docs' links, lint, type checking, the unit suites and the script
tests. One more job, **Every target set**, runs `pnpm prometeo check --all`: the consistency check
of a copy shaped to each set the requirements allow, the ones `--targets` can make too. A marker in
the wrong place, an import of a dropped app or a test that assumed every app was there fails there,
not in the first project that hits it. The `full` profile is the template itself, which CI checks.
`pnpm prometeo init` deletes this workflow and its script from a project created from the template,
which has chosen its profile ([monorepo.md](monorepo.md)).

<!-- prometeo:end template -->

## Quality gates

`quality-gates.yml` runs every gate a commit must pass: the checks `pnpm verify` runs locally, plus
the Docker-based ones, the repository scripts' tests (`pnpm test:scripts`), each API's integration
suite, the browser suites, the infrastructure and observability code, and the server images. CI
calls it on every pull request and push to `main`; every workflow that ships calls it again on the
exact commit it ships.

**The plan** (`scripts/ci/plan.mjs`, the first job) says which apps the repository holds and which
of them a change affects. The repository-wide gates always run; the jobs of one app run when that
app is affected, and are skipped when the repository does not hold it: a project keeps the apps of
its profile ([monorepo.md](monorepo.md)). A pull request is planned from its diff (its merge commit
against the base branch); a push to `main`, a schedule, a dispatch and every workflow that ships
plan every app the repository holds, so `main` and whatever ships always passed every gate. Within
a pull request:

- a change to a file every app depends on (`package.json`, the lockfile, `pnpm-workspace.yaml`,
  `turbo.json`, the TypeScript bases, `.nvmrc`, `.npmrc`, `.dockerignore`, the shared actions,
  `ci.yml`, `quality-gates.yml`, `docker-images.yml`, `scripts/ci/`, `scripts/lib/`, the tool
  images) plans every app;
- a change to an app's folder, or to a workspace package it depends on, plans that app;
  <!-- prometeo:begin api,audit -->
- a change to a contract (`openapi/`) plans its API and the clients generated from it;
  <!-- prometeo:end api,audit -->
- a change to a browser suite plans the apps it runs;
- a diff that cannot be read plans every app.

When in doubt it plans more, never less. The run's summary lists each app, whether the repository
holds it and whether its jobs run, with the images and the public browser suites planned.

The repository-wide jobs:

| Job                                        | Runs                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plan                                       | `scripts/ci/plan.mjs` (above)                                                                                                                                                                                                                                                                                                                                                                                                   |
| Format, lint, types, workflows             | `pnpm format:check`; `pnpm docs:check` (every relative link and anchor of the Markdown resolves); `pnpm lint`; `pnpm typecheck` (each client's generated types against its API's contract included); `pnpm test:scripts` (the repository tooling's tests: the dependency policy, the tool images, the plan, the migrations' contract steps, the deployment scripts, the observability files); `node scripts/lint-workflows.mjs` |
| Static analysis (Semgrep)                  | `node scripts/sast.mjs`: code, Dockerfiles and nginx configuration; any finding fails                                                                                                                                                                                                                                                                                                                                           |
| Unit and component tests, coverage         | `pnpm test:coverage` with the thresholds of every package (each API's OpenAPI drift spec included); the HTML reports as an artifact                                                                                                                                                                                                                                                                                             |
| Security (dependencies, licenses, secrets) | `pnpm security` (audit, dependency policy, secrets in the tree) and gitleaks on the full history                                                                                                                                                                                                                                                                                                                                |
| Build and budgets                          | `pnpm build` (every package's build) and `pnpm perf:check` (the budgets of the apps that have one)                                                                                                                                                                                                                                                                                                                              |
| Images                                     | `docker-images.yml` with the images the plan lists: built and scanned by Trivy (fixable HIGH and CRITICAL fail); nothing is pushed ([Images](#images))                                                                                                                                                                                                                                                                          |

<!-- prometeo:begin api,audit -->

With an API, the services and the servers' code:

| Job                                             | Runs                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tool images                                     | resolves the pinned PostgreSQL, Redis and Mailpit images of `scripts/tool-images/Dockerfile` (through the mirror when it has them) for the service containers of the integration and browser jobs                                                                                                          |
| Infrastructure as code (Terraform)              | `node scripts/check-iac.mjs` ([Infrastructure as code](#infrastructure-as-code))                                                                                                                                                                                                                           |
| Observability as code (dashboards, alert rules) | `pnpm observability:check`, for each API the repository holds: the dashboards and alert rules against its metric catalog and runbooks, then promtool on the configuration, the rules, every dashboard query and the rules' unit tests ([observability.md](observability.md#dashboards-and-alerts-as-code)) |

<!-- prometeo:end api,audit -->

The jobs of one app, each run when the plan says so:
<!-- prometeo:begin api -->

| Job                                                    | Runs                                                                                                                                                                                     |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Integration tests (API + PostgreSQL + Redis + Mailpit) | `pnpm --filter api test:integration`: the product API over HTTP on PostgreSQL 18, with Redis 8 and Mailpit, all service containers; a missing one fails the suite instead of skipping it |

<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

| Job                            | Runs                                                                                                                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| End-to-end tests (public site) | `pnpm test:e2e` with the public site's suites the plan lists (`E2E_SUITES`): the landing's built pages in a real browser; the report and traces as an artifact on failure ([testing.md](testing.md#browser-end-to-end)) |

<!-- prometeo:end landing -->
<!-- prometeo:begin mobile -->

With the mobile app, the public site's job also runs the `app-links` suite: the public web image
built from its Dockerfile (base images through the mirror), for the open-in-app page and the files
that let the phones claim the app's links.

| Job                             | Runs                                                                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expo doctor and native projects | `pnpm expo:doctor` (SDK compatibility of dependencies against the installed SDK's manifest, config, duplicate native modules, React Native Directory), then `expo prebuild` of both platforms in `apps/mobile` (no compilation) |

<!-- prometeo:end mobile -->
<!-- prometeo:begin web -->

| Job                        | Runs                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| End-to-end tests (web app) | `pnpm test:e2e` with `E2E_SUITES=web`: the built web app and the product API in a real browser, on the API's own database (`<db>_e2e`), with Mailpit for the emailed links |

<!-- prometeo:end web -->
<!-- prometeo:begin audit -->

| Job                                                              | Runs                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Integration tests (Audit Hub API + PostgreSQL + Redis + Mailpit) | `pnpm --filter audit-api test:integration`, on its own database (`audit`, the suite derives `audit_test`)                                                                                                                                                        |
| End-to-end tests (Audit Hub panel)                               | `pnpm test:e2e` with `E2E_SUITES=audit`: the built panel and Audit Hub's API in a real browser, on `audit_e2e`                                                                                                                                                   |
| Connector check (Audit Hub's connectors in the product apps)     | `pnpm connector:check`: each connector installed in a throwaway copy of the repository's own product apps, whose gates then run there ([ADR 0017](audit/adr/0017-check-the-connectors-against-the-product-apps.md)); when Audit Hub or a product app is affected |

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

| Job                               | Runs                                                                                                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| End-to-end tests (portfolio site) | `pnpm test:e2e` with `E2E_SUITES=site`: the site's built pages in a real browser, in both languages; the report and traces as an artifact on failure ([testing.md](testing.md#browser-end-to-end)) |

<!-- prometeo:end site -->

Pull requests from Dependabot run the same gates; they skip only the conventions job (bots name
branches their own way).

## Dependency updates

Dependabot opens the update pull requests every week (`.github/dependabot.yml`), all from the
repository's root: one `npm` entry for the whole workspace (every `package.json`, the catalog of
`pnpm-workspace.yaml` and the one lockfile together: a dependency several packages share is
declared once, in pnpm's catalog, so one pull request moves it everywhere); the workflows and the
shared actions (`github-actions`); the images (`docker`: the server images' base images and the
tool images; with an API, `docker-compose` too: the development services and the servers' images),
in one `images` pull request; and, with an API, the Terraform providers (`terraform`). Each one runs
the full CI. A maintainer
reads it (the changelog links in its description) and **approves** it, and **Dependabot
auto-merge** (`dependabot-auto-merge.yml`) merges it with a squash. The workflow checks every
condition itself, so it works without branch protection:

- Dependabot opened the pull request, and every update in it is a patch, a minor version, or a new
  digest of the same image tag;
- it changes no workflow or action (`.github/workflows/`, `.github/actions/`): the workflow token
  may not merge those;
- the approval comes from a user with write access. A rebase by Dependabot keeps it (the same
  updates); a commit anyone else pushes, or Dependabot recreating the update with other versions,
  needs an approval of the latest commit. With `main.json` imported, GitHub itself dismisses an
  approval on any new commit, a rebase included: approve again after one;
- **CI passed** succeeded on the latest commit. When the approval comes first, the job waits for
  CI, up to 50 minutes; past that, re-run the job. A newer approval or a request for changes
  replaces the waiting job; a comment on the pull request does not.

It then starts CI on `main`, since a merge made with the workflow token triggers no workflow. A
major update, an update to the workflows, or a pull request the workflow declined (its run says
why) is merged by hand, after reading its release notes. On an update to the workflows, the job
stops before running any action: the workflow comes from the pull request, with its new pins.
<!-- prometeo:begin api,audit -->

Prisma's CLI, client and driver adapter come in one pull request of their own (the `prisma` group),
and `pnpm deps:check` fails one that moves them apart
([release sets](../SECURITY.md#dependency-policy)): when the trust policy refuses one of the new
versions, Dependabot still opens the pull request with the others, and it stays red until the
refused version passes (30 days after its release, `trustPolicyIgnoreAfter`) or a newer one does.
OpenTelemetry's packages come the same way, in the `opentelemetry` group, majors included: its
stable 3.x and experimental 0.x lines work only together, and the contrib instrumentations follow
them.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

Expo SDK packages move together through SDK upgrades; only their patch releases within the SDK's
ranges come through these pull requests (the `expo-sdk` group), and `expo-doctor` in CI refuses
anything the SDK does not support. The mobile app's versions that `expo install` dictates stay out
of the catalog, in `apps/mobile/package.json`.
<!-- prometeo:end mobile -->

## Required check

Branch protection requires two checks, **CI passed** and **Conventions**. **CI passed** fails when
any gate failed or was cancelled, and passes when the others passed or were skipped (opt-in, or of
an app the change does not affect); adding a gate to `quality-gates.yml` makes it required with no
settings change. **Conventions** (`conventions.yml`) checks the branch name and the title, and runs
again whenever the title is edited, without re-running the gates: the title becomes the squash
commit that release-please reads.

Rulesets and branch protection on private repositories need a paid GitHub plan. Without them the
rules still hold locally (the pre-push hook refuses pushes to `main`) and by convention, and two
workflows make up for part of it on any plan:

- **Main guard** (`main-guard.yml`) checks every push to `main`: each commit must be a merged pull
  request. A direct or forced push fails the workflow and opens an issue naming the commits and who
  pushed them. It detects; it cannot prevent.
- **Dependabot auto-merge** checks the approval and the CI result itself
  ([Dependency updates](#dependency-updates)), so it needs no branch protection.

Nothing replaces the required reviewers of the production environments: that needs a public
repository or GitHub Enterprise.
<!-- prometeo:begin mobile -->

`E2E (Android)` is not part of it: emulator runs take longer and depend on the runner. Once the
project's flows are stable it can be: first remove the `paths` filters of `e2e-android.yml` (a
workflow its filters skip reports nothing, and a required check that never reports blocks the pull
request for good), then add `Maestro flows on an emulator` to the ruleset's required checks.
<!-- prometeo:end mobile -->

## Release pull requests

release-please opens and updates the release pull request with the workflow's token. GitHub holds
the pull request runs that token causes until someone with write access approves them, and the
ruleset requires **CI passed** and **Conventions** on every pull request. The release workflow
therefore starts both on the release branch itself (`gh workflow run ci.yml` and
`gh workflow run conventions.yml`, events that token can trigger): their checks land on the
branch's latest commit, the one the ruleset checks, and the dispatched **Conventions** reads the
title of the branch's open pull request. Nothing to configure. The pull request's other workflows
(CodeQL among them) keep waiting for an approval no rule requires; a project that makes one of them
a required check starts it in the same job (`release-pr-ci` in `release.yml`). A change that adds
nothing to the changelog (`chore`, `docs`, `ci`…) leaves the release pull request as it was, behind
`main`: **Update branch** on it brings it up to date, and CI runs as for anyone's push.

`RELEASE_PLEASE_TOKEN` is optional: a GitHub App token or a fine-grained token (contents, pull
requests and issues: read and write) opens the release pull request as that identity instead. Every
pull request workflow then runs on it as on a person's, and the release workflow starts nothing
itself.

**One version for the repository.** release-please keeps one semantic version for everything the
repository holds (one package, the root: `.github/release-please-config.json`). It writes it to the
root `package.json`, to each app's `package.json` and to each API contract's `info.version` (the
config's `extra-files`; `pnpm prometeo init` removes those of the apps a project drops), and the
notes to `CHANGELOG.md`. Merging the release pull request tags `vX.Y.Z` (immutable:
`.github/rulesets/tags.json`), publishes the GitHub release with those notes and attaches the SBOM.
Shipping that version is a separate, manual step per platform, from the tag; nothing in the release
workflow touches a server or a store.
<!-- prometeo:begin api -->

The product's server: **Deploy** ([Deployment](#deployment)).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's server: **Deploy Audit Hub** ([Deployment](#deployment)).
<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

The portfolio site: **Deploy the site** ([The portfolio site](#the-portfolio-site)).
<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

The mobile app: **EAS build** and **EAS update** ([EAS builds](#eas-builds)); its `package.json`
version is the app's user-visible version, which `app.config.ts` reads
([releases.md](releases.md#versioning)).
<!-- prometeo:end mobile -->

## What protects production

No pull request can build, sign, submit, publish or deploy anything:

1. The workflows that ship run only on `workflow_dispatch`: no pull request, push or tag starts
   them.
2. They refuse to run from any branch but `main`, and ship only commits on `main`: only reviewed,
   merged code.
3. The secrets they need exist only in protected GitHub environments, which accept deployments from
   `main` only. A workflow edited on a branch cannot reach them, even if its checks were removed.
4. The production environments require a reviewer's approval for each run.
5. Every run that ships new code executes the full gates on the exact commit first.

<!-- prometeo:begin api,audit -->

The server deployments (`deploy-server.yml`, called by each platform's deploy workflow) reach a
server only from the platform's environments, whose `DEPLOY_SSH_KEY` no other workflow can read.
The database, Redis and JWT secrets never leave the server
([deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

**Deploy the site** follows the same rules: it resolves the ref to a commit on `main`, runs the
gates on it, and only then builds and publishes, through the `github-pages` environment. It holds
no secret: Pages trusts the run's own identity token.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

The mobile app's workflows add their own:

- EAS build and EAS update resolve the commit with `.github/actions/resolve-main`. EAS rollback
  publishes no new code, so it runs no gates: speed matters there. `EXPO_TOKEN` exists only as a
  secret of the `preview` and `production` environments.
- Production builds go to internal testing (Play internal track as a draft, TestFlight); the
  public release is a separate human action in each store.
- Where the Expo account has protected channels (a private beta of the Enterprise plan, per Expo's
  documentation on account roles), the production EAS Update channel is protected
  (`eas channel:protect`): only a Release Manager or above publishes to it, from any tool, so the
  `production` environment's `EXPO_TOKEN` belongs to a Release Manager. Without protected
  channels, any token that can publish reaches production: the environment's reviewer is the gate.
- Signing keys and store credentials live on EAS, never in the repository or in GitHub.

<!-- prometeo:end mobile -->
<!-- prometeo:begin mobile -->

## EAS builds

**EAS build** (`eas-build.yml`): Actions → EAS build → Run workflow (from `main`), with:

| Input      | Values                                                                  |
| ---------- | ----------------------------------------------------------------------- |
| `profile`  | `preview` or `production`                                               |
| `platform` | `all`, `android`, `ios`                                                 |
| `ref`      | a branch, release tag or commit on `main` (production: the release tag) |
| `submit`   | production only: submit to Play internal (draft) and TestFlight         |

The job queues the build on EAS and ends (`--no-wait`): progress, logs and artifacts are on
expo.dev. Development and E2E builds are not built here: developers build `development` profiles
themselves, and the E2E workflow compiles its APK on the runner.

The gates are those of `main` when the workflow runs, checking the chosen commit: a release tag
older than a gate added since can fail it (a script the tag does not have). Ship the fix from
`main` with a new version rather than rebuilding such a tag.

**EAS update** (`eas-update.yml`) and **EAS rollback** (`eas-rollback.yml`): see
[releases.md](releases.md#ota-updates) and [releases.md](releases.md#rollback).

EAS also offers its own workflow engine (EAS Workflows, `.eas/workflows/`). The template keeps the
release steps in GitHub Actions so the same gates, reviews and audit trail apply to everything.
<!-- prometeo:end mobile -->

## Environments

GitHub environments (Settings → Environments) hold the secrets of the workflows that ship and say
who approves a run. A public repository has them on every plan. For a **private** one,
environments, their secrets and their deployment branches need GitHub **Team** (organization) or
**Pro** (personal), as do rulesets (Team) and branch protection, and required reviewers need GitHub
Enterprise: on Free, Pro and Team they exist only for public repositories. Without them the
protections below do not hold. Each allows
deployments from `main` only, and a production environment requires a reviewer who is not the
person who started the run (prevent self-review).
<!-- prometeo:begin api -->

The product's server (Deploy):

| Environment  | Deployment branches | Required reviewers | Secrets                                                         |
| ------------ | ------------------- | ------------------ | --------------------------------------------------------------- |
| `staging`    | `main` only         | optional           | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` (with the server target) |
| `production` | `main` only         | yes                | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` (with the server target) |

<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

The mobile app (EAS build, update and rollback): `preview` and `production` match the EAS
environments and channels of the app. The `preview` builds talk to the staging server, the
`production` builds to the production one, whose environment is the same `production`: it holds
both sets of secrets, and its reviewers approve both.

| Environment  | Deployment branches | Required reviewers | Secrets                                    |
| ------------ | ------------------- | ------------------ | ------------------------------------------ |
| `preview`    | `main` only         | optional           | `EXPO_TOKEN`; `SENTRY_AUTH_TOKEN` optional |
| `production` | `main` only         | yes                | `EXPO_TOKEN`, `SENTRY_AUTH_TOKEN`          |

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's server (Deploy Audit Hub), with reviewers of its own:

| Environment        | Deployment branches | Required reviewers | Secrets                                                         |
| ------------------ | ------------------- | ------------------ | --------------------------------------------------------------- |
| `audit-staging`    | `main` only         | optional           | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` (with the server target) |
| `audit-production` | `main` only         | yes                | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` (with the server target) |

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

The portfolio site (Deploy the site): GitHub creates `github-pages` when Pages' source is set to
**GitHub Actions**; limit it to `main` and, if someone besides the author approves what goes live,
give it a reviewer.

| Environment    | Deployment branches | Required reviewers | Secrets |
| -------------- | ------------------- | ------------------ | ------- |
| `github-pages` | `main` only         | optional           | none    |

<!-- prometeo:end site -->

## Secrets and variables

| Name                       | Kind                        | Where                     | For                                                                                          |
| -------------------------- | --------------------------- | ------------------------- | -------------------------------------------------------------------------------------------- |
| `RELEASE_PLEASE_TOKEN`     | secret (optional)           | repository                | release pull requests that run every pull request workflow ([above](#release-pull-requests)) |
| `CERBERUS_SSH_KEY`         | secret                      | repository and Dependabot | read-only deploy key of the private Cerberus engine repository (`cerberus.yml`)              |
| `ENABLE_CODEQL`            | variable (optional, `true`) | repository                | turn on CodeQL                                                                               |
| `ENABLE_DEPENDENCY_REVIEW` | variable (optional, `true`) | repository                | turn on dependency review                                                                    |

<!-- prometeo:begin api,audit -->

The servers':

| Name                         | Kind                | Where                   | For                                                                                              |
| ---------------------------- | ------------------- | ----------------------- | ------------------------------------------------------------------------------------------------ |
| `IMAGE_PREFIX`               | variable            | repository              | `ghcr.io/<owner>/<repository>`, lowercase: where the deploy workflows push the images            |
| `DEPLOY_HOST`, `PUBLIC_URL`  | variable            | each server environment | the server's host name and the public origin the smoke test checks                               |
| `DEPLOY_USER`, `DEPLOY_PATH` | variable (optional) | each server environment | default `deploy` and the platform's folder on the server ([deploy-vps.md](deploy-vps.md))        |
| `DEPLOY_SSH_KEY`             | secret              | each server environment | the deploy user's private key ([deploy-vps.md](deploy-vps.md#4-the-deploy-user-and-its-ssh-key)) |
| `DEPLOY_KNOWN_HOSTS`         | secret              | each server environment | the server's host key, checked on every connection                                               |

<!-- prometeo:end api,audit -->

Each platform's own, beside those:
<!-- prometeo:begin api -->

| Name               | Kind                | Where      | For                                                                                         |
| ------------------ | ------------------- | ---------- | ------------------------------------------------------------------------------------------- |
| `DEPLOY_TARGET`    | variable (`vps`)    | repository | the server target of `deploy.yml`; unset, the generic `release` job fails until implemented |
| `DAST_STAGING_URL` | variable (optional) | repository | the product's staging origin, for DAST's passive scan                                       |

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

| Name                     | Kind                | Where      | For                                                                      |
| ------------------------ | ------------------- | ---------- | ------------------------------------------------------------------------ |
| `AUDIT_DEPLOY_TARGET`    | variable (`vps`)    | repository | the server target of `deploy-audit.yml`; unset, it reads `DEPLOY_TARGET` |
| `AUDIT_DAST_STAGING_URL` | variable (optional) | repository | Audit Hub's staging origin, for DAST's passive scan                      |

<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

| Name                           | Kind                | Where                                | For                                                                                                   |
| ------------------------------ | ------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `EXPO_TOKEN`                   | secret              | `preview`, `production` environments | EAS CLI: an Expo **robot user** token with the least role that can build and publish                  |
| `SENTRY_AUTH_TOKEN`            | secret              | `preview`, `production` environments | source map upload of OTA updates; skipped, with a notice, where it or the variables below are missing |
| `SENTRY_ORG`, `SENTRY_PROJECT` | variable (optional) | repository                           | with `SENTRY_AUTH_TOKEN`, enable the source map upload step                                           |

Build-time values of the app itself (API URL, Sentry DSN) are EAS environment variables, not GitHub
ones ([releases.md](releases.md#environment-variables)).
<!-- prometeo:end mobile -->

Some values are set by the workflows themselves, never in the settings: `E2E_SUITES`, the browser
suites a job runs (each end-to-end job names its own; locally,
`E2E_SUITES=<suite,...> pnpm test:e2e` runs some of them only, [testing.md](testing.md));
`TOOL_IMAGE_MIRROR`, the mirror the tool images come through ([Pinning](#pinning)); and
`CHECKPOINT_DISABLE`, which keeps the Prisma CLI from checking for updates. DAST's local stacks
get throwaway secrets generated in the run.

## Setting up the repository

Once, after creating the repository from this template (REQUIERE CONFIGURACIÓN):

1. Rulesets: Settings → Rules → Rulesets → Import, `.github/rulesets/main.json` (pull requests,
   one approval, code owners, linear history, squash merges, "CI passed" and "Conventions") and
   `.github/rulesets/tags.json` (release tags cannot be moved or deleted). The approval must come
   from someone other than the last person who pushed: a team of one sets
   `required_approving_review_count` to `0` and `require_code_owner_review` and
   `require_last_push_approval` to `false` before importing `main.json`.
2. CODEOWNERS: replace the placeholders in `.github/CODEOWNERS` and uncomment.
3. The environments of the project's workflows, with their secrets ([above](#environments)).
   <!-- prometeo:begin api,audit -->
   A server's part, with the server itself: [deploy-vps.md](deploy-vps.md#7-github-settings).
   <!-- prometeo:end api,audit -->
4. Optional variables and secrets ([above](#secrets-and-variables)).
5. Settings → Actions → General: allow GitHub Actions to create pull requests (release-please), and
   keep workflow permissions read-only by default.
6. Settings → Code security: Dependabot alerts and security updates, secret scanning and push
   protection, private vulnerability reporting.
7. The first push of `main`: `git push --no-verify -u origin main` (the pre-push hook refuses pushes
   to `main` from then on).

## Images

`docker-images.yml` builds the server images the plan lists, for the apps the repository holds and
the change affects:
<!-- prometeo:begin api -->

- `api` and `api-migrate`: the `runtime` and `migrate` targets of `apps/api/Dockerfile`, the
  product API and its migration job (the Prisma CLI with its schema engine and the committed
  migrations);

<!-- prometeo:end api -->
<!-- prometeo:begin landing,web -->

- `web`: the public web image (`deploy/web-image/Dockerfile`), whichever of the landing and the web
  app the repository holds, behind nginx, with `/api` forwarded to the API;

<!-- prometeo:end landing,web -->
<!-- prometeo:begin audit -->

- `audit-api` and `audit-api-migrate` (`apps/audit-api/Dockerfile`) and `audit-panel`
  (`apps/audit-panel/Dockerfile`: the panel behind nginx, with `/api` forwarded to its API);

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- `site`: the portfolio site's image (`apps/site/Dockerfile`), its static pages behind nginx, for a
  server of your own ([site.md](site.md#the-image));

<!-- prometeo:end site -->

each tagged with the commit SHA and built with `APP_RELEASE=<commit SHA>`, cached in the GitHub
Actions cache, and scanned with Trivy before any push: a fixable HIGH or CRITICAL advisory fails
the job. The builds pass the day as `OS_UPGRADE_DATE`: the operating system upgrade in the
Dockerfiles runs again once a day instead of coming from the cache until the base image changes.
The base images come through the mirror by digest where it has them
(`scripts/tool-image.mjs --build-contexts`). CI never pushes.
<!-- prometeo:begin api,audit -->

The release is what every log line, error report and span of the image carries
([observability.md](observability.md#identity)); the scan's policy:
[security.md](security.md#container-images). To publish, set `IMAGE_PREFIX` (for example
`ghcr.io/owner/repo`), add the registry login step marked in the file (and `packages: write` for
GHCR), and call it with `push: true`; the deploy workflows' `publish` job does exactly that for the
server target ([Deployment](#deployment)). Pushed images carry their SBOM and SLSA provenance as
attestations; signed GitHub attestations are one commented step away
([security.md](security.md#artifact-integrity)).
<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

With the mobile app, the public web image also serves the files that let the phones open the app's
links, and, without the web app, the open-in-app page at them.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

Locally: `docker compose --profile stack up --build` (with `JWT_ACCESS_SECRET` in the root `.env`:
the API refuses to boot without it) builds the product's Dockerfiles, runs the migrations and serves
everything on `http://localhost:8090` (the API at `/api`), on the compose Redis;
`pnpm smoke --url http://localhost:8090` checks it (`--release <APP_RELEASE>` too, when the root
`.env` sets one) ([manual.md](manual.md#55-the-production-like-stack)). Add
`--profile observability` (and `STACK_OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-lgtm:4318` in the
root `.env`) to see its traces and metrics in Grafana.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's: `docker compose --profile audit-stack up --build` (with `AUDIT_JWT_ACCESS_SECRET`,
`AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` in the root `.env`: its API refuses to boot without
them) serves the panel on `http://localhost:8091`, its API at `/api`;
`pnpm smoke --platform audit --url http://localhost:8091` checks it.
<!-- prometeo:end audit -->

The build context is an allowlist (`.dockerignore`): the workspace manifests, the lockfile, the
TypeScript base, `apps/`, `packages/` and the public web image's staging files, minus the build
output, the local state and the secrets in their usual file forms. A new top-level folder an image
needs must be added there.

## Workflow security

Every workflow follows the same rules, checked by `pnpm lint:workflows` (actionlint and zizmor, also
in CI):

- `permissions` read-only at the top; a job asks for more only when it writes something: the
  release jobs, the deployments' image pushes (`packages: write`), the auto-merge, the issue of
  **Main guard**, and the code scanning results of CodeQL and Cerberus.
- No dependency code runs next to a write token: the release's SBOM is generated in a read-only
  job and attached by another that installs nothing.
- `persist-credentials: false` on every checkout: no token left in `.git/config` for later steps.
- User-controlled values (PR titles, branch names, inputs) reach scripts through `env`, never
  `${{ }}` inside `run:` (script injection).
- No `pull_request_target`. The one secret a pull request's workflow reads is Cerberus's read-only
  deploy key (`cerberus.yml`), and only for branches of the repository itself: forks get no
  secrets. No secret that can ship, deploy or write is ever in reach of a pull request.
- Third-party actions pinned by commit SHA ([below](#pinning)).
- zizmor's exceptions are listed, with their reason, in `.github/zizmor.yml`.
- shellcheck also checks the Git hooks in `.husky/`.

<!-- prometeo:begin api,audit -->

## Infrastructure as code

`infra/terraform/digitalocean` provisions a platform's server on DigitalOcean
([deploy-vps.md](deploy-vps.md#provision-with-terraform-digitalocean)), and each server
deployment's `db-init.sh` creates the database and its roles on a server that runs its own
([deploy-vps.md](deploy-vps.md#5-the-database)). The CI job **Infrastructure as code (Terraform)**,
and `pnpm iac:check` locally, check both with the pinned images, the configuration mounted
read-only, without a cloud account or a token:

| Check                                                                                 | Fails on                                                                                |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `terraform fmt -check -recursive`                                                     | a file Terraform would reformat                                                         |
| `terraform init -backend=false -lockfile=readonly`, `terraform validate`              | a provider whose checksum is not in `.terraform.lock.hcl`; an invalid configuration     |
| `terraform test` (`tests/*.tftest.hcl`, the DigitalOcean provider mocked)             | the server, firewalls, database or alerts drifting from the guide; a bad input accepted |
| TFLint, every bundled Terraform rule (`infra/terraform/.tflint.hcl`)                  | any finding, notices included                                                           |
| Trivy's misconfiguration checks (those bundled with the pinned image)                 | HIGH or CRITICAL, unless an inline `trivy:ignore` gives its reason                      |
| `cloud-init schema` on the rendered user data, with Ubuntu 24.04's cloud-init         | an invalid key or value                                                                 |
| shellcheck on the user data's `runcmd`, the fingerprint of `files/docker.asc`         | a shell finding; a key other than Docker's                                              |
| `database/roles.sql` on PostgreSQL as an administrator that is not a superuser, twice | an error; roles or rights other than the guide's                                        |
| each server deployment's `db-init.sh` in PostgreSQL's entrypoint on an empty volume   | an error; roles or rights other than the guide's; a weak or wrong password let in       |
| A backup as `app_backup` (`pg_dump`, the format of the server's nightly backup)       | a dump without the data                                                                 |

A real `terraform plan` or `apply` is never part of CI: it needs an account, a token and the
state. Run them by hand, per environment. The Terraform and TFLint images are updated by
Dependabot like every tool image, and the providers by its `terraform` entry (version and
checksums together); a Terraform minor release also needs `required_version` in `versions.tf`,
which the gate enforces.

## Deployment

Each platform has its deploy workflow, a thin caller of the reusable `deploy-server.yml` with the
platform's images, server files and environments:

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

- **Deploy** (`deploy.yml`), the product: the API (`api`), its migration job (`api-migrate`) and
  the public web image (`web`), to `staging` or `production`, with the server files of
  `deploy/vps`; its target is the repository variable `DEPLOY_TARGET`.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

- **Deploy Audit Hub** (`deploy-audit.yml`), an independent platform: its API (`audit-api`), its
  migration job (`audit-api-migrate`) and its panel's image (`audit-panel`), to `audit-staging` or
  `audit-production` (its input says `staging` or `production`), with the server files of
  `deploy/audit-vps`; its target is `AUDIT_DEPLOY_TARGET`, or `DEPLOY_TARGET` when it is unset.

<!-- prometeo:end audit -->
<!-- prometeo:begin api,audit -->

Run it from `main` (it refuses any other branch) with the environment and the ref to deploy: a
branch, a release tag or a commit SHA. The ref is resolved once to a commit, which must be on
`main` (reviewed and merged code only); the gates and the release then use that SHA, never the
ref, which could move in between. Each platform deploys one at a time per environment
(`concurrency`), never cancelling a running deployment.

Two release paths follow the gates:

- **The reference target, one Linux server with Docker** (target `vps`,
  [deploy-vps.md](deploy-vps.md), [ADR 0009](adr/0009-postgresql-and-redis-on-the-server.md)),
  implemented: `publish` pushes the platform's three images to ghcr.io once per commit, scans the
  digests it pushed and records them in the run (production reuses the digests staging recorded,
  and scans them again), and `release-vps`, in the GitHub environment, checks that the server's
  copy of the platform's server files matches the release, runs `deploy.sh` on the server over SSH
  with the recorded digests (pull by digest, migrate, roll out, back to the running release when
  the rollout fails), runs the smoke test and calls `rollback.sh` when it fails.
- **Any other platform:** the `release` job fails on purpose until it is implemented for it
  (REQUIERE CONFIGURACIÓN), in the order below.

The pipeline from a merged commit to production, and who does each step:

| Step                          | VPS target (`vps`)                                                    | Any other platform (REQUIERE CONFIGURACIÓN)         |
| ----------------------------- | --------------------------------------------------------------------- | --------------------------------------------------- |
| 1. Build                      | Gates (`pnpm build`, the images)                                      | the same                                            |
| 2. Test                       | Gates (unit, component, integration, E2E, coverage)                   | the same                                            |
| 3. Security gates             | Gates (audit, dependency policy, secrets, SAST, Trivy)                | the same                                            |
| 4. Publish the images         | `publish`: ghcr.io, once per commit, scanned and recorded             | `docker-images.yml` with `push: true`               |
| 5. Deploy by immutable digest | `release-vps` hands the recorded `<image>@<digest>` to `deploy.sh`    | the release job                                     |
| 6. Migrate (expand/contract)  | `deploy.sh` runs the migration image                                  | the release job runs the migration image            |
| 7. Deploy the API             | `deploy.sh`, waiting for readiness                                    | the release job                                     |
| 8. Deploy the web server      | `deploy.sh`                                                           | the release job                                     |
| 9. Smoke test                 | `scripts/smoke-test.mjs` in `release-vps`                             | `scripts/smoke-test.mjs` in the release job         |
| 10. Rollback on failure       | `deploy.sh` on a failed rollout, `rollback.sh` on a failed smoke test | the release job, or by hand ([Rollback](#rollback)) |

Steps 1 to 3 run on the exact commit being deployed (the `gates` job of `deploy-server.yml`). For
any other platform, implement the release job in this order (the VPS target follows it too):

1. **Images, once per commit.** Push them (`docker-images.yml` with `push: true`, tags
   `<IMAGE_PREFIX>/<image>:<sha>`), take each digest from the build's output, scan that digest and
   record it. Production must run the digests staging verified, not a rebuild (a rebuild picks up
   newer base image patches and is a different artifact): reuse the digests staging recorded. Never
   look a digest up from the tag: any workflow of the repository with `packages: write`, on any
   branch, can push `<image>:<sha>`, and a lookup after the approval wait would ship whatever it
   points to then. The VPS jobs do this with an artifact per image, trusted only from a run of
   the same deploy workflow from a commit on `main` (`scripts/recorded-images.mjs`). Deploy
   `<image>@<digest>` from here on; verify its attestation first where signed attestations are
   enabled (docs/security.md#artifact-integrity).
2. **Record the digests running now**, before changing anything: they are the rollback target.
3. **Migrate:** run the migration image against the environment's database
   (`prisma migrate deploy`). If it fails, stop here: the running version keeps serving (the
   platform's runbook for a failed migration).
4. **Roll out the API, then the web server**, letting the platform wait for readiness
   (`GET /api/health/ready` on the API itself; the web server does not expose it).
5. **Smoke test:**
   `node scripts/smoke-test.mjs --platform <platform> --url <public URL> --api <API URL inside the platform> --release <sha>`
   checks the public side through the web server and the API's liveness and readiness. Read-only:
   it signs nobody in.
6. **On failure, roll back** to the digests recorded in step 2.

What the smoke test checks depends on the platform.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

The product's smoke test (`--platform product`) checks the web server (`/healthz`, `/release.json`
naming the expected release), the API through the proxy (an unknown route in the API's envelope,
`/api/auth/capabilities`) and that the probes are not public.
<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

With the landing, it checks the landing in both languages with its links and share picture on the
deployment's origin, its security headers and the not-found page.
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

With the web app, it checks the app's shell at `/app/` and at an emailed link's address, and its
`/app/app-config.json`.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

With the mobile app, it also checks the app's link files (and, without the web app, the
open-in-app page at the app's links); once the app's identity is set, add `--require-app-links`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's (`--platform audit`) checks the panel (`/healthz`, `/` with its security headers,
`/app-config.json` naming the expected release), its API through the proxy and that the probes are
not public.
<!-- prometeo:end audit -->
<!-- prometeo:begin api,audit -->

Staging first: deploy to staging, verify (the DAST baseline can run against it), then deploy the
same commit to production. Before the first production release, go through
[production-readiness.md](production-readiness.md).

### Compatibility between versions

During a rollout the old and the new API run side by side against the same database, and a
rollback runs the old version against the new schema. So every release must be:

- **backward compatible with the schema before it:** the new code works before its migration's
  contract step (it only adds, docs/database.md#expand-and-contract);
- **forward compatible with the schema after it:** the previous code keeps working on the migrated
  schema (it ignores new tables and nullable columns; nothing it reads was removed or renamed);
- **compatible on the wire with the clients still running an earlier version:** new response
  fields are additive, new request fields optional, and a removal waits until no client still in
  use sends or reads it; the contract diff shows each change in review
  ([api-conventions.md](api-conventions.md)).

A change that cannot meet these (a rename, a type change, a new required field) is split across
releases: expand, migrate the readers and writers, contract. Nothing at run time tells a contract
step that came too early (readiness and the smoke test read no table), so the migration that
contracts says why it is safe, `-- contract: <reason>` above the statement, and
`scripts/check-migrations.mjs` refuses one without it (docs/database.md#expand-and-contract).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin web -->

On the wire, a browser keeps the web app it loaded until it loads it again: during and after a
rollout, pages already open call the new API with the previous release's code.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

An installed mobile app is updated by its users, on their schedule: compatible means every app
version still installed, not only the previous release, until the minimum supported version stops
it ([releases.md](releases.md#minimum-supported-version)). An OTA update can reach the installs of
a runtime version in a day; a store release takes weeks to reach most of them.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

### Rollback

| What failed                                   | Rollback                                                                                                                                                                                                                                                              |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The application (errors, latency, a bug)      | Redeploy the platform's previous digests, the API's and the web server's (step 2). The platform's own "previous revision" does the same when it points at those digests. No migration is reversed: the previous version runs on the new schema.                       |
| An image (it does not start, fails readiness) | The same: the previous digests. Never rebuild an old commit for a rollback: it would be a new, unverified artifact.                                                                                                                                                   |
| The migration                                 | Nothing to roll back in the application: the rollout had not started. Repair the database and resolve the migration (the platform's runbook for a failed migration); if a destructive statement removed data, restore ([disaster-recovery.md](disaster-recovery.md)). |
| A release whose contract step already ran     | The previous version may need what was removed: roll forward with a fix instead, or restore. That is why contract steps ship one release after the code stopped using what they remove.                                                                               |

Running the deploy workflow with an earlier release tag also rolls back, through every gate on that
old commit: slower, it rebuilds the images unless an earlier run recorded them (the VPS target keeps
its records 90 days; an image still in the registry is not enough, by design), and a gate can fail
on an advisory published since that release. Keep it for planned rollbacks; in an incident,
redeploy the recorded digests. Never roll back by reversing a migration in production.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

## The portfolio site

**Deploy the site** (`deploy-site.yml`): Actions → Deploy the site → Run workflow, from `main`,
with the ref to publish (a branch, a release tag or a commit on `main`; a release: its tag). It
resolves the ref to a commit on `main`, runs the gates on it, builds `apps/site` for the address
GitHub Pages gives the repository (its origin and, for a project site, its folder:
`PUBLIC_BASE_PATH`), and publishes it through the `github-pages` environment. Once, in the
repository's settings: Pages' source set to **GitHub Actions** ([site.md](site.md#github-pages)).
The pages are static and hold no state: a rollback is the same workflow with an earlier tag.

On a server of your own instead, the site's image ([Images](#images)) runs behind your TLS proxy
with `SITE_ORIGIN`; after each deployment,
`pnpm smoke --url <address> --platform site --release <commit SHA>` checks it
([site.md](site.md#the-image)).

<!-- prometeo:end site -->

## Pinning

| What                                                                                                                                                                                                                                                                           | Pinned by                                                                | Updated by                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| GitHub Actions                                                                                                                                                                                                                                                                 | commit SHA (tag in a comment)                                            | Dependabot (`github-actions`)                              |
| Runner image                                                                                                                                                                                                                                                                   | `runs-on: ubuntu-24.04` in every workflow                                | by hand, the next LTS ([Ubuntu](#ubuntu))                  |
| Tool images (actionlint, zizmor, Semgrep, gitleaks, Terraform, TFLint, Ubuntu, Trivy, PostgreSQL, Redis, Mailpit, ZAP, promtool) and the BuildKit daemon that builds the application images (their Dockerfiles name no `# syntax=` image: BuildKit's own frontend parses them) | tag and digest in `scripts/tool-images/Dockerfile`                       | Dependabot (`docker`); PostgreSQL and Redis majors by hand |
| The server images' base images (Node.js, nginx)                                                                                                                                                                                                                                | tag and digest in each server image's Dockerfile                         | Dependabot (`docker`); the Node.js major by hand           |
| npm dependencies                                                                                                                                                                                                                                                               | `pnpm-lock.yaml` (shared versions in the catalog); seven-day release age | Dependabot (`npm`)                                         |
| pnpm                                                                                                                                                                                                                                                                           | `packageManager` in `package.json`                                       | by hand ([pnpm](#pnpm))                                    |
| Node.js                                                                                                                                                                                                                                                                        | one exact version: `.nvmrc` (CI and the Git hooks)                       | by hand ([Node.js](#nodejs))                               |

<!-- prometeo:begin api,audit -->

With an API, the services and the servers ([PostgreSQL and Redis](#postgresql-and-redis) for their majors):

| What                                              | Pinned by                                                          | Updated by                                               |
| ------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------- |
| Development services (PostgreSQL, Redis, Mailpit) | tag and digest in `docker-compose.yml`, the same as CI's           | Dependabot (`docker-compose`); majors by hand            |
| The servers' images (Caddy, PostgreSQL, Redis)    | tag and digest in each server deployment's `compose.yaml`          | Dependabot (`docker-compose`); majors by hand            |
| Terraform providers (`infra/terraform`)           | exact version in `versions.tf`, checksums in `.terraform.lock.hcl` | Dependabot (`terraform`), version and checksums together |

<!-- prometeo:end api,audit -->

**Registries.** Docker Hub limits anonymous pulls per address, and CI runners share theirs, so a
busy day of pull requests fails jobs with `toomanyrequests`. Where an image is published elsewhere
with the same digest, the pin points there (GHCR, or Docker's mirror of its official images on
Amazon ECR Public). The images of Docker Hub and of ECR Public are pulled in CI through
`mirror.gcr.io` by their digest (`TOOL_IMAGE_MIRROR` in `quality-gates.yml`, read by
`scripts/tool-image.mjs`), the images' base images included (`docker-images.yml` and the deploy
workflows' `publish`): the digest makes the content identical whatever the source, the pinned
registry stays the fallback, and Dependabot keeps updating the pins from their source. GHCR and ECR
Public limit anonymous pulls too, so before a script runs a tool image it pulls it and, when a
registry answers with its rate limit, retries after 5, 10 and 20 seconds (`ensureImage`).
<!-- prometeo:begin mobile -->

The mobile app's build and test tools:

| What                                 | Pinned by                                                       | Updated by                                                |
| ------------------------------------ | --------------------------------------------------------------- | --------------------------------------------------------- |
| pnpm and Node.js on EAS              | `apps/mobile/eas.json` (`pnpm`, `node`), the same as the root's | by hand, with `packageManager` and `.nvmrc`               |
| Expo SDK packages                    | the SDK's versions, through `expo install`, outside the catalog | Dependabot (patches, `expo-sdk`); the SDK upgrade by hand |
| EAS CLI                              | exact version (`EAS_CLI_VERSION`) in the EAS workflows          | by hand, at or above `apps/mobile/eas.json` `cli.version` |
| Maestro                              | version and SHA-256 in `e2e-android.yml`                        | by hand (release page), keeping the seven-day rule        |
| JDK (E2E build)                      | `java-version: '17'` (React Native's supported JDK)             | by hand, with React Native's requirements                 |
| Android NDK (E2E build)              | `ndkVersion` of React Native's version catalog                  | with React Native (read by `e2e-android.yml`)             |
| Android emulator (E2E)               | `api-level` in `e2e-android.yml`                                | by hand, to the `targetSdk` of React Native's catalog     |
| ccache (E2E build)                   | Ubuntu's package (`apt-get`, signed archive)                    | the runner image's Ubuntu release                         |
| Gradle's JVM memory (Android builds) | `GRADLE_JVM_PROPERTIES` in `apps/mobile/app.config.ts`          | by hand, when a build runs out of memory                  |

**EAS CLI's dependencies.** The EAS workflows run `pnpm dlx "eas-cli@$EAS_CLI_VERSION"` in
`apps/mobile`, inside the workspace, so the root's `pnpm-workspace.yaml` applies. The CLI's version
is exact; its dependencies have no lockfile and resolve on each run. The release delay and the
trust policy of `pnpm-workspace.yaml` still apply to them: since pnpm 11, `pnpm dlx` honors the
project's `minimumReleaseAge*` and `trustPolicy*` settings ([pnpm dlx](https://pnpm.io/cli/dlx)). A
dependency version younger than seven days, or published with weaker evidence than the versions
before it, is refused, and the dependencies' install scripts do not run (pnpm lists them as
ignored).
<!-- prometeo:end mobile -->

## Keeping the stack current

Dependabot's pull requests are the weekly routine ([Dependency updates](#dependency-updates)). What
it never proposes is moved by a person, on its own branch, with the full CI on its pull request:

| Part                                    | Dependabot proposes                                                                  | Moved by hand                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| npm packages                            | minors and patches (grouped), majors (one per pull request; Prisma's three together) | merging a major after its release notes; ESLint's majors                 |
| TypeScript                              | patches                                                                              | [minors and majors](#typescript)                                         |
| Node.js, `@types/node`                  | `@types/node` minors and patches                                                     | [Node.js](#nodejs)                                                       |
| pnpm                                    | nothing (it never edits `packageManager`)                                            | [pnpm](#pnpm)                                                            |
| GitHub Actions                          | new SHA and version comment, in the workflows and `.github/actions/*`                | merging: the auto-merge never merges a change to a workflow or an action |
| Tool images                             | tag and digest together                                                              | PostgreSQL and Redis majors                                              |
| The server images and the compose files | tag and digest together, Node.js minors                                              | the Node.js major ([Node.js](#nodejs)); PostgreSQL and Redis majors      |
| Ubuntu (the runners)                    | nothing                                                                              | [Ubuntu](#ubuntu)                                                        |

<!-- prometeo:begin api,audit -->

With an API, the servers' infrastructure:

| Part                           | Dependabot proposes                                         | Moved by hand                                                                   |
| ------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Terraform providers, Terraform | the providers' version and checksums together (`terraform`) | Terraform's own minor: `required_version` in `versions.tf`, with the tool image |

PostgreSQL and Redis majors: [PostgreSQL and Redis](#postgresql-and-redis).

<!-- prometeo:end api,audit -->

What moves by hand has its steps below.
<!-- prometeo:begin mobile -->

The mobile app's parts, with E2E (Android) on the pull request too:

| Part                                       | Dependabot proposes                                | Moved by hand                                                                            |
| ------------------------------------------ | -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Expo SDK, React Native, the SDK's packages | patches within the SDK's ranges (`expo-sdk` group) | the SDK upgrade, about three times a year ([releases.md](releases.md#expo-sdk-upgrades)) |
| Jest, `@types/jest`                        | patches                                            | the major `jest-expo` depends on, in an SDK upgrade                                      |
| ESLint                                     | nothing beyond 9 (the app stays on ESLint 9)       | ESLint 10, once `eslint-plugin-react` supports it                                        |
| EAS CLI, Maestro, JDK, emulator            | nothing                                            | the versions in the workflows ([Pinning](#pinning)), every quarter                       |

<!-- prometeo:end mobile -->

### Ubuntu

CI's runners run one Ubuntu LTS, 24.04: `runs-on: ubuntu-24.04` in every workflow, never
`ubuntu-latest`. GitHub moves `ubuntu-latest` to a new release on its own schedule (Ubuntu 26.04,
from October 2026), which would change the system of every job without a commit. The next LTS moves
in one pull request with the full CI, once what the jobs install on the runner (`apt-get`,
Playwright's browser dependencies) supports it.
<!-- prometeo:begin api,audit -->

The servers run the same release ([deploy-vps.md](deploy-vps.md#1-what-you-need); `droplet_image`
in `infra/terraform/digitalocean`), and so does the `ubuntu` tool image of the cloud-init check.
Dependabot proposes only that image's new digests, since it would read an interim release (24.10,
whose package archive closes when its nine months of support end) as a minor update. The next LTS
moves the runners, the servers and that image together, once the servers' guides have been
followed on it.
<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

With the mobile app, the next LTS also waits for E2E (Android) on it: ccache and the Android
emulator on the new runner image.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

### PostgreSQL and Redis

The development services (`docker-compose.yml`), CI's integration jobs (the tool images) and the
servers (each server deployment's `compose.yaml`) run the same images, pinned by tag and digest;
Dependabot proposes their new digests and minors, never a major. Its two ecosystems (`docker` for
the tool images, `docker-compose` for the compose files) share one pull request, the `images`
multi-ecosystem group of `.github/dependabot.yml`, and `scripts/tool-image.test.mjs`
(`pnpm test:scripts`) fails while those files disagree on PostgreSQL, Redis or Mailpit: an update
that reaches one file only gets the same tag and digest in the others before it merges. A major
moves by hand, every file together, in one pull request with the full CI:

1. Read the release notes (removed settings, changed defaults).
2. `docker-compose.yml`, each server deployment's `compose.yaml` (`db`, `backup`, `redis`) and
   `scripts/tool-images/Dockerfile`: the new tag and digest (the same digest in all: Docker Hub's,
   and ECR Public's mirror of Docker's official images in the tool images).
3. PostgreSQL in production: the managed database's major upgrade, by the provider's procedure,
   then `postgres_version` in `infra/terraform/digitalocean` to match (its validation lists the
   accepted majors), and a restore drill afterwards
   ([disaster-recovery.md](disaster-recovery.md#checklist)). On a server's own database, a dump
   and restore, since a data directory does not start under the next major: a backup at once
   (`backup.sh now`) copied off the server, the database's volume removed, the release with the
   new image deployed (an empty database, its roles, every table), then that backup restored into
   it with the site stopped ([disaster-recovery.md](disaster-recovery.md#the-servers-own-database)).
   Rehearse it on staging first.
4. PostgreSQL's data directory does not start under the next major: dump each development database
   (`docker compose exec db pg_dump -U app <database> > <database>.sql`), `docker compose down -v`
   (removes the volume), `pnpm services:up`, restore each one
   (`docker compose exec -T db psql -U app <database> < <database>.sql`), or start empty and run
   `pnpm db:migrate` and `pnpm db:seed` for each API ([database.md](database.md)). Redis keeps
   nothing the APIs cannot rebuild: its volume can go.
5. `pnpm test:integration` and `pnpm iac:check` locally, then CI.

<!-- prometeo:end api,audit -->

### Node.js

`.nvmrc` holds one exact version for CI and the Git hooks. A patch or minor release (security
releases are announced on nodejs.org) changes it and nothing else.
<!-- prometeo:begin mobile -->

With the mobile app, `apps/mobile/eas.json` (`build.base.node`) holds the same version for EAS's
build servers, and moves with `.nvmrc`. `eas.json` is part of the app's fingerprint, so the change
gives a new runtime version: updates published after it reach only builds made after it
([releases.md](releases.md#what-can-ship-as-an-ota-update)); merge it before a store build, not
between a build and its updates. For a major (below), EAS needs no Corepack: it installs pnpm from
`eas.json` `pnpm`. On that pull request, E2E (Android) runs on the new version (`.nvmrc` is in its
paths), and an EAS `preview` build then proves the build servers.
<!-- prometeo:end mobile -->

A major moves once it is an LTS release (an even major, from its October):

1. `.nvmrc`: the new version, released at least a week ago (the same delay as every dependency);
   every Node.js base image of the server images' Dockerfiles, tag and digest
   (`scripts/tool-image.test.mjs` requires one Node.js across them).
2. `engines.node` in the root `package.json` and in every app's that declares it: it accepts the
   new major already (`^24.15.0 || >=26.0.0`); drop the old one once everybody has moved.
   `engineStrict` refuses an install outside the range.
3. `@types/node@^<major>` in the catalog of `pnpm-workspace.yaml`, which every package refers to
   (`catalog:`), then `pnpm install`: Dependabot leaves its majors to this step.
4. Corepack is not part of Node.js 25 and later: developers install it first
   (`npm install -g corepack`, in the setup steps already). CI (`pnpm/action-setup`) installs pnpm
   without it.
5. The documents that name the major:
   `grep -rnE "Node\.js 24|24\.15|24 LTS" README.md CONTRIBUTING.md docs` (the manual and the
   step-by-step guide in both languages).
6. `pnpm install`, `pnpm verify` and `pnpm test:scripts`. On the pull request, CI runs on the new
   version.

### pnpm

`packageManager` in `package.json` pins pnpm for developers (pnpm switches to it by itself) and CI
(`pnpm/action-setup` reads it); `pnpm-lock.yaml` records it with its checksum
(`packageManagerDependencies`). Dependabot only rewrites dependency declarations, never
`packageManager`.
<!-- prometeo:begin mobile -->

With the mobile app, `apps/mobile/eas.json` (`build.base.pnpm`) pins the same version for EAS's
build servers: change it in the same pull request. It gives a new runtime version, as for Node.js.
<!-- prometeo:end mobile -->

1. Read the release notes: the settings of `pnpm-workspace.yaml` (the supply-chain policies) change
   between majors; `pnpm deps:check` (in `pnpm security`) checks they still hold.
2. `pnpm self-update <version>`, a release at least a week old: it rewrites `packageManager` (the
   project's `minimumReleaseAge` does not apply to `self-update`).
3. `pnpm install`: it records the version in `pnpm-lock.yaml`. Without it every
   `pnpm install --frozen-lockfile` fails ("Cannot update packageManagerDependencies").
4. The version named in the manual and the step-by-step guide (both languages): the same version.
5. `pnpm verify`.

### TypeScript

Dependabot proposes TypeScript's patches only. A minor can change what type-checks (TypeScript does
not follow semantic versioning), and typescript-eslint supports a range of versions:
`pnpm view typescript-eslint peerDependencies` (`>=4.8.4 <6.1.0` with typescript-eslint 8.74, so
neither 6.1 nor 7 yet). Once typescript-eslint's range includes a new version: `typescript` in the
catalog of `pnpm-workspace.yaml` (the root's tooling and every package share it), `pnpm install`,
then `pnpm typecheck`, `pnpm lint` and `pnpm test`.
<!-- prometeo:begin mobile -->

The mobile app keeps its own `typescript` in `apps/mobile/package.json`, outside the catalog:
`pnpm --filter mobile add -D typescript@~<version>` in the same pull request. Expo does not set the
version: `expo install --check` only requires that TypeScript is installed.
<!-- prometeo:end mobile -->
