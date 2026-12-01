# 0017. Check the connectors against this repository's own product apps

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** Audit Hub maintainers
- **Supersedes:** [0010](0010-generate-the-example-projects-in-ci.md)

## Context

The connectors (`packages/audit-nestjs`, `packages/audit-web`, `packages/audit-expo`, built on
`packages/audit-contract`) are installed as source into the projects they serve
([0009](0009-distribute-connectors-as-vendored-source.md)), and must keep passing those projects'
own gates. [0010](0010-generate-the-example-projects-in-ci.md) proved it on "connected example
projects": the web and app templates cloned at a pinned commit from their own repositories, a
series of template patches applied, the connectors installed, and each example's `pnpm verify`,
integration suite, cross browser suite and Maestro flows run in CI.

Audit Hub now lives in Prometeo ([docs/monorepo.md](../../monorepo.md)), next to the product apps
the connectors are installed into: `apps/api` (NestJS), `apps/web` (the SPA) and `apps/mobile`
(Expo). Pinning external template commits no longer makes sense: the templates are this
repository, and a change to a product app should show its effect on the connectors in the same
pull request, not when a pin is bumped weeks later. The template patches carried features the
templates lacked at the time; those templates moved on (the app template now has its own API, push
notifications and device registry), so the patches no longer apply.

## Decision

`scripts/connector-check.mjs` (`pnpm connector:check`) replaces `examples/`, `scripts/examples.mjs`
and the examples workflow. In a throwaway copy of the repository as it is on disk (tracked and
untracked files, never ignored ones):

1. the dependencies are installed from the lockfile, as CI does;
2. each connector whose app the repository has is installed exactly as `pnpm connector add`
   installs it in a project created from Prometeo: the API's at the root (into `apps/api`, its
   models and migration into `apps/api/prisma`), the SPA's into `apps/web`, the Expo app's into
   `apps/mobile`. In such a project `add` also wires the API's mechanical integration points itself
   (`wireProject` in `scripts/connector.mjs`): its environment schema (`AUDIT_ENV_SHAPE`,
   `checkAuditEnv`), its module (`AuditModule.forRoot` after `MailModule`), its webhook route
   among the contract spec's public routes; all or nothing, and in a project whose files are not
   where Prometeo has them, the next steps say them instead;
3. what is left that is mechanical is done: the contract exported again, and the web and mobile
   clients' types generated from it; the web app's `zod` and the Expo app's `expo-crypto` (the
   newest version within the app's SDK that `minimumReleaseAge` accepts);
4. every app a connector went into must pass its own gates, with its own thresholds: its lint when
   it has a script of its own, its `typecheck` and its `test:coverage`; with `--integration`, the
   API's integration suite.

An anchor the wiring relies on that moved fails `add`'s wiring, and the check, naming the file: the
integration point changed, and the wiring and the connection guide change with it. The installer's
unit tests (`scripts/connector.test.mjs`, in `pnpm test:scripts`) wire this repository's own
`apps/api` on every run, so such a move fails fast, long before the full check.

**The connectors stay opt-in.** The product apps do not ship with a connector installed: a project
that wants Audit Hub runs `pnpm connector add`, and this check is the guarantee that, on the
current product apps, it installs and passes every gate. So the adapters `add` creates (`host.ts`,
`audit.wiring.ts`, `app-catalog.ts`, the apps' `src/api/audit.ts`...) are written for Prometeo's
product apps; in a project from the former templates, or one that moved them, they are edited by
hand once (they are the project's code from then on, [0009](0009-distribute-connectors-as-vendored-source.md)).
A change that edits what a connector installs bumps its version (SemVer, its `package.json`, the
version its events carry) and says what changed in the package's `CHANGELOG.md`.

The check is profile-aware: a project that dropped an app checks the connectors it still has, and
one without the audit target has neither the connectors nor the check.

**CI job.** One job, on pull requests that touch `packages/audit-*`, `scripts/connector*.mjs`,
`apps/api`, `apps/web`, `apps/mobile`, `openapi/api.json` or the lockfile, and weekly: Node.js and
pnpm from the repository's setup action, then `pnpm connector:check`; and a second step with
PostgreSQL, Redis and Mailpit services, `pnpm connector:check --kind api --integration`, once the
product API records the flows (below).

## Consequences

- No pins, no template patches, no `.examples/`: nothing to bump or keep in step by hand. A change
  to a product app that breaks a connector fails in its own pull request.
- Cheaper than 0010: one install of a workspace that is already cached, three apps' typecheck and
  unit tests; no second copy of the templates, no emulator in the default run.
- Not covered any more, until the product apps carry the integration points themselves:
  - the flows each product app records (the template patches did this for the examples): the
    API's sign-in, sign-out, password, email and account flows calling the connector; the web app's
    and the Expo app's start, sign-in and sign-out hooks, screens and links
    ([connection guide](../connection-guide.md#integration-points)). The connector's own
    integration spec (`apps/api/src/audit/audit.int.spec.ts` once installed) checks the API's flows,
    so `--integration` passes only once the API records them;
  - the cross browser suite (Audit Hub and a connected app in one browser) and the Expo app's
    Maestro flows of the connector.

  The product apps do not ship the connectors installed (above): the flows a fully wired
  connection records are added by `add` too, in a later version, and this check then runs
  `--integration` as a gate.

- We would know this was wrong if the mechanical wiring grew into a fork of the product apps'
  code. Then the integration points belong in the product apps themselves, and the check only
  installs.
