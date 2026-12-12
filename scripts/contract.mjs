// `pnpm contract`: the contracts, then the clients' types generated from them,
// for the apps this project has (scripts/lib/workspace.mjs):
//
//   1. Audit Hub's event contract (packages/audit-contract): its JSON Schemas,
//      which the Audit Hub API's contract refers to;
//   2. each API's OpenAPI document: openapi/api.json from the api app,
//      openapi/audit-api.json from the audit-api app (their openapi:export);
//   3. each client's types (src/api/schema.d.ts, their api:types): the web
//      app's and the mobile app's from openapi/api.json, the Audit Hub panel's
//      from openapi/audit-api.json.
//
// Commit what changed: each API's drift spec and each client's typecheck fail
// on a contract or types that no longer match (docs/api-conventions.md).
//
//   node scripts/contract.mjs
import { pathToFileURL } from 'node:url';
import { runPnpm } from './lib/pnpm.mjs';
import { appHasScript, hasApp, workspacePackages } from './lib/workspace.mjs';

/**
 * The steps, in order: each a package and the script of it that runs.
 * `contract`: the file the step writes or reads (for the report).
 * @typedef {{ package: string; dir: string; script: string; contract: string }} Step
 */

/** Each API, the contract it exports, and the clients generated from it. */
export const CONTRACTS = [
  { api: 'api', contract: 'openapi/api.json', clients: ['web', 'mobile'] },
  { api: 'audit-api', contract: 'openapi/audit-api.json', clients: ['audit-panel'] },
];

/**
 * The environment each API exports its contract in: the fixed, fake values of
 * its unit specs (its vitest.config.ts), so the document is the one its drift
 * spec builds. Under NODE_ENV=test an API reads no .env file: a developer's
 * own settings never change the contract, and a project just created, with no
 * .env yet (`pnpm prometeo init` runs this), exports it too. The app is never
 * initialized: nothing connects to that database.
 */
export const EXPORT_ENV = Object.freeze({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://unit@127.0.0.1:5432/unit',
  JWT_ACCESS_SECRET: 'unit-only-secret-not-for-real-use-'.padEnd(64, '0'),
});

/**
 * The steps for the packages present.
 * @param {{ dir: string; name: string; scripts: string[] }[]} present the
 *   workspace packages, each with its folder, package name and scripts
 * @returns {Step[]}
 */
export function contractSteps(present) {
  const byDir = new Map(present.map((pkg) => [pkg.dir, pkg]));
  /** @type {Step[]} */
  const steps = [];
  /**
   * @param {string} dir
   * @param {string} script
   * @param {string} contract
   */
  const step = (dir, script, contract) => {
    const pkg = byDir.get(dir);
    if (pkg === undefined) return;
    if (!pkg.scripts.includes(script)) {
      throw new Error(
        `${dir} has no "${script}" script: it cannot take part in \`pnpm contract\`.`,
      );
    }
    steps.push({ package: pkg.name, dir, script, contract });
  };
  step('packages/audit-contract', 'schemas', 'packages/audit-contract/schema/');
  for (const { api, contract } of CONTRACTS) step(`apps/${api}`, 'openapi:export', contract);
  for (const { api, contract, clients } of CONTRACTS) {
    // A client without its API (never left by a profile) has no contract to read.
    if (!byDir.has(`apps/${api}`)) continue;
    for (const client of clients) step(`apps/${client}`, 'api:types', contract);
  }
  return steps;
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  /** @type {Step[]} */
  let steps;
  try {
    steps = contractSteps(
      workspacePackages().map(({ dir, name, manifest }) => ({
        dir,
        name,
        scripts: Object.keys(manifest.scripts ?? {}),
      })),
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
  if (steps.length === 0) {
    console.log('No API in this project: no contract to export.');
    process.exit(0);
  }
  for (const { package: name, dir, script, contract } of steps) {
    console.log(`\n▸ ${dir}: ${script} (${contract})`);
    const env = script === 'openapi:export' ? { ...process.env, ...EXPORT_ENV } : process.env;
    const status = runPnpm(['--filter', name, 'run', script], env);
    if (status !== 0) {
      console.error(`\`pnpm --filter ${name} ${script}\` failed: the contract is not up to date.`);
      process.exit(status);
    }
  }
  const apis = CONTRACTS.filter(({ api }) => hasApp(api) && appHasScript(api, 'openapi:export'));
  console.log(
    `\nContracts exported (${apis.map(({ contract }) => contract).join(', ')}) and the clients' types generated: commit what changed.`,
  );
}
