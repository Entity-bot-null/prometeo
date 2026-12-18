# Contributing

- [Setup](#setup)
- [From issue to main](#from-issue-to-main)
- [Branches](#branches)
- [Commits](#commits)
- [Git hooks](#git-hooks)
- [Pull requests and review](#pull-requests-and-review)
- [Adding a dependency](#adding-a-dependency)
- [Reporting security issues](#reporting-security-issues)
  <!-- prometeo:begin template -->
- [Changing the template itself](#changing-the-template-itself)
  <!-- prometeo:end template -->

## Setup

Node.js 24 (`.nvmrc`), pnpm (`corepack enable`, after `npm install -g corepack` from Node.js 25;
the version is in the root `package.json`) and Docker with Compose.
<!-- prometeo:begin mobile -->

For the mobile app's native builds: Android Studio (SDK, emulator, JDK 17) and, on macOS, Xcode.

<!-- prometeo:end mobile -->

Then follow the quick start in the [README](README.md#quick-start). `pnpm install` also installs
the Git hooks. The repository is a monorepo: every command runs from the root and acts on the apps
this project has ([docs/monorepo.md](docs/monorepo.md)).

## From issue to main

1. **Issue.** Use the feature or bug template: acceptance criteria, screens and states, release
   impact. A story starts once it is ready ([docs/definition-of-ready.md](docs/definition-of-ready.md)).
2. **Branch** from an up-to-date `main` ([below](#branches)). Never commit to `main`.
   <!-- prometeo:begin api,audit -->
3. **The API first** when a contract changes: the route and its schemas in the API, then
   `pnpm contract`, and commit the contract and the clients' types it regenerates
   ([openapi/README.md](openapi/README.md)); a database change comes with its migration
   ([docs/database.md](docs/database.md)).
   <!-- prometeo:end api,audit -->
4. **Code and tests together**, following
   [docs/engineering-standards.md](docs/engineering-standards.md) and
   [docs/testing.md](docs/testing.md); [docs/how-to.md](docs/how-to.md) has the recipes for the
   usual changes. Content that applies to some targets only carries their markers
   ([docs/monorepo.md](docs/monorepo.md#target-markers)).
5. **Try it** where it runs: the browsers, devices and settings the Definition of Done lists
   ([docs/definition-of-done.md](docs/definition-of-done.md#devices-and-platforms)).
6. **Commit** with Conventional Commits ([below](#commits)).
7. **Verify**: `pnpm verify`; `pnpm test:integration` when an API changed; the end-to-end suite of
   a critical flow that changed ([docs/testing.md](docs/testing.md)).
8. **Push** and open a pull request with the template. Its title becomes the commit on `main`.
9. **Merge** (squash) once CI passes and a reviewer approved. Releases and deployments are a
   separate, deliberate step ([docs/ci-cd.md](docs/ci-cd.md)).

## Branches

`<type>/<short-description>`, for example `feat/invoice-export`, `fix/ABC-123-session-expiry`.
Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `ci`, `build`, `perf`, `hotfix`,
`release`. Checked by the pre-push hook and by CI (`scripts/check-branch-name.mjs`). Bots
(Dependabot, release-please) keep their own names.

Short-lived branches off `main`, merged back by pull request. No long-lived `develop` or release
branches: a release is a tag on `main`, and a fix for a released version ships from `main`. The
strategy and hotfixes: [docs/branching.md](docs/branching.md).

## Commits

[Conventional Commits](https://www.conventionalcommits.org): `type(scope): summary`, checked by the
commit-msg hook (`commitlint.config.mjs`) and on the pull request title by CI.

```
feat(api): export a user's invoices as CSV
fix(auth): keep the session when two requests get a 401 at once
perf(web): load the administration pages on demand
chore(deps): bump vite in the catalog
feat(api)!: require a currency on every invoice

BREAKING CHANGE: invoices without a currency are rejected.
```

- The type decides the next version (release-please, one version for the repository): `feat` →
  minor, `fix`/`perf` → patch, `!` or a `BREAKING CHANGE:` footer → major (minor while the version
  is 0.x). Others (`docs`, `refactor`, `test`, `ci`, `build`, `chore`, `style`) do not release by
  themselves.
- The summary is imperative, lowercase, without a final period; the body explains why.
- Pull requests are squash-merged: the title is what lands on `main`, so it must follow the rule;
  individual commits on a branch can be informal.

Scopes, footers (`Release-As`, references) and habits: [docs/commits.md](docs/commits.md).

## Git hooks

Installed by `pnpm install` (Husky, `.husky/`):

| Hook         | Runs                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pre-commit` | on staged files only (`lint-staged.config.mjs`): refuses `.env` files, secretlint, each file's own package's ESLint with fixes, Prettier, the migrations' contract steps |
| `commit-msg` | commitlint                                                                                                                                                               |
| `pre-push`   | refuses pushes to `main`/`master` and badly named branches, then `pnpm typecheck` and `pnpm test`                                                                        |

The hooks are a fast first line; CI runs every gate regardless. Do not bypass them with
`--no-verify`; the one exception is the very first push of a new repository
(`git push --no-verify -u origin main`). Details and troubleshooting:
[docs/git-hooks.md](docs/git-hooks.md).

## Pull requests and review

The pull request template asks for what and why, how it was tested, screenshots for UI changes,
the risk and rollout (migrations, variables, contract changes, what each app needs to ship it) and
the Definition of Done checklist.

Reviewers check, beyond correctness:

- the area's rules and that new code reads like the code around it;
- error, loading, empty and offline states; accessibility (roles, labels, keyboard, sizes);
- security: authorization on every route, input validated, no secret or personal data in logs,
  analytics or error reports;
- the contract stays compatible with the clients already deployed or installed;
- the target markers: content of one target marked, `pnpm prometeo check` clean;
- tests that would fail if the change broke.

Code owners ([.github/CODEOWNERS](.github/CODEOWNERS)) must approve changes to sensitive paths:
authentication and sessions, storage, observability, configuration, the deployments, release and
CI files. The author's and the reviewer's checklists, and the etiquette:
[docs/code-review.md](docs/code-review.md).

## Adding a dependency

1. Is it needed? The platform, an existing dependency or a few lines of code may do.
2. Add it to the package that uses it, never to the root unless it is repository tooling:

   ```sh
   pnpm --filter <package> add <dependency>      # an app or a library
   pnpm add -D -w <dependency>                    # repository tooling only
   ```

3. **One version per dependency.** When another package already uses it, declare it once in the
   catalog of `pnpm-workspace.yaml` and as `catalog:` in each `package.json`; `pnpm deps:check`
   fails on a shared dependency outside the catalog, and `node scripts/catalog.mjs --write` moves
   it there ([docs/monorepo.md](docs/monorepo.md#rules-every-change-follows)). Each package
   declares what it imports: nothing reaches it by hoisting.
4. If pnpm reports an ignored build script, decide in `pnpm-workspace.yaml` `allowBuilds` with the
   reason (default `false`). `true` also needs the reviewed exception, with its reason, in
   `scripts/dependency-policy.json`, or `pnpm deps:check` fails.
5. `pnpm security` (license and source policy) and `pnpm build && pnpm perf:check` (the budgets)
   must pass.
6. Explain the choice in the pull request.
   <!-- prometeo:begin mobile -->
7. **The mobile app:** its dependencies go through Expo, for SDK-compatible versions:
   `pnpm --filter mobile exec expo install <package>`. Prefer an Expo SDK module; otherwise a
   maintained library that supports the New Architecture
   ([React Native Directory](https://reactnative.directory)), with a config plugin if it has
   native code. `pnpm expo:doctor` must pass, and a dependency with native code needs a new store
   build: mark the release impact.
   <!-- prometeo:end mobile -->

## Reporting security issues

Never in a public issue: see [SECURITY.md](SECURITY.md).
<!-- prometeo:begin template -->

## Changing the template itself

This copy is Prometeo itself, the template every project starts from: it keeps every target, and a
change here must hold for every profile ([docs/monorepo.md](docs/monorepo.md#profiles)). Beyond the
steps above:

- Mark what applies to some targets only, and put a file of one target in the registry
  (`tooling/prometeo/targets.mjs`); what only the template needs (this section, for example) goes
  in a `template` block or in `TEMPLATE_ONLY`.
- Preview what a profile would leave behind, without shaping this copy:
  `pnpm prometeo check --profile <profile>`, or every set the requirements allow:
  `pnpm prometeo check --all`.
- Check that every profile still works: `pnpm profiles:check` (or `--profile <a,b>`) shapes a copy
  to each one and runs the consistency check, the docs' links, lint, types, the unit suites and the script tests
  there; the **Profiles** workflow runs it on every pull request. It installs each copy: it takes
  minutes and needs the network.
- The guide for people creating a project from the template is [docs/template/](docs/template/bootstrap.md).

<!-- prometeo:end template -->
