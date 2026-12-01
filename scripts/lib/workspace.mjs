// The apps and packages this repository holds, read from the filesystem: a
// project keeps the targets of its profile only (`pnpm prometeo init` deletes
// the others, docs/monorepo.md), so a script never assumes an app exists. It
// asks here instead:
//
//   import { apps, hasApp, packages } from './lib/workspace.mjs';
//   if (hasApp('mobile')) ...
//
// An app or package is a folder of apps/ or packages/ with a package.json
// (pnpm-workspace.yaml lists both folders). Apps are named by their folder,
// which is also their package name (unscoped: `pnpm --filter <name>`);
// packages by their folder too (their package names are scoped, @prometeo/*).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The repository's root folder. */
export const ROOT = new URL('../../', import.meta.url);

/**
 * The folders of `group` (apps or packages) that hold a package.json, sorted.
 * @param {'apps' | 'packages'} group
 * @param {URL} root
 * @returns {string[]}
 */
function members(group, root) {
  const folder = new URL(`${group}/`, root);
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(new URL(`${entry.name}/package.json`, folder)),
    )
    .map((entry) => entry.name)
    .sort();
}

/**
 * The apps present (apps/<name>), by name: api, web, mobile, landing,
 * audit-api, audit-panel, whichever the profile kept.
 * @param {URL} [root] the repository's root (tests pass another)
 */
export function apps(root = ROOT) {
  return members('apps', root);
}

/**
 * Whether apps/<name> is present.
 * @param {string} name
 * @param {URL} [root]
 */
export function hasApp(name, root = ROOT) {
  return apps(root).includes(name);
}

/**
 * The packages present (packages/<folder>), by folder: eslint-config,
 * audit-contract, ...
 * @param {URL} [root]
 */
export function packages(root = ROOT) {
  return members('packages', root);
}

/**
 * Whether packages/<folder> is present.
 * @param {string} folder
 * @param {URL} [root]
 */
export function hasPackage(folder, root = ROOT) {
  return packages(root).includes(folder);
}

/**
 * @typedef {{ name?: string; version?: string; scripts?: Record<string, string>; [field: string]: unknown }} Manifest
 * @typedef {{ dir: string; name: string; manifest: Manifest }} WorkspacePackage
 *   `dir`: its folder relative to the root, with forward slashes (apps/<name>)
 */

/**
 * Every workspace package present, apps first, with its manifest.
 * @param {URL} [root]
 * @returns {WorkspacePackage[]}
 */
export function workspacePackages(root = ROOT) {
  return [
    ...apps(root).map((name) => `apps/${name}`),
    ...packages(root).map((folder) => `packages/${folder}`),
  ].map((dir) => {
    const manifest = /** @type {Manifest} */ (
      JSON.parse(readFileSync(new URL(`${dir}/package.json`, root), 'utf8'))
    );
    return { dir, name: manifest.name ?? dir, manifest };
  });
}

/**
 * Whether app `name` is present and has the script `script`.
 * @param {string} name
 * @param {string} script
 * @param {URL} [root]
 */
export function appHasScript(name, script, root = ROOT) {
  if (!hasApp(name, root)) return false;
  const manifest = /** @type {Manifest} */ (
    JSON.parse(readFileSync(new URL(`apps/${name}/package.json`, root), 'utf8'))
  );
  return typeof manifest.scripts?.[script] === 'string';
}

/**
 * The workspace package a file belongs to: its folder relative to the root
 * (apps/<name>, packages/<name>), or undefined for the repository's own files (scripts/, e2e/,
 * the root configuration).
 * @param {string} file a path relative to the root, either slash
 * @param {URL} [root]
 */
export function packageDirOf(file, root = ROOT) {
  const [group, folder] = file.replaceAll('\\', '/').replace(/^\.\//, '').split('/');
  if ((group !== 'apps' && group !== 'packages') || folder === undefined) return undefined;
  return existsSync(new URL(`${group}/${folder}/package.json`, root))
    ? `${group}/${folder}`
    : undefined;
}

/** The root folder as a file system path. */
export const ROOT_PATH = fileURLToPath(ROOT);
