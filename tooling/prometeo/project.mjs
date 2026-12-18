// What `pnpm prometeo` does to a project: read its manifest (prometeo.json),
// plan the removal of the targets a profile leaves out, apply it, and check
// that nothing left refers to them. Every function takes the project's root,
// so the tests run them on throwaway copies.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';

import { hasMarkers, isMarkdown, scanMarkers, stripMarkers } from './markers.mjs';
import {
  droppedPaths,
  droppedScripts,
  isTargetName,
  JSON_EDITS,
  keptMarkers,
  PROFILES,
  profileOf,
  REFERENCE_EXEMPT,
  TARGET_NAMES,
  TEMPLATE_ONLY,
  TARGETS,
  unmetRequirements,
  withRequirements,
} from './targets.mjs';

/** @typedef {import('./targets.mjs').TargetName} TargetName */

export const MANIFEST = 'prometeo.json';

/**
 * Files never edited nor searched: generated, or a record of the past.
 * pnpm-lock.yaml is rewritten by `pnpm install` after an init.
 */
const UNSEARCHED = new Set(['pnpm-lock.yaml', 'CHANGELOG.md']);
/** Folders never walked when the project is not a git repository. */
const SKIPPED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'dist-dev',
  'coverage',
  '.turbo',
  '.astro',
  '.expo',
  'generated',
  'playwright-report',
  'test-results',
]);
const BINARY_EXTENSIONS =
  /\.(png|jpe?g|gif|webp|ico|icns|woff2?|ttf|otf|eot|pdf|zip|gz|tgz|jar|keystore|mp4|mov|wasm)$/i;

/**
 * @typedef {{
 *   $comment?: string,
 *   name: string,
 *   profile: string,
 *   targets: TargetName[],
 * }} Manifest
 * @typedef {{
 *   kept: TargetName[],
 *   dropped: TargetName[],
 *   paths: string[],
 *   markedFiles: { file: string, blocks: number }[],
 *   scripts: string[],
 * }} Plan
 */

/**
 * @param {string} root
 * @returns {Manifest}
 */
export function readManifest(root) {
  const path = join(root, MANIFEST);
  if (!existsSync(path)) {
    throw new Error(`${MANIFEST} not found in ${root}: not a Prometeo project root`);
  }
  /** @type {Manifest} */
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const unknown = manifest.targets.filter((name) => !isTargetName(name));
  if (unknown.length > 0) throw new Error(`${MANIFEST}: unknown targets ${unknown.join(', ')}`);
  return manifest;
}

/**
 * @param {string} root
 * @param {Manifest} manifest
 */
export function writeManifest(root, manifest) {
  const ordered = TARGET_NAMES.filter((name) => manifest.targets.includes(name));
  writeFileSync(
    join(root, MANIFEST),
    `${JSON.stringify({ ...manifest, targets: ordered }, null, 2)}\n`,
  );
}

/**
 * The project's text files, relative to its root, with forward slashes:
 * git's tracked and untracked-but-not-ignored files when it is a repository,
 * a filtered walk otherwise. With `binary`, its images, fonts and other
 * binary files too: every file a copy of the project needs.
 * @param {string} root
 * @param {{ binary?: boolean }} [options]
 * @returns {string[]}
 */
export function projectFiles(root, { binary = false } = {}) {
  /** @type {string[]} */
  let files;
  try {
    const output = execFileSync(
      'git',
      ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    files = output.split('\0').filter((file) => file !== '' && existsSync(join(root, file)));
  } catch {
    files = walk(root, root);
  }
  return binary ? files : files.filter((file) => !BINARY_EXTENSIONS.test(file));
}

/**
 * @param {string} root
 * @param {string} dir
 * @returns {string[]}
 */
function walk(root, dir) {
  /** @type {string[]} */
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) files.push(...walk(root, path));
    } else if (entry.isFile()) {
      files.push(relative(root, path).split(sep).join('/'));
    }
  }
  return files;
}

/**
 * @param {string} root
 * @param {string} file
 * @returns {string | undefined} undefined for a file that is not text
 */
function readText(root, file) {
  const buffer = readFileSync(join(root, file));
  if (buffer.subarray(0, 8192).includes(0)) return undefined;
  return buffer.toString('utf8');
}

/**
 * The existing paths a registry path stands for: itself, or for a `*` in its
 * last segment, the matching entries of its folder.
 * @param {string} root
 * @param {string} path
 * @returns {string[]}
 */
export function expandPath(root, path) {
  if (!path.includes('*')) return existsSync(join(root, path)) ? [path] : [];
  const dir = dirname(path);
  const base = path.slice(dir.length + 1);
  if (dir.includes('*')) throw new Error(`${path}: only the last segment may hold a *`);
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir))
    .filter((name) => matchesWildcard(name, base))
    .map((name) => `${dir}/${name}`)
    .sort();
}

/**
 * Whether a name matches a pattern where `*` stands for any run of
 * characters (no other syntax).
 * @param {string} name
 * @param {string} pattern
 */
export function matchesWildcard(name, pattern) {
  const parts = pattern.split('*');
  if (parts.length === 1) return name === pattern;
  const first = /** @type {string} */ (parts[0]);
  const last = /** @type {string} */ (parts[parts.length - 1]);
  if (!name.startsWith(first) || !name.endsWith(last)) return false;
  if (name.length < first.length + last.length) return false;
  let position = first.length;
  for (const part of parts.slice(1, -1)) {
    const found = name.indexOf(part, position);
    if (found === -1 || found + part.length > name.length - last.length) return false;
    position = found + part.length;
  }
  return true;
}

/**
 * Whether a line mentions a token as a whole name: `apps/web` in
 * `apps/web/src`, not in `apps/web-image`. A token ending in `/` is a
 * top-level folder named by its path: `observability/` in
 * `observability/rules`, not in `src/observability/` (another folder) nor
 * the word observability.
 * @param {string} line
 * @param {string} token
 */
export function mentions(line, token) {
  const folder = token.endsWith('/');
  let from = 0;
  for (;;) {
    const index = line.indexOf(token, from);
    if (index === -1) return false;
    const whole = folder
      ? !/[\w./-]/.test(line.charAt(index - 1))
      : !/[\w-]/.test(line.charAt(index + token.length));
    if (whole) return true;
    from = index + 1;
  }
}

/**
 * The targets a profile name or an explicit list stands for. A list brings
 * the targets its own need (`added`: `web` brings `api`), and takes the name
 * of the profile it matches, or `custom`.
 * @param {{ profile?: string, targets?: string }} choice
 * @returns {{ profile: string, kept: TargetName[], added: { target: TargetName, by: TargetName }[] }}
 */
export function resolveTargets(choice) {
  if (choice.targets) {
    const names = choice.targets
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name !== '');
    const unknown = names.filter((name) => !isTargetName(name));
    if (unknown.length > 0) {
      throw new Error(`unknown targets: ${unknown.join(', ')} (known: ${TARGET_NAMES.join(', ')})`);
    }
    if (names.length === 0) throw new Error('a project keeps at least one target');
    const { kept, added } = withRequirements(/** @type {TargetName[]} */ (names));
    return { profile: profileOf(kept), kept, added };
  }
  const profile = choice.profile ?? '';
  const targets = PROFILES[profile];
  if (!targets) {
    throw new Error(`unknown profile "${profile}" (known: ${Object.keys(PROFILES).join(', ')})`);
  }
  return { profile, kept: [...targets], added: [] };
}

/**
 * What keeping only `kept` removes from the project at `root`.
 * @param {string} root
 * @param {readonly TargetName[]} kept
 * @returns {Plan}
 */
export function planInit(root, kept) {
  const manifest = readManifest(root);
  const keptSet = new Set(kept);
  const extra = kept.filter((name) => !manifest.targets.includes(name));
  if (extra.length > 0) {
    throw new Error(
      `the project no longer has ${extra.join(', ')}: a target cannot be added back once dropped`,
    );
  }
  const unmet = unmetRequirements(keptSet);
  if (unmet.length > 0) {
    throw new Error(unmet.map(({ target, missing }) => `${target} needs ${missing}`).join('; '));
  }
  const dropped = manifest.targets.filter((name) => !keptSet.has(name));
  const paths = [...new Set(droppedPaths(keptSet).flatMap((path) => expandPath(root, path)))];
  const inDroppedPath = (/** @type {string} */ file) =>
    paths.some((path) => file === path || file.startsWith(`${path}/`));
  const keptBlocks = keptMarkers(keptSet);
  /** @type {{ file: string, blocks: number }[]} */
  const markedFiles = [];
  for (const file of projectFiles(root)) {
    if (UNSEARCHED.has(file) || inDroppedPath(file)) continue;
    const text = readText(root, file);
    if (text === undefined || !hasMarkers(text)) continue;
    const { blocks, problems } = scanMarkers(text, { markdown: isMarkdown(file) });
    if (problems.length > 0) {
      const first = problems[0];
      throw new Error(`${file}:${String(first?.line)}: ${String(first?.message)}`);
    }
    const count = blocks.filter(
      (block) => !block.targets.some((name) => keptBlocks.has(name)),
    ).length;
    if (count > 0) markedFiles.push({ file, blocks: count });
  }
  const goes = new Set(droppedScripts(keptSet));
  const scripts = readRootScripts(root).filter((script) => goes.has(script));
  return { kept: [...kept], dropped, paths, markedFiles, scripts };
}

/**
 * @param {string} root
 * @returns {string[]}
 */
function readRootScripts(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  return Object.keys(pkg.scripts ?? {});
}

/**
 * Applies a plan: deletes the paths, strips the blocks, drops the scripts,
 * records the targets kept (and the new name) in the manifest.
 * @param {string} root
 * @param {Plan} plan
 * @param {{ profile: string, name?: string }} options
 * @returns {string[]} the files it rewrote, relative: stripping a block or
 *   rewriting a JSON file can leave them unformatted (a blank line too many, a
 *   list Prettier would put on one line), so the caller formats them
 */
export function applyPlan(root, plan, options) {
  /** @type {Set<string>} */
  const written = new Set();
  for (const path of plan.paths) {
    rmSync(join(root, path), { recursive: true, force: true });
    removeEmptyParents(root, dirname(path));
  }
  const keptSet = keptMarkers(new Set(plan.kept));
  for (const { file } of plan.markedFiles) {
    const path = join(root, file);
    const { text } = stripMarkers(readFileSync(path, 'utf8'), keptSet, {
      markdown: isMarkdown(file),
    });
    writeFileSync(path, text);
    written.add(file);
  }
  const isDropped = (/** @type {string} */ path) =>
    plan.dropped.some((name) =>
      TARGETS[name].apps.some((app) => path.startsWith(`apps/${app}/`)),
    ) || plan.paths.some((dropped) => path === dropped || path.startsWith(`${dropped}/`));
  for (const { file, edit } of JSON_EDITS) {
    const path = join(root, file);
    const text = readIfPresent(path);
    if (text === undefined) continue;
    const json = JSON.parse(text);
    edit(json, isDropped);
    writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
    written.add(file);
  }
  const pkgPath = join(root, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.scripts = Object.fromEntries(
    Object.entries(pkg.scripts ?? {}).filter(([script]) => !plan.scripts.includes(script)),
  );
  if (options.name) pkg.name = options.name;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  const manifest = readManifest(root);
  writeManifest(root, {
    ...manifest,
    ...(options.name ? { name: options.name } : {}),
    profile: options.profile,
    targets: plan.kept,
  });
  written.add('package.json').add(MANIFEST);
  return [...written].sort();
}

/**
 * @param {string} root
 * @param {string} dir relative
 */
function removeEmptyParents(root, dir) {
  let current = dir;
  while (current !== '.' && current !== '') {
    const path = join(root, current);
    if (!existsSync(path) || !statSync(path).isDirectory() || readdirSync(path).length > 0) return;
    rmSync(path, { recursive: true });
    current = dirname(current);
  }
}

/**
 * @typedef {{ file: string, line?: number, message: string }} Finding
 */

/**
 * Everything that is inconsistent in a project: malformed markers, blocks
 * or references left behind by a dropped target, apps without their target
 * or targets without their apps, unmet requirements.
 * @param {string} root
 * @returns {Finding[]}
 */
export function checkProject(root) {
  /** @type {Finding[]} */
  const findings = [];
  const manifest = readManifest(root);
  const kept = new Set(manifest.targets);
  for (const { target, missing } of unmetRequirements(kept)) {
    findings.push({ file: MANIFEST, message: `${target} needs ${missing}` });
  }
  for (const name of TARGET_NAMES) {
    for (const app of TARGETS[name].apps) {
      const present = existsSync(join(root, 'apps', app, 'package.json'));
      if (kept.has(name) && !present) {
        findings.push({
          file: MANIFEST,
          message: `target ${name} is kept but apps/${app} is missing`,
        });
      }
      if (!kept.has(name) && present) {
        findings.push({ file: `apps/${app}`, message: `belongs to the dropped target ${name}` });
      }
    }
  }
  const leftovers = droppedPaths(kept).flatMap((path) => expandPath(root, path));
  for (const path of leftovers) {
    findings.push({ file: path, message: 'belongs to a dropped target' });
  }
  const dropped = TARGET_NAMES.filter((name) => !kept.has(name));
  // What a dropped target's apps are called by: their folder, their
  // workspace filter.
  /** @type {string[]} */
  const references = dropped.flatMap((name) =>
    TARGETS[name].apps.flatMap((app) => [`apps/${app}`, `--filter ${app}`, `--filter=${app}`]),
  );
  // In the docs, also every file or folder the registry gives a dropped target
  // alone, by its path (a wildcard names no one file): a reader would look for
  // what the project no longer has. Code that names one either breaks its own
  // gates (pnpm profiles:check) or asks hasApp() first.
  const keptApps = TARGET_NAMES.filter((name) => kept.has(name)).flatMap(
    (name) => TARGETS[name].apps,
  );
  const droppedFiles = droppedPaths(kept)
    .filter(
      (path) =>
        !path.includes('*') &&
        !references.some((token) => path === token || path.startsWith(`${token}/`)),
    )
    // A root file whose name a kept app's own file has too (.env.example):
    // its bare name may mean either.
    .filter(
      (path) =>
        path.includes('/') || !keptApps.some((app) => existsSync(join(root, 'apps', app, path))),
    )
    // A top-level folder with a one-word name, by its path only.
    .map((path) => (/^[\w-]+$/.test(path) ? `${path}/` : path));
  // Docs that name files without sending the reader to this project's: the
  // guide to the registry (every target's files), the changelogs (what a
  // package once was), and Audit Hub's connection guide and design records
  // (the files of the project a connector goes into, often another one).
  const NAMES_FILES_FREELY = (/** @type {string} */ file) =>
    file === 'docs/monorepo.md' ||
    file.endsWith('CHANGELOG.md') ||
    file.startsWith('docs/audit/connection-guide') ||
    file.startsWith('docs/audit/design/');
  const known = new Set([...TARGET_NAMES, TEMPLATE_ONLY.marker]);
  const keptBlocks = keptMarkers(kept);
  for (const file of projectFiles(root)) {
    if (UNSEARCHED.has(file)) continue;
    const text = readText(root, file);
    if (text === undefined) continue;
    if (hasMarkers(text)) {
      const { blocks, problems } = scanMarkers(text, {
        markdown: isMarkdown(file),
        knownTargets: known,
      });
      for (const problem of problems)
        findings.push({ file, line: problem.line, message: problem.message });
      for (const block of blocks) {
        if (!block.targets.some((name) => keptBlocks.has(name))) {
          findings.push({
            file,
            line: block.start,
            message: `block of the dropped targets ${block.targets.join(',')}`,
          });
        }
      }
    }
    const tokens =
      isMarkdown(file) && !NAMES_FILES_FREELY(file) ? [...references, ...droppedFiles] : references;
    if (tokens.length === 0 || REFERENCE_EXEMPT.some((path) => file.startsWith(path))) continue;
    const lines = text.split('\n');
    lines.forEach((content, index) => {
      for (const token of tokens) {
        if (mentions(content, token)) {
          findings.push({
            file,
            line: index + 1,
            message: `refers to ${token}, which was dropped`,
          });
        }
      }
    });
  }
  return findings;
}

/**
 * What a project shaped to `kept` would still refer to: the project's files
 * copied to a throwaway folder, shaped there, and checked. The project itself
 * is left alone.
 * @param {string} root
 * @param {readonly TargetName[]} kept
 * @param {string} profile
 * @returns {Finding[]}
 */
export function previewProfile(root, kept, profile) {
  const copy = mkdtempSync(join(tmpdir(), `prometeo-${profile}-`));
  try {
    for (const file of projectFiles(root)) {
      mkdirSync(dirname(join(copy, file)), { recursive: true });
      cpSync(join(root, file), join(copy, file));
    }
    applyPlan(copy, planInit(copy, kept), { profile });
    return checkProject(copy);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

/**
 * A file's text, or undefined when it does not exist: read in one step, not
 * checked first and read after.
 * @param {string} path
 * @returns {string | undefined}
 */
function readIfPresent(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') return undefined;
    throw error;
  }
}
