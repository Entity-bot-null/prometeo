// Where the checks that copy and install the repository (pnpm profiles:check,
// pnpm connector:check) put their copies: PROMETEO_WORK_DIR, or prometeo in
// the user's cache folder ($XDG_CACHE_HOME or ~/.cache). On disk, never in
// the system's temporary folder: that is memory on many Linux systems
// (tmpfs), and an installed copy weighs about a gigabyte.
import { mkdirSync, mkdtempSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * The folder the copies of one check go to.
 * @param {string} check the check's name, the folder under the work folder
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string}
 */
export function workFolder(check, env = process.env) {
  const root =
    env.PROMETEO_WORK_DIR || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'prometeo');
  return join(root, check);
}

/**
 * A new, empty folder for one copy, under the check's work folder.
 * @param {string} check
 * @param {string} prefix
 * @returns {string}
 */
export function newWorkCopy(check, prefix) {
  const parent = workFolder(check);
  mkdirSync(parent, { recursive: true });
  return mkdtempSync(join(parent, prefix));
}
