# Creating a project from Prometeo

This guide is for the template's own copy: choosing a profile, shaping a copy of Prometeo to it,
and checking the result. The short version, from installing the tools to the running project, is
the quick start ([quick-start.md](../quick-start.md); en español:
[quick-start.es.md](../quick-start.es.md)). `pnpm prometeo init` deletes this folder, `docs/template/`, with
everything else only the template uses ([monorepo.md](../monorepo.md#the-pnpm-prometeo-cli)). What
comes after, in a shaped project, is in the README's
[Start a new project](../../README.md#start-a-new-project) and the step-by-step guide
([step-by-step.md](../step-by-step.md); en español: [step-by-step.es.md](../step-by-step.es.md)).

- [1. Choose what the project keeps](#1-choose-what-the-project-keeps)
- [2. Make your copy](#2-make-your-copy)
- [3. Preview](#3-preview)
- [4. Shape it](#4-shape-it)
- [5. Check it](#5-check-it)
- [6. Commit, then set it up](#6-commit-then-set-it-up)
- [Later: drop another target](#later-drop-another-target)

## 1. Choose what the project keeps

`pnpm prometeo init` asks it in a menu: select what the project will have, and each choice brings
what it needs.

| Choice       | Keeps                                                                             |
| ------------ | --------------------------------------------------------------------------------- |
| Mobile app   | the Expo app (Android, iOS), the API, and the public pages the stores require     |
| Web app      | the React app at `/app/` and the API; without the landing page, `/` opens the app |
| Landing page | the public site that presents the product, in English and Spanish                 |
| Audit Hub    | its own API and admin panel, with the connectors for the product's apps           |
| Portfolio    | a static portfolio site for a person or a studio: usually a project of its own    |

The usual sets, and the profile each is recorded as (`pnpm prometeo profiles` prints them all):

| You want                             | Choose                            | Profile            |
| ------------------------------------ | --------------------------------- | ------------------ |
| A mobile app                         | Mobile app                        | `app`              |
| A web app                            | Web app                           | `web`              |
| A public site alone                  | Landing page                      | `landing`          |
| A web app and a mobile app           | Mobile app, Web app               | `platform`         |
| A mobile app with its public site    | Mobile app, Landing page          | `app-landing`      |
| A web app with its public site       | Web app, Landing page             | `web-landing`      |
| Both apps with their public site     | Mobile app, Web app, Landing page | `platform-landing` |
| Any of those, with its own Audit Hub | the same, and Audit Hub           | `<profile>-audit`  |
| An Audit Hub instance                | Audit Hub                         | `audit`            |
| A portfolio                          | Portfolio                         | `site`             |

`full` keeps every target: it is the template itself, not a project.

Questions that decide it:

- **Who uses the product, and where?** In a browser: Web app. Only on phones, from the stores:
  Mobile app. Both, with one account system: both. The mobile app always keeps the landing's pages
  the stores require (a public privacy policy, a page to request account deletion, the files that
  open its links in the app), without the presentation unless you choose the landing page too.
- **Do you need a public site that presents the product?** Add the landing page. Alone, it is a
  public site with no app behind it: its main action is the project's contact address.
- **Do you need an audit trail of security events and access, kept apart from the product?** Add
  Audit Hub when the product should report to a Hub of its own; choose Audit Hub alone when the
  Hub serves several applications, or applications that are not Prometeo projects.
- **Unsure between a client or both?** Take both: dropping a target later is one command
  ([below](#later-drop-another-target)), adding one back is not possible.

Without the menu, `--profile <name>` takes a profile, and `--targets` any set of targets: each
brings the ones it needs (`--targets mobile` keeps `api`, `mobile` and `landing`), and a set that
matches no profile is recorded as `custom`.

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
pnpm prometeo init --profile app --dry-run   # what it would delete, strip and rename
pnpm prometeo check --profile app            # what a copy shaped to app would still refer to
```

`check --profile` shapes a throwaway copy and lists every finding there; `check --all` does it for
every set the requirements allow. On a released template they list none; a finding is a bug of the
template: report it.

## 4. Shape it

```sh
pnpm prometeo init
```

The menu: move with the arrow keys, select with the space bar (or a choice's number), confirm with
Enter, leave with Esc. The line under the choices shows what the selection keeps. Then it asks the
project's name (the root package's: `my-product`; Enter keeps `prometeo`), prints what it will
delete with the same command without the menu (`pnpm prometeo init --profile app --name
my-product`), and asks before applying it. Then, in order, it:

1. deletes the dropped targets' apps and every path the registry gives them;
2. strips their marked blocks, and the `template` ones, from every shared file;
3. removes the root scripts that run them, and their entries of the JSON files that list apps;
4. deletes what only the template uses: this guide, the workflow that checks every profile
   (`profiles.yml`) and its script (`pnpm profiles:check`);
5. records the profile and the targets in `prometeo.json`, and renames the root package;
6. runs `pnpm install`, which updates the lockfile, and `pnpm contract`;
7. formats the files it changed with Prettier, then runs `pnpm prometeo check`.

It ends with "The project is consistent" or with the list of findings, one per file and line.

## 5. Check it

```sh
pnpm prometeo status     # the profile, the targets kept and dropped, consistent
pnpm verify              # format, lint, types, tests with coverage, build, budgets, security
pnpm docs:check          # every link of the docs reaches a file and a heading that exist
```

With Docker running, the rest of what CI runs: `pnpm services:up`, then `pnpm test:integration`;
`pnpm test:e2e`, which builds the apps its suites serve ([testing.md](../testing.md)).

## 6. Commit, then set it up

```sh
git add -A
git commit -m "chore: shape the project to the app profile"
```

Then make it yours: the placeholders marked **REQUIERE CONFIGURACIÓN** (`git grep -n "REQUIERE
CONFIGURACIÓN"` lists them), the accounts, the servers, in the order of the step-by-step guide.

## Later: drop another target

A shaped project can drop more targets, never add one back:

```sh
pnpm prometeo remove marketing --dry-run
pnpm prometeo remove marketing
```

`remove` takes away with a target the ones that need it, and its plan says so: removing `landing`
drops `marketing` and `mobile` too (the mobile app needs the landing's pages), and removing the
last client drops `api`. To get a dropped target back, start again from the template, or bring its
folders over by hand.
