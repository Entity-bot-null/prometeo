// Which apps this repository holds (docs/monorepo.md#rules-every-change-follows):
// a project keeps the apps of its profile only (`pnpm prometeo init`), so a
// script or workflow asks here instead of assuming an app exists.
//
// Minimal version written by the infrastructure work package; the repository
// tooling owns this module and may extend it, keeping these two functions.
import { existsSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);

/**
 * The deployables under apps/: the folders that hold a package.json, sorted.
 * @param {URL} [root] the repository root (tests pass a fixture)
 * @returns {string[]}
 */
export function apps(root = ROOT) {
  const dir = new URL('apps/', root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() && existsSync(new URL(`apps/${entry.name}/package.json`, root)),
    )
    .map((entry) => entry.name)
    .sort();
}

/**
 * Whether apps/<name> exists (it holds a package.json).
 * @param {string} name
 * @param {URL} [root] the repository root (tests pass a fixture)
 * @returns {boolean}
 */
export function hasApp(name, root = ROOT) {
  return existsSync(new URL(`apps/${name}/package.json`, root));
}
