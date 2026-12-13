# Code review

Every change reaches `main` through a pull request with the green required checks (**CI passed**
and **Conventions**) and the approvals the ruleset asks for (`.github/rulesets/main.json`). Review
is for correctness, security, the release impact and maintainability; formatting and style are
already enforced by the tools, so reviewers do not discuss them.

## Author

- Small pull requests (aim for under 400 changed lines, generated files aside); split otherwise.
- Fill in the template (`.github/pull_request_template.md`): what and why, how it was tested,
  screenshots of interface changes, the risk and rollout, the Definition of Done checklist.
  Self-review the diff first.
- `pnpm verify` passes; `pnpm test:integration` when an API changed; the end-to-end suite of a
  critical journey that changed ([testing.md](testing.md)).
- Point reviewers at the contract diff, the migrations and the configuration changes when there
  are any.
- Answer every comment (a change or a reason); resolve threads only when the reviewer agrees.

## Reviewer checklist

**Behavior**

- [ ] Does it do what the issue asks, including edge cases (empty, max, concurrent, failure)?
- [ ] Loading, empty, error and offline states; a request interrupted by a lost connection or the
      session ending.
- [ ] Are the tests meaningful: would they fail if the code were wrong?

**Security**

      <!-- prometeo:begin api,audit -->

- [ ] Every new route: `@Auth(...)` with the right roles, or deliberately public with a reason.
- [ ] Object-level access: can a user read or change someone else's record by changing an id? The
      owner filter is in every query and scoped write, and each route on one record has an
      access-matrix test ([authorization.md](authorization.md)).
- [ ] Input validated with a schema; sizes bounded; output built from an explicit select.
      <!-- prometeo:end api,audit -->
- [ ] No secrets, tokens or personal data in code, logs, errors or responses.
- [ ] New dependency: needed, maintained, license acceptable, audit clean, install scripts
      justified, in the catalog when another package uses it.

<!-- prometeo:begin api,audit -->

**API and data**

- [ ] Contract change reviewed: names, status codes, pagination, and compatibility with every
      client already deployed or installed (additive only, [api-conventions.md](api-conventions.md)).
- [ ] Migration safe to run while the previous version is live (expand and contract), indexes for
      new queries, no unbounded queries.

<!-- prometeo:end api,audit -->

**The monorepo**

- [ ] Content that applies to some targets only carries their markers; a new file of one target is
      in the registry's `OWNERSHIP`; `pnpm prometeo check` is clean
      ([monorepo.md](monorepo.md#target-markers)).
- [ ] Scripts and workflows ask which apps exist instead of assuming them.

Then, for each app the change touches:
<!-- prometeo:begin web,audit -->

**The browser apps**

- [ ] The API only through the client and `call()`; failures shown with `describeFailure()`; the
      access token never leaves the session module's memory.
- [ ] Accessible: keyboard, labels, focus, contrast; within the bundle budget.

<!-- prometeo:end web,audit -->
<!-- prometeo:begin mobile -->

**The mobile app**

- [ ] The layer rules ([mobile-architecture.md](mobile-architecture.md)): routes stay thin, server
      data only through the TanStack Query hooks, interface only from `apps/mobile/src/ui`.
- [ ] Accessibility: roles and labels on every control, 48 dp targets, the largest font size,
      TalkBack and VoiceOver ([accessibility.md](accessibility.md)).
- [ ] The release impact is right: a native change (a module, a permission, a config plugin,
      `app.config.ts` native fields) is marked as needing a store build.
- [ ] Links and notifications are validated (`apps/mobile/src/lib/links.ts`); nothing sensitive in
      plain storage, logs or analytics; a new dependency supports the New Architecture.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub**

- [ ] The audit log stays append-only and sealed: no code that updates or deletes its records, no
      wider grants ([docs/audit/security.md](audit/security.md)).
- [ ] The event contract and the connectors stay compatible with the versions already installed;
      `pnpm connector:check` passes.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

**The portfolio site**

- [ ] Every text in both dictionaries, every published project in both languages with the same
      file name ([site.md](site.md)).
- [ ] No script, no inline style, nothing from another origin; motion in CSS only, and still under
      `prefers-reduced-motion`.
- [ ] Tailwind classes from `apps/site/src/styles/global.css` only; covers committed compressed.
- [ ] `SAMPLE` stays `true` until the sample person and projects are gone.

<!-- prometeo:end site -->

**Maintainability**

- [ ] Follows the conventions of the area and reads like the code around it; no duplication of an
      existing helper.
      <!-- prometeo:begin api,audit -->
- [ ] Errors handled through the standard paths ([error-handling.md](error-handling.md)).
      <!-- prometeo:end api,audit -->
- [ ] Names and comments explain why, not what.
- [ ] Docs, `.env.example` files and ADRs updated when behavior or decisions changed; the manual
      and the step-by-step guide in both languages.

## Etiquette

- Review within one working day; small pull requests first.
- Label comments: **blocking**, **suggestion**, **question**, **nit** (nits never block).
- Comment on the code, not the person; propose an alternative when rejecting one.
- Approve when it is good enough to merge and improve later, not when it is perfect.

## Merging

The author merges (squash) once approved and green; the title must be a Conventional Commit
([commits.md](commits.md)). Code owners (`.github/CODEOWNERS`, once its placeholders are replaced)
are requested automatically for the paths they own, and the ruleset requires their approval:
authentication and sessions, what the clients store, observability, configuration, the schema and
the contracts, the deployments, release and CI files.
