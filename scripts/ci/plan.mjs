// The plan of the quality gates (.github/workflows/quality-gates.yml, its
// first job): which apps this repository holds, which of them a change
// affects, and so which app-specific jobs run (docs/ci-cd.md#quality-gates).
// The repository-wide gates (format, lint, types, unit tests, security,
// static analysis, infrastructure and observability code) always run; the
// ones of one app (its integration suite, its browser suite, its images, the
// mobile app's native checks) run when that app is affected.
//
//   node scripts/ci/plan.mjs --all                 every app the repository holds
//   node scripts/ci/plan.mjs --diff <base> <head>  the apps the change affects
//
// A pull request plans from its diff; a push to main, a schedule, a dispatch
// and every release workflow (deploy, EAS) plan --all, so main and whatever
// ships always passed every gate. When in doubt it runs more, never less: a
// change to a file every app depends on (the lockfile, the workspace and
// build settings, the gates themselves, the image ignore list) affects every
// app, and a diff that cannot be read plans --all.
//
// Writes each output (below) to GITHUB_OUTPUT when set, and a table to
// GITHUB_STEP_SUMMARY; prints them either way.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { apps as workspaceApps } from '../lib/workspace.mjs';

/** The apps a plan reports on, in the order of docs/monorepo.md#layout. */
export const APPS = /** @type {const} */ ([
  'api',
  'web',
  'mobile',
  'landing',
  'audit-api',
  'audit-panel',
  'site',
]);

/**
 * A change to one of these affects every app: they decide how every package
 * is installed, built, tested or packaged, or how the gates run.
 */
export const GLOBAL_FILES = [
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^turbo\.json$/,
  /^tsconfig(\.base)?\.json$/,
  /^\.nvmrc$/,
  /^\.npmrc$/,
  /^\.dockerignore$/,
  /^\.github\/actions\//,
  /^\.github\/workflows\/(ci|quality-gates|docker-images)\.yml$/,
  /^scripts\/ci\//,
  /^scripts\/lib\//,
  /^scripts\/tool-image\.mjs$/,
  /^scripts\/tool-images\//,
];

/**
 * Paths outside apps/ and packages/ that belong to some apps.
 * @type {[RegExp, string[]][]}
 */
export const OWNED_PATHS = [
  // The contracts, and the clients generated from them.
  [/^openapi\/api\.json$/, ['api', 'web', 'mobile']],
  [/^openapi\/audit-api\.json$/, ['audit-api', 'audit-panel']],
  // The browser suites: their shared helpers and configuration, then each.
  [
    /^e2e\/(support\/|playwright\.config\.ts$)/,
    ['landing', 'mobile', 'web', 'audit-api', 'audit-panel', 'site'],
  ],
  [/^e2e\/landing\//, ['landing', 'mobile']],
  [/^e2e\/web\//, ['web']],
  [/^e2e\/audit\//, ['audit-api', 'audit-panel']],
  [/^e2e\/site\//, ['site']],
  // The site's image test reads the site's files.
  [/^scripts\/site-image\.test\.mjs$/, ['site']],
];

/** The public web image's own files (deploy/web-image, its browser suite's launcher). */
export const WEB_IMAGE_FILES = [/^deploy\/web-image\//, /^scripts\/e2e-web-image\.mjs$/];

/**
 * The server images, by the app they package (docs/ci-cd.md#images).
 * @type {{ image: string; dockerfile: string; target: string; apps: string[] }[]}
 */
export const IMAGES = [
  { image: 'api', dockerfile: 'apps/api/Dockerfile', target: 'runtime', apps: ['api'] },
  { image: 'api-migrate', dockerfile: 'apps/api/Dockerfile', target: 'migrate', apps: ['api'] },
  // The public web image: whichever of the landing and the web app exist.
  {
    image: 'web',
    dockerfile: 'deploy/web-image/Dockerfile',
    target: 'runtime',
    apps: ['landing', 'web'],
  },
  {
    image: 'audit-api',
    dockerfile: 'apps/audit-api/Dockerfile',
    target: 'runtime',
    apps: ['audit-api'],
  },
  {
    image: 'audit-api-migrate',
    dockerfile: 'apps/audit-api/Dockerfile',
    target: 'migrate',
    apps: ['audit-api'],
  },
  {
    image: 'audit-panel',
    dockerfile: 'apps/audit-panel/Dockerfile',
    target: 'runtime',
    apps: ['audit-panel'],
  },
  { image: 'site', dockerfile: 'apps/site/Dockerfile', target: 'runtime', apps: ['site'] },
];

/**
 * The workspace packages each package depends on (`workspace:` in any of its
 * dependency lists), by folder: apps/<name> or packages/<name>.
 * @param {URL} root the repository root
 * @returns {Map<string, string[]>}
 */
export function workspaceGraph(root) {
  /** @type {Map<string, string>} package name to folder */
  const folders = new Map();
  /** @type {Map<string, Record<string, string>>} folder to its dependencies */
  const dependencies = new Map();
  for (const parent of ['apps', 'packages']) {
    const dir = new URL(`${parent}/`, root);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const manifest = new URL(`${parent}/${entry.name}/package.json`, root);
      if (!entry.isDirectory() || !existsSync(manifest)) continue;
      /** @type {{ name?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string>; peerDependencies?: Record<string, string>; optionalDependencies?: Record<string, string> }} */
      const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
      const folder = `${parent}/${entry.name}`;
      if (pkg.name !== undefined) folders.set(pkg.name, folder);
      dependencies.set(folder, {
        ...pkg.dependencies,
        ...pkg.devDependencies,
        ...pkg.peerDependencies,
        ...pkg.optionalDependencies,
      });
    }
  }
  /** @type {Map<string, string[]>} */
  const graph = new Map();
  for (const [folder, deps] of dependencies) {
    graph.set(
      folder,
      Object.entries(deps)
        .filter(([, spec]) => spec.startsWith('workspace:'))
        .map(([name]) => folders.get(name))
        .filter((dep) => dep !== undefined),
    );
  }
  return graph;
}

/**
 * Every folder `folder` depends on, directly or through others.
 * @param {Map<string, string[]>} graph
 * @param {string} folder
 * @returns {Set<string>}
 */
export function dependenciesOf(graph, folder) {
  /** @type {Set<string>} */
  const seen = new Set();
  const pending = [...(graph.get(folder) ?? [])];
  while (pending.length > 0) {
    const next = /** @type {string} */ (pending.pop());
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...(graph.get(next) ?? []));
  }
  return seen;
}

/**
 * The plan for a repository that holds `present`, for the files `changed`
 * (null: every app, as on main).
 * @param {{ present: string[]; graph: Map<string, string[]>; changed: string[] | null }} input
 */
export function plan({ present, graph, changed }) {
  const all =
    changed === null || changed.some((file) => GLOBAL_FILES.some((rule) => rule.test(file)));
  /** @type {Set<string>} */
  const affected = new Set();
  let webImage = all;
  if (all) {
    for (const app of present) affected.add(app);
  } else {
    for (const file of /** @type {string[]} */ (changed)) {
      for (const app of present) {
        const folders = [`apps/${app}`, ...dependenciesOf(graph, `apps/${app}`)];
        if (folders.some((folder) => file.startsWith(`${folder}/`))) affected.add(app);
      }
      for (const [rule, apps] of OWNED_PATHS) {
        if (rule.test(file)) for (const app of apps) if (present.includes(app)) affected.add(app);
      }
      if (WEB_IMAGE_FILES.some((rule) => rule.test(file))) webImage = true;
    }
  }
  const has = (/** @type {string} */ app) => present.includes(app);
  const runs = (/** @type {string} */ app) => affected.has(app);

  const images = IMAGES.filter(
    ({ image, apps }) => apps.some(has) && (apps.some(runs) || (image === 'web' && webImage)),
  ).map(({ image, dockerfile, target }) => ({ image, dockerfile, target }));

  /** The browser suites of the public site (e2e/landing): the landing's and the mobile app's links'. */
  const publicSuites = [];
  if (has('landing') && (runs('landing') || webImage)) publicSuites.push('landing');
  if (has('mobile') && has('landing') && (runs('mobile') || runs('landing') || webImage)) {
    publicSuites.push('app-links');
  }

  return {
    all,
    apps: present,
    /** @type {Record<string, boolean>} whether each app's jobs run */
    affected: Object.fromEntries(APPS.map((app) => [app, runs(app)])),
    images,
    publicSuites,
  };
}

/**
 * The files a change touched, or null when the diff cannot be read.
 * @param {string} base
 * @param {string} head
 * @returns {string[] | null}
 */
function changedFiles(base, head) {
  const run = spawnSync('git', ['diff', '--name-only', '--no-renames', base, head], {
    encoding: 'utf8',
  });
  if (run.status !== 0) {
    console.error(`::warning::Could not read the diff ${base}..${head}: every app is planned.`);
    return null;
  }
  return run.stdout.split('\n').filter((line) => line !== '');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [mode, base, head] = process.argv.slice(2);
  if (mode !== '--all' && !(mode === '--diff' && base && head)) {
    console.error('usage: node scripts/ci/plan.mjs --all | --diff <base> <head>');
    process.exit(2);
  }
  const root = new URL('../../', import.meta.url);
  const result = plan({
    present: workspaceApps(root).filter((app) => APPS.includes(/** @type {never} */ (app))),
    graph: workspaceGraph(root),
    changed: mode === '--all' ? null : changedFiles(String(base), String(head)),
  });
  /** @type {Record<string, string>} the step's outputs, all strings */
  const outputs = {
    all: String(result.all),
    apps: JSON.stringify(result.apps),
    ...Object.fromEntries(APPS.map((app) => [app, String(result.affected[app])])),
    audit: String(result.affected['audit-api'] || result.affected['audit-panel']),
    images: JSON.stringify(result.images),
    'public-suites': result.publicSuites.join(','),
  };
  const lines = Object.entries(outputs).map(([name, value]) => `${name}=${value}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = APPS.map(
      (app) =>
        `| ${app} | ${result.apps.includes(app) ? 'yes' : 'no'} | ${result.affected[app] ? 'runs' : 'skipped'} |`,
    );
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      [
        `### Plan (${result.all ? 'every app' : 'the apps this change affects'})`,
        '',
        '| App | In this repository | Its jobs |',
        '| --- | --- | --- |',
        ...rows,
        '',
        `Images: ${result.images.map(({ image }) => image).join(', ') || 'none'}. Public browser suites: ${result.publicSuites.join(', ') || 'none'}.`,
        '',
      ].join('\n'),
    );
  }
}
