// The registry of targets and profiles (docs/monorepo.md#targets). A target is
// what a project can keep or drop; a profile is a named set of targets. When a
// project drops a target, `pnpm prometeo` deletes every path it owns, the root
// scripts that run it and the marked blocks of shared files
// (tooling/prometeo/markers.mjs). Paths shared by several targets are deleted
// only when every one of them is dropped.

/**
 * @typedef {'api' | 'web' | 'mobile' | 'landing' | 'audit' | 'site'} TargetName
 * @typedef {{
 *   description: string,
 *   requires: TargetName[],
 *   requiresOneOf?: TargetName[],
 *   apps: string[],
 *   scripts: string[],
 * }} Target
 * @typedef {{
 *   paths: string[],
 *   targets: TargetName[],
 *   all?: boolean,
 *   keep?: (kept: ReadonlySet<TargetName>) => boolean,
 *   scripts?: string[],
 * }} Ownership
 */

/** @type {Readonly<Record<TargetName, Target>>} */
export const TARGETS = Object.freeze({
  api: {
    description: 'the product API (NestJS, PostgreSQL): identity, openapi/api.json',
    requires: [],
    apps: ['api'],
    scripts: [],
  },
  web: {
    description: 'the React SPA, served under /app/',
    requires: ['api'],
    apps: ['web'],
    scripts: [],
  },
  mobile: {
    // The landing serves what the stores require of a published app (the
    // privacy policy, the account deletion page) and the app's link files.
    description: 'the Expo app for Android and iOS, and its devices and push notices in the API',
    requires: ['api', 'landing'],
    apps: ['mobile'],
    scripts: [
      'start',
      'android',
      'ios',
      'prebuild',
      'expo:doctor',
      'test:e2e:mobile',
      'test:e2e:mobile:stack',
    ],
  },
  landing: {
    description: 'the public site (Astro), English and Spanish',
    requires: [],
    // Its calls to action open the web app or the stores: with neither, it
    // would have no way in.
    requiresOneOf: ['web', 'mobile'],
    apps: ['landing'],
    scripts: [],
  },
  audit: {
    description: 'Audit Hub: its API, its admin panel, the event contract and the connectors',
    requires: [],
    apps: ['audit-api', 'audit-panel'],
    scripts: ['connector', 'connector:check', 'dev:demo', 'dev:totp'],
  },
  site: {
    // A person's or a studio's portfolio: its own project, unrelated to the
    // product and to Audit Hub (docs/site.md).
    description: 'a static portfolio site (Astro), English and Spanish, no client JavaScript',
    requires: [],
    apps: ['site'],
    scripts: [],
  },
});

/** @type {readonly TargetName[]} */
export const TARGET_NAMES = /** @type {TargetName[]} */ (Object.keys(TARGETS));

/**
 * Kept with Audit Hub for one client of the product: an Audit Hub on its own
 * keeps it for the products it connects to (its connectors are vendored into
 * other repositories); embedded in a product, only when the product has that
 * client.
 * @param {TargetName} client
 * @returns {(kept: ReadonlySet<TargetName>) => boolean}
 */
const forClient = (client) => (kept) => kept.has('audit') && (kept.has(client) || !kept.has('api'));

/**
 * Who owns each path outside the apps' own folders. A path goes when every
 * target listed is dropped, or, with `all: true`, when any of them is (a test
 * of how two targets work together, for example); with `keep`, also when
 * that refuses the targets kept (a part of a target that only some of the
 * sets keeping it need). A `*` in a path's last segment matches any run of
 * characters in that folder's entry names.
 * @type {readonly Ownership[]}
 */
export const OWNERSHIP = Object.freeze([
  // The product API: its contract, its server, its signals.
  {
    targets: ['api'],
    paths: [
      'openapi/api.json',
      'deploy/vps',
      '.github/workflows/deploy.yml',
      '.github/zap-rules.tsv',
      'observability/api-metrics.json',
      'observability/grafana/dashboards/api-*.json',
      'observability/prometheus/rules/api-*.yaml',
      'observability/prometheus/tests/api-*.test.yaml',
    ],
  },
  // The web SPA: its routes in the public web image, its signals, its suite,
  // and the product API's code for browsers alone: the session in an httpOnly
  // cookie (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md), the Web
  // Vitals intake, the server of the browser suite.
  {
    targets: ['web'],
    paths: [
      'apps/api/src/auth/browser-sessions.controller.ts',
      'apps/api/src/auth/browser-sessions.int.spec.ts',
      'apps/api/src/auth/session-cookies.ts',
      'apps/api/src/auth/session-cookies.spec.ts',
      'apps/api/src/telemetry',
      'apps/api/scripts/e2e-env.mjs',
      'apps/api/scripts/e2e-server.mjs',
      'e2e/web',
      'deploy/web-image/nginx/routes/web.conf.template',
      'deploy/web-image/nginx/spa-security-headers.conf',
      'observability/api-web-metrics.json',
      'observability/grafana/dashboards/web-vitals*.json',
      'observability/prometheus/rules/web-vitals*.yaml',
      'observability/prometheus/tests/web-vitals*.test.yaml',
    ],
  },
  // The mobile app: its release and device workflows, its links in the
  // public web image, its agent tooling (Expo plugin and MCP), its docs, and
  // the product API's code for the app alone: the session in the body under
  // /api/mobile, push notifications (devices, their outbox and its table
  // migration), the minimum app version, and their signals (catalog,
  // dashboard, alerts and their tests).
  {
    targets: ['mobile'],
    paths: [
      'apps/api/src/auth/mobile-sessions.controller.ts',
      'apps/api/src/auth/mobile-sessions.int.spec.ts',
      'apps/api/src/auth/mobile-client.guard.ts',
      'apps/api/src/auth/mobile-client.guard.spec.ts',
      'apps/api/src/devices',
      'apps/api/src/infrastructure/push',
      'apps/api/src/common/http/app-version.*',
      'apps/api/prisma/migrations/20261201000050_add_push_notifications',
      'observability/api-mobile-metrics.json',
      'observability/grafana/dashboards/mobile-app*.json',
      'observability/prometheus/rules/mobile-app*.yaml',
      'observability/prometheus/tests/mobile-app*.test.yaml',
      '.github/workflows/eas-build.yml',
      '.github/workflows/eas-update.yml',
      '.github/workflows/eas-rollback.yml',
      '.github/workflows/e2e-android.yml',
      'deploy/web-image/nginx/19-app-links.sh',
      'deploy/web-image/nginx/routes/app-links.conf.template',
      'deploy/web-image/nginx/routes/open-in-app.conf.template',
      'scripts/app-links.test.mjs',
      'scripts/e2e-web-image.mjs',
      'e2e/landing/app-links.e2e.ts',
      'e2e/support/web-image.ts',
      '.claude/settings.json',
      '.mcp.json',
      '.cursor/mcp.json',
      'docs/mobile-architecture.md',
      'docs/store-compliance.md',
      'docs/releases.md',
      'docs/accessibility.md',
      'docs/localization.md',
      'docs/performance.md',
    ],
  },
  // The landing's parts for one client (docs/how-to.md#change-the-landing):
  // the picture of the web app; the picture of the mobile app, its store
  // badges and the open-in-app page its links fall back to without a web app.
  // Their places in shared files are marked web or mobile.
  { targets: ['web'], paths: ['apps/landing/src/components/fragments/BrowserHome.astro'] },
  {
    targets: ['mobile'],
    paths: [
      'apps/landing/src/components/fragments/HomeScreen.astro',
      'apps/landing/src/components/StoreBadges.astro',
      'apps/landing/src/components/OpenInApp.astro',
      'apps/landing/src/lib/stores.ts',
      'apps/landing/src/lib/stores.spec.ts',
      'apps/landing/src/pages/open-in-app.astro',
      'apps/landing/src/pages/es/open-in-app.astro',
    ],
  },
  // The public site.
  {
    targets: ['landing'],
    paths: [
      'deploy/web-image/nginx/routes/landing.conf.template',
      'e2e/landing/landing.e2e.ts',
      'e2e/support/landing.ts',
    ],
  },
  // The public web image serves the landing, the web SPA or both.
  {
    targets: ['landing', 'web'],
    paths: ['deploy/web-image', 'scripts/web-server-routes.test.mjs'],
  },
  // How the product API keeps the web app's sessions and the mobile app's
  // apart: needs both clients.
  {
    targets: ['web', 'mobile'],
    all: true,
    paths: ['apps/api/src/auth/session-clients.int.spec.ts'],
  },
  // The files the two APIs keep identical, checked while both are there.
  {
    targets: ['api', 'audit'],
    all: true,
    paths: ['scripts/api-twins.json', 'scripts/api-twins.test.mjs'],
  },
  // The server side both APIs share, which a project without either (the
  // portfolio site, published as static files) has no use for: the
  // development services, the infrastructure, the observability stack, the
  // database and contract tooling, the server's deployment, the scans of the
  // running stacks (DAST), and the guides to all of it. Its root scripts go with it.
  {
    targets: ['api', 'audit'],
    paths: [
      'docker-compose.yml',
      '.env.example',
      'deploy/local',
      'infra/terraform',
      'observability',
      'openapi',
      'scripts/db.mjs',
      'scripts/db.test.mjs',
      'scripts/check-migrations.mjs',
      'scripts/check-migrations.test.mjs',
      'scripts/contract.mjs',
      'scripts/contract.test.mjs',
      'scripts/check-iac.mjs',
      'scripts/iac-database.mjs',
      'scripts/iac-database.test.mjs',
      'scripts/check-observability.mjs',
      'scripts/check-observability.test.mjs',
      'scripts/deploy-vps.test.mjs',
      'scripts/build-common-passwords.mjs',
      '.github/workflows/dast.yml',
      'docs/architecture.md',
      'docs/api-conventions.md',
      'docs/authorization.md',
      'docs/database.md',
      'docs/error-handling.md',
      'docs/environment.md',
      'docs/observability.md',
      'docs/alerting.md',
      'docs/incident-response.md',
      'docs/disaster-recovery.md',
      'docs/production-readiness.md',
      'docs/load-testing.md',
      'docs/deploy-vps.md',
      'docs/security.md',
      'docs/adr/0004-observability-and-optional-infrastructure.md',
      'docs/adr/0009-postgresql-and-redis-on-the-server.md',
    ],
    scripts: [
      'services:up',
      'test:integration',
      'contract',
      'observability:check',
      'iac:check',
      'iac:database',
      'db:up',
      'db:down',
      'db:migrate',
      'db:deploy',
      'db:seed',
    ],
  },
  // Server deployment shared by both APIs.
  { targets: ['api', 'audit'], paths: ['.github/workflows/deploy-server.yml'] },
  // Browser-suite helpers of the suites with accounts.
  { targets: ['web', 'audit'], paths: ['e2e/support/fixtures.ts'] },
  // Runtime configuration of the nginx images (public web image, audit panel).
  { targets: ['landing', 'web', 'audit'], paths: ['scripts/validate-runtime-config.test.mjs'] },
  // Audit Hub.
  {
    targets: ['audit'],
    paths: [
      'packages/audit-contract',
      'packages/audit-nestjs',
      'openapi/audit-api.json',
      'e2e/audit',
      'docs/audit',
      'deploy/audit-vps',
      '.github/workflows/deploy-audit.yml',
      '.github/zap-rules-audit.tsv',
      'observability/audit-api-metrics.json',
      'observability/grafana/dashboards/audit-*.json',
      'observability/prometheus/rules/audit-*.yaml',
      'observability/prometheus/tests/audit-*.test.yaml',
      'scripts/connector.mjs',
      'scripts/connector.test.mjs',
      'scripts/connector-check.mjs',
      'scripts/connector-check.test.mjs',
      'scripts/dev-demo.mjs',
      'scripts/dev-demo.test.mjs',
      'scripts/client-hints.test.mjs',
    ],
  },
  // The connectors of the product's clients (docs/audit/connection-guide.md).
  { targets: ['audit'], paths: ['packages/audit-web'], keep: forClient('web') },
  { targets: ['audit'], paths: ['packages/audit-expo'], keep: forClient('mobile') },
  // The portfolio site: its publication on GitHub Pages, its suite, its doc.
  {
    targets: ['site'],
    paths: [
      '.github/workflows/deploy-site.yml',
      'e2e/site',
      'e2e/support/site.ts',
      'docs/site.md',
      'scripts/site-image.test.mjs',
    ],
  },
  // The decision records of one target alone (docs/adr/README.md): the
  // product API's, and the mobile app's, recorded before the monorepo. The
  // repository's records stay in every project.
  {
    // Patterns both APIs follow (their twin code, scripts/api-twins.json).
    targets: ['api', 'audit'],
    paths: [
      'docs/adr/0005-transactional-email-outbox.md',
      'docs/adr/0006-security-version-in-access-tokens.md',
    ],
  },
  {
    targets: ['api'],
    paths: [
      'docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md',
      'docs/adr/0012-account-deletion.md',
      'docs/adr/0014-one-api-for-browser-and-mobile-sessions.md',
    ],
  },
  {
    targets: ['mobile'],
    paths: [
      'docs/adr/0001-stack.md',
      'docs/adr/0008-public-site-and-app-links.md',
      'docs/adr/0010-minimum-supported-app-version.md',
      'docs/adr/0011-push-notifications-outbox.md',
      'docs/adr/0013-real-api-only.md',
    ],
  },
  // Docs of one target (technical docs): the web app's architecture.
  { targets: ['web'], paths: ['docs/web-architecture.md'] },
]);

/**
 * What only the template itself uses: the check that every profile works
 * (.github/workflows/profiles.yml), the guide to creating a project from it
 * (docs/template/), and the blocks of shared files marked `template`, which
 * say what only the template's own copy needs to (how to choose a profile,
 * the check of every profile). A project that drops any target has chosen
 * its profile, and loses them.
 */
export const TEMPLATE_ONLY = Object.freeze({
  paths: Object.freeze([
    '.github/workflows/profiles.yml',
    'scripts/ci/profiles.mjs',
    'scripts/ci/profiles.test.mjs',
    'docs/template',
  ]),
  scripts: Object.freeze(['profiles:check']),
  marker: 'template',
});

/**
 * JSON files that list per-app paths (JSON holds no markers): each entry
 * whose path belongs to a dropped target goes.
 * @type {readonly { file: string, edit: (json: any, isDropped: (path: string) => boolean) => void }[]}
 */
export const JSON_EDITS = Object.freeze([
  {
    // The product API's scripts that run a client's own files.
    file: 'apps/api/package.json',
    edit: (json, isDropped) => {
      /** @type {Record<string, string>} */
      const runs = {
        'e2e:server': 'apps/api/scripts/e2e-server.mjs',
        push: 'apps/api/src/infrastructure/push',
      };
      if (!json.scripts) return;
      json.scripts = Object.fromEntries(
        Object.entries(json.scripts).filter(([script]) => {
          const path = runs[script];
          return path === undefined || !isDropped(path);
        }),
      );
    },
  },
  {
    // release-please writes the version into every app and contract.
    file: '.github/release-please-config.json',
    edit: (json, isDropped) => {
      for (const config of Object.values(json.packages ?? {})) {
        const entry = /** @type {{ 'extra-files'?: { path: string }[] }} */ (config);
        if (Array.isArray(entry['extra-files'])) {
          entry['extra-files'] = entry['extra-files'].filter((file) => !isDropped(file.path));
        }
      }
    },
  },
]);

/**
 * Files that name every target by design, never searched for references to
 * a dropped one (their markers are still checked): the CLI itself; the CI
 * planner, which maps every app the template knows to its jobs and plans only
 * those a project holds (scripts/ci/plan.mjs), with its tests; and the
 * numbered decision records, history that names what existed when each
 * decision was taken and is never rewritten (docs/adr/, docs/audit/adr/). An
 * entry matches every path that starts with it.
 * @type {readonly string[]}
 */
export const REFERENCE_EXEMPT = Object.freeze([
  'tooling/prometeo/',
  'scripts/ci/plan.mjs',
  'scripts/ci/plan.test.mjs',
  'docs/adr/0',
  'docs/audit/adr/0',
]);

/**
 * The profiles. Only the product's clients combine, always with the product
 * API and the public site: the web app, the mobile app or both. Audit Hub
 * runs alone, or embedded in a product (the `-audit` profiles), where its
 * connectors can audit the product's apps (`pnpm connector add`). The
 * portfolio site stands alone: it is a project of its own, and only the
 * template itself holds it next to the others.
 * @type {Readonly<Record<string, readonly TargetName[]>>}
 */
export const PROFILES = Object.freeze({
  web: ['api', 'web', 'landing'],
  app: ['api', 'mobile', 'landing'],
  platform: ['api', 'web', 'mobile', 'landing'],
  'web-audit': ['api', 'web', 'landing', 'audit'],
  'app-audit': ['api', 'mobile', 'landing', 'audit'],
  'platform-audit': ['api', 'web', 'mobile', 'landing', 'audit'],
  audit: ['audit'],
  site: ['site'],
  full: TARGET_NAMES,
});

/** @type {Readonly<Record<string, string>>} */
export const PROFILE_DESCRIPTIONS = Object.freeze({
  web: 'a web product: the API, the SPA and the public site',
  app: 'a mobile product: the API, the Expo app and the public site',
  platform: 'a multiplatform product: one API, the SPA, the Expo app and the public site',
  'web-audit': 'a web product with its own Audit Hub',
  'app-audit': 'a mobile product with its own Audit Hub',
  'platform-audit': 'a multiplatform product with its own Audit Hub',
  audit: 'an Audit Hub instance',
  site: 'a static portfolio site, on its own',
  full: 'every target: the template itself',
});

/**
 * @param {string} name
 * @returns {name is TargetName}
 */
export function isTargetName(name) {
  return Object.hasOwn(TARGETS, name);
}

/**
 * The root scripts a target set drops: its dropped targets', those of the
 * ownership entries it drops, and the template's own once any target goes.
 * @param {ReadonlySet<TargetName>} kept
 * @returns {string[]}
 */
export function droppedScripts(kept) {
  /** @type {string[]} */
  const scripts = [];
  for (const name of TARGET_NAMES) if (!kept.has(name)) scripts.push(...TARGETS[name].scripts);
  for (const entry of OWNERSHIP) {
    if (entry.scripts !== undefined && isDroppedEntry(entry, kept)) scripts.push(...entry.scripts);
  }
  if (TARGET_NAMES.some((name) => !kept.has(name))) scripts.push(...TEMPLATE_ONLY.scripts);
  return [...new Set(scripts)];
}

/**
 * @param {Ownership} entry
 * @param {ReadonlySet<TargetName>} kept
 */
function isDroppedEntry(entry, kept) {
  const owned = entry.all
    ? entry.targets.every((name) => kept.has(name))
    : entry.targets.some((name) => kept.has(name));
  return !owned || (entry.keep !== undefined && !entry.keep(kept));
}

/**
 * Every path owned by a target set's dropped part: the apps of the dropped
 * targets and the ownership entries none of the kept targets shares, or
 * whose `keep` refuses the set.
 * @param {ReadonlySet<TargetName>} kept
 * @returns {string[]}
 */
export function droppedPaths(kept) {
  /** @type {string[]} */
  const paths = [];
  for (const name of TARGET_NAMES) {
    if (kept.has(name)) continue;
    for (const app of TARGETS[name].apps) paths.push(`apps/${app}`);
  }
  for (const entry of OWNERSHIP) {
    if (isDroppedEntry(entry, kept)) paths.push(...entry.paths);
  }
  if (TARGET_NAMES.some((name) => !kept.has(name))) paths.push(...TEMPLATE_ONLY.paths);
  return paths;
}

/**
 * The names whose marked blocks a project keeps: its targets, and
 * `template` while it keeps every target (the template itself).
 * @param {ReadonlySet<TargetName>} kept
 * @returns {Set<string>}
 */
export function keptMarkers(kept) {
  /** @type {Set<string>} */
  const names = new Set(kept);
  if (TARGET_NAMES.every((name) => kept.has(name))) names.add(TEMPLATE_ONLY.marker);
  return names;
}

/**
 * The targets a set needs but leaves out: `web` without `api`, or `landing`
 * with neither `web` nor `mobile` (`missing` then names both: "web or mobile").
 * @param {ReadonlySet<TargetName>} kept
 * @returns {{ target: TargetName, missing: string }[]}
 */
export function unmetRequirements(kept) {
  /** @type {{ target: TargetName, missing: string }[]} */
  const unmet = [];
  for (const name of kept) {
    for (const required of TARGETS[name].requires) {
      if (!kept.has(required)) unmet.push({ target: name, missing: required });
    }
    const oneOf = TARGETS[name].requiresOneOf ?? [];
    if (oneOf.length > 0 && !oneOf.some((other) => kept.has(other))) {
      unmet.push({ target: name, missing: oneOf.join(' or ') });
    }
  }
  return unmet;
}
