// Running pnpm from the repository's scripts without a shell: the pnpm that
// runs the root script (npm_execpath), so the same version runs, on any OS.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { ROOT_PATH } from './workspace.mjs';

/**
 * How to start pnpm without a shell: the pnpm that runs this script, which it
 * names in npm_execpath. A JavaScript entry point runs with this Node.js (no
 * .cmd shim, so Windows works too); a native binary runs as it is. Without
 * npm_execpath (a script started by hand), `pnpm` from the PATH.
 * @param {string | undefined} execPath npm_execpath, resolved
 * @param {string[]} args
 * @returns {[command: string, args: string[]]}
 */
export function pnpmCommand(execPath, args) {
  if (!execPath) return ['pnpm', args];
  return /\.[cm]?js$/.test(execPath) ? [process.execPath, [execPath, ...args]] : [execPath, args];
}

/**
 * npm_execpath with its symbolic links resolved (a pnpm installed by npm is a
 * link to its pnpm.mjs); as given when it cannot be resolved, so a stale value
 * still reaches pnpmCommand instead of crashing here.
 * @param {string | undefined} value
 */
export function resolvedExecPath(value) {
  if (!value) return undefined;
  try {
    return realpathSync(value);
  } catch {
    return value;
  }
}

/**
 * Runs pnpm with `args` from the repository's root, its output passed
 * through; the exit status (1 when it could not start).
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} [env] the environment (this process's by default)
 * @returns {number}
 */
export function runPnpm(args, env = process.env) {
  const [command, commandArgs] = pnpmCommand(resolvedExecPath(process.env.npm_execpath), args);
  const run = spawnSync(command, commandArgs, { cwd: ROOT_PATH, stdio: 'inherit', env });
  if (run.error) {
    console.error(`Could not start pnpm (${run.error.message}).`);
    return 1;
  }
  return run.status ?? 1;
}
