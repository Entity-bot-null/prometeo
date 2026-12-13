# Commit conventions

[Conventional Commits](https://www.conventionalcommits.org/), checked by commitlint
(`commitlint.config.mjs`): on every commit by the `commit-msg` hook, and on every pull request title
by the **Conventions** check (`conventions.yml`, again whenever the title is edited), since the
squash merge turns the title into the commit on `main`.

```
<type>(<optional scope>): <summary>

<optional body: what and why, wrapped at 100 columns>

<optional footers>
```

- **type:** `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `style`,
  `revert`.
- **scope:** the area: an app (`api`, `web`, `mobile`, `landing`, `audit-api`, `audit-panel`), a
  part of one (`auth`, `db`), or the repository's (`deps`, `deploy`, `e2e`, `prometeo`).
- **summary:** imperative, lowercase start, no final period; the header stays within 100
  characters.
- **Breaking change:** `!` after the type or scope and a `BREAKING CHANGE:` footer explaining the
  migration path.
  <!-- prometeo:begin api,audit -->
- **An API change** that would break clients already deployed or installed is not shipped as a
  breaking change: it is split into additive steps ([api-conventions.md](api-conventions.md)).
  <!-- prometeo:end api,audit -->
- **References:** a tracker key or an issue in a footer: `Refs: ABC-123`, `Closes #42`.
- **The release version:** `Release-As: <version>` in a footer chooses the next version instead of
  the one the types imply.

The titles on `main` are the release notes: `feat` and `fix` (and `perf`, `revert`) appear in
`CHANGELOG.md` and decide the repository's next version (`fix` and `perf` patch, `feat` minor, `!`
major; minor while the version is 0.x), so write them for the people reading the release.

```
feat(api): export a user's invoices as CSV
fix(auth): keep the session when two requests get a 401 at once
perf(web): load the administration pages on demand
chore(deps): bump vite in the catalog
feat(api)!: require a currency on every invoice

BREAKING CHANGE: invoices without a currency are rejected.
```

## Habits

- Small commits that each build and pass tests; one logical change per commit. Commits on a branch
  can be informal: the squash merge keeps the title only.
- Code, commit messages and documentation in English (the products' texts in their languages; the
  manual and the step-by-step guide also in Spanish).
- No generated noise mixed with logic: the output of `pnpm contract` may share the commit of the
  change that caused it; formatting-only changes go in their own commit.
- Never commit secrets, `.env` files, keystores, certificates or personal data (the hooks and CI
  scan for them; if one slips through, rotate it first).
