// The registry of targets and profiles (docs/monorepo.md#targets). A target is
// what a project can keep or drop; a profile is a named set of targets. When a
// project drops a target, `pnpm prometeo` deletes every path it owns, the root
// scripts that run it and the marked blocks of shared files
// (tooling/prometeo/markers.mjs). Paths shared by several targets are deleted
// only when every one of them is dropped.

/**
 * @typedef {'api' | 'web' | 'mobile' | 'landing' | 'audit'} TargetName
 * @typedef {{
 *   description: string,
 *   requires: TargetName[],
 *   apps: string[],
 *   scripts: string[],
 * }} Target
 * @typedef {{ paths: string[], targets: TargetName[] }} Ownership
 */

/** @type {Readonly<Record<TargetName, Target>>} */
export const TARGETS = Object.freeze({
  api: {
    description: 'the product API (NestJS, PostgreSQL): identity, push, openapi/api.json',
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
    description: 'the Expo app for Android and iOS',
    requires: ['api'],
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
    apps: ['landing'],
    scripts: [],
  },
  audit: {
    description: 'Audit Hub: its API, its admin panel, the event contract and the connectors',
    requires: [],
    apps: ['audit-api', 'audit-panel'],
    scripts: ['connector', 'dev:demo', 'dev:totp'],
  },
});

/** @type {readonly TargetName[]} */
export const TARGET_NAMES = /** @type {TargetName[]} */ (Object.keys(TARGETS));

/**
 * Who owns each path outside the apps' own folders. A path goes when every
 * target listed is dropped.
 * @type {readonly Ownership[]}
 */
export const OWNERSHIP = Object.freeze([
  // The product API.
  { targets: ['api'], paths: ['openapi/api.json'] },
  // The web SPA.
  { targets: ['web'], paths: ['e2e/web'] },
  // The mobile app: its release and device workflows, its docs.
  {
    targets: ['mobile'],
    paths: [
      '.github/workflows/eas-build.yml',
      '.github/workflows/eas-update.yml',
      '.github/workflows/eas-rollback.yml',
      '.github/workflows/e2e-android.yml',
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
  // The public site.
  { targets: ['landing'], paths: ['e2e/landing'] },
  // Audit Hub.
  {
    targets: ['audit'],
    paths: [
      'packages/audit-contract',
      'packages/audit-nestjs',
      'packages/audit-web',
      'packages/audit-expo',
      'openapi/audit-api.json',
      'e2e/audit',
      'docs/audit',
      'scripts/connector.mjs',
      'scripts/connector.test.mjs',
      'scripts/dev-demo.mjs',
      'scripts/dev-demo.test.mjs',
      'scripts/client-hints.test.mjs',
    ],
  },
]);

/** @type {Readonly<Record<string, readonly TargetName[]>>} */
export const PROFILES = Object.freeze({
  web: ['api', 'web', 'landing'],
  app: ['api', 'mobile', 'landing'],
  platform: ['api', 'web', 'mobile', 'landing'],
  audit: ['audit'],
  full: TARGET_NAMES,
});

/** @type {Readonly<Record<string, string>>} */
export const PROFILE_DESCRIPTIONS = Object.freeze({
  web: 'a web product: the API, the SPA and the public site',
  app: 'a mobile product: the API, the Expo app and the public site',
  platform: 'a multiplatform product: one API, the SPA, the Expo app and the public site',
  audit: 'an Audit Hub instance',
  full: 'every target: the template itself, or a product with its own Audit Hub',
});

/**
 * @param {string} name
 * @returns {name is TargetName}
 */
export function isTargetName(name) {
  return Object.hasOwn(TARGETS, name);
}

/**
 * Every path owned by a target set's dropped part: the apps of the dropped
 * targets and the ownership entries none of the kept targets shares.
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
    if (!entry.targets.some((name) => kept.has(name))) paths.push(...entry.paths);
  }
  return paths;
}

/**
 * The targets a set needs but leaves out: `web` without `api`, for example.
 * @param {ReadonlySet<TargetName>} kept
 * @returns {{ target: TargetName, missing: TargetName }[]}
 */
export function unmetRequirements(kept) {
  /** @type {{ target: TargetName, missing: TargetName }[]} */
  const unmet = [];
  for (const name of kept) {
    for (const required of TARGETS[name].requires) {
      if (!kept.has(required)) unmet.push({ target: name, missing: required });
    }
  }
  return unmet;
}
