# Production readiness

The checklist before a platform's first production deployment, and again before a release that
changes data collection, permissions, the release process or the server's infrastructure. Copy it
into the release issue, keep the sections of what the release ships, and tick each line with a link
to its evidence: a CI run, a test, a setting, a drill record.

## Classification

Every capability of the repository, and every line below, is exactly one of:

| Class                      | Meaning                                                                                                          | Tick it when                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **CORE**                   | in the repository, on by default, checked by a command or a test                                                 | it still holds (CI green, the test exists)                                                |
| **OPTIONAL**               | in the repository or documented, off until a product needs it                                                    | the product decided: enabled and tested, or explicitly not needed                         |
| **REQUIRES CONFIGURATION** | the repository provides the mechanism and the steps; the project provides accounts, values, people or legal text | the project configured it on its accounts. Never tick it because a doc describes the step |
| **PROJECT-SPECIFIC**       | depends on the product's requirements; not built in                                                              | the product decided, and implemented it if needed                                         |

The places the code and the docs leave to the project say `REQUIERE CONFIGURACIÓN`. List the ones
still open:

```sh
git grep -n 'REQUIERE CONFIGURACIÓN'
```

## The repository

Before the first deployment of any platform:

| Done | Item                  | Class                  | Verified by                                                                                                                                              |
| ---- | --------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Gates                 | CORE                   | `pnpm verify` green on the release commit; the quality gates of its pull request green (`CI passed`, [ci-cd.md](ci-cd.md#quality-gates))                 |
| [ ]  | Branch protection     | REQUIRES CONFIGURATION | `.github/rulesets/main.json` and `tags.json` imported; `CI passed` and `Conventions` required on `main` ([ci-cd.md](ci-cd.md#setting-up-the-repository)) |
| [ ]  | Code owners           | REQUIRES CONFIGURATION | the placeholders of `.github/CODEOWNERS` replaced by real users or teams with write access, and their lines uncommented                                  |
| [ ]  | Secrets               | CORE                   | `pnpm security` (secret scan of the tree), gitleaks over the history (CI); no secret in a value compiled into a client                                   |
| [ ]  | Dependencies          | CORE                   | `pnpm security` (`pnpm audit`, the license and source policy); each exception of [SECURITY.md](../SECURITY.md#known-advisories) still justified          |
| [ ]  | Static analysis       | CORE                   | Semgrep (`pnpm sast`), the workflow audit (`pnpm lint:workflows`), CodeQL (`codeql.yml`)                                                                 |
| [ ]  | Vulnerability reports | REQUIRES CONFIGURATION | the reporting address of [SECURITY.md](../SECURITY.md#reporting-a-vulnerability) read by someone, its response times set                                 |
| [ ]  | Profile               | CORE                   | `pnpm prometeo status` names the project's profile; `pnpm prometeo check` finds nothing left of a dropped target                                         |

Then the sections of each part the release ships, and of its server.
<!-- prometeo:begin api -->

## The product API

| Done | Item                | Class                                  | Verified by                                                                                                                                                                                      |
| ---- | ------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [ ]  | Contract            | CORE                                   | `openapi/api.json` regenerated by `pnpm contract` and committed; its drift spec (`apps/api/src/openapi/openapi.spec.ts`) green; every change additive ([api-conventions.md](api-conventions.md)) |
| [ ]  | Authorization       | CORE                                   | `@Auth(...)` on every non-public route, ownership in the service's query; each owned record's authorization matrix in its `*.int.spec.ts` ([authorization.md](authorization.md))                 |
| [ ]  | Sessions            | CORE                                   | rotation, reuse detection and the 30-second retry window (`apps/api/src/auth/sessions.service.spec.ts`)                                                                                          |
| [ ]  | CSRF                | CORE                                   | the Fetch Metadata guard on every route (`fetch-metadata.int.spec.ts`, [security.md](security.md#csrf-cors-xss))                                                                                 |
| [ ]  | Rate limits         | CORE / REQUIRES CONFIGURATION (sizing) | `auth-rate-limits.int.spec.ts`; `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_SEC` set for the expected traffic ([security.md](security.md#rate-limiting))                                             |
| [ ]  | Configuration       | CORE                                   | `apps/api/src/env/env.schema.ts` stops the boot on a bad value; `TRUST_PROXY` matches the proxies in front ([environment.md](environment.md))                                                    |
| [ ]  | Tests               | CORE                                   | `pnpm test:coverage` (the thresholds of `apps/api/vitest.config.ts`), `pnpm test:integration` (CI: the API's integration tests)                                                                  |
| [ ]  | Migrations          | CORE                                   | expand and contract, a contract step with its `-- contract:` reason ([database.md](database.md#expand-and-contract))                                                                             |
| [ ]  | Data inventory      | CORE                                   | [SECURITY.md](../SECURITY.md#data-the-api-keeps) lists every table and column the release adds                                                                                                   |
| [ ]  | Account deletion    | CORE                                   | `apps/api/src/account/account.int.spec.ts`; what deletion removes and what it keeps matches the data inventory                                                                                   |
| [ ]  | Sign-up             | PROJECT-SPECIFIC                       | `SIGN_UP_ENABLED` decided (off by default)                                                                                                                                                       |
| [ ]  | Email               | REQUIRES CONFIGURATION                 | `MAIL_SMTP_URL` and `MAIL_FROM` on a provider with SPF, DKIM and DMARC for the sending domain ([security.md](security.md#email))                                                                 |
| [ ]  | First administrator | REQUIRES CONFIGURATION                 | created with the API image in each environment ([deploy-vps.md](deploy-vps.md#9-create-the-first-administrator)); the seed refuses production                                                    |

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

## The web app

| Done | Item                    | Class                             | Verified by                                                                                                                                                                                                                             |
| ---- | ----------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Session                 | CORE                              | the refresh token only in an httpOnly cookie (`__Host-refresh_token` in production), never in browser storage: `browser-sessions.int.spec.ts`, `apps/web/src/auth/session.spec.ts` ([web-architecture.md](web-architecture.md#session)) |
| [ ]  | Content Security Policy | CORE                              | `deploy/web-image/nginx/spa-security-headers.conf`: scripts from the site only, `connect-src` the site and the error tracking origin; `pnpm smoke` checks the web app's headers                                                         |
| [ ]  | Runtime settings        | CORE / REQUIRES CONFIGURATION     | `web.env` (`APP_ENVIRONMENT`, `WEB_SENTRY_DSN`, `WEB_SENTRY_SAMPLE_RATE`, `WEB_VITALS_SAMPLE_RATE`) checked by `18-validate-runtime-config.sh` at start; `/app/app-config.json` serves the release                                      |
| [ ]  | Tests                   | CORE                              | `pnpm test:coverage` (the thresholds of `apps/web/vite.config.ts`); `E2E_SUITES=web pnpm test:e2e` (CI: the web app's end-to-end tests)                                                                                                 |
| [ ]  | Accessibility           | CORE                              | every page the release adds or changes used with the keyboard alone and with a screen reader ([web-architecture.md](web-architecture.md#forms-errors-and-accessibility))                                                                |
| [ ]  | Bundle budget           | CORE                              | `pnpm perf:check` against `apps/web/performance-budget.json` (CI)                                                                                                                                                                       |
| [ ]  | Error tracking          | OPTIONAL / REQUIRES CONFIGURATION | `WEB_SENTRY_DSN` of the web app's own Sentry project; an error raised in staging appears in it ([observability.md](observability.md#the-web-app))                                                                                       |
| [ ]  | Web Vitals              | CORE / REQUIRES CONFIGURATION     | `WEB_VITALS_SAMPLE_RATE`; the dashboards `web-vitals*.json` and the rules `web-vitals-alerts.yaml` loaded in the backend ([observability.md](observability.md#web-vitals))                                                              |
| [ ]  | Open pages              | CORE                              | pages loaded before the rollout keep working against the new API ([ci-cd.md](ci-cd.md#compatibility-between-versions))                                                                                                                  |

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

## The mobile app

Before the first store release, and again before a release that changes native code, permissions
or data collection.

### Architecture

| Done | Item                  | Class           | Verified by                                                                                                                                                     |
| ---- | --------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Dependency boundaries | CORE            | `pnpm lint` (the layer rules of `apps/mobile/eslint.config.mjs`)                                                                                                |
| [ ]  | API contract          | CORE            | `apps/mobile/src/api/schema.d.ts` generated from `openapi/api.json` by `pnpm contract`; `pnpm typecheck` refuses a drift                                        |
| [ ]  | Authentication        | CORE            | `session.spec.ts`, `http.spec.ts`; the API's mobile sessions (`apps/api/src/auth/mobile-sessions.int.spec.ts`)                                                  |
| [ ]  | State management      | CORE            | server state in TanStack Query, client state in Zustand ([mobile-architecture.md](mobile-architecture.md#state))                                                |
| [ ]  | Storage               | CORE            | [data inventory](../SECURITY.md#data-inventory) current; `storage.spec.ts`                                                                                      |
| [ ]  | Offline behavior      | CORE / OPTIONAL | the CORE offline behavior holds; any offline persistence or write queue meets the five requirements of [mobile-architecture.md](mobile-architecture.md#offline) |
| [ ]  | App lifecycle         | CORE            | every row of [mobile-architecture.md](mobile-architecture.md#app-lifecycle) holds, new features' rows included                                                  |

### Security

| Done | Item               | Class                         | Verified by                                                                                                                                                      |
| ---- | ------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Public values      | CORE                          | no secret in `EXPO_PUBLIC_*`: they are compiled into the app                                                                                                     |
| [ ]  | Secure storage     | CORE                          | the refresh token in SecureStore only (`storage.spec.ts`, `session.spec.ts`)                                                                                     |
| [ ]  | HTTPS              | CORE / REQUIRES CONFIGURATION | `apps/mobile/src/config/env.schema.ts` refuses plain HTTP outside local hosts and in production; the production `EXPO_PUBLIC_API_URL` is HTTPS (EAS environment) |
| [ ]  | Permissions        | CORE                          | only the permissions the app uses ([store-compliance.md](store-compliance.md#what-the-template-ships)); each new one asked in context with a usage text          |
| [ ]  | Deep links         | CORE                          | the allowlist (`links.spec.ts`, `routes.spec.tsx`)                                                                                                               |
| [ ]  | Notification links | CORE                          | `notifications.spec.ts`                                                                                                                                          |
| [ ]  | MASVS review       | CORE / PROJECT-SPECIFIC       | [SECURITY.md](../SECURITY.md#owasp-masvs) read against the product's additions; the [advanced device controls](../SECURITY.md#advanced-device-controls) decided  |

### Testing

| Done | Item                       | Class                  | Verified by                                                                                                               |
| ---- | -------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Unit                       | CORE                   | `pnpm test:coverage` (the thresholds of `apps/mobile/jest.config.js`)                                                     |
| [ ]  | Integration (screen → API) | CORE                   | the `*.int.spec.tsx` of the features the release changes                                                                  |
| [ ]  | Component                  | CORE                   | `apps/mobile/src/ui/components/components.spec.tsx`                                                                       |
| [ ]  | End-to-end                 | CORE                   | the E2E (Android) workflow green; the Maestro flows of `apps/mobile/.maestro/flows` cover the product's critical journeys |
| [ ]  | Device testing             | REQUIRES CONFIGURATION | a small Android phone and a recent iPhone, release builds ([testing.md](testing.md#manual-testing-on-devices))            |
| [ ]  | Accessibility              | CORE                   | `apps/mobile/src/a11y.spec.tsx`; the manual checklist of [accessibility.md](accessibility.md) with TalkBack and VoiceOver |
| [ ]  | Offline                    | CORE                   | airplane mode during a request, a cold start offline (manual)                                                             |
| [ ]  | Upgrade testing            | CORE                   | [releases.md](releases.md#upgrade-testing) done from the current store version                                            |

### Performance

| Done | Item             | Class                  | Verified by                                                                                                 |
| ---- | ---------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| [ ]  | Startup          | CORE                   | cold start under the target on a mid-range Android release build ([performance.md](performance.md#targets)) |
| [ ]  | Bundle size      | CORE                   | `pnpm perf:check` (CI)                                                                                      |
| [ ]  | Images           | CORE                   | `Image` from `apps/mobile/src/ui`; server-side sizes close to the displayed size                            |
| [ ]  | List performance | CORE                   | virtualized lists, no blank areas while scrolling on a low-end device                                       |
| [ ]  | Memory           | REQUIRES CONFIGURATION | no growth while navigating back and forth (Android Studio profiler, Xcode Instruments)                      |
| [ ]  | Network          | CORE                   | paginated, cached, debounced requests ([performance.md](performance.md#network-and-data))                   |

### Observability

| Done | Item                            | Class                         | Verified by                                                                                                                                                                    |
| ---- | ------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [ ]  | Sentry                          | REQUIRES CONFIGURATION        | `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` in the EAS environments; a test error from a preview build appears with readable stack traces |
| [ ]  | Analytics consent               | CORE / REQUIRES CONFIGURATION | nothing sent before consent (`analytics.spec.ts`); the provider, if any, configured                                                                                            |
| [ ]  | Redaction                       | CORE                          | `redact.spec.ts`, `sentry.spec.ts`                                                                                                                                             |
| [ ]  | Release and environment tagging | CORE                          | Sentry events carry the release, build, environment, update id and channel ([observability.md](observability.md#the-mobile-app))                                               |

### Store

| Done | Item                   | Class                         | Verified by                                                                                                                                  |
| ---- | ---------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Apple compliance       | REQUIRES CONFIGURATION        | [store-compliance.md](store-compliance.md#apple-app-store)                                                                                   |
| [ ]  | Google Play compliance | REQUIRES CONFIGURATION        | [store-compliance.md](store-compliance.md#google-play)                                                                                       |
| [ ]  | Privacy policy         | REQUIRES CONFIGURATION        | the public site's `/privacy/`, ticked in [The public site](#the-public-site)                                                                 |
| [ ]  | Account deletion page  | CORE / REQUIRES CONFIGURATION | the public site's `/delete-account/` in the Data safety form                                                                                 |
| [ ]  | Store links            | REQUIRES CONFIGURATION        | each listing's address in `STORES` (`apps/landing/src/lib/stores.ts`) and in `EXPO_PUBLIC_STORE_URL_IOS` and `EXPO_PUBLIC_STORE_URL_ANDROID` |
| [ ]  | Permissions            | CORE                          | the store declarations match the build                                                                                                       |
| [ ]  | Metadata               | REQUIRES CONFIGURATION        | names, descriptions, categories, support URL, review notes with a working account                                                            |
| [ ]  | Screenshots            | REQUIRES CONFIGURATION        | current version, required sizes                                                                                                              |

### Release

| Done | Item                      | Class                         | Verified by                                                                                                                                                                                                           |
| ---- | ------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Production build          | REQUIRES CONFIGURATION        | the EAS build workflow from a release tag ([releases.md](releases.md#builds))                                                                                                                                         |
| [ ]  | Signing                   | REQUIRES CONFIGURATION        | credentials on EAS; Play App Signing; nothing in the repository                                                                                                                                                       |
| [ ]  | Runtime version           | CORE                          | fingerprint policy; `eas fingerprint:compare` explains a change ([releases.md](releases.md#runtime-versions-and-compatibility))                                                                                       |
| [ ]  | OTA compatibility         | CORE                          | the release's change is in the right column of [what can ship as an OTA update](releases.md#what-can-ship-as-an-ota-update)                                                                                           |
| [ ]  | Rollout                   | REQUIRES CONFIGURATION        | the [rollout stages](releases.md#rollout-stages) followed; production channel protected (`eas channel:protect`) where the account has protected channels, its token a Release Manager's                               |
| [ ]  | Rollback                  | REQUIRES CONFIGURATION        | an OTA rollback rehearsed on preview (the EAS rollback workflow); the store halt steps known ([releases.md](releases.md#rollback))                                                                                    |
| [ ]  | Minimum supported version | CORE / REQUIRES CONFIGURATION | the API enforces it (`MOBILE_MIN_VERSION_IOS`, `MOBILE_MIN_VERSION_ANDROID`, `app-version.int.spec.ts`); the app sends its version and shows the update screen ([releases.md](releases.md#minimum-supported-version)) |
| [ ]  | Emergency release         | CORE / REQUIRES CONFIGURATION | JavaScript fix: an EAS update with a staged rollout; native fix: a build with expedited review (App Store) and a halted staged rollout (Play); a minimum supported version for vulnerabilities that cannot wait       |

### On the server

| Done | Item               | Class                             | Verified by                                                                                                                                                                                                                     |
| ---- | ------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | App links          | REQUIRES CONFIGURATION            | `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE` and `ANDROID_SHA256_CERT_FINGERPRINTS` in `web.env`; `pnpm smoke --url <public URL> --require-app-links`; an emailed link opens the app on both platforms                   |
| [ ]  | Push notifications | OPTIONAL / REQUIRES CONFIGURATION | `PUSH_ENABLED` with `EXPO_ACCESS_TOKEN` and enhanced push security; FCM and APNs credentials on EAS for each profile; a notification delivered to a real phone of each platform ([security.md](security.md#push-notifications)) |
| [ ]  | Who is alerted     | REQUIRES CONFIGURATION            | someone watches Sentry and the stores' vitals, and decides a rollback ([incident-response.md](incident-response.md#roles-and-contacts))                                                                                         |

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

## The public site

| Done | Item                 | Class                         | Verified by                                                                                                                                                                  |
| ---- | -------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Name and address     | REQUIRES CONFIGURATION        | `SITE_NAME` and `PRIVACY_EMAIL` in `apps/landing/src/lib/site.ts`, the address read by someone                                                                               |
| [ ]  | Privacy policy       | REQUIRES CONFIGURATION        | `/privacy/` and `/es/privacy/`: sections that match the [data inventory](../SECURITY.md#data-inventory), the legal text written, the template notice (`templateNotice`) gone |
| [ ]  | Account deletion     | CORE / REQUIRES CONFIGURATION | `/delete-account/` names the ways the product offers; the requests sent to `PRIVACY_EMAIL` answered                                                                          |
| [ ]  | Share picture        | REQUIRES CONFIGURATION        | `apps/landing/public/og.png` replaced by the product's, 1200 × 630                                                                                                           |
| [ ]  | Both languages       | CORE                          | every text in `src/i18n/en.ts` and `es.ts` (the build refuses a missing one)                                                                                                 |
| [ ]  | No client JavaScript | CORE                          | `script-src 'none'` (`deploy/web-image/nginx/security-headers.conf`); `pnpm perf:check` against the 0 kB of `apps/landing/performance-budget.json`                           |
| [ ]  | Tests                | CORE                          | `pnpm test:coverage` (the thresholds of `apps/landing/vitest.config.ts`); `E2E_SUITES=landing pnpm test:e2e` (CI: the public site's end-to-end tests)                        |
| [ ]  | Origin               | REQUIRES CONFIGURATION        | `APP_ORIGIN` of the web image, the public origin: the canonical links, the sitemap and `robots.txt` use it                                                                   |
| [ ]  | Smoke test           | CORE                          | `pnpm smoke --url <public URL>`: the pages, both languages, the not-found page and the headers ([testing.md](testing.md#smoke-test))                                         |

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

## Audit Hub

Before Audit Hub's first production deployment, and again before connecting each application.

| Done | Item                   | Class                         | Verified by                                                                                                                                                                                                                                                  |
| ---- | ---------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [ ]  | Contracts              | CORE                          | `openapi/audit-api.json` regenerated by `pnpm contract`, its drift spec (`apps/audit-api/src/openapi/openapi.spec.ts`) green; the event contract's specs (`packages/audit-contract`, signing included) green                                                 |
| [ ]  | Tests                  | CORE                          | `pnpm test:coverage` (the thresholds of `apps/audit-api/vitest.config.ts` and `apps/audit-panel/vite.config.ts`), `pnpm test:integration`, `E2E_SUITES=audit pnpm test:e2e` (CI: Audit Hub's integration and end-to-end tests)                               |
| [ ]  | Connectors             | CORE                          | the CI's connector check green; each connected project's copy current (`pnpm connector status --target <project> --check`, [connection-guide.md](audit/connection-guide.md))                                                                                 |
| [ ]  | Keys                   | REQUIRES CONFIGURATION        | `AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` in `api.env`, one pair per environment (`openssl rand -hex 32`), kept in the secret store and never in the database or its backups ([operations.md](audit/operations.md#environment-variables))                |
| [ ]  | No public sign-up      | CORE                          | `SIGN_UP_ENABLED` unset or `false` (`true` stops the boot)                                                                                                                                                                                                   |
| [ ]  | First administrator    | REQUIRES CONFIGURATION        | created with `create-user.cli.js` in the API image, its second factor enrolled, its recovery codes kept ([operations.md](audit/operations.md#create-the-first-administrator))                                                                                |
| [ ]  | Integrity              | CORE / REQUIRES CONFIGURATION | `audit status` shows the streams sealed and the last verification passed; the digests `audit checkpoint` prints kept outside Audit Hub, where and how often the project decides ([security.md](audit/security.md#audit-log-integrity-retention-and-erasure)) |
| [ ]  | Database privileges    | CORE                          | `AuditHubDatabasePrivilegesTooBroad` quiet; after any restore, the steps of [Audit Hub's database](disaster-recovery.md#audit-hubs-database)                                                                                                                 |
| [ ]  | Retention              | PROJECT-SPECIFIC              | each application's retention per class decided, never below the minimums; legal holds where a case needs them                                                                                                                                                |
| [ ]  | Privacy documents      | REQUIRES CONFIGURATION        | the templates of [audit/privacy](audit/privacy/README.md) reviewed by counsel; a processor contract with each connected application's owner                                                                                                                  |
| [ ]  | Incident contacts      | REQUIRES CONFIGURATION        | the roles and contacts of [audit/incident-response.md](audit/incident-response.md) filled in                                                                                                                                                                 |
| [ ]  | Email                  | REQUIRES CONFIGURATION        | `MAIL_SMTP_URL` and `MAIL_FROM`; `mail test --to <address>` delivers from each environment ([operations.md](audit/operations.md#email))                                                                                                                      |
| [ ]  | Alert notifications    | OPTIONAL                      | `AUDIT_SLACK_WEBHOOK_URL` or `AUDIT_TEAMS_WEBHOOK_URL`, a test alert received ([operations.md](audit/operations.md#alert-notifications))                                                                                                                     |
| [ ]  | IP geolocation         | OPTIONAL                      | the `.mmdb` files in `geoip/`, the `GEOIP_*` variables; `audit geoip` lists them ([operations.md](audit/operations.md#ip-geolocation))                                                                                                                       |
| [ ]  | Panel                  | CORE / REQUIRES CONFIGURATION | its runtime settings checked at start (`apps/audit-panel/nginx/18-validate-runtime-config.sh`); `pnpm perf:check` against `apps/audit-panel/performance-budget.json`; `WEB_SENTRY_DSN` and `WEB_VITALS_SAMPLE_RATE` decided                                  |
| [ ]  | Connected applications | REQUIRES CONFIGURATION        | each application registered with its own key; its events and heartbeats arrive (`AuditHubAppSilent` quiet)                                                                                                                                                   |
| [ ]  | Smoke test             | CORE                          | `pnpm smoke --platform audit --url <panel URL>` (the workflow runs it after every rollout)                                                                                                                                                                   |

<!-- prometeo:end audit -->

## The servers

Each platform deploys to its own server, with its own workflow, environments, images and database
([deploy-vps.md](deploy-vps.md)). Tick these once per server and environment:
<!-- prometeo:begin api -->

- **The product**: `deploy/vps` (on `/srv/app`), the Deploy workflow (`deploy.yml`) into the
  `staging` and `production` environments, the images `api`, `api-migrate` and `web`, the runbooks
  of [incident-response.md](incident-response.md).

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

- **Audit Hub**: `deploy/audit-vps` (on `/srv/audit-hub`), the Deploy Audit Hub workflow
  (`deploy-audit.yml`) into the `audit-staging` and `audit-production` environments, the images
  `audit-api`, `audit-api-migrate` and `audit-panel`, the runbooks of
  [audit/incident-response.md](audit/incident-response.md).

<!-- prometeo:end audit -->

### Security

| Done | Item                    | Class                                            | Verified by                                                                                                                                                                         |
| ---- | ----------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Image scan              | CORE                                             | CI's images job: no fixable HIGH or CRITICAL advisory in the server's images; the deployment scans the digests it pushes                                                            |
| [ ]  | DAST                    | CORE (weekly) / REQUIRES CONFIGURATION (staging) | `dast.yml` every Monday against the production images; the repository variable of the staging URL set for the passive scan of staging ([security.md](security.md#dynamic-analysis)) |
| [ ]  | Security headers        | CORE                                             | helmet in the API, nginx in the web server; `pnpm smoke` checks them                                                                                                                |
| [ ]  | Secrets per environment | REQUIRES CONFIGURATION                           | the server's `*.env` files (mode 600, the deploy user's), the GitHub environments' secrets; a rotation procedure ([security.md](security.md#secret-rotation))                       |
| [ ]  | Deployments from `main` | REQUIRES CONFIGURATION                           | each environment deploys from `main` only, production with required reviewers ([ci-cd.md](ci-cd.md#environments))                                                                   |

### Infrastructure

| Done | Item              | Class                                              | Verified by                                                                                                                                                                                                                              |
| ---- | ----------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Server            | CORE (checked) / REQUIRES CONFIGURATION (applied)  | `pnpm iac:check` (CI); the server built by [deploy-vps.md](deploy-vps.md) or Terraform: SSH with keys, the firewall open on SSH, 80 and 443 only, automatic security updates                                                             |
| [ ]  | Backups           | REQUIRES CONFIGURATION                             | [disaster-recovery.md](disaster-recovery.md#backup-strategy): a managed database's backups and point-in-time recovery, or the server's nightly backups (`backup` healthy) copied off the server ([deploy-vps.md](deploy-vps.md#backups)) |
| [ ]  | Restore drill     | REQUIRES CONFIGURATION                             | a drill record from the last quarter ([checklist](disaster-recovery.md#checklist))                                                                                                                                                       |
| [ ]  | Database roles    | CORE (server) / REQUIRES CONFIGURATION (managed)   | separate migrator, runtime and backup roles (`db-init.sh` on the server, `pnpm iac:database` on the managed database); TLS (`sslmode`) outside a private network                                                                         |
| [ ]  | Connection budget | REQUIRES CONFIGURATION                             | instances × `DB_POOL_MAX` within the database's connection limit ([database.md](database.md#connections))                                                                                                                                |
| [ ]  | Redis             | CORE (server) / REQUIRES CONFIGURATION (elsewhere) | on the server: an ACL user, the internal network only, `RATE_LIMIT_STORE=redis` (`api.env`); elsewhere, a private Redis with TLS and an ACL user ([security.md](security.md#redis))                                                      |
| [ ]  | Health checks     | CORE                                               | `GET /api/health/live` (the image's `HEALTHCHECK`), `GET /api/health/ready` on the API's private address (`deploy.sh` waits for it), the web server's `GET /healthz` ([observability.md](observability.md#health-checks))                |
| [ ]  | Graceful shutdown | CORE                                               | the API's `stop_grace_period` in `compose.yaml` covers the drain and the deliveries in flight ([observability.md](observability.md#graceful-shutdown))                                                                                   |
| [ ]  | Resource limits   | CORE (defaults) / REQUIRES CONFIGURATION (sizing)  | `mem_limit` and `pids_limit` in `compose.yaml`, resized from production metrics or a [load test](load-testing.md)                                                                                                                        |
| [ ]  | TLS               | CORE (Caddy) / REQUIRES CONFIGURATION (domain)     | the domain's `A` record (no `AAAA`), Caddy's certificate and HSTS; the certificate's expiry watched by the uptime check                                                                                                                  |
| [ ]  | Edge protection   | PROJECT-SPECIFIC                                   | a CDN or WAF and DDoS protection, decided                                                                                                                                                                                                |

### Observability

| Done | Item               | Class                                            | Verified by                                                                                                                                                       |
| ---- | ------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Logs               | CORE / REQUIRES CONFIGURATION (collection)       | JSON lines on stdout, rotated on the server (`compose.yaml`); a platform collects them, with retention and access set ([observability.md](observability.md#logs)) |
| [ ]  | Request ids        | CORE                                             | `X-Request-Id` on every response, log line and error report ([observability.md](observability.md#request-ids))                                                    |
| [ ]  | Metrics and traces | OPTIONAL / REQUIRES CONFIGURATION (backend)      | `OTEL_EXPORTER_OTLP_ENDPOINT` to a collector or provider; the API's metrics visible there ([observability.md](observability.md#opentelemetry))                    |
| [ ]  | Error tracking     | OPTIONAL / REQUIRES CONFIGURATION                | `SENTRY_DSN` of the API's project; an error raised in staging appears in it                                                                                       |
| [ ]  | Dashboards         | CORE (checked) / REQUIRES CONFIGURATION (import) | `pnpm observability:check` (CI); `observability/grafana/dashboards` imported ([observability.md](observability.md#use-them-with-your-backend))                    |
| [ ]  | Alerts             | REQUIRES CONFIGURATION                           | the rules of `observability/prometheus/rules` loaded, routed by severity and tested once ([alerting.md](alerting.md#alert-catalog))                               |
| [ ]  | SLOs               | REQUIRES CONFIGURATION                           | targets and the error budget policy agreed ([alerting.md](alerting.md#slis-and-slos))                                                                             |
| [ ]  | Uptime             | REQUIRES CONFIGURATION                           | external checks from several locations ([observability.md](observability.md#uptime-monitoring))                                                                   |

### Deployment

| Done | Item             | Class                                     | Verified by                                                                                                                                                                                                    |
| ---- | ---------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | Immutable images | CORE                                      | built once per commit, tagged with its SHA, pushed with their SBOM and provenance; a rollback redeploys recorded digests, never a rebuild ([ci-cd.md](ci-cd.md#deployment))                                    |
| [ ]  | Deploy workflow  | REQUIRES CONFIGURATION                    | the repository variables of the deploy target and `IMAGE_PREFIX`; each environment's `DEPLOY_HOST`, `PUBLIC_URL`, `DEPLOY_SSH_KEY` and `DEPLOY_KNOWN_HOSTS` ([deploy-vps.md](deploy-vps.md#7-github-settings)) |
| [ ]  | Migrations       | CORE                                      | the migration image runs before the rollout; the release works with the schema before and after it ([ci-cd.md](ci-cd.md#compatibility-between-versions))                                                       |
| [ ]  | Smoke test       | CORE                                      | the workflow's `pnpm smoke` with `--release <sha>` after every rollout; `--api` from the server by hand ([testing.md](testing.md#smoke-test))                                                                  |
| [ ]  | Rollback         | CORE / REQUIRES CONFIGURATION (rehearsal) | `rollback.sh`, rehearsed once in staging ([deploy-vps.md](deploy-vps.md#roll-back))                                                                                                                            |

### Operations

| Done | Item              | Class                                               | Verified by                                                                                         |
| ---- | ----------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [ ]  | Incident response | CORE (runbooks) / REQUIRES CONFIGURATION (contacts) | the platform's runbooks read by the on-call people, their roles and contacts filled in              |
| [ ]  | Disaster recovery | CORE (procedure) / REQUIRES CONFIGURATION           | [disaster-recovery.md](disaster-recovery.md) with this project's backups, keys and credentials      |
| [ ]  | RPO and RTO       | REQUIRES CONFIGURATION                              | targets written ([disaster-recovery.md](disaster-recovery.md#rpo-and-rto)) and met in a drill       |
| [ ]  | Load test         | OPTIONAL                                            | a recorded run at the expected peak when the product needs one ([load-testing.md](load-testing.md)) |

## Sign-off

```
Platform and environment:
Release (tag, commit, build):
Checked by (name, date):
Open items, accepted with a reason and an owner:
```
