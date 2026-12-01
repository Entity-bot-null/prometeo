// `pnpm db:migrate`, `pnpm db:deploy`, `pnpm db:seed`: the database commands
// of an API (the api or the audit-api app), its own scripts run through pnpm.
// With one API in the project it is that one; with both, --app names it.
//
//   node scripts/db.mjs migrate [--app api|audit-api] [--name <name>] ...
//   node scripts/db.mjs deploy  [--app api|audit-api]
//   node scripts/db.mjs seed    [--app api|audit-api]
//
// migrate: create a migration from the changes in prisma/schema.prisma and
// apply every pending one to the development database (docs/database.md);
// deploy: apply the committed migrations only, as a release does; seed: the
// development accounts. Every other argument goes to the API's script (such
// as --name for migrate).
import { pathToFileURL } from 'node:url';
import { runPnpm } from './lib/pnpm.mjs';
import { appHasScript, hasApp } from './lib/workspace.mjs';

/** The commands, by the API script each runs. */
export const COMMANDS = { migrate: 'db:migrate', deploy: 'db:deploy', seed: 'db:seed' };

/** The APIs with a database. */
export const APIS = ['api', 'audit-api'];

/**
 * What to run: the API's script and the arguments it gets.
 * @param {string[]} argv the arguments after `node scripts/db.mjs`
 * @param {string[]} present the APIs this project has
 * @returns {{ app: string; script: string; args: string[] }}
 */
export function dbPlan(argv, present) {
  const [command, ...rest] = argv;
  if (command === undefined || !Object.hasOwn(COMMANDS, command)) {
    throw new Error(
      `Usage: node scripts/db.mjs <${Object.keys(COMMANDS).join('|')}> [--app ${APIS.join('|')}] [arguments of the API's script]`,
    );
  }
  /** @type {string | undefined} */
  let app;
  /** @type {string[]} */
  const args = [];
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index] ?? '';
    if (arg === '--app') {
      app = rest[index + 1];
      index += 1;
    } else if (arg.startsWith('--app=')) {
      app = arg.slice('--app='.length);
    } else {
      args.push(arg);
    }
  }
  if (app === undefined) {
    if (present.length === 0) throw new Error('This project has no API, so no database.');
    if (present.length > 1) {
      throw new Error(
        `This project has ${present.join(' and ')}: name the one with --app (pnpm db:${command} --app ${present[0] ?? 'api'}).`,
      );
    }
    app = present[0] ?? '';
  }
  if (!APIS.includes(app)) {
    throw new Error(`--app: ${app || '(empty)'} is not an API (${APIS.join(' or ')}).`);
  }
  if (!present.includes(app)) throw new Error(`--app: this project has no ${app} (apps/).`);
  return { app, script: COMMANDS[/** @type {keyof typeof COMMANDS} */ (command)], args };
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  /** @type {{ app: string; script: string; args: string[] }} */
  let plan;
  try {
    plan = dbPlan(
      process.argv.slice(2),
      APIS.filter((app) => hasApp(app)),
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
  if (!appHasScript(plan.app, plan.script)) {
    console.error(`apps/${plan.app} has no "${plan.script}" script.`);
    process.exit(1);
  }
  process.exit(runPnpm(['--filter', plan.app, 'run', plan.script, ...plan.args]));
}
