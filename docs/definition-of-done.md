# Definition of Done

A change is done when every item that applies is true. "Not applicable" is a valid answer; "not
checked" is not. The pull request template repeats the essentials as a checklist.

## Functionality

- [ ] The acceptance criteria of the issue are met, and the product owner (or the issue's author)
      has seen it working.
- [ ] Every screen touched handles its loading, empty, error and offline states, and recovers
      (retry) without a reload or a restart.
- [ ] Interrupted flows behave: a lost connection, a session that expires while the screen is open,
      a double click or tap on submit.

## Quality

- [ ] `pnpm verify` passes: format, lint, types, tests with coverage, build, budgets and security.
- [ ] Tests cover the change: unit tests for logic, component tests for new interface, and an
      end-to-end test for a new or changed critical journey ([docs/testing.md](testing.md)).
      <!-- prometeo:begin api,audit -->
- [ ] In an API: `pnpm test:integration` passes; unit tests for services and guards and an
      integration test (HTTP → PostgreSQL) for every route, with the authorization matrix of each
      owned record ([docs/authorization.md](authorization.md#tests)).
      <!-- prometeo:end api,audit -->
- [ ] A bug fix comes with the test that failed before the fix.
- [ ] No new `eslint-disable`, `nosemgrep`, `@ts-expect-error` or type assertion without its reason.
- [ ] Content that applies to some targets only carries their markers, and `pnpm prometeo check`
      passes ([docs/monorepo.md](monorepo.md#target-markers)).
- [ ] CI is green, the end-to-end suites included when the change touches a critical journey.

## Devices and platforms

The places the change runs, each tried where it applies.
<!-- prometeo:begin web,audit,landing -->

- [ ] In the browsers the product supports, at a narrow and a wide width, with the keyboard alone
      and with the text zoomed to 200 %.

<!-- prometeo:end web,audit,landing -->
<!-- prometeo:begin mobile -->

- [ ] The mobile app tried on Android and on iOS (device, emulator or simulator), in a release-like
      build for performance-sensitive changes.
- [ ] Works on a small phone and with the largest system font size; nothing clipped or overlapping.
- [ ] Light and dark mode.
- [ ] Safe areas respected (notches, home indicator, Android navigation bar); the keyboard never
      hides the focused field.
- [ ] Android back button and iOS swipe-back go where the user expects.

<!-- prometeo:end mobile -->

## Accessibility

- [ ] Every interactive element has a role and an accessible name; images are labeled or
      decorative; errors and status changes are announced.
- [ ] Contrast from the theme (no new color literals).
      <!-- prometeo:begin web,audit,landing -->
- [ ] Every field has a label, focus is visible and moves where the user expects, and the page
      makes sense with a screen reader.
      <!-- prometeo:end web,audit,landing -->
      <!-- prometeo:begin mobile -->
- [ ] In the mobile app: new screens in `apps/mobile/src/a11y.spec.tsx`; messages that appear
      without navigation use `AlertText`; touch targets of at least 48 dp; usable with TalkBack and
      VoiceOver ([docs/accessibility.md](accessibility.md#checklist-for-every-feature)).
      <!-- prometeo:end mobile -->

## Security and privacy

- [ ] No secret in the code, a client's bundle or git.
- [ ] No tokens, passwords or personal data in logs, breadcrumbs, error reports or analytics.
- [ ] External input validated: every body, query and parameter by its schema in an API; API
      responses, links and route parameters in the clients.
      <!-- prometeo:begin api,audit -->
- [ ] API routes: `@Auth(...)` unless deliberately public, ownership in the query (another user's
      record answers 404), rate limits counted per person or account, not per address alone
      ([docs/security.md](security.md)).
      <!-- prometeo:end api,audit -->
- [ ] New data an app keeps or sends has its row in the data inventory
      ([SECURITY.md](../SECURITY.md#data-inventory)), and what belongs to a user is cleared at
      sign-out.
- [ ] New dependencies justified, added to the package that uses them (the catalog when shared),
      license and source policy passing.
      <!-- prometeo:begin mobile -->
- [ ] In the mobile app: sensitive data only in secure storage; new permissions asked in context,
      declared in `apps/mobile/app.config.ts` with their usage text, and reflected in the store
      privacy declarations ([docs/store-compliance.md](store-compliance.md)); dependencies added
      with `expo install`.
      <!-- prometeo:end mobile -->

## Contract, configuration and release

      <!-- prometeo:begin api,audit -->

- [ ] API changes: the contract regenerated (`pnpm contract`, the contract and the clients' types
      committed), and backwards compatible with the clients already deployed or installed.
- [ ] Database changes: a committed migration, safe while the previous version still runs
      ([docs/database.md](database.md#expand-and-contract)).
- [ ] New variables in the app's env schema, its `.env.example` and the doc that lists them
      ([docs/environment.md](environment.md)).
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin site -->
- [ ] The portfolio site: every text and every published project in both languages, nothing the
      Content-Security-Policy refuses, within its budgets ([docs/site.md](site.md)).
      <!-- prometeo:end site -->
- [ ] Release impact identified: what each app needs to ship it (a deployment, a migration, a
      variable on the server, a feature flag).
      <!-- prometeo:begin api,audit -->
- [ ] Logs, metrics and error reports make the new flow's failures visible; a new alert has its
      runbook.
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin mobile -->
- [ ] The mobile app: the API change works with the app versions still installed, or ships with a
      raised minimum version ([docs/releases.md](releases.md#minimum-supported-version)); new
      variables also in `apps/mobile/src/config/env.schema.ts`, `env.ts`, `.env.example`,
      [docs/releases.md](releases.md#environment-variables) and each EAS environment; OTA-compatible
      (JavaScript only) or a store build (native change); stored data from the previous version
      still loads, or is migrated.
      <!-- prometeo:end mobile -->

## Documentation and delivery

- [ ] Docs updated where behavior, setup or commands changed (README, docs/, an ADR for a
      significant decision; the manual and the step-by-step guide in both languages).
- [ ] Breaking changes marked in the pull request title (`!`) and explained in a `BREAKING CHANGE:`
      footer.
- [ ] Reviewed and approved (code owners for their paths); squash-merged with a Conventional Commit
      title.
