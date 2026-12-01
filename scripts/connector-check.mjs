// `pnpm connector:check`: Audit Hub's connectors against this repository's own
// product apps (docs/audit/adr/0017, which replaced the pinned example
// projects of docs/audit/adr/0010). In a throwaway copy of the repository, as
// it is on disk, each connector is installed the way `pnpm connector add`
// installs it in a project created from Prometeo, the integration points its
// next steps name that are mechanical are wired (the API's environment
// schema, module and public route; the contract exported again and the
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
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The product app each kind of connector goes into, from the repository's root. */
export const APPS = /** @type {const} */ ({
  api: 'apps/api',
  spa: 'apps/web',
  expo: 'apps/mobile',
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
 * `text` with `insertion` put right after (or before) the first `anchor`
 * found from `from` on; an anchor that is not there is an integration point
 * that moved: say where, never guess.
 * @param {{ text: string; file: string; anchor: string; insertion: string; before?: boolean; from?: string }} edit
 */
export function insertAt({ text, file, anchor, insertion, before = false, from }) {
  const start = from === undefined ? 0 : text.indexOf(from);
  const at = start === -1 ? -1 : text.indexOf(anchor, start);
  if (at === -1) {
    throw new Error(
      `${file}: no ${JSON.stringify(anchor)}${from === undefined ? '' : ` after ${JSON.stringify(from)}`}. The integration point moved: update scripts/connector-check.mjs and docs/audit/connection-guide.md.`,
    );
  }
  const index = before ? at : at + anchor.length;
  return `${text.slice(0, index)}${insertion}${text.slice(index)}`;
}

/**
 * The API connector's mechanical integration points (`pnpm connector add`
 * prints them): its variables in the environment schema, its module after
 * MailModule, its webhook route among the public ones of the contract spec.
 * Answers the edited files: path → content.
 * @param {(path: string) => string} read  A file of the repository, by its path.
 * @returns {Map<string, string>}
 */
export function wireApi(read) {
  /** @type {Map<string, string>} */
  const files = new Map();
  const schemaPath = 'apps/api/src/env/env.schema.ts';
  let schema = read(schemaPath);
  schema = insertAt({
    text: schema,
    file: schemaPath,
    anchor: "import { z } from 'zod';\n",
    insertion: "import { AUDIT_ENV_SHAPE, checkAuditEnv } from '../audit/audit-env.js';\n",
  });
  schema = insertAt({
    text: schema,
    file: schemaPath,
    from: 'export const EnvSchema',
    anchor: '\n  })\n  .superRefine((values, ctx) => {\n',
    insertion:
      '\n    // Audit Hub connector (docs/audit/connection-guide.md): unset, it is off.\n    ...AUDIT_ENV_SHAPE,',
    before: true,
  });
  schema = insertAt({
    text: schema,
    file: schemaPath,
    from: 'export const EnvSchema',
    anchor: '  .superRefine((values, ctx) => {\n',
    insertion: '    checkAuditEnv(values, ctx);\n',
  });
  files.set(schemaPath, schema);

  const modulePath = 'apps/api/src/app.module.ts';
  let module = read(modulePath);
  if (!module.includes("import { env } from './env/env.js';")) {
    throw new Error(
      `${modulePath}: no import of env. The integration point moved: update scripts/connector-check.mjs.`,
    );
  }
  module = insertAt({
    text: module,
    file: modulePath,
    anchor: "import { AuthModule } from './auth/auth.module.js';\n",
    insertion:
      "import { auditConfigFromEnv } from './audit/audit-env.js';\nimport { AuditModule } from './audit/audit.module.js';\n",
    before: true,
  });
  module = insertAt({
    text: module,
    file: modulePath,
    anchor: '    MailModule,\n',
    insertion:
      '    // Audit Hub connector (docs/audit/connection-guide.md); off without its\n    // variables. After PrismaModule: its forwarder stops before the pool closes.\n    AuditModule.forRoot(auditConfigFromEnv(env)),\n',
  });
  files.set(modulePath, module);

  const specPath = 'apps/api/src/openapi/openapi.spec.ts';
  files.set(
    specPath,
    insertAt({
      text: read(specPath),
      file: specPath,
      anchor: 'const PUBLIC_ROUTES = new Set([\n',
      insertion:
        "    // Audit Hub's webhooks: signed with Audit Hub's key instead (src/audit).\n    'POST /api/audit/webhooks',\n",
    }),
  );
  return files;
}

/**
 * The web app's package.json with zod among its development dependencies (the
 * contract's types and specs; the bundle gets none of it), at the range the
 * contract declares. Undefined when it has zod already.
 * @param {string} webPackage  apps/web/package.json's text.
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
 * @param {string} appPackage  apps/mobile/package.json's text.
 */
export function sdkRange(appPackage) {
  const expo = JSON.parse(appPackage).dependencies?.expo;
  const major = typeof expo === 'string' ? /(\d+)\./.exec(expo)?.[1] : undefined;
  if (major === undefined) throw new Error('apps/mobile declares no expo version');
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
    console.log('No product app to check a connector against (apps/api, apps/web, apps/mobile).');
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
  const apply = (/** @type {string} */ kind, /** @type {() => Map<string, string>} */ edits) => {
    try {
      for (const [path, content] of edits()) writeFileSync(join(work, path), content);
      steps.push({ kind, name: 'integration points', ok: true });
      return true;
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      steps.push({ kind, name: 'integration points', ok: false });
      return false;
    }
  };

  try {
    copyRepository(ROOT, work);
    if (!run('all', 'install', 'pnpm', ['install', '--frozen-lockfile', '--prefer-offline'])) {
      throw new Error('The copy did not install.');
    }

    // Installed first, each where `pnpm connector add` puts it: the API's at
    // the root (apps/api), the others in their app.
    const added = Object.fromEntries(
      kinds.map((kind) => [kind, connector(kind, kind === 'api' ? '.' : APPS[kind])]),
    );
    // The dependencies the device connectors bring (their next steps).
    let reinstall = false;
    if (added.spa === true) {
      const next = withZod(
        read('apps/web/package.json'),
        read('packages/audit-contract/package.json'),
      );
      if (next !== undefined) {
        writeFileSync(join(work, 'apps/web/package.json'), next);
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
        'mobile',
        'add',
        `expo-crypto@${sdkRange(read('apps/mobile/package.json'))}`,
      ]);
    }

    // The API's routes reach the contract, and the clients' types follow it.
    if (added.api === true && apply('api', () => wireApi(read))) {
      // The export boots the app's module graph: a valid environment.
      run('api', 'contract', 'pnpm', ['--filter', 'api', 'openapi:export'], {
        NODE_ENV: 'development',
      });
      if (existsSync(join(work, APPS.spa, 'package.json'))) {
        run('spa', 'client types', 'pnpm', ['--filter', 'web', 'api:types']);
      }
      if (existsSync(join(work, APPS.expo, 'package.json'))) {
        run('expo', 'client types', 'pnpm', ['--filter', 'mobile', 'api:types']);
      }
    }

    // Each app's own gates, with its own thresholds: its lint too when it
    // has a script of its own (the adapters are linted nowhere else).
    /** @type {Record<KindName, string>} */
    const packages = { api: 'api', spa: 'web', expo: 'mobile' };
    for (const kind of kinds) {
      if (added[kind] !== true) continue;
      const scripts = JSON.parse(read(`${APPS[kind]}/package.json`)).scripts ?? {};
      if (scripts.lint !== undefined)
        run(kind, 'lint', 'pnpm', ['--filter', packages[kind], 'lint']);
      run(kind, 'typecheck', 'pnpm', ['--filter', packages[kind], 'typecheck']);
      run(kind, 'tests with coverage', 'pnpm', ['--filter', packages[kind], 'test:coverage']);
    }
    if (values.integration && added.api === true) {
      run('api', 'integration', 'pnpm', ['--filter', 'api', 'test:integration']);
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
