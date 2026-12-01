// What `pnpm prometeo` does to a project: read its manifest (prometeo.json),
// plan the removal of the targets a profile leaves out, apply it, and check
// that nothing left refers to them. Every function takes the project's root,
// so the tests run them on throwaway copies.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

import { hasMarkers, isMarkdown, scanMarkers, stripMarkers } from './markers.mjs';
import {
  droppedPaths,
  isTargetName,
  PROFILES,
  TARGET_NAMES,
  TARGETS,
  unmetRequirements,
} from './targets.mjs';

/** @typedef {import('./targets.mjs').TargetName} TargetName */

export const MANIFEST = 'prometeo.json';

/**
 * Files never edited nor searched: generated, or a record of the past.
 * pnpm-lock.yaml is rewritten by `pnpm install` after an init.
 */
const UNSEARCHED = new Set(['pnpm-lock.yaml', 'CHANGELOG.md']);
/**
 * The CLI names every target by design: its own files are never searched for
 * references (their markers, if any, are still checked).
 */
const SELF = 'tooling/prometeo/';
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
 * a filtered walk otherwise.
 * @param {string} root
 * @returns {string[]}
 */
export function projectFiles(root) {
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
  return files.filter((file) => !BINARY_EXTENSIONS.test(file));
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
 * The targets a profile name or an explicit list stands for.
 * @param {{ profile?: string, targets?: string }} choice
 * @returns {{ profile: string, kept: TargetName[] }}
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
    const kept = /** @type {TargetName[]} */ (TARGET_NAMES.filter((name) => names.includes(name)));
    if (kept.length === 0) throw new Error('a project keeps at least one target');
    const profile =
      Object.entries(PROFILES).find(
        ([, targets]) =>
          targets.length === kept.length && targets.every((name) => kept.includes(name)),
      )?.[0] ?? 'custom';
    return { profile, kept };
  }
  const profile = choice.profile ?? '';
  const targets = PROFILES[profile];
  if (!targets) {
    throw new Error(`unknown profile "${profile}" (known: ${Object.keys(PROFILES).join(', ')})`);
  }
  return { profile, kept: [...targets] };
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
  const paths = droppedPaths(keptSet).filter((path) => existsSync(join(root, path)));
  const inDroppedPath = (/** @type {string} */ file) =>
    paths.some((path) => file === path || file.startsWith(`${path}/`));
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
      (block) => !block.targets.some((name) => keptSet.has(/** @type {TargetName} */ (name))),
    ).length;
    if (count > 0) markedFiles.push({ file, blocks: count });
  }
  const scripts = readRootScripts(root).filter((script) =>
    dropped.some((name) => TARGETS[name].scripts.includes(script)),
  );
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
 */
export function applyPlan(root, plan, options) {
  for (const path of plan.paths) {
    rmSync(join(root, path), { recursive: true, force: true });
    removeEmptyParents(root, dirname(path));
  }
  const keptSet = new Set(plan.kept);
  for (const { file } of plan.markedFiles) {
    const path = join(root, file);
    const { text } = stripMarkers(readFileSync(path, 'utf8'), keptSet, {
      markdown: isMarkdown(file),
    });
    writeFileSync(path, text);
  }
  const pkgPath = join(root, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  for (const script of plan.scripts) delete pkg.scripts[script];
  if (options.name) pkg.name = options.name;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  const manifest = readManifest(root);
  writeManifest(root, {
    ...manifest,
    ...(options.name ? { name: options.name } : {}),
    profile: options.profile,
    targets: plan.kept,
  });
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
  const leftovers = droppedPaths(kept).filter((path) => existsSync(join(root, path)));
  for (const path of leftovers) {
    findings.push({ file: path, message: 'belongs to a dropped target' });
  }
  const dropped = TARGET_NAMES.filter((name) => !kept.has(name));
  // What a dropped target's apps are called by: their folder, their
  // workspace filter.
  /** @type {{ pattern: RegExp, label: string }[]} */
  const references = dropped.flatMap((name) =>
    TARGETS[name].apps.flatMap((app) => [
      { pattern: new RegExp(`apps/${app}(?![\\w-])`), label: `apps/${app}` },
      { pattern: new RegExp(`--filter[ =]${app}(?![\\w-])`), label: `--filter ${app}` },
    ]),
  );
  const known = new Set(/** @type {string[]} */ (TARGET_NAMES));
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
        if (!block.targets.some((name) => kept.has(/** @type {TargetName} */ (name)))) {
          findings.push({
            file,
            line: block.start,
            message: `block of the dropped targets ${block.targets.join(',')}`,
          });
        }
      }
    }
    if (references.length === 0 || file.startsWith(SELF)) continue;
    const lines = text.split('\n');
    lines.forEach((content, index) => {
      for (const { pattern, label } of references) {
        if (pattern.test(content)) {
          findings.push({
            file,
            line: index + 1,
            message: `refers to ${label}, which was dropped`,
          });
        }
      }
    });
  }
  return findings;
}
