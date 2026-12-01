// `pnpm connector:check`: Audit Hub's connectors against this repository's own
// product apps (docs/audit/adr/0017, which replaced the pinned example
// projects of docs/audit/adr/0010). In a throwaway copy of the repository, as
// it is on disk, each connector is installed the way `pnpm connector add`
// installs it in a project created from Prometeo (which wires the API's
// environment schema, module and public route), the integration points left
// that are mechanical are done (the contract exported again and the
// clients' types generated from it; the web app's zod, the Expo app's
// expo-crypto), and every app a connector went into must then pass its own
// gates there, with its own thresholds: its lint (when it has a lint
// script), its typecheck and its tests with coverage. With --integration,
// the API's integration suite too (a PostgreSQL server: DATABASE_URL, as for
// `pnpm test:integration`).
//
//   node scripts/connector-check.mjs [--kind api,spa,expo] [--integration] [--keep]
//
// Only the kinds whose app this repository has are checked (a project keeps
// the apps of its profile). What is left to a project by hand (the flows it
// records, the device apps' screens and links: docs/audit/connection-guide.md)
// is not wired here: the connector's own integration spec in the API
// (src/audit/audit.int.spec.ts) needs the flows, so --integration fails until
// the product API records them. Exits 1 when a step fails, after running the
// others, with a summary of every step.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { API_WIRING_MARK, PRODUCT } from './connector.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The product app each kind of connector goes into, from the repository's root. */
export const APPS = Object.freeze({
  api: PRODUCT.api,
  spa: PRODUCT.web,
  expo: PRODUCT.mobile,
});

/** Each app's workspace package: an app is named after its folder (docs/monorepo.md). */
const PACKAGES = Object.freeze({
  api: basename(APPS.api),
  spa: basename(APPS.spa),
  expo: basename(APPS.expo),
});

/** @typedef {keyof typeof APPS} KindName */

/**
 * The kinds to check: those asked for (all by default) whose app the
 * repository at `root` has.
 * @param {string} root
 * @param {string | undefined} asked  Comma-separated kinds.
 * @returns {KindName[]}
 */
export function kindsToCheck(root, asked) {
  const names = asked === undefined ? Object.keys(APPS) : asked.split(',').map((k) => k.trim());
  for (const name of names) {
    if (!(name in APPS))
      throw new Error(`Unknown kind ${name}: one of ${Object.keys(APPS).join(', ')}`);
  }
  return /** @type {KindName[]} */ (names).filter((name) =>
    existsSync(join(root, APPS[name], 'package.json')),
  );
}

/**
 * Copies the repository's files as they are on disk (tracked, and untracked
 * but not ignored: never node_modules, builds or local .env files) to `to`.
 * @param {string} from
 * @param {string} to
 */
export function copyRepository(from, to) {
  const listed = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      cwd: from,
      encoding: 'utf8',
    },
  );
  if (listed.status !== 0) throw new Error(`git ls-files failed in ${from}: ${listed.stderr}`);
  for (const file of new Set(listed.stdout.split('\0').filter((path) => path !== ''))) {
    const source = join(from, file);
    // Listed by the index but deleted on disk: the copy is what is on disk.
    if (!existsSync(source) && !isLink(source)) continue;
    const target = join(to, file);
    mkdirSync(dirname(target), { recursive: true });
    if (isLink(source)) symlinkSync(readlinkSync(source), target);
    else copyFileSync(source, target);
  }
}

function isLink(/** @type {string} */ path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * The web app's package.json with zod among its development dependencies (the
 * contract's types and specs; the bundle gets none of it), at the range the
 * contract declares. Undefined when it has zod already.
 * @param {string} webPackage  The web app's package.json, its text.
 * @param {string} contractPackage  packages/audit-contract/package.json's text.
 */
export function withZod(webPackage, contractPackage) {
  const web = JSON.parse(webPackage);
  if (web.dependencies?.zod !== undefined || web.devDependencies?.zod !== undefined) {
    return undefined;
  }
  const range = JSON.parse(contractPackage).dependencies?.zod;
  if (typeof range !== 'string') throw new Error('packages/audit-contract declares no zod');
  const devDependencies = Object.fromEntries(
    Object.entries({ ...web.devDependencies, zod: range }).sort(([a], [b]) => a.localeCompare(b)),
  );
  return `${JSON.stringify({ ...web, devDependencies }, null, 2)}\n`;
}

/**
 * The range of an Expo SDK module for the app's SDK: `~<major>.0.0` from its
 * `expo` dependency (the modules share the SDK's major version).
 * @param {string} appPackage  The Expo app's package.json, its text.
 */
export function sdkRange(appPackage) {
  const expo = JSON.parse(appPackage).dependencies?.expo;
  const major = typeof expo === 'string' ? /(\d+)\./.exec(expo)?.[1] : undefined;
  if (major === undefined) throw new Error("The Expo app's package.json declares no expo version");
  return `~${major}.0.0`;
}

/**
 * @typedef {object} Step
 * @property {string} kind
 * @property {string} name
 * @property {boolean} ok
 */

function main() {
  const { values } = parseArgs({
    options: {
      kind: { type: 'string' },
      integration: { type: 'boolean', default: false },
      keep: { type: 'boolean', default: false },
    },
  });
  const kinds = kindsToCheck(ROOT, values.kind);
  if (kinds.length === 0) {
    console.log(
      `No product app to check a connector against (${Object.values(PRODUCT).join(', ')}).`,
    );
    return;
  }
  const work = mkdtempSync(join(tmpdir(), 'connector-check-'));
  console.log(`Checking ${kinds.join(', ')} in ${work}`);
  /** @type {Step[]} */
  const steps = [];
  // Settings the API's commands validate at boot (the copy has no .env): a
  // throwaway secret, a database URL nothing connects to but --integration.
  const env = {
    ...process.env,
    HUSKY: '0',
    CI: process.env.CI ?? 'true',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://check:check@127.0.0.1:1/check',
  };
  /**
   * @param {string} kind
   * @param {string} name
   * @param {string} command
   * @param {string[]} args
   * @param {Record<string, string>} [extra]  More environment, for this command only.
   */
  const run = (kind, name, command, args, extra = {}) => {
    console.log(`\n=== [${kind}] ${name}: ${[command, ...args].join(' ')}`);
    const { status, error } = spawnSync(command, args, {
      cwd: work,
      env: { ...env, ...extra },
      stdio: 'inherit',
    });
    const ok = status === 0 && error === undefined;
    steps.push({ kind, name, ok });
    return ok;
  };
  const connector = (/** @type {string} */ kind, /** @type {string} */ target) =>
    run(kind, 'connector add', process.execPath, [
      join(ROOT, 'scripts/connector.mjs'),
      'add',
      '--target',
      join(work, target),
      '--kind',
      kind,
    ]);
  const read = (/** @type {string} */ path) => readFileSync(join(work, path), 'utf8');
  /** `pnpm connector add` wired the API's integration points (wireProject). */
  const wired = () => {
    const ok = read(`${APPS.api}/src/env/env.schema.ts`).includes(API_WIRING_MARK);
    if (!ok) console.error('connector add left the API unwired: its integration points moved.');
    steps.push({ kind: 'api', name: 'integration points', ok });
    return ok;
  };

  try {
    copyRepository(ROOT, work);
    if (!run('all', 'install', 'pnpm', ['install', '--frozen-lockfile', '--prefer-offline'])) {
      throw new Error('The copy did not install.');
    }

    // Installed first, each where `pnpm connector add` puts it: the API's at
    // the root (into the product API), the others in their app.
    const added = Object.fromEntries(
      kinds.map((kind) => [kind, connector(kind, kind === 'api' ? '.' : APPS[kind])]),
    );
    // The dependencies the device connectors bring (their next steps).
    let reinstall = false;
    if (added.spa === true) {
      const next = withZod(
        read(`${APPS.spa}/package.json`),
        read('packages/audit-contract/package.json'),
      );
      if (next !== undefined) {
        writeFileSync(join(work, APPS.spa, 'package.json'), next);
        reinstall = true;
      }
    }
    if (reinstall)
      run('spa', 'install zod', 'pnpm', ['install', '--prefer-offline', '--no-frozen-lockfile']);
    if (added.expo === true) {
      // A native module of the app's Expo SDK (needs the registry). Its
      // newest version within the SDK that the supply-chain settings accept
      // (`expo install` asks for the newest one, which may be too recent for
      // minimumReleaseAge: never bypassed).
      run('expo', 'add expo-crypto', 'pnpm', [
        '--filter',
        PACKAGES.expo,
        'add',
        `expo-crypto@${sdkRange(read(`${APPS.expo}/package.json`))}`,
      ]);
    }

    // The API's routes reach the contract, and the clients' types follow it.
    if (added.api === true && wired()) {
      // The export boots the app's module graph: a valid environment.
      run('api', 'contract', 'pnpm', ['--filter', PACKAGES.api, 'openapi:export'], {
        NODE_ENV: 'development',
      });
      if (existsSync(join(work, APPS.spa, 'package.json'))) {
        run('spa', 'client types', 'pnpm', ['--filter', PACKAGES.spa, 'api:types']);
      }
      if (existsSync(join(work, APPS.expo, 'package.json'))) {
        run('expo', 'client types', 'pnpm', ['--filter', PACKAGES.expo, 'api:types']);
      }
    }

    // Each app's own gates, with its own thresholds: its lint too when it
    // has a script of its own (the adapters are linted nowhere else).
    for (const kind of kinds) {
      if (added[kind] !== true) continue;
      const scripts = JSON.parse(read(`${APPS[kind]}/package.json`)).scripts ?? {};
      if (scripts.lint !== undefined)
        run(kind, 'lint', 'pnpm', ['--filter', PACKAGES[kind], 'lint']);
      run(kind, 'typecheck', 'pnpm', ['--filter', PACKAGES[kind], 'typecheck']);
      run(kind, 'tests with coverage', 'pnpm', ['--filter', PACKAGES[kind], 'test:coverage']);
    }
    if (values.integration && added.api === true) {
      run('api', 'integration', 'pnpm', ['--filter', PACKAGES.api, 'test:integration']);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    steps.push({ kind: 'all', name: 'setup', ok: false });
  } finally {
    if (values.keep) console.log(`\nKept: ${work}`);
    else rmSync(work, { recursive: true, force: true });
  }

  console.log('\nConnector check:');
  for (const step of steps) {
    console.log(`  ${step.ok ? 'ok  ' : 'FAIL'} [${step.kind}] ${step.name}`);
  }
  if (steps.some((step) => !step.ok)) process.exit(1);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
