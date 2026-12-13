# Git hooks

Installed by `pnpm install` (the root `prepare` script runs Husky, which sets `core.hooksPath` to
`.husky/_`). They work on Windows (Git Bash), macOS and Linux with nothing else to install.

| Hook         | Runs                                                                                                     | Blocks when                                        |
| ------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `pre-commit` | `lint-staged --relative` on the **staged files only** (`lint-staged.config.mjs`):                        |                                                    |
|              | `.env*`, `*.env` and `.envrc` files other than `.env.example`: refused                                   | a real environment file is staged                  |
|              | every file: secretlint, also on files forced past `.gitignore`                                           | a secret is found                                  |
|              | `*.ts, *.tsx, *.js, *.mjs, *.cjs, *.astro`: each file's own package's ESLint with `--fix`, then Prettier | a lint error cannot be fixed automatically         |
|              | `*.json, *.md, *.yml, *.yaml, *.css, *.html`: Prettier                                                   |                                                    |
| `commit-msg` | `commitlint` ([commits.md](commits.md))                                                                  | the message is not a Conventional Commit           |
| `pre-push`   | `scripts/git/pre-push.mjs`: refuses pushes to `main`/`master` and badly named branches                   | pushing to a protected branch, branch name invalid |
|              | `pnpm typecheck`: every package (each client's contract types included), then the tooling scripts        | type errors, a stale `schema.d.ts`                 |
|              | `pnpm test`: every package's unit and component tests                                                    | a failing test, a stale contract                   |

<!-- prometeo:begin api,audit -->

With an API, `pre-commit` also runs `scripts/check-migrations.mjs` on its staged migrations, and
blocks a contract step without its `-- contract:` reason
([database.md](database.md#expand-and-contract)).

<!-- prometeo:end api,audit -->

ESLint runs per package: a staged file is linted by the configuration and the ESLint version of the
package it belongs to (`pnpm --dir <package> exec eslint`), and the repository's own files
(`scripts/`, `tooling/`, `e2e/`, the root configuration) by the root's.

The pre-commit takes seconds for a typical commit (every staged file is linted with type
information); the pre-push takes longer as the test suites grow. Keep the hooks to these fast
checks.

Not in hooks, on purpose (too slow, or they need services): the integration and end-to-end suites,
coverage, the dependency audit, the scan of every file (`pnpm secrets:scan`), the builds and their
budgets, the images, the infrastructure and observability checks, the docs' links. CI runs all of
them on every pull request; run `pnpm verify` locally before asking for review.

## Bypassing

`git commit --no-verify` and `git push --no-verify` skip the hooks. Use them only for the very first
push of a new repository (`git push --no-verify -u origin main`, when `main` must be created) or a
real emergency, and say so in the pull request. CI runs the same checks and more, so a bypass never
skips a gate: it only delays the feedback.

## Troubleshooting

- Hooks do not run: `pnpm install` again (it sets `core.hooksPath`), or check
  `git config core.hooksPath`.
- `HUSKY=0` disables them (CI and the Docker builds set it).
- A hook needs the dependencies installed and Node.js on `PATH` (the version in `.nvmrc`).
- Many staged files on Windows: the hook splits the file list under the command-line limit
  (`--max-arg-length 6000`, `.husky/pre-commit`).
