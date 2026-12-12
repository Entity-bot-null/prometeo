// `pnpm connector`: installs an Audit Hub connector into a project created
// from Prometeo (or from the former web and app templates), as source
// (docs/audit/adr/0009), and keeps it up to date.
//
//   pnpm connector add    --target <project> [--kind api|spa|expo]
//   pnpm connector status --target <project> [--kind api|spa|expo] [--check]
//   pnpm connector diff   --target <project> [--kind api|spa|expo]
//   pnpm connector update --target <project> [--kind api|spa|expo]
//   pnpm connector migration --target <project>
//
// The API's connector goes to the project's root (it writes into the product
// API's folder); the SPA's and the Expo app's each go to their app's
// directory, with a manifest of their own. A project created from Prometeo
// may be named by its root for every kind: --kind spa and --kind expo find
// the web app and the Expo app there (resolveTarget). Any other directory is
// the app itself, such as a project from the former app template, its Expo
// app at the root. Where each app is in a project created from Prometeo is
// the registry's (tooling/prometeo/targets.mjs: PRODUCT below), so this file
// names none of them.
//
// `add` copies the connector and the contract it is built on, creates the
// project's adapters once (for the API host.ts, audit.wiring.ts,
// app-catalog.ts; for the app src/api/audit.ts, src/lib/storage/auditQueue.ts,
// audit.wiring.ts: then the project's own code), adds the API connector's
// models to the Prisma schema and, when the project's dependencies are
// installed, writes their migration. It records what it installed in audit-connector.json (the
// version, each file's SHA-256) and a pristine copy of each file under
// .audit-connector/, which `update` merges against: a file the project left
// alone is replaced, a file it edited gets a three-way merge (git
// merge-file), with conflict markers where both sides changed. Adapters are
// never touched after `add`; `status` says when their template changed.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { TARGETS } from '../tooling/prometeo/targets.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The product apps' folders in a project created from Prometeo (and in one
 * from the former web and app templates, which had them there too), from
 * the target registry: the apps of the product API, the web app and the Expo
 * app. A project keeps the registry whatever its profile, so an Audit Hub
 * instance installs connectors into product projects as well.
 */
export const PRODUCT = Object.freeze({
  api: `apps/${TARGETS.api.apps[0] ?? ''}`,
  web: `apps/${TARGETS.web.apps[0] ?? ''}`,
  mobile: `apps/${TARGETS.mobile.apps[0] ?? ''}`,
});

export const MANIFEST = 'audit-connector.json';
/**
 * The contract's generator of the published JSON Schema and its drift check
 * against packages/audit-contract/schema/: Audit Hub's, nothing a project runs.
 */
export const HUB_ONLY_CONTRACT_FILES = ['json-schemas.ts', 'json-schemas.spec.ts'];
export const PRISTINE_DIR = '.audit-connector';

/**
 * The part of the contract the Expo connector uses, with the specs that
 * cover it: the app's coverage counts every file under src/, so it gets no
 * module it does not import. Each imports only the others (connector.test.mjs).
 */
export const EXPO_CONTRACT_FILES = [
  'account-api.spec.ts',
  'account-api.ts',
  'canonical-json.spec.ts',
  'canonical-json.ts',
  'connector-api.ts',
  'event.spec.ts',
  'event.ts',
  'patterns.ts',
  'testing/events.ts',
  'unicode.spec.ts',
  'unicode.ts',
  'uuidv7.spec.ts',
  'uuidv7.ts',
  'version.ts',
];

/** The SPA connector's part: the event's types and UUIDv7, with their specs. */
export const SPA_CONTRACT_FILES = EXPO_CONTRACT_FILES.filter(
  (file) => !file.startsWith('account-api') && !file.startsWith('connector-api'),
);

/**
 * @typedef {object} Kind
 * @property {string} connector  The package's name.
 * @property {string} packageDir The package, from Audit Hub's root.
 * @property {string} source     Its installed sources, from the package.
 * @property {string} target     Where they go, from the project's root.
 * @property {string[]} doubles  The package's test doubles of the adapters: not installed.
 * @property {string} adapters   The adapters' templates, from the package: their src/ maps onto…
 * @property {string} adaptersRoot …this directory of the project ('' for its root).
 * @property {string} contractTarget Where the contract goes, from the project's root.
 * @property {string[]} [contractFiles] The contract files it gets; all but the hub's own when absent.
 * @property {boolean} [extensionless] A bundler-resolved app (Expo, the SPA): imports without
 *   their .js extension, and an index of the contract files it got.
 * @property {boolean} [jestSpecs] Specs run under Jest (Expo): without their vitest import.
 * @property {string} [schema]   The project's Prisma schema, from its root.
 * @property {string} [app]      Where the app is in a project created from Prometeo, when the
 *   connector installs into the app's directory rather than the project's root.
 * @property {OptionalPart[]} [optional] Parts of the product some adapters need.
 */

/**
 * A part of the product that a project may not have (it dropped the app
 * that brings it): without it, the adapters that need it are not created,
 * and the package's alternatives for such a project are.
 * @typedef {object} OptionalPart
 * @property {string} needs      A file of the part, from the project's root.
 * @property {string[]} adapters The adapters that need it, from the project's root.
 * @property {string} otherwise  The alternatives, from the package: their src/ maps as the adapters' does.
 */

/** @type {Record<string, Kind>} */
export const KINDS = {
  api: {
    connector: '@prometeo/audit-nestjs',
    packageDir: 'packages/audit-nestjs',
    source: 'src/audit',
    target: `${PRODUCT.api}/src/audit`,
    doubles: ['host.ts', 'audit.wiring.ts', 'app-catalog.ts'],
    adapters: 'install/api',
    adaptersRoot: PRODUCT.api,
    contractTarget: `${PRODUCT.api}/src/audit/contract`,
    schema: `${PRODUCT.api}/prisma/schema.prisma`,
    // "Was it you?" goes through the product's push outbox, which an API
    // without the mobile app has not: there, the adapter that turns it off.
    optional: [
      {
        needs: `${PRODUCT.api}/src/infrastructure/push/push.templates.ts`,
        adapters: [
          `${PRODUCT.api}/src/audit/audit.push.ts`,
          `${PRODUCT.api}/src/audit/audit.push.spec.ts`,
        ],
        otherwise: 'install/api-without-push',
      },
    ],
  },
  expo: {
    connector: '@prometeo/audit-expo',
    packageDir: 'packages/audit-expo',
    source: 'src/audit',
    target: 'src/lib/audit',
    doubles: [],
    adapters: 'install/app',
    adaptersRoot: '',
    contractTarget: 'src/lib/audit/contract',
    contractFiles: EXPO_CONTRACT_FILES,
    extensionless: true,
    jestSpecs: true,
    // Installed into the Expo app's own directory (--target <the Expo app>),
    // with a manifest of its own; at the root of a project from the former
    // app template, whose Expo app is there.
    app: PRODUCT.mobile,
  },
  // Installed into the web app's own directory (--target <the web app>), with
  // a manifest of its own: a project has its API's connector at its root.
  spa: {
    connector: '@prometeo/audit-web',
    packageDir: 'packages/audit-web',
    source: 'src/audit',
    target: 'src/audit',
    doubles: [],
    adapters: 'install/web',
    adaptersRoot: '',
    contractTarget: 'src/audit/contract',
    contractFiles: SPA_CONTRACT_FILES,
    extensionless: true,
    app: PRODUCT.web,
  },
};

/**
 * The directory a kind installs into, from the directory named: for a kind
 * installed into its app (spa, expo), the app's directory when `target` is
 * the root of a project created from Prometeo (it has <app>/package.json);
 * otherwise `target` itself, the app or the project as given.
 */
export function resolveTarget(/** @type {string} */ target, /** @type {string} */ kindName) {
  const app = KINDS[kindName]?.app;
  return app !== undefined && existsSync(join(target, app, 'package.json'))
    ? join(target, app)
    : target;
}

/**
 * A kind of connector this Audit Hub has. An Audit Hub embedded in a product
 * keeps the connectors of the product's own clients only
 * (tooling/prometeo/targets.mjs); one on its own has them all.
 * @param {string} kindName
 * @param {string} hub
 * @param {string} [where] Where the kind was read, for the message.
 * @returns {Kind}
 */
export function kindOf(kindName, hub, where = undefined) {
  const kind = KINDS[kindName];
  if (kind === undefined) {
    throw new Error(
      where === undefined
        ? `Unknown kind ${kindName}: one of ${Object.keys(KINDS).join(', ')}`
        : `Unknown kind ${kindName} in ${where}`,
    );
  }
  if (!existsSync(join(hub, kind.packageDir, 'package.json'))) {
    throw new Error(
      `This Audit Hub has no ${kindName} connector (${kind.packageDir}): embedded in a product, it keeps only the connectors of the product's own apps. Run \`pnpm connector\` from an Audit Hub that has it.`,
    );
  }
  return kind;
}

/**
 * @typedef {object} Manifest
 * @property {string} connector
 * @property {string} kind
 * @property {string} version
 * @property {number} contractVersion
 * @property {Record<string, string>} files     Installed file → SHA-256 as installed.
 * @property {Record<string, string>} adapters  Adapter → SHA-256 of its template when created.
 */

const sha256 = (/** @type {string | Buffer} */ content) =>
  createHash('sha256').update(content).digest('hex');

/** Every file under `dir`, relative to it, with "/" separators, sorted. */
export function walk(/** @type {string} */ dir) {
  /** @type {string[]} */
  const files = [];
  const visit = (/** @type {string} */ current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile()) files.push(relative(dir, path).split(sep).join('/'));
    }
  };
  visit(dir);
  return files.sort();
}

/** The package's version, and the contract's. */
function versions(/** @type {Kind} */ kind, /** @type {string} */ hub) {
  const pkg = JSON.parse(readFileSync(join(hub, kind.packageDir, 'package.json'), 'utf8'));
  const contract = readFileSync(join(hub, 'packages/audit-contract/src/version.ts'), 'utf8');
  const match = /export const CONTRACT_VERSION = (\d+);/.exec(contract);
  if (match === null)
    throw new Error('No CONTRACT_VERSION in packages/audit-contract/src/version.ts');
  return { version: String(pkg.version), contractVersion: Number(match[1]) };
}

/**
 * A contract file as an app built by a bundler (Metro, Vite) reads it:
 * relative imports without their .js extension; for Jest (`jest`), a spec
 * without its vitest import (Jest's globals are the same three).
 */
export function forBundler(
  /** @type {string} */ file,
  /** @type {string} */ content,
  /** @type {{ jest?: boolean }} */ options = { jest: true },
) {
  const text = content.replace(/(from '\.{1,2}\/[^']*?)\.js'/g, "$1'");
  return options.jest === true && file.endsWith('.spec.ts')
    ? text.replace(/^import \{[^}]*\} from 'vitest';\n/m, '')
    : text;
}

/** The index of a bundler kind's contract: the modules it got, one per file. */
function bundlerIndex(/** @type {readonly string[]} */ files) {
  const modules = files
    .filter((file) => !file.endsWith('.spec.ts') && !file.startsWith('testing/'))
    .map((file) => `export * from './${file.replace(/\.ts$/, '')}';`);
  return [
    '// The part of the integration contract (packages/audit-contract) the connector',
    '// uses, copied by `pnpm connector add`: one module per file, as in the package.',
    ...modules,
    '',
  ].join('\n');
}

/**
 * What a version installs: project path → content. The connector's sources
 * (without its test doubles and its contract shim), and the contract's
 * sources. For the API, the whole contract, whose index also exports the
 * Node.js part: the connector imports both through `./contract/index.js`.
 * For the app, its part of the contract, imported through `./contract`.
 */
export function payloadOf(/** @type {Kind} */ kind, /** @type {string} */ hub = ROOT) {
  /** @type {Map<string, string>} */
  const files = new Map();
  const source = join(hub, kind.packageDir, kind.source);
  for (const file of walk(source)) {
    if (kind.doubles.includes(file) || file.startsWith('contract/')) continue;
    files.set(`${kind.target}/${file}`, readFileSync(join(source, file), 'utf8'));
  }
  const contract = join(hub, 'packages/audit-contract/src');
  const contractFiles =
    kind.contractFiles ?? walk(contract).filter((file) => !HUB_ONLY_CONTRACT_FILES.includes(file));
  for (const file of contractFiles) {
    let content = readFileSync(join(contract, file), 'utf8');
    if (kind.extensionless === true) {
      content = forBundler(file, content, { jest: kind.jestSpecs === true });
    } else if (file === 'index.ts') {
      content = `${content.trimEnd()}\n// Added by pnpm connector: the connector imports the Node.js part from here too.\nexport * from './node/index.js';\n`;
    }
    files.set(`${kind.contractTarget}/${file}`, content);
  }
  if (kind.extensionless === true) {
    files.set(`${kind.contractTarget}/index.ts`, bundlerIndex(contractFiles));
  }
  return files;
}

/**
 * The adapters' templates: project path → content. For a project (`target`),
 * those its parts allow (KINDS' optional parts); without one, every template.
 */
export function adaptersOf(
  /** @type {Kind} */ kind,
  /** @type {string} */ hub = ROOT,
  /** @type {string | undefined} */ target = undefined,
) {
  const files = templatesIn(kind, join(hub, kind.packageDir, kind.adapters, 'src'));
  for (const part of kind.optional ?? []) {
    if (target === undefined || existsSync(join(target, part.needs))) continue;
    for (const file of part.adapters) files.delete(file);
    for (const [file, content] of templatesIn(
      kind,
      join(hub, kind.packageDir, part.otherwise, 'src'),
    )) {
      files.set(file, content);
    }
  }
  return files;
}

/** The templates under `dir` (an adapters' src/), by the project path each is created at. */
function templatesIn(/** @type {Kind} */ kind, /** @type {string} */ dir) {
  /** @type {Map<string, string>} */
  const files = new Map();
  for (const file of walk(dir)) {
    const path = [kind.adaptersRoot, 'src', file].filter((part) => part !== '').join('/');
    files.set(path, readFileSync(join(dir, file), 'utf8'));
  }
  return files;
}

const pristinePath = (/** @type {string} */ target, /** @type {string} */ file) =>
  join(target, PRISTINE_DIR, 'pristine', `${file}.orig`);

function write(/** @type {string} */ path, /** @type {string} */ content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

export function readManifest(/** @type {string} */ target) {
  const path = join(target, MANIFEST);
  if (!existsSync(path)) return undefined;
  return /** @type {Manifest} */ (JSON.parse(readFileSync(path, 'utf8')));
}

function writeManifest(/** @type {string} */ target, /** @type {Manifest} */ manifest) {
  writeFileSync(join(target, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
}

const BEGIN = '// audit-connector:begin';
const END = '// audit-connector:end';

/**
 * Adds the connector's models to the project's Prisma schema, once (between
 * markers). Answers the schema as it was, or undefined when they were there.
 */
export function addModels(
  /** @type {Kind} */ kind,
  /** @type {string} */ target,
  /** @type {string} */ hub = ROOT,
) {
  if (kind.schema === undefined) return undefined;
  const schemaPath = join(target, kind.schema);
  const schema = readFileSync(schemaPath, 'utf8');
  if (schema.includes(BEGIN)) return undefined;
  const models = readFileSync(
    join(hub, kind.packageDir, kind.adapters, 'prisma/audit-connector.prisma'),
    'utf8',
  );
  writeFileSync(schemaPath, `${withBackRelations(schema).trimEnd()}\n\n${models.trimEnd()}\n`);
  return schema;
}

/** The fields Prisma needs on the template's User for the connector's relations. */
const BACK_RELATIONS = ['auditSecurityPrompts AuditSecurityPrompt[]'];
/**
 * Values the connector adds to the project's enums, each line marked: the
 * push kind of "Was it you?" in the product's push outbox (PushKind, when the
 * project has one: a project without push notifications gets none).
 */
const ENUM_VALUES = [{ name: 'PushKind', value: 'security_prompt' }];
const LINE_MARK = '// audit-connector';

/**
 * The schema with the back-relation fields added to model User and the
 * connector's values to the project's enums, each line marked.
 */
export function withBackRelations(/** @type {string} */ schema) {
  const match = /^model User \{\n([\s\S]*?)^\}/m.exec(schema);
  if (match === null) throw new Error('No model User in the Prisma schema');
  const fields = BACK_RELATIONS.map((field) => `  ${field} ${LINE_MARK}`).join('\n');
  const end = match.index + match[0].length - 1;
  let next = `${schema.slice(0, end)}${fields}\n${schema.slice(end)}`;
  for (const { name, value } of ENUM_VALUES) {
    const found = new RegExp(`^enum ${name} \\{\\n[\\s\\S]*?^\\}`, 'm').exec(next);
    if (found === null) continue;
    const close = found.index + found[0].length - 1;
    next = `${next.slice(0, close)}  ${value} ${LINE_MARK}\n${next.slice(close)}`;
  }
  return next;
}

/**
 * What the expand-and-contract rule of a project's migrations
 * (scripts/check-migrations.mjs) wants of Prisma's SQL for the connector: an
 * enum value added only if it is not there yet (PostgreSQL cannot drop one),
 * and the reason right above each contract step the connector's updates take.
 */
const CONTRACT_REASONS = {
  'DROP TABLE "audit_push_tokens";':
    'connector 0.4.0 pushes "Was it you?" through the project\'s own devices and push outbox and reads audit_push_tokens no more; the release before it, until replaced, fails to register a phone there (logged; the app registers again at its next sign-in)',
};

/** Prisma's SQL for the connector's tables, as the project's migration rules want it. */
export function forMigrationRules(/** @type {string} */ sql) {
  return sql
    .replace(/^(ALTER TYPE "[^"]+" ADD VALUE) (?!IF NOT EXISTS)/gm, '$1 IF NOT EXISTS ')
    .split('\n')
    .flatMap((line) => {
      const reason = /** @type {Record<string, string>} */ (CONTRACT_REASONS)[line.trim()];
      return reason === undefined ? [line] : [`-- contract: ${reason}`, line];
    })
    .join('\n');
}

/** The schema without the connector: its models and its marked lines. */
export function withoutConnector(/** @type {string} */ schema) {
  const begin = schema.indexOf(BEGIN);
  const end = schema.indexOf(END);
  const models =
    begin === -1 || end === -1
      ? schema
      : `${schema.slice(0, begin).trimEnd()}\n${schema.slice(end + END.length).replace(/^\n/, '')}`;
  return models
    .split('\n')
    .filter((line) => !line.trimEnd().endsWith(LINE_MARK))
    .join('\n');
}

/**
 * The schema with this version's models: the block between the markers
 * replaced where it is, and the marked lines of model User written again.
 * Undefined when the schema has them already, as they are.
 */
export function withModelsOf(
  /** @type {Kind} */ kind,
  /** @type {string} */ schema,
  /** @type {string} */ hub = ROOT,
) {
  const begin = schema.indexOf(BEGIN);
  const end = schema.indexOf(END);
  if (begin === -1 || end === -1)
    throw new Error(`No connector models in ${kind.schema ?? 'the schema'}`);
  const models = readFileSync(
    join(hub, kind.packageDir, kind.adapters, 'prisma/audit-connector.prisma'),
    'utf8',
  ).trimEnd();
  const replaced = `${schema.slice(0, begin)}${models}${schema.slice(end + END.length)}`;
  const next = withBackRelations(
    replaced
      .split('\n')
      .filter((line) => !line.trimEnd().endsWith(LINE_MARK))
      .join('\n'),
  );
  return next === schema ? undefined : next;
}

/** The project's Prisma CLI, there once its dependencies are installed. */
function prismaOf(/** @type {Kind} */ kind, /** @type {string} */ target) {
  if (kind.schema === undefined) return undefined;
  const path = join(target, dirname(dirname(kind.schema)), 'node_modules/.bin/prisma');
  return existsSync(path) ? path : undefined;
}

/** A version's numbers, to compare: 0.10.0 after 0.9.0. */
const versionParts = (/** @type {string} */ version) => version.split('.').map(Number);

/** -1, 0 or 1, as `a` comes before, with, or after `b`. */
export function compareVersions(/** @type {string} */ a, /** @type {string} */ b) {
  const [left, right] = [versionParts(a), versionParts(b)];
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

/**
 * What Prisma's schema does not express (CHECK constraints, partial indexes),
 * one file per version that changed the tables (prisma/sql/<version>.sql), in
 * version order: every one for a new install, those after `from` for an update.
 */
export function extrasOf(
  /** @type {Kind} */ kind,
  /** @type {string} */ hub = ROOT,
  /** @type {string | undefined} */ from = undefined,
) {
  const dir = join(hub, kind.packageDir, kind.adapters, 'prisma/sql');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((name) => /^(\d+\.\d+\.\d+)\.sql$/.exec(name)?.[1])
    .filter((version) => version !== undefined)
    .filter((version) => from === undefined || compareVersions(version, from) > 0)
    .sort(compareVersions)
    .map((version) => readFileSync(join(dir, `${version}.sql`), 'utf8').trimEnd());
}

/**
 * The migration of the connector's tables: Prisma's SQL from the schema
 * `before` to the project's schema now (schema to schema, no database
 * needed), and the extras Prisma does not express. A new install
 * (`from` undefined) adds them all; an update from `from` adds what changed
 * since. Needs the project's dependencies; answers the migration's path, or
 * undefined when they are not installed.
 */
export function writeMigration(
  /** @type {Kind} */ kind,
  /** @type {string} */ target,
  /** @type {string} */ before,
  /** @type {string} */ hub = ROOT,
  /** @type {Date} */ now = new Date(),
  /** @type {string | undefined} */ from = undefined,
) {
  const prisma = prismaOf(kind, target);
  if (kind.schema === undefined || prisma === undefined) return undefined;
  const api = join(target, dirname(dirname(kind.schema)));
  const scratch = mkdtempSync(join(tmpdir(), 'audit-connector-'));
  try {
    const old = join(scratch, 'schema.prisma');
    writeFileSync(old, before);
    const sql = execFileSync(
      prisma,
      [
        'migrate',
        'diff',
        '--from-schema',
        old,
        '--to-schema',
        join(target, kind.schema),
        '--script',
      ],
      { cwd: api, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
    );
    const stamp = now.toISOString().replace(/\D/g, '').slice(0, 14);
    const name = from === undefined ? 'add_audit_connector' : 'update_audit_connector';
    const path = join(api, 'prisma/migrations', `${stamp}_${name}`, 'migration.sql');
    write(
      path,
      `${[forMigrationRules(sql).trimEnd(), ...extrasOf(kind, hub, from)].join('\n\n')}\n`,
    );
    return path;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/**
 * The migration of the connector's tables, for a project whose dependencies
 * were not installed at `add`: the schema before is the schema without the
 * connector's models.
 */
export function migration(
  /** @type {string} */ target,
  /** @type {string} */ hub = ROOT,
  /** @type {Date} */ now = new Date(),
) {
  const manifest = readManifest(target);
  if (manifest === undefined) throw new Error(`${target} has no connector (${MANIFEST})`);
  const kind = KINDS[manifest.kind];
  if (kind?.schema === undefined) throw new Error(`The ${manifest.kind} connector has no tables`);
  const schema = readFileSync(join(target, kind.schema), 'utf8');
  if (!schema.includes(BEGIN)) throw new Error(`No connector models in ${kind.schema}`);
  const before = withoutConnector(schema);
  const path = writeMigration(kind, target, before, hub, now);
  if (path === undefined)
    throw new Error("Install the project's dependencies first (pnpm install)");
  return path;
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
 * `text` with its first `anchor` replaced by `replacement`; an anchor that is
 * not there is an integration point that moved, as for insertAt.
 * @param {{ text: string; file: string; anchor: string; replacement: string }} edit
 */
export function replaceAt({ text, file, anchor, replacement }) {
  const at = text.indexOf(anchor);
  if (at === -1) {
    throw new Error(
      `${file}: no ${JSON.stringify(anchor)}. The integration point moved: update scripts/connector-check.mjs and docs/audit/connection-guide.md.`,
    );
  }
  return `${text.slice(0, at)}${replacement}${text.slice(at + anchor.length)}`;
}

/** The product API's authentication events port: an API from before it has none. */
export const AUTH_EVENTS_PORT = `${PRODUCT.api}/src/auth/auth-events.ts`;

/**
 * The API connector's mechanical integration points (`pnpm connector add`
 * prints them): its variables in the environment schema, its module after
 * MailModule, its webhook route among the public ones of the contract spec,
 * the push template of its "Was it you?" in the product's push outbox, and
 * its recorder of sign-ins and sign-outs as the API's AUTH_EVENTS.
 * Answers the edited files: path → content.
 * @param {(path: string) => string} read  A file of the repository, by its path.
 * @param {(path: string) => boolean} has  Whether the repository has a file: an API
 *   without push notifications (no mobile app) has no push templates to register,
 *   and one from before the authentication events port has no AUTH_EVENTS.
 * @returns {Map<string, string>}
 */
export function wireApi(read, has = () => true) {
  /** @type {Map<string, string>} */
  const files = new Map();
  const schemaPath = `${PRODUCT.api}/src/env/env.schema.ts`;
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

  const modulePath = `${PRODUCT.api}/src/app.module.ts`;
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

  const specPath = `${PRODUCT.api}/src/openapi/openapi.spec.ts`;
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
  // Sign-ins and sign-outs (src/auth/auth-events.ts): the connector's
  // recorder instead of the default that records nothing. The factory's type
  // holds the connector's shapes to the port's.
  if (has(AUTH_EVENTS_PORT)) {
    const authModulePath = `${PRODUCT.api}/src/auth/auth.module.ts`;
    let authModule = replaceAt({
      text: read(authModulePath),
      file: authModulePath,
      anchor: "import { AUTH_EVENTS, noAuthEvents } from './auth-events.js';\n",
      replacement:
        "import { AuditAuthEvents } from '../audit/auth-events.service.js';\nimport { AUTH_EVENTS, type AuthEvents } from './auth-events.js';\n",
    });
    authModule = replaceAt({
      text: authModule,
      file: authModulePath,
      anchor: '    { provide: AUTH_EVENTS, useValue: noAuthEvents },\n',
      replacement:
        "    // Audit Hub's connector records them (src/audit/auth-events.service.ts).\n    {\n      provide: AUTH_EVENTS,\n      useFactory: (events: AuditAuthEvents): AuthEvents => events,\n      inject: [AuditAuthEvents],\n    },\n",
    });
    files.set(authModulePath, authModule);
  }
  // "Was it you?" through the product's push outbox: its template for the
  // connector's push kind (security_prompt, added to PushKind with the models).
  const templatesPath = `${PRODUCT.api}/src/infrastructure/push/push.templates.ts`;
  if (!has(templatesPath)) return files;
  let templates = insertAt({
    text: read(templatesPath),
    file: templatesPath,
    anchor: "import type { PushKind } from '../../prisma/generated/client.js';\n",
    insertion: "import { securityPromptPush } from '../../audit/audit.push.js';\n",
    before: true,
  });
  templates = insertAt({
    text: templates,
    file: templatesPath,
    anchor: 'export const PUSH_TEMPLATE_REGISTRY: PushTemplates = {\n',
    insertion:
      '  // Audit Hub\'s connector: "Was it you?" (src/audit/audit.push.ts).\n  security_prompt: securityPromptPush,\n',
  });
  files.set(templatesPath, templates);
  return files;
}

/** In the environment schema once the API's integration points are wired. */
export const API_WIRING_MARK = 'AUDIT_ENV_SHAPE';

/** In the web app's main.tsx once the SPA connector is wired. */
export const WEB_WIRING_MARK = "import('./audit/audit.wiring')";

/**
 * The SPA connector's integration points in the web app of a project created
 * from Prometeo (`read` reads the web app's files): zod for the contract's
 * types and specs (a development dependency: the bundle gets none of it, at
 * the contract's range), the reporter started after the first render, and
 * the page's own events reported where only the page learns of them (a
 * refused return path, a session the server ended). Answers the edited
 * files: path → content.
 * @param {(path: string) => string} read
 * @param {string} hub Audit Hub's root, for the contract's zod range.
 * @returns {Map<string, string>}
 */
export function wireWeb(read, hub = ROOT) {
  /** @type {Map<string, string>} */
  const files = new Map();
  const pkg = JSON.parse(read('package.json'));
  if (pkg.dependencies?.zod === undefined && pkg.devDependencies?.zod === undefined) {
    const contract = JSON.parse(
      readFileSync(join(hub, 'packages/audit-contract/package.json'), 'utf8'),
    );
    const devDependencies = Object.fromEntries(
      Object.entries({ ...pkg.devDependencies, zod: contract.dependencies.zod }).sort(([a], [b]) =>
        a.localeCompare(b),
      ),
    );
    files.set('package.json', `${JSON.stringify({ ...pkg, devDependencies }, null, 2)}\n`);
  }
  const mainPath = 'src/main.tsx';
  files.set(
    mainPath,
    `${read(mainPath).trimEnd()}

// Audit Hub's reporter (src/audit), a lazy chunk of its own, after the first
// render: the page's own events go to the API's connector, which refuses
// them (404) while it is off (docs/audit/connection-guide.md#the-web-app).
${WEB_WIRING_MARK}
  .then((audit) => audit.startAudit())
  .catch((error: unknown) => {
    console.error('The audit reporter could not start', error);
  });
`,
  );
  const returnPath = 'src/auth/return-path.ts';
  const returnText = read(returnPath);
  const body = `export function returnPath(state: unknown): string {
  const from =
    typeof state === 'object' && state !== null && 'from' in state ? state.from : undefined;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}`;
  if (!returnText.includes(body)) {
    throw new Error(
      `${returnPath}: no returnPath as Prometeo has it. The integration point moved: update scripts/connector.mjs and docs/audit/connection-guide.md.`,
    );
  }
  files.set(
    returnPath,
    `import { reportAudit } from '../audit/report';

// The guard reads the state on every render: one refused navigation, one report.
const refused = new WeakSet<object>();

${returnText
  .replace(
    'and is checked anyway, so sign-in cannot become an open redirect.',
    'and is checked anyway, so sign-in cannot become an open redirect: one that\n * is refused is reported to Audit Hub (never the value itself).',
  )
  .replace(
    body,
    `export function returnPath(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('from' in state)) return '/';
  const { from } = state;
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) return from;
  if (from !== undefined && !refused.has(state)) {
    refused.add(state);
    reportAudit('client.navigation.return_path_rejected');
  }
  return '/';
}`,
  )}`,
  );
  const sessionPath = 'src/auth/session.ts';
  let session = insertAt({
    text: read(sessionPath),
    file: sessionPath,
    anchor: "import { type ApiResult, call } from '../api/errors';\n",
    insertion: "import { reportAudit } from '../audit/report';\n",
  });
  session = insertAt({
    text: session,
    file: sessionPath,
    anchor: "  if (ended || state.status === 'loading') clearSession();\n",
    insertion: `  // The server ended a session this page had: Audit Hub hears of it, for
  // the person who had it (the token is gone now).
  if (ended && state.status === 'authenticated') {
    reportAudit('client.session.expired', undefined, state.user.id);
  }
`,
    before: true,
  });
  files.set(sessionPath, session);
  return files;
}

/** In the Expo app's api/client.ts once the Expo connector is wired. */
export const MOBILE_WIRING_MARK = 'export function setRequestHeaders(';

/**
 * The Expo connector's integration points in the Expo app of a project
 * created from Prometeo (`read` reads the app's files): expo-crypto (its
 * device id's randomness; a native module of the app's SDK, at the newest
 * version within it that the supply-chain settings accept), the
 * installation's id among the storage keys, a hook that adds the
 * connector's headers to every request the app's API client makes (its
 * own headers win), and the test setup's doubles of its native modules (the
 * queue on Node's SQLite, the transport faked for the other specs). Answers
 * the edited files: path → content.
 * @param {(path: string) => string} read
 * @returns {Map<string, string>}
 */
export function wireMobile(read) {
  /** @type {Map<string, string>} */
  const files = new Map();
  const pkg = JSON.parse(read('package.json'));
  if (pkg.dependencies?.['expo-crypto'] === undefined) {
    const major = /(\d+)\./.exec(String(pkg.dependencies?.expo ?? ''))?.[1];
    if (major === undefined) throw new Error('package.json: no expo dependency to match.');
    const dependencies = Object.fromEntries(
      Object.entries({ ...pkg.dependencies, 'expo-crypto': `~${major}.0.0` }).sort(([a], [b]) =>
        a.localeCompare(b),
      ),
    );
    files.set('package.json', `${JSON.stringify({ ...pkg, dependencies }, null, 2)}\n`);
  }
  const storagePath = 'src/lib/storage/index.ts';
  files.set(
    storagePath,
    insertAt({
      text: read(storagePath),
      file: storagePath,
      anchor: 'export const STORAGE_KEYS = {\n',
      insertion:
        "  /** persistentStorage: this installation's random id for Audit Hub (X-Device-Id). */\n  auditInstallation: 'audit.installation',\n",
    }),
  );
  const httpPath = 'src/api/http.ts';
  let http = insertAt({
    text: read(httpPath),
    file: httpPath,
    anchor: '  /** Defaults to the global fetch, looked up per call so tests can stub it. */\n',
    insertion:
      "  /** More headers for every request (Audit Hub's connector); the ones above win. */\n  extraHeaders?: () => Promise<Record<string, string>>;\n",
    before: true,
  });
  http = insertAt({
    text: http,
    file: httpPath,
    anchor: '    const requestId = headers.get(REQUEST_ID_HEADER) ?? undefined;\n',
    insertion: `    if (options.extraHeaders !== undefined) {
      for (const [name, value] of Object.entries(await options.extraHeaders())) {
        if (!headers.has(name)) headers.set(name, value);
      }
    }
`,
    before: true,
  });
  files.set(httpPath, http);
  const clientPath = 'src/api/client.ts';
  let client = insertAt({
    text: read(clientPath),
    file: clientPath,
    anchor: 'const common = {\n',
    insertion: `let requestHeaders: (() => Promise<Record<string, string>>) | undefined;

/** Registered by Audit Hub's connector (src/lib/audit/audit.wiring.ts): its headers on every request. */
${MOBILE_WIRING_MARK}provider: () => Promise<Record<string, string>>): void {
  requestHeaders = provider;
}

`,
    before: true,
  });
  client = insertAt({
    text: client,
    file: clientPath,
    anchor: 'const common = {\n  client: clientInfo,\n',
    insertion: '  extraHeaders: () => requestHeaders?.() ?? Promise.resolve({}),\n',
  });
  files.set(clientPath, client);
  const setupPath = 'src/test/setup.ts';
  files.set(
    setupPath,
    `${read(setupPath).trimEnd()}

// Audit Hub's connector (src/lib/audit): its queue (src/lib/storage/auditQueue.ts)
// on Node's SQLite, in memory, its real SQL; its device id's randomness from
// the platform; and, for the specs that do not test it, its transport faked:
// src/lib/audit/audit.int.spec.ts tests the real one against the stubbed fetch.
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(() =>
    Promise.resolve(
      jest
        .requireActual<{ memoryDatabase: () => unknown }>('@/lib/audit/audit.testing')
        .memoryDatabase(),
    ),
  ),
}));
jest.mock('expo-crypto', () => ({
  getRandomValues: (bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> =>
    globalThis.crypto.getRandomValues(bytes),
}));
jest.mock('@/api/audit', () => {
  const { FakeTransport } = jest.requireActual<{ FakeTransport: new () => object }>(
    '@/lib/audit/audit.testing',
  );
  return { auditTransport: new FakeTransport() };
});
`,
  );
  return files;
}

/**
 * Wires a connector into its app in a project created from Prometeo, at the
 * integration points that are mechanical (wireApi for the API's, wireWeb for
 * the SPA's, wireMobile for the Expo app's): all or nothing. Answers the files edited, or why nothing was
 * (an app whose files are not where Prometeo has them: the next steps say
 * what to do by hand), or nothing when they were wired already.
 * @returns {{ wired: string[]; skipped?: string }}
 */
export function wireProject(
  /** @type {string} */ target,
  /** @type {string} */ kindName = 'api',
  /** @type {string} */ hub = ROOT,
) {
  const read = (/** @type {string} */ path) => readFileSync(join(target, path), 'utf8');
  try {
    /** @type {Map<string, string>} */
    let files;
    if (kindName === 'api') {
      if (read(`${PRODUCT.api}/src/env/env.schema.ts`).includes(API_WIRING_MARK)) {
        return { wired: [] };
      }
      files = wireApi(read, (path) => existsSync(join(target, path)));
    } else if (kindName === 'spa') {
      if (read('src/main.tsx').includes(WEB_WIRING_MARK)) return { wired: [] };
      files = wireWeb(read, hub);
    } else if (kindName === 'expo') {
      if (read('src/api/client.ts').includes(MOBILE_WIRING_MARK)) return { wired: [] };
      files = wireMobile(read);
    } else {
      return { wired: [] };
    }
    for (const [path, content] of files) writeFileSync(join(target, path), content);
    return { wired: [...files.keys()] };
  } catch (error) {
    return { wired: [], skipped: error instanceof Error ? error.message : String(error) };
  }
}

/** Installs the connector; refuses a project that has one. */
export function add(
  /** @type {string} */ target,
  /** @type {string} */ kindName = 'api',
  /** @type {{ hub?: string; migration?: boolean; wire?: boolean; now?: Date }} */ options = {},
) {
  const hub = options.hub ?? ROOT;
  const kind = kindOf(kindName, hub);
  if (readManifest(target) !== undefined) {
    throw new Error(
      `${target} has a connector already (${MANIFEST}): use \`pnpm connector update\``,
    );
  }
  const { version, contractVersion } = versions(kind, hub);
  /** @type {Manifest} */
  const manifest = {
    connector: kind.connector,
    kind: kindName,
    version,
    contractVersion,
    files: {},
    adapters: {},
  };
  for (const [file, content] of payloadOf(kind, hub)) {
    write(join(target, file), content);
    write(pristinePath(target, file), content);
    manifest.files[file] = sha256(content);
  }
  /** @type {string[]} */
  const kept = [];
  for (const [file, content] of adaptersOf(kind, hub, target)) {
    manifest.adapters[file] = sha256(content);
    if (existsSync(join(target, file))) kept.push(file);
    else write(join(target, file), content);
  }
  const before = addModels(kind, target, hub);
  const migration =
    before !== undefined && options.migration !== false
      ? writeMigration(kind, target, before, hub, options.now)
      : undefined;
  // The API's mechanical integration points, in a project created from
  // Prometeo; elsewhere the next steps say them.
  const wiring = options.wire === false ? { wired: [] } : wireProject(target, kindName, hub);
  writeManifest(target, manifest);
  return { manifest, kept, schemaChanged: before !== undefined, migration, wiring };
}

/**
 * @typedef {object} Status
 * @property {string} installed
 * @property {string} available
 * @property {string[]} modified   Edited since installed.
 * @property {string[]} missing    Deleted since installed.
 * @property {string[]} outdated   Different in the available version.
 * @property {string[]} adapterTemplatesChanged  Their template changed since they were created.
 */

/** @returns {Status} */
export function status(/** @type {string} */ target, /** @type {string} */ hub = ROOT) {
  const manifest = readManifest(target);
  if (manifest === undefined) throw new Error(`${target} has no connector (${MANIFEST})`);
  const kind = kindOf(manifest.kind, hub, MANIFEST);
  const payload = payloadOf(kind, hub);
  /** @type {Status} */
  const result = {
    installed: manifest.version,
    available: versions(kind, hub).version,
    modified: [],
    missing: [],
    outdated: [],
    adapterTemplatesChanged: [],
  };
  for (const [file, hash] of Object.entries(manifest.files)) {
    const path = join(target, file);
    if (!existsSync(path)) result.missing.push(file);
    else if (sha256(readFileSync(path)) !== hash) result.modified.push(file);
    const next = payload.get(file);
    if (next === undefined || sha256(next) !== hash) result.outdated.push(file);
  }
  for (const file of payload.keys()) {
    if (!(file in manifest.files)) result.outdated.push(file);
  }
  for (const [file, content] of adaptersOf(kind, hub, target)) {
    const hash = manifest.adapters[file];
    if (hash !== undefined && sha256(content) !== hash) result.adapterTemplatesChanged.push(file);
  }
  return result;
}

/**
 * @typedef {object} UpdateResult
 * @property {string} from
 * @property {string} to
 * @property {string[]} replaced  Left alone by the project: now the new version.
 * @property {string[]} merged    Edited by the project, merged cleanly.
 * @property {string[]} conflicts Edited on both sides: conflict markers to resolve.
 * @property {string[]} added
 * @property {string[]} removed
 * @property {string[]} keptRemoved Gone upstream but edited here: kept.
 * @property {string[]} adapterTemplatesChanged
 * @property {boolean} schemaChanged  The connector's models changed in the Prisma schema.
 * @property {string | undefined} migration  The migration of that change.
 */

/** @returns {UpdateResult} */
export function update(
  /** @type {string} */ target,
  /** @type {string} */ hub = ROOT,
  /** @type {{ now?: Date }} */ options = {},
) {
  const manifest = readManifest(target);
  if (manifest === undefined)
    throw new Error(`${target} has no connector: use \`pnpm connector add\``);
  const kind = kindOf(manifest.kind, hub, MANIFEST);
  const payload = payloadOf(kind, hub);
  const next = versions(kind, hub);
  // A version that changes the connector's tables updates the schema and
  // writes the migration of the change, which needs the project's Prisma:
  // checked before anything is touched.
  const schemaPath = kind.schema === undefined ? undefined : join(target, kind.schema);
  const before =
    schemaPath !== undefined && existsSync(schemaPath)
      ? readFileSync(schemaPath, 'utf8')
      : undefined;
  const nextSchema =
    before === undefined || !before.includes(BEGIN) ? undefined : withModelsOf(kind, before, hub);
  if (nextSchema !== undefined && prismaOf(kind, target) === undefined) {
    throw new Error(
      `Version ${next.version} changes the connector's tables: install the project's dependencies (pnpm install), then update again. Nothing was changed.`,
    );
  }
  /** @type {UpdateResult} */
  const result = {
    from: manifest.version,
    to: next.version,
    replaced: [],
    merged: [],
    conflicts: [],
    added: [],
    removed: [],
    keptRemoved: [],
    adapterTemplatesChanged: status(target, hub).adapterTemplatesChanged,
    schemaChanged: false,
    migration: undefined,
  };
  /** @type {Record<string, string>} */
  const files = {};
  for (const [file, content] of payload) {
    const path = join(target, file);
    const hash = manifest.files[file];
    files[file] = sha256(content);
    if (hash === undefined && existsSync(path) && sha256(readFileSync(path)) !== files[file]) {
      // New in this version, where the project has a file of its own: a
      // two-way merge (an empty base), never an overwrite.
      if (mergeFile(path, '', content, ['yours', 'nothing', `connector ${next.version}`])) {
        result.merged.push(file);
      } else {
        result.conflicts.push(file);
      }
    } else if (hash === undefined || !existsSync(path)) {
      write(path, content);
      result.added.push(file);
    } else if (sha256(readFileSync(path)) === hash) {
      if (hash !== files[file]) {
        write(path, content);
        result.replaced.push(file);
      }
    } else if (hash !== files[file]) {
      const base = readFileSync(pristinePath(target, file), 'utf8');
      if (
        mergeFile(path, base, content, [
          'yours',
          `installed ${manifest.version}`,
          `connector ${next.version}`,
        ])
      ) {
        result.merged.push(file);
      } else {
        result.conflicts.push(file);
      }
    }
    write(pristinePath(target, file), content);
  }
  for (const file of Object.keys(manifest.files)) {
    if (payload.has(file)) continue;
    const path = join(target, file);
    if (existsSync(path) && sha256(readFileSync(path)) !== manifest.files[file]) {
      result.keptRemoved.push(file);
    } else {
      rmSync(path, { force: true });
      result.removed.push(file);
    }
    rmSync(pristinePath(target, file), { force: true });
  }
  if (nextSchema !== undefined && before !== undefined && schemaPath !== undefined) {
    writeFileSync(schemaPath, nextSchema);
    result.schemaChanged = true;
    result.migration = writeMigration(kind, target, before, hub, options.now, manifest.version);
  }
  writeManifest(target, {
    ...manifest,
    version: next.version,
    contractVersion: next.contractVersion,
    files,
    // Reported once, by this update: the templates the adapters now compare to.
    adapters: Object.fromEntries(
      [...adaptersOf(kind, hub, target)].map(([file, content]) => [file, sha256(content)]),
    ),
  });
  return result;
}

/**
 * Three-way merge into `path` (git merge-file) of `base` and `theirs`, with
 * the labels of yours, the base and theirs; false when conflicts were left.
 */
function mergeFile(
  /** @type {string} */ path,
  /** @type {string} */ base,
  /** @type {string} */ theirs,
  /** @type {[string, string, string]} */ labels,
) {
  const scratch = mkdtempSync(join(tmpdir(), 'audit-connector-'));
  try {
    const basePath = join(scratch, 'base');
    const theirsPath = join(scratch, 'theirs');
    writeFileSync(basePath, base);
    writeFileSync(theirsPath, theirs);
    const [yours, original, upstream] = labels;
    // git merge-file exits with the number of conflicts (0: clean).
    try {
      execFileSync(
        'git',
        ['merge-file', '-L', yours, '-L', original, '-L', upstream, path, basePath, theirsPath],
        { stdio: 'ignore' },
      );
      return true;
    } catch (error) {
      const code = /** @type {{ status?: number }} */ (error).status;
      if (code === undefined || code < 1 || code > 127) throw error;
      return false;
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** The project's edits since `add`/`update`, and what the available version changes: unified diffs. */
export function diff(/** @type {string} */ target, /** @type {string} */ hub = ROOT) {
  const manifest = readManifest(target);
  if (manifest === undefined) throw new Error(`${target} has no connector (${MANIFEST})`);
  const kind = kindOf(manifest.kind, hub, MANIFEST);
  const payload = payloadOf(kind, hub);
  /** @type {string[]} */
  const parts = [];
  const scratch = mkdtempSync(join(tmpdir(), 'audit-connector-'));
  const unified = (/** @type {string} */ a, /** @type {string} */ b) => {
    try {
      execFileSync('git', ['diff', '--no-index', '--no-color', a, b], { encoding: 'utf8' });
      return '';
    } catch (error) {
      return String(/** @type {{ stdout?: string }} */ (error).stdout ?? '');
    }
  };
  try {
    for (const file of Object.keys(manifest.files)) {
      const path = join(target, file);
      if (existsSync(path)) parts.push(unified(pristinePath(target, file), path));
      const next = payload.get(file);
      if (next !== undefined && sha256(next) !== manifest.files[file]) {
        const theirs = join(scratch, file.replaceAll('/', '_'));
        writeFileSync(theirs, next);
        parts.push(unified(pristinePath(target, file), theirs));
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return parts.filter((part) => part.length > 0).join('\n');
}

/** What is left to do after `add`, for the person running it. */
export function nextSteps(
  /** @type {Omit<ReturnType<typeof add>, 'wiring'> & { wiring?: { wired: string[]; skipped?: string } }} */ result,
) {
  const installed = [
    `Installed ${result.manifest.connector} ${result.manifest.version} (contract ${String(result.manifest.contractVersion)}).`,
    ...(result.kept.length > 0 ? [`Kept the project's own: ${result.kept.join(', ')}.`] : []),
  ];
  if (result.manifest.kind === 'spa') {
    return [
      ...installed,
      ...[
        ...((result.wiring?.wired.length ?? 0) > 0
          ? [
              `Wired: ${(result.wiring?.wired ?? []).join(', ')}. Then \`pnpm install\` (zod, for the contract's types and specs).`,
            ]
          : [
              "`pnpm add -D zod` in the web app: the contract's types and specs (the bundle gets none of it).",
              'src/main.tsx: after the first render, import("./audit/audit.wiring") and startAudit(): the API\'s connector refuses the events (404) while it is off.',
              'reportAudit() where the page learns what the server cannot see: src/auth/return-path.ts (a refused return path), src/auth/session.ts (a session the server ended).',
            ]),
        "The account's activity: docs/audit/connection-guide.md#the-web-app.",
      ].map((step, index) => `${String(index + 1)}. ${step}`),
    ].join('\n');
  }
  if (result.manifest.kind === 'expo') {
    return [
      ...installed,
      ...[
        ...((result.wiring?.wired.length ?? 0) > 0
          ? [
              `Wired: ${(result.wiring?.wired ?? []).join(', ')}. Then \`pnpm install\` (expo-crypto, a native module: the next store build carries it).`,
            ]
          : [
              '`pnpm expo install expo-crypto` in the app (a native module: the next store build carries it).',
              'src/lib/storage/index.ts: auditInstallation in STORAGE_KEYS. src/api/client.ts and http.ts: the request headers (setRequestHeaders).',
              'src/test/setup.ts: expo-sqlite, expo-crypto and the transport for the specs.',
            ]),
        "Your API's contract (openapi/api.json in a project from Prometeo, openapi/openapi.json in one from the former templates), with the routes its connector adds; then `pnpm contract`.",
        'src/app/_layout.tsx: audit.start(), bindUser on sign-in, sessionEnded on sign-out; beforeSignOut() before session.signOut().',
        'Links and screens ("Was it you?" arrives as a push through the API\'s push outbox, to the app\'s own devices): docs/audit/connection-guide.md#the-mobile-app.',
      ].map((step, index) => `${String(index + 1)}. ${step}`),
    ].join('\n');
  }
  return [
    ...installed,
    result.migration === undefined
      ? result.schemaChanged
        ? `1. The models are in ${PRODUCT.api}/prisma/schema.prisma. After \`pnpm install\`: \`pnpm connector migration --target <this project>\`, then \`pnpm db:migrate\`.`
        : '1. The schema had the models already.'
      : `1. Migration written: ${result.migration}. Apply it: \`pnpm db:migrate\`.`,
    ...[
      ...((result.wiring?.wired.length ?? 0) > 0
        ? [
            `Wired: ${(result.wiring?.wired ?? []).join(', ')}. Then \`pnpm contract\`: the contract gets the connector's routes.`,
          ]
        : [
            `${PRODUCT.api}/src/env/env.schema.ts: spread AUDIT_ENV_SHAPE into the schema and call checkAuditEnv(values, ctx) in its superRefine.`,
            `${PRODUCT.api}/src/app.module.ts: import AuditModule.forRoot(auditConfigFromEnv(env)), after MailModule.`,
            `${PRODUCT.api}/src/openapi/openapi.spec.ts: add /api/audit/webhooks to the public routes (Audit Hub signs it).`,
          ]),
      'Record the template flows: docs/audit/connection-guide.md#integration-points.',
      'Register the application in Audit Hub, set the AUDIT_HUB_* variables, redeploy.',
    ].map((step, index) => `${String(index + 2)}. ${step}`),
  ].join('\n');
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      target: { type: 'string' },
      // No default: given with a command other than add, it also says which
      // of the project's connectors (resolveTarget).
      kind: { type: 'string' },
      check: { type: 'boolean', default: false },
      'no-migration': { type: 'boolean', default: false },
      // The API's integration points are left to do by hand.
      'no-wire': { type: 'boolean', default: false },
    },
  });
  const [command] = positionals;
  if (values.target === undefined || command === undefined) {
    console.error(
      'Usage: pnpm connector <add|status|diff|update|migration> --target <project> [--kind api|spa|expo]',
    );
    process.exit(2);
  }
  const kindName = values.kind ?? 'api';
  if (!(kindName in KINDS)) {
    console.error(`Unknown kind ${kindName}: one of ${Object.keys(KINDS).join(', ')}`);
    process.exit(2);
  }
  const target = resolveTarget(resolve(values.target), kindName);
  if (command !== 'add' && values.kind !== undefined) {
    const installed = readManifest(target)?.kind;
    if (installed !== undefined && installed !== kindName) {
      console.error(`${target} has the ${installed} connector, not the ${kindName} one`);
      process.exit(2);
    }
  }
  if (command === 'add') {
    const result = add(target, kindName, {
      migration: !values['no-migration'],
      wire: !values['no-wire'],
    });
    console.log(nextSteps(result));
  } else if (command === 'status') {
    const result = status(target);
    console.log(`Installed ${result.installed}, available ${result.available}.`);
    for (const [label, list] of /** @type {const} */ ([
      ['Edited here', result.modified],
      ['Missing', result.missing],
      ['Changed in the available version', result.outdated],
      ['Adapter templates changed (review by hand)', result.adapterTemplatesChanged],
    ])) {
      if (list.length > 0) console.log(`${label}:\n  ${list.join('\n  ')}`);
    }
    if (values.check && (result.modified.length > 0 || result.missing.length > 0)) process.exit(1);
  } else if (command === 'migration') {
    console.log(`Migration written: ${migration(target)}. Apply it: \`pnpm db:migrate\`.`);
  } else if (command === 'diff') {
    const text = diff(target);
    console.log(text.length === 0 ? 'No differences.' : text);
  } else if (command === 'update') {
    const result = update(target);
    console.log(`Updated ${result.from} → ${result.to}.`);
    if (result.migration !== undefined) {
      console.log(
        `The connector's tables changed: migration written, ${result.migration}. Apply it: \`pnpm db:migrate\`.`,
      );
    }
    for (const [label, list] of /** @type {const} */ ([
      ['Replaced', result.replaced],
      ['Merged with your edits', result.merged],
      ['CONFLICTS (resolve the markers)', result.conflicts],
      ['Added', result.added],
      ['Removed', result.removed],
      ['Gone upstream, kept (you edited them)', result.keptRemoved],
      ['Adapter templates changed (review by hand)', result.adapterTemplatesChanged],
    ])) {
      if (list.length > 0) console.log(`${label}:\n  ${list.join('\n  ')}`);
    }
    if (result.conflicts.length > 0) process.exit(1);
  } else {
    console.error(`Unknown command ${command}`);
    process.exit(2);
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    // What went wrong, in the words above: a refusal is not a crash.
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
