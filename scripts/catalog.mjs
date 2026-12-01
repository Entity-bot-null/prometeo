// The default pnpm catalog (`catalog:` in pnpm-workspace.yaml): every
// dependency that two or more workspace packages use (the root included) is
// declared there once, at one version, and each package.json refers to it as
// `catalog:`, so one edit updates it everywhere ("update everything at once",
// docs/monorepo.md). Checked by `pnpm deps:check`; written by
//
//   node scripts/catalog.mjs --write    move every shared dependency into the
//                                       catalog, at the newest version its
//                                       users declare (each package.json and
//                                       pnpm-workspace.yaml), then run
//                                       `pnpm install`
//   node scripts/catalog.mjs            report what is shared but not in it
//
// Left out, each for its reason (KEPT_OUT, MOBILE_KEPT_OUT): the mobile app's
// dependencies whose versions `expo install` dictates for the Expo SDK (never
// a version the SDK does not expect), and the ones whose users cannot share a
// version yet. Where the users declare different majors, CROSS_MAJOR records
// the reviewed choice; any other such conflict fails until one is recorded.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseWorkspaceYaml } from './install-settings.mjs';
import { ROOT, workspacePackages } from './lib/workspace.mjs';

/** The dependency fields a catalog serves. */
const FIELDS = /** @type {const} */ (['dependencies', 'devDependencies', 'optionalDependencies']);

/**
 * Shared dependencies kept out of the catalog in every package, by name or
 * prefix, with the reason.
 */
export const KEPT_OUT = {
  '@opentelemetry/':
    'The product API is on OpenTelemetry JS 3 (sdk-trace) and Audit Hub on 2 (sdk-trace-base, sdk-trace-node, whose peers refuse @opentelemetry/api 1.10): one version needs Audit Hub moved to 3 first.',
};

/**
 * The mobile app's dependencies that keep their own version even when others
 * share them: the ones `expo install` dictates for the SDK (its
 * bundledNativeModules.json and the tools it checks), and ESLint 9, which
 * eslint-config-expo needs.
 */
export const MOBILE_KEPT_OUT = [
  'react',
  'react-dom',
  'react-native',
  '@types/react',
  'typescript',
  'eslint',
  'jest',
  '@types/jest',
];

/**
 * Different majors among the users of a dependency: the version they all move
 * to, each choice checked with the typecheck and tests of every user.
 */
export const CROSS_MAJOR = {
  // The web app's; the Audit Hub panel and its web connector pass on it.
  jsdom: '^31.0.1',
  '@testing-library/jest-dom': '^8.0.0',
};

/**
 * A specifier as the catalog compares it: its operator and lowest version.
 * @param {string} spec
 * @returns {{ operator: '^' | '~' | ''; version: number[]; pre: string } | undefined}
 */
export function parseSpec(spec) {
  const match = /^([~^]?)(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(spec.trim());
  if (!match) return undefined;
  return {
    operator: /** @type {'^' | '~' | ''} */ (match[1]),
    version: [Number(match[2]), Number(match[3]), Number(match[4])],
    pre: match[5] ?? '',
  };
}

/**
 * Compares the lowest versions of two parsed specifiers.
 * @param {NonNullable<ReturnType<typeof parseSpec>>} a
 * @param {NonNullable<ReturnType<typeof parseSpec>>} b
 */
function compare(a, b) {
  for (let index = 0; index < 3; index += 1) {
    const difference = (a.version[index] ?? 0) - (b.version[index] ?? 0);
    if (difference !== 0) return difference;
  }
  // A prerelease is lower than its release.
  if (a.pre === b.pre) return 0;
  if (a.pre === '') return 1;
  if (b.pre === '') return -1;
  return a.pre < b.pre ? -1 : 1;
}

/**
 * The version the users of a dependency share: the newest they declare, when
 * they agree on the operator and the major; a recorded choice when not.
 * @param {string} name
 * @param {string[]} specs every user's specifier
 * @param {Record<string, string>} [crossMajor]
 * @returns {{ spec: string } | { problem: string }}
 */
export function chooseVersion(name, specs, crossMajor = CROSS_MAJOR) {
  const parsed = specs.map((spec) => ({ spec, parsed: parseSpec(spec) }));
  const unreadable = parsed.filter((entry) => entry.parsed === undefined);
  if (unreadable.length > 0) {
    return {
      problem: `${name}: ${unreadable.map((entry) => entry.spec).join(', ')} is not a plain version or range the catalog can compare.`,
    };
  }
  const versions =
    /** @type {{ spec: string; parsed: NonNullable<ReturnType<typeof parseSpec>> }[]} */ (parsed);
  const majors = new Set(versions.map((entry) => entry.parsed.version[0]));
  const operators = new Set(versions.map((entry) => entry.parsed.operator));
  if (majors.size > 1 || operators.size > 1) {
    const recorded = crossMajor[name];
    if (recorded !== undefined) return { spec: recorded };
    return {
      problem: `${name}: its users declare ${[...new Set(specs)].join(', ')}. Move them to one version (checked with each user's typecheck and tests) and record it in CROSS_MAJOR (scripts/catalog.mjs).`,
    };
  }
  const newest = versions.reduce((best, entry) =>
    compare(entry.parsed, best.parsed) > 0 ? entry : best,
  );
  return { spec: newest.spec };
}

/**
 * @typedef {{ dir: string; manifest: Record<string, unknown> }} Importer
 *   `dir`: the folder ('' for the root)
 */

/**
 * Whether a package is an Expo app (it depends on `expo`): `expo install`
 * decides the versions of its native dependencies, not the catalog.
 * @param {Record<string, unknown>} manifest
 */
function isExpoApp(manifest) {
  const deps = /** @type {Record<string, string> | undefined} */ (manifest['dependencies']);
  return deps !== undefined && Object.hasOwn(deps, 'expo');
}

/**
 * Whether `name` stays out of the catalog for the package with `manifest`.
 * @param {string} name
 * @param {Record<string, unknown>} manifest
 */
export function keptOut(name, manifest) {
  if (
    Object.keys(KEPT_OUT).some((entry) =>
      entry.endsWith('/') ? name.startsWith(entry) : name === entry,
    )
  ) {
    return true;
  }
  if (!isExpoApp(manifest)) return false;
  return (
    MOBILE_KEPT_OUT.includes(name) ||
    name === 'expo' ||
    name.startsWith('expo-') ||
    name.startsWith('@expo/') ||
    name.startsWith('@react-native/') ||
    name.startsWith('react-native-') ||
    name === 'eslint-config-expo' ||
    name === 'jest-expo' ||
    name === '@sentry/react-native'
  );
}

/**
 * The users of each dependency that can share it: importer folder and
 * specifier, for every name two or more importers declare (catalog: entries
 * included, with the catalog's specifier).
 * @param {Importer[]} importers
 * @param {Record<string, string>} catalog
 * @returns {Map<string, { dir: string; field: string; spec: string }[]>}
 */
export function sharedDependencies(importers, catalog) {
  /** @type {Map<string, { dir: string; field: string; spec: string }[]>} */
  const users = new Map();
  for (const { dir, manifest } of importers) {
    for (const field of FIELDS) {
      const deps = /** @type {Record<string, string> | undefined} */ (manifest[field]);
      for (const [name, declared] of Object.entries(deps ?? {})) {
        if (declared.startsWith('workspace:') || keptOut(name, manifest)) continue;
        const spec = declared === 'catalog:' ? (catalog[name] ?? declared) : declared;
        users.set(name, [...(users.get(name) ?? []), { dir, field, spec }]);
      }
    }
  }
  return new Map([...users].filter(([, list]) => new Set(list.map((user) => user.dir)).size > 1));
}

/**
 * What is wrong with the catalog: a shared dependency a package declares by
 * itself, a catalog entry no package uses, a `catalog:` with no entry.
 * @param {Importer[]} importers
 * @param {Record<string, string>} catalog
 * @returns {string[]}
 */
export function catalogProblems(importers, catalog) {
  /** @type {string[]} */
  const problems = [];
  for (const [name, users] of sharedDependencies(importers, catalog)) {
    const own = users.filter(({ dir, field }) => {
      const manifest = importers.find((importer) => importer.dir === dir)?.manifest;
      return /** @type {Record<string, string>} */ (manifest?.[field] ?? {})[name] !== 'catalog:';
    });
    if (own.length > 0) {
      problems.push(
        `${name}: used by ${users.map(({ dir }) => dir || 'the root').join(', ')}, but ${own.map(({ dir, spec }) => `${dir || 'the root'} (${spec})`).join(', ')} declares its own version. Use "catalog:" (node scripts/catalog.mjs --write).`,
      );
    }
  }
  const used = new Set();
  for (const { dir, manifest } of importers) {
    for (const field of FIELDS) {
      const deps = /** @type {Record<string, string> | undefined} */ (manifest[field]);
      for (const [name, declared] of Object.entries(deps ?? {})) {
        if (declared !== 'catalog:') continue;
        used.add(name);
        if (catalog[name] === undefined) {
          problems.push(
            `${dir || 'package.json'}: ${name} is "catalog:", but the catalog has no ${name}.`,
          );
        }
      }
    }
  }
  for (const name of Object.keys(catalog)) {
    if (!used.has(name)) {
      problems.push(`pnpm-workspace.yaml: the catalog's ${name} is used by no package. Remove it.`);
    }
  }
  return problems;
}

/**
 * The catalog every shared dependency moves to, and the problems that stop
 * one from moving.
 * @param {Importer[]} importers
 * @param {Record<string, string>} catalog the current one
 * @returns {{ catalog: Record<string, string>; problems: string[] }}
 */
export function planCatalog(importers, catalog) {
  /** @type {Record<string, string>} */
  const next = {};
  /** @type {string[]} */
  const problems = [];
  for (const [name, users] of sharedDependencies(importers, catalog)) {
    const choice = chooseVersion(
      name,
      users.map(({ spec }) => spec),
    );
    if ('problem' in choice) problems.push(choice.problem);
    else next[name] = choice.spec;
  }
  return {
    catalog: Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b))),
    problems,
  };
}

/**
 * pnpm-workspace.yaml with its `catalog:` block replaced by `catalog`
 * (inserted after `packages:` when there is none).
 * @param {string} text
 * @param {Record<string, string>} catalog
 */
export function writeCatalogBlock(text, catalog) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^catalog:\s*$/.test(line));
  const entries = Object.entries(catalog).map(
    ([name, spec]) => `  ${/^[@]/.test(name) ? `'${name}'` : name}: ${spec}`,
  );
  const block = [
    '# Every dependency two or more packages use, at one version: each',
    '# package.json declares it as `catalog:` (scripts/catalog.mjs; pnpm deps:check',
    '# fails on a shared dependency declared apart). Expo-managed versions of the',
    '# mobile app stay in its own package.json (scripts/catalog.mjs).',
    'catalog:',
    ...entries,
  ];
  if (start !== -1) {
    let end = start + 1;
    while (end < lines.length && /^\s+\S/.test(lines[end] ?? '')) end += 1;
    // The comment block right above it is the catalog's too.
    let from = start;
    while (from > 0 && /^#/.test(lines[from - 1] ?? '')) from -= 1;
    lines.splice(from, end - from, ...block);
    return lines.join('\n');
  }
  const packages = lines.findIndex((line) => /^packages:\s*$/.test(line));
  let after = packages + 1;
  while (after < lines.length && /^\s+-/.test(lines[after] ?? '')) after += 1;
  lines.splice(after, 0, '', ...block);
  return lines.join('\n');
}

/** Every importer of the workspace: the root and each package. */
function readImporters() {
  return [
    { dir: '', file: new URL('package.json', ROOT) },
    ...workspacePackages().map(({ dir }) => ({ dir, file: new URL(`${dir}/package.json`, ROOT) })),
  ].map(({ dir, file }) => ({
    dir,
    file,
    manifest: /** @type {Record<string, unknown>} */ (JSON.parse(readFileSync(file, 'utf8'))),
  }));
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const workspaceFile = new URL('pnpm-workspace.yaml', ROOT);
  const workspace = readFileSync(workspaceFile, 'utf8');
  const current = /** @type {Record<string, string>} */ (
    parseWorkspaceYaml(workspace).catalog ?? {}
  );
  const importers = readImporters();
  if (!process.argv.includes('--write')) {
    const problems = catalogProblems(importers, current);
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) process.exit(1);
    console.log(`Catalog OK: ${String(Object.keys(current).length)} shared dependencies.`);
  } else {
    const { catalog, problems } = planCatalog(importers, current);
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) process.exit(1);
    writeFileSync(workspaceFile, writeCatalogBlock(workspace, catalog));
    for (const { file, manifest } of importers) {
      for (const field of FIELDS) {
        const deps = /** @type {Record<string, string> | undefined} */ (manifest[field]);
        for (const name of Object.keys(deps ?? {})) {
          if (deps && catalog[name] !== undefined && !keptOut(name, manifest)) {
            deps[name] = 'catalog:';
          }
        }
      }
      writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
    }
    console.log(
      `Catalog written: ${String(Object.keys(catalog).length)} shared dependencies. Run \`pnpm install\`, then each package's typecheck and tests.`,
    );
  }
}
