<!--
Title: Conventional Commits, it becomes the commit on main (squash merge).
  feat(api): add user invitations
  fix(web): keep the session after a refresh race
See CONTRIBUTING.md#commits.
-->

## What and why

<!-- What changes and why. Link the issue: "Closes #123" or the tracker key. -->

## How it was tested

<!-- Tests added or changed; manual checks (browsers, devices and OS versions
     it was tried on), with steps a reviewer can repeat. -->

## Screenshots or recording

<!-- UI changes: light and dark mode, each platform when they differ. Delete otherwise. -->

## Risk and rollout

<!-- Which apps it touches; migrations, new environment variables, API changes
     the clients depend on, feature flags, anything a deployment must do.
     "None" is a valid answer. -->

<!-- prometeo:begin mobile -->

- [ ] Mobile app, JavaScript only: can ship as an OTA update.
- [ ] Mobile app, native code or native configuration (a new or upgraded native module, a config
      plugin, permissions, apps/mobile/app.config.ts native fields, the Expo SDK): needs a new store
      build; the runtime version changes.

<!-- prometeo:end mobile -->

## Definition of Done (docs/definition-of-done.md)

- [ ] Acceptance criteria of the issue are met.
- [ ] Tests cover the change: unit and component tests; integration for API behavior; end-to-end for
      critical journeys.
- [ ] `pnpm verify` passes locally; CI is green.
      <!-- prometeo:begin api,audit -->
- [ ] An API's contract regenerated and committed (`pnpm contract`) if a controller or DTO changed,
      and the diff of `openapi/` reviewed.
- [ ] Database changes ship as a committed migration; destructive changes follow the
      expand/contract steps in docs/database.md.
- [ ] New environment variables are in the env schema, the `.env.example` and docs/environment.md.
- [ ] Security reviewed: authorization on every new route (role and ownership), validated input, no
      tokens, passwords, secrets or personal data in logs, analytics, error reports or responses.
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin site -->
- [ ] No tokens, passwords, secrets or personal data beyond what the site publishes on purpose.
      <!-- prometeo:end site -->
- [ ] New dependencies justified (maintained, allowed license, no unreviewed install script); no
      new `nosemgrep`/`eslint-disable` without its reason.
      <!-- prometeo:begin api,audit -->
- [ ] Operations: new hard dependencies in the readiness probe, optional ones degrade; logs, metrics
      and alerts can tell when it fails; runbooks updated (docs/incident-response.md).
      <!-- prometeo:end api,audit -->

<!-- prometeo:begin web,landing -->

- [ ] Web (the web app, the landing): accessible (keyboard, labels, contrast), both languages of
      the landing, the security headers and CSP of deploy/web-image/nginx unchanged or reviewed.

<!-- prometeo:end web,landing -->
<!-- prometeo:begin mobile -->

- [ ] Mobile app: tried on Android and iOS (device or emulator/simulator), small screen included,
      light and dark mode; loading, empty, error and offline states handled; accessible
      (docs/accessibility.md: labels and roles, 48 dp touch targets, the largest font size,
      TalkBack/VoiceOver), new screens added to `apps/mobile/src/a11y.spec.tsx`; new variables in
      `apps/mobile/src/config/env.schema.ts`, `env.ts`, `.env.example` and
      docs/releases.md#environment-variables, no secret in an `EXPO_PUBLIC_*` variable; sensitive
      data only in secure storage; links validated (apps/mobile/src/lib/links.ts); `expo install`
      for SDK packages.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

- [ ] Audit Hub: the event contract (packages/audit-contract) stays compatible with the
      connectors already installed, or the change is versioned; the audit log stays append-only and
      sealed (docs/audit/).

<!-- prometeo:end audit -->

- [ ] Breaking changes marked in the title (`!`) and explained in a `BREAKING CHANGE:` footer (they
      drive the next version).
- [ ] Documentation updated (README, docs/, an ADR for a significant decision).
