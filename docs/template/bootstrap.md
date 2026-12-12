# Creating a project from Prometeo

This guide is for the template's own copy: choosing a profile, shaping a copy of Prometeo to it,
and checking the result. `pnpm prometeo init` deletes this folder, `docs/template/`, with
everything else only the template uses ([monorepo.md](../monorepo.md#the-pnpm-prometeo-cli)). What
comes after, in a shaped project, is in the README's
[Start a new project](../../README.md#start-a-new-project) and the step-by-step guide
([step-by-step.md](../step-by-step.md); en español: [step-by-step.es.md](../step-by-step.es.md)).

- [1. Choose a profile](#1-choose-a-profile)
- [2. Make your copy](#2-make-your-copy)
- [3. Preview](#3-preview)
- [4. Shape it](#4-shape-it)
- [5. Check it](#5-check-it)
- [6. Commit, then set it up](#6-commit-then-set-it-up)
- [Later: drop another target](#later-drop-another-target)

## 1. Choose a profile

A profile is a set of targets; the project keeps those and nothing else. `pnpm prometeo profiles`
prints them, with what each target needs.

| Profile          | Keeps                            | Choose it for                                                          |
| ---------------- | -------------------------------- | ---------------------------------------------------------------------- |
| `web`            | api, web, landing                | a product used in the browser: the API, the web app, the public site   |
| `app`            | api, mobile, landing             | a product for Android and iOS: the API, the Expo app, the public site  |
| `platform`       | api, web, mobile, landing        | a product with both clients on one API                                 |
| `web-audit`      | api, web, landing, audit         | `web`, with its own Audit Hub watching it                              |
| `app-audit`      | api, mobile, landing, audit      | `app`, with its own Audit Hub watching it                              |
| `platform-audit` | api, web, mobile, landing, audit | `platform`, with its own Audit Hub watching it                         |
| `audit`          | audit                            | an Audit Hub instance on its own, for applications that live elsewhere |

`full` keeps every target: it is the template itself, not a project.

Questions that decide it:

- **Who uses the product, and where?** In a browser: `web`. Only on phones, from the stores: `app`.
  Both, with one account system: `platform`. The mobile app always brings the public site with
  it: the stores require a public privacy policy and a page to request account deletion.
- **Do you need an audit trail of security events and access, kept apart from the product?** Add
  Audit Hub (`-audit`) when the product should report to a Hub of its own; choose `audit` alone
  when the Hub serves several applications, or applications that are not Prometeo projects.
- **Unsure between a client or both?** Take both: dropping a target later is one command
  ([below](#later-drop-another-target)), adding one back is not possible.

`--targets` takes any set whose requirements hold instead of a profile (`web` without `api` is
refused); a set that matches no profile is recorded as `custom`.

## 2. Make your copy

Create your repository from the template (**Use this template** on GitHub, or a clone with a new
remote), then, in your copy:

```sh
corepack enable          # pnpm at the version of package.json
pnpm install             # dependencies and Git hooks
pnpm prometeo status     # profile full, every target kept
```

Your copy must be a Git repository with a clean working tree: `init` refuses to run on
uncommitted changes, so Git can undo what it does.

## 3. Preview

Nothing changes in either command:

```sh
pnpm prometeo init --profile web --dry-run   # what it would delete, strip and rename
pnpm prometeo check --profile web            # what a copy shaped to web would still refer to
```

`check --profile` shapes a throwaway copy and lists every finding there. On a released template it
lists none; a finding is a bug of the template: report it.

## 4. Shape it

```sh
pnpm prometeo init --profile web --name my-product
```

It prints the plan and asks before applying it (`--yes` skips the question). Then, in order, it:

1. deletes the dropped targets' apps and every path the registry gives them;
2. strips their marked blocks, and the `template` ones, from every shared file;
3. removes the root scripts that run them, and their entries of the JSON files that list apps;
4. deletes what only the template uses: this guide, the workflow that checks every profile
   (`profiles.yml`) and its script (`pnpm profiles:check`);
5. records the profile and the targets in `prometeo.json`, and renames the root package (`--name`);
6. runs `pnpm install`, which updates the lockfile, and `pnpm prometeo check`.

It ends with "The project is consistent" or with the list of findings, one per file and line.

## 5. Check it

The product API's contract still describes the routes of the clients you dropped: regenerate it,
then run the gates.

```sh
pnpm contract            # openapi/*.json and each client's types, for the apps kept
pnpm prometeo status     # the profile, the targets kept and dropped, consistent
pnpm verify              # format, lint, types, tests with coverage, build, budgets, security
pnpm docs:check          # every link of the docs reaches a file and a heading that exist
```

With Docker running, the rest of what CI runs: `pnpm services:up`, then `pnpm test:integration`;
`pnpm test:e2e`, which builds the apps its suites serve ([testing.md](../testing.md)).

## 6. Commit, then set it up

```sh
git add -A
git commit -m "chore: shape the project to the web profile"
```

Then make it yours: the placeholders marked **REQUIERE CONFIGURACIÓN** (`git grep -n "REQUIERE
CONFIGURACIÓN"` lists them), the accounts, the servers, in the order of the step-by-step guide.

## Later: drop another target

A shaped project can drop one more target, never add one back:

```sh
pnpm prometeo remove landing --dry-run
pnpm prometeo remove landing
```

`remove` refuses to drop a target another kept one needs (the mobile app needs the landing and the
API). To get a dropped target back, start again from the template, or bring its folders over by
hand.
