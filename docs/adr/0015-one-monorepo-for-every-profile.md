# 0015. Keep every kind of project in one monorepo, shaped by profile

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** template maintainers

## Context

Three templates started projects of three kinds: project-template-web (a NestJS API, a React SPA,
an Astro landing), project-template-app (the same API, an Expo app for Android and iOS, the
landing) and project-template-audit (Audit Hub, created from the web template: its own API, an
admin panel, and the connectors other projects install to send it their events). Each had the same
engineering standards, gates, supply-chain settings, deployment and observability, copied once and
then maintained apart.

They drifted. Measured on 2026-12-01 between their latest versions:

| Compared      | The API's source (`apps/api/src`)                             | Repository scripts (`scripts/`) | Workflows       |
| ------------- | ------------------------------------------------------------- | ------------------------------- | --------------- |
| web and app   | 92 of the 209 files they share differ (5,493 changed lines)   | 20 of 33 differ (1,715 lines)   | 10 of 11 differ |
| web and audit | 110 of 210 differ (12,811 lines); 224 files only in Audit Hub | 19 of 32 differ (3,622 lines)   | 11 of 11 differ |
| app and audit | 124 of 202 differ (15,908 lines)                              | 25 of 31 differ (4,496 lines)   | 11 of 11 differ |

Part of that is product difference (the app's mobile sessions, push notifications and minimum
version; Audit Hub's ingestion and integrity), but much is the same fix or update made in one
template and not, or differently, in the others: a security fix to sign-in, a dependency bump, a
CI gate. Every change to the shared foundation was three changes, three reviews and three chances
to diverge, and a product that needed both a web and a mobile client had no template at all.
Audit Hub's connectors, meanwhile, were checked against pinned copies of the other two templates
that aged between updates.

The decision builds on [ADR 0002](0002-pnpm-monorepo.md) (one pnpm workspace, one package per app)
and the product API's ADR 0014 (one API for browser and mobile sessions; a project without the
API drops it), which made the product API common to both clients.

## Options

1. **Three repositories and a shared package** (the API's foundation, the configuration, the
   scripts published as packages each template depends on): each template stays small; but most of
   what drifted is not library code (workflows, hooks, supply-chain settings, deployment files,
   docs), a shared package needs its own release cycle and every template must still adopt each
   release, and a product with both clients still has no home.
2. **One repository, every app always present, runtime feature flags only** (a project switches
   off what it does not use): one copy of everything; but every project carries, builds, scans and
   ships the code of the clients it does not have, its attack surface and its gates included, and
   its docs describe apps it does not run.
3. **One API with Audit Hub as modules of it**: one deployable less; but an audit log kept by the
   system it audits is not independent (an attacker or a bug in the product reaches its own audit
   trail), the two have different data, retention, access and availability needs, and a project
   could not run Audit Hub alone for several products.
4. **One monorepo with targets and profiles**: every deployable in one pnpm + Turborepo workspace;
   a project created from it keeps only the targets of its profile, the rest deleted at creation;
   Audit Hub a target of its own, an independent deployable.

## Decision

Option 4. Prometeo is one monorepo; [docs/monorepo.md](../monorepo.md) describes it.

- **Targets and profiles.** A target is what a project can keep or drop: `api`, `web`, `mobile`,
  `landing` and `audit`, each with the targets it needs. A profile names a set: `web`, `app`,
  `platform`, `audit` and `full`. `pnpm prometeo init --profile <name>` deletes what the profile
  leaves out (the apps, the paths the registry gives each target, the marked blocks of shared
  files, the root scripts) and checks that nothing refers to it.
- **The app template is the base.** Its API, standards, gates and docs carried the most recent
  work; the web template's SPA and its rules came in as the `web` target, against the same API
  (ADR 0014), and Audit Hub's apps and packages as the `audit` target.
- **Audit Hub is an independent deployable** with its own database, server, images, deployment
  workflow and contract (`openapi/audit-api.json`). It shares the development services and the
  repository's tooling, never the product's runtime or data.
- **Connectors are vendored source**: `pnpm connector add` copies a connector into the project's
  own code, which then passes the project's own gates. They are checked against the product apps of
  this same repository on every change to either (`pnpm connector:check`), instead of pinned copies
  of other templates.
- **Turborepo** runs each package's tasks in dependency order, under one task contract (`generate`,
  `build`, `typecheck`, `lint`, `test`, `test:coverage`, `test:integration`, `perf:check`).
- **One version of each shared dependency**, in pnpm's catalog (`catalog:`); the mobile app's
  Expo-managed dependencies stay with `expo install`.
- **ESLint per package**, each composed from `@prometeo/eslint-config`, so a package's rules and
  ESLint version travel with it (the mobile app stays on ESLint 9 while its React plugin needs it).

## Consequences

- A fix, an update or a gate reaches every kind of project in one change; one Dependabot, one
  release-please version and one set of CI gates for the repository, with jobs planned for the apps
  a change affects (`scripts/ci/plan.mjs`).
- A product with web and mobile clients (`platform`) is a profile, not a fork.
- Every shared file is written for every target: target-specific content carries markers, files of
  one target go in the registry (`tooling/prometeo/targets.mjs`), and every script asks which apps
  exist instead of assuming. The template checks each profile on every pull request
  (`profiles.yml`), and a project checks itself (`pnpm prometeo check`, the registry's tests in
  `pnpm test:scripts`).
- The template is larger to work on: its own CI runs every app's jobs, and a change to a shared
  rule must hold for all of them.
- A project created from it cannot take back a target it dropped: it starts again from the
  template, or brings the target's code over by hand.
- Audit Hub's own decisions stay with it (`docs/audit/adr/`); this index holds the product's and
  the repository's.
- The decision would be wrong if the targets stopped sharing their foundation (an API stack that
  only one client wants, a deployment model only one kind of project uses); splitting a target out
  again is then a copy of its folders and the registry's paths.
