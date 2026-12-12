# Prometeo: the monorepo, its targets and profiles

Prometeo is one template for three kinds of project that used to be three templates
(project-template-web, project-template-app and project-template-audit). One repository keeps
them in step: a dependency update, a security setting, a CI gate or a fix to the shared API is made
once and reaches every kind of project. A project created from Prometeo keeps only what its profile
needs, and works exactly as if it had been made for that profile alone.

## Layout

```
apps/                 deployables (unscoped package names, `pnpm --filter <name>`)
  api/                api          NestJS API of the product: web and mobile clients, identity only
  web/                web          React SPA (Vite), served under /app/
  mobile/             mobile       Expo app (Android and iOS)
  landing/            landing      Astro public site, English and Spanish
  audit-api/          audit-api    Audit Hub API: ingestion, integrity, rules, alerts
  audit-panel/        audit-panel  Audit Hub admin panel (React SPA)
packages/             libraries and shared configuration (scoped `@prometeo/*`)
  audit-contract/     the Audit Hub event contract
  audit-nestjs/       connector for a NestJS API
  audit-web/          connector for a browser SPA
  audit-expo/         connector for an Expo app
  eslint-config/      shared ESLint building blocks (each package composes its own config)
e2e/                  Playwright suites: landing/, web/, audit/ (+ support/)
openapi/              the contracts: api.json (apps/api), audit-api.json (apps/audit-api)
deploy/               server deployments (deploy/vps: the product; the audit hub its own)
infra/                Terraform (optional)
observability/        metric catalogs, dashboards, SLOs and alert rules as tested code
scripts/              repository tooling, hooks and CI checks (profile-aware)
tooling/prometeo/     the `pnpm prometeo` CLI: init, status, check
docs/                 standards and guides (docs/audit/: Audit Hub)
```

## Targets

A target is a unit a project can keep or drop. Each owns its folders outright and, in shared
files, the blocks marked for it.

| Target    | Owns                                                                                                          | Needs |
| --------- | ------------------------------------------------------------------------------------------------------------- | ----- |
| `api`     | `apps/api`, `openapi/api.json`, the product deployment (`deploy/vps`)                                         | —     |
| `web`     | `apps/web`, `e2e/web`                                                                                         | `api` |
| `mobile`  | `apps/mobile`, the EAS and Android E2E workflows                                                              | `api` |
| `landing` | `apps/landing`, `e2e/landing`                                                                                 | —     |
| `audit`   | `apps/audit-api`, `apps/audit-panel`, `packages/audit-*`, `openapi/audit-api.json`, `e2e/audit`, `docs/audit` | —     |
| `site`    | the portfolio site, its browser suite, its guide and its GitHub Pages workflow                                | —     |

## Profiles

| Profile          | Targets                          | For                                         |
| ---------------- | -------------------------------- | ------------------------------------------- |
| `web`            | api, web, landing                | a web product                               |
| `app`            | api, mobile, landing             | a mobile product (Android and iOS)          |
| `platform`       | api, web, mobile, landing        | a multiplatform product: one API, both apps |
| `web-audit`      | api, web, landing, audit         | a web product with its own Audit Hub        |
| `app-audit`      | api, mobile, landing, audit      | a mobile product with its own Audit Hub     |
| `platform-audit` | api, web, mobile, landing, audit | a multiplatform product with its Audit Hub  |
| `audit`          | audit                            | an Audit Hub instance                       |
| `site`           | site                             | a static portfolio site, on its own         |
| `full`           | every target                     | the template itself                         |

Only the product's clients combine: the web app, the mobile app or both, always with the product API
and the public site. Audit Hub runs alone or embedded in a product, where its connectors can audit
the product's apps (`pnpm connector add`, docs/audit/).

The portfolio site (`site`) is a project of its own: a person's or a studio's portfolio, unrelated
to the product and to Audit Hub. It is kept alone (`--profile site`), and only the template itself
holds it next to the others ([site.md](site.md)).

`pnpm prometeo init --profile <profile>` deletes every folder and marked block of the targets the
profile leaves out, then checks that nothing refers to them (`pnpm prometeo check`).

## Rules every change follows

- **Deployables and libraries.** Apps are unscoped and never imported by another package; shared
  code lives in `packages/` under `@prometeo/*` and is declared as `workspace:*`.
- **One task contract.** Every package exposes whichever of `generate`, `build`, `typecheck`,
  `lint`, `test`, `test:coverage`, `test:integration`, `perf:check` apply; Turborepo runs them in
  dependency order (`turbo.json`), and the root scripts call `turbo run <task>`. A package never
  relies on another one's script having run except through `dependsOn`.
- **Profile-aware tooling.** A script or workflow never assumes an app exists: it asks
  `scripts/lib/workspace.mjs` (`hasApp('mobile')`, `apps()`), so it keeps working after a target is
  dropped.
- **Target markers.** Content of a shared text file that applies to some targets only is wrapped in
  markers, in the file's own comment syntax, and is kept when at least one of the listed targets
  is:

  ```yaml
  # prometeo:begin mobile
  # prometeo:end mobile
  ...
  ```

  `<!-- prometeo:begin web,mobile -->` in Markdown, `// prometeo:begin audit` in TypeScript and
  JavaScript. Markers do not nest. JSON cannot hold comments: the CLI edits the JSON files it knows
  (`package.json` scripts, `turbo.json`) from its registry, `tooling/prometeo/targets.mjs`.

- **Nothing ready-made in the database.** The product API ships identity only (sign-in and what
  supports it); there is no example business feature, table or seed beyond the development
  accounts. Audit Hub's tables are its product, not an example.
- **Local ports** (each overridable from the root `.env`): PostgreSQL 5470, Redis 6470, Mailpit SMTP
  1070 and UI 8070, API 3070, Audit Hub API 3071, Grafana 3072, web (Vite) 5170, audit panel (Vite)
  5171, landing (Astro) 4370, the production-like web image 8090, the audit panel image 8091, OTLP
  4378, Prometheus 9170. They differ from the three original templates, so all can run side by
  side.
