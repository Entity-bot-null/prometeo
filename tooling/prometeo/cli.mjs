#!/usr/bin/env node
// `pnpm prometeo`: shape a project created from Prometeo to its profile
// (docs/monorepo.md).
//
//   pnpm prometeo profiles                         the profiles and their targets
//   pnpm prometeo status                           the profile and targets of this project
//   pnpm prometeo init [options]                   a menu: choose what the project keeps
//   pnpm prometeo init --profile <name> [options]  keep the profile's targets, drop the rest
//   pnpm prometeo init --targets mobile,web [opts] the same, with an explicit target list (each
//                                                  brings the targets it needs: web brings api)
//   pnpm prometeo remove <target>... [options]     drop more targets (and those that need them)
//   pnpm prometeo check                            find what refers to a dropped target
//   pnpm prometeo check --profile <name>           the same, for a copy shaped to a profile
//   pnpm prometeo check --all                      the same, for every set the requirements allow
//
// Options: --name <package name> (init: the root package's new name),
// --dry-run (print the plan, change nothing), --yes (no confirmation),
// --force (run on a working tree with uncommitted changes), --no-install
// (skip the `pnpm install` that updates the lockfile, and the `pnpm contract`
// that regenerates the contracts after it).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { ask, selectByNumber, selectWithKeys, targetsOf } from './menu.mjs';
import {
  applyPlan,
  checkProject,
  planInit,
  previewProfile,
  readManifest,
  resolveTargets,
} from './project.mjs';
import {
  isTargetName,
  PROFILE_DESCRIPTIONS,
  PROFILES,
  profileOf,
  TARGET_NAMES,
  TARGETS,
  validCombinations,
  withoutDependents,
} from './targets.mjs';

/** @typedef {import('./targets.mjs').TargetName} TargetName */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const USAGE = `Usage:
  pnpm prometeo profiles
  pnpm prometeo status
  pnpm prometeo init [--profile <name> | --targets <a,b>] [--name <package>] [--dry-run] [--yes] [--force] [--no-install]
  pnpm prometeo remove <target>... [--dry-run] [--yes] [--force] [--no-install]
  pnpm prometeo check [--profile <name> | --targets <a,b> | --all]
init without --profile or --targets opens a menu.`;

/**
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  process.stderr.write(`prometeo: ${message}\n`);
  process.exit(1);
}

function printProfiles() {
  // One column for every name, as wide as the longest one.
  const width = Math.max(...[...Object.keys(PROFILES), ...TARGET_NAMES].map((name) => name.length));
  const lines = ['Profiles:'];
  for (const [name, targets] of Object.entries(PROFILES)) {
    lines.push(`  ${name.padEnd(width)} ${targets.join(', ')}`);
    lines.push(`  ${' '.repeat(width)} ${PROFILE_DESCRIPTIONS[name] ?? ''}`);
  }
  lines.push('', 'Targets (init --targets brings what each needs):');
  for (const name of TARGET_NAMES) {
    const target = TARGETS[name];
    const needed = [
      ...target.requires,
      ...(target.requiresOneOf ? [target.requiresOneOf.join(' or ')] : []),
    ];
    const needs = needed.length > 0 ? ` (needs ${needed.join(', ')})` : '';
    lines.push(`  ${name.padEnd(width)} ${target.description}${needs}`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

function printStatus() {
  const manifest = readManifest(ROOT);
  const dropped = TARGET_NAMES.filter((name) => !manifest.targets.includes(name));
  const findings = checkProject(ROOT);
  process.stdout.write(
    [
      `Project:  ${manifest.name}`,
      `Profile:  ${manifest.profile}`,
      `Targets:  ${manifest.targets.join(', ')}`,
      `Dropped:  ${dropped.length > 0 ? dropped.join(', ') : 'none'}`,
      `Check:    ${findings.length === 0 ? 'consistent' : `${String(findings.length)} findings (pnpm prometeo check)`}`,
      '',
    ].join('\n'),
  );
}

/** @returns {boolean} */
function workingTreeIsClean() {
  try {
    const status = execFileSync('git', ['status', '--porcelain'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return status.trim() === '';
  } catch {
    // Not a git repository (a fresh copy of the template): nothing to lose
    // that git would have kept.
    return true;
  }
}

/**
 * @param {string} question
 * @returns {Promise<boolean>}
 */
async function confirm(question) {
  if (!process.stdin.isTTY) return false;
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await ask(readline, `${question} [y/N] `);
    return /^y(es)?$/i.test(answer.trim()) || /^s[ií]?$/i.test(answer.trim());
  } catch {
    return false;
  } finally {
    readline.close();
  }
}

// An npm package name: lower case, no spaces, an optional @scope/.
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;

/**
 * The root package's new name, asked on a terminal; Enter keeps the current one.
 * @param {string} current
 * @returns {Promise<string | undefined>} undefined to keep it
 */
async function askName(current) {
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (;;) {
      const answer = (
        await ask(readline, `Project name, the root package's (Enter keeps "${current}"): `)
      ).trim();
      if (answer === '' || answer === current) return undefined;
      if (PACKAGE_NAME.test(answer) && answer.length <= 214) return answer;
      process.stdout.write(
        '  A package name: lower case letters, digits and - . _ ~, no spaces.\n',
      );
    }
  } finally {
    readline.close();
  }
}

/**
 * What the menu chose, as `init` takes it: from the arrow keys on a terminal,
 * by number otherwise.
 * @returns {Promise<{ profile: string, kept: TargetName[], added: { target: TargetName, by: TargetName }[] }>}
 */
async function chooseFromMenu() {
  const keys =
    process.stdin.isTTY && typeof process.stdin.setRawMode === 'function'
      ? await selectWithKeys({ input: process.stdin, output: process.stdout })
      : await selectByNumber({ input: process.stdin, output: process.stdout });
  if (!keys) fail('cancelled');
  return targetsOf(keys);
}

/**
 * @param {{ profile: string, kept: TargetName[], added?: { target: TargetName, by: TargetName }[], also?: { target: TargetName, missing: string }[] }} choice
 * @param {{ name?: string, dryRun: boolean, yes: boolean, force: boolean, install: boolean, brief?: boolean }} options
 */
async function shape(choice, options) {
  const plan = planInit(ROOT, choice.kept);
  if (plan.dropped.length === 0 && !options.name) {
    process.stdout.write(
      `Nothing to drop: the project already has exactly ${plan.kept.join(', ')}.\n`,
    );
    return;
  }
  const lines = [
    `Profile ${choice.profile}: keeps ${plan.kept.join(', ')}; drops ${plan.dropped.length > 0 ? plan.dropped.join(', ') : 'nothing'}.`,
  ];
  for (const { target, by } of choice.added ?? []) {
    lines.push(`  ${target} comes with ${by}, which needs it.`);
  }
  for (const { target, missing } of choice.also ?? []) {
    lines.push(`  ${target} goes too: it needs ${missing}.`);
  }
  // The menu's summary names the apps and counts the rest; --dry-run, and
  // the flags, list every path.
  const brief = options.brief && !options.dryRun;
  if (brief) {
    const apps = plan.paths.filter((path) => /^(?:apps|packages)\/[^/]+$/.test(path));
    const others = plan.paths.length - apps.length;
    if (apps.length > 0) lines.push('', `Deletes ${apps.join(', ')},`);
    lines.push(
      `${apps.length > 0 ? 'and' : 'Deletes'} ${String(others)} other files and folders, strips marked blocks from ${String(plan.markedFiles.length)} files, removes ${String(plan.scripts.length)} root scripts.`,
    );
  } else {
    if (plan.paths.length > 0) lines.push('', 'Deletes:', ...plan.paths.map((path) => `  ${path}`));
    if (plan.markedFiles.length > 0) {
      lines.push(
        '',
        'Strips marked blocks from:',
        ...plan.markedFiles.map(({ file, blocks }) => `  ${file} (${String(blocks)})`),
      );
    }
    if (plan.scripts.length > 0) {
      lines.push('', 'Removes root scripts:', `  ${plan.scripts.join(', ')}`);
    }
  }
  if (options.name) lines.push('', `Renames the root package to ${options.name}.`);
  if (options.brief) {
    const flag =
      choice.profile === 'custom'
        ? `--targets ${plan.kept.join(',')}`
        : `--profile ${choice.profile}`;
    lines.push(
      '',
      `The same without the menu: pnpm prometeo init ${flag}${options.name ? ` --name ${options.name}` : ''}`,
      ...(options.dryRun ? [] : ['Every path: the same with --dry-run.']),
    );
  }
  process.stdout.write(`${lines.join('\n')}\n\n`);
  if (options.dryRun) {
    process.stdout.write('Dry run: nothing changed.\n');
    return;
  }
  if (!options.force && !workingTreeIsClean()) {
    fail('the working tree has uncommitted changes: commit or stash them first, or pass --force');
  }
  if (!options.yes && !(await confirm('Apply?'))) {
    fail('cancelled (pass --yes to apply without asking)');
  }
  const written = applyPlan(ROOT, plan, {
    profile: choice.profile,
    ...(options.name ? { name: options.name } : {}),
  });
  process.stdout.write('Applied.\n');
  if (options.install) {
    process.stdout.write('\nUpdating the lockfile (pnpm install)...\n');
    const install = spawnSync('pnpm', ['install'], { cwd: ROOT, stdio: 'inherit' });
    if (install.status !== 0) fail('pnpm install failed: fix it, then run `pnpm prometeo check`');
    // The APIs that stay no longer serve what was dropped (the mobile sessions'
    // routes, for one): their contracts and the clients' types follow, or each
    // API's drift spec and each client's typecheck fail (docs/api-conventions.md).
    process.stdout.write('\nRegenerating the contracts (pnpm contract)...\n');
    const contract = spawnSync('pnpm', ['run', '--if-present', 'contract'], {
      cwd: ROOT,
      stdio: 'inherit',
    });
    if (contract.status !== 0) fail('pnpm contract failed: fix it, then run `pnpm contract`');
  }
  formatWritten(written);
  const findings = checkProject(ROOT);
  if (findings.length > 0) {
    reportFindings(findings);
    fail('the project still refers to what was dropped (above)');
  }
  process.stdout.write(
    '\nThe project is consistent. Next: `pnpm verify`, then commit the result.\n',
  );
}

/**
 * Formats the files a plan rewrote: a stripped block can leave a blank line
 * too many, a rewritten JSON file a list Prettier puts on one line, and
 * `pnpm verify` starts with `pnpm format:check`. Needs the project's
 * dependencies; without them, says what to run.
 * @param {string[]} files relative to the root
 */
function formatWritten(files) {
  const present = files.filter((file) => existsSync(join(ROOT, file)));
  if (present.length === 0) return;
  const pkgPath = join(ROOT, 'node_modules', 'prettier', 'package.json');
  if (!existsSync(pkgPath)) {
    process.stdout.write(
      '\nPrettier is not installed: after `pnpm install`, run `pnpm format` (the files changed\n' +
        'above may have a blank line too many).\n',
    );
    return;
  }
  // Prettier's own entry, run with this Node: `pnpm exec` would first check
  // the dependencies against the lockfile, and install them, --no-install or not.
  const { bin } = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const entry = join(dirname(pkgPath), typeof bin === 'string' ? bin : bin.prettier);
  process.stdout.write(
    `\nFormatting the ${String(present.length)} files it changed (Prettier)...\n`,
  );
  const format = spawnSync(
    process.execPath,
    [entry, '--write', '--ignore-unknown', '--log-level', 'warn', '--', ...present],
    { cwd: ROOT, stdio: 'inherit' },
  );
  if (format.status !== 0) fail('Prettier failed: fix it, then run `pnpm format`');
}

/**
 * @param {import('./project.mjs').Finding[]} findings
 */
function reportFindings(findings) {
  for (const { file, line, message } of findings) {
    process.stdout.write(`${file}${line === undefined ? '' : `:${String(line)}`}: ${message}\n`);
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      profile: { type: 'string' },
      targets: { type: 'string' },
      name: { type: 'string' },
      all: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      yes: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      'no-install': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [command, ...rest] = positionals;
  if (values.help || !command) {
    process.stdout.write(`${USAGE}\n`);
    return;
  }
  if (values.name !== undefined && !PACKAGE_NAME.test(values.name)) {
    fail(`--name ${values.name}: a package name is lower case, with no spaces`);
  }
  const options = {
    ...(values.name ? { name: values.name } : {}),
    dryRun: values['dry-run'],
    yes: values.yes,
    force: values.force,
    install: !values['no-install'],
  };
  switch (command) {
    case 'profiles':
      printProfiles();
      return;
    case 'status':
      printStatus();
      return;
    case 'check': {
      if (values.all) {
        checkEveryCombination();
        return;
      }
      const shaped = values.profile !== undefined || values.targets !== undefined;
      const choice = shaped ? resolveTargets(values) : undefined;
      const findings = choice
        ? previewProfile(ROOT, choice.kept, choice.profile)
        : checkProject(ROOT);
      if (findings.length === 0) {
        process.stdout.write(
          choice
            ? `A project shaped to ${choice.profile} (${choice.kept.join(', ')}) would be consistent.\n`
            : 'The project is consistent with prometeo.json.\n',
        );
        return;
      }
      reportFindings(findings);
      fail(`${String(findings.length)} findings`);
      break;
    }
    case 'init': {
      if (values.profile || values.targets) {
        await shape(resolveTargets(values), options);
        return;
      }
      // Refused before the questions, not after them.
      if (!options.dryRun && !options.force && !workingTreeIsClean()) {
        fail(
          'the working tree has uncommitted changes: commit or stash them first, or pass --force',
        );
      }
      const choice = await chooseFromMenu();
      const name =
        options.name ?? (process.stdin.isTTY ? await askName(readManifest(ROOT).name) : undefined);
      await shape(choice, { ...options, ...(name ? { name } : {}), brief: true });
      return;
    }
    case 'remove': {
      const unknown = rest.filter((target) => !isTargetName(target));
      if (rest.length === 0 || unknown.length > 0) {
        fail(`remove needs targets among ${TARGET_NAMES.join(', ')}`);
      }
      const manifest = readManifest(ROOT);
      const { kept, also } = withoutDependents(
        manifest.targets,
        /** @type {TargetName[]} */ (rest),
      );
      if (kept.length === 0) fail('a project keeps at least one target');
      await shape({ profile: profileOf(kept), kept, also }, options);
      return;
    }
    default:
      fail(`unknown command "${command}"\n${USAGE}`);
  }
}

/**
 * Shapes a copy to every set of this project's targets that meets the
 * requirements, and reports what each would still refer to.
 */
function checkEveryCombination() {
  const { targets } = readManifest(ROOT);
  const sets = validCombinations(targets).filter((set) => set.length < targets.length);
  let failed = 0;
  for (const kept of sets) {
    const findings = previewProfile(ROOT, kept, profileOf(kept));
    if (findings.length === 0) continue;
    failed += 1;
    process.stdout.write(`\n${kept.join(', ')} (${profileOf(kept)}):\n`);
    reportFindings(findings);
  }
  if (failed > 0) fail(`${String(failed)} of ${String(sets.length)} target sets have findings`);
  process.stdout.write(
    `Every one of the ${String(sets.length)} target sets the requirements allow would be consistent.\n`,
  );
}

main().catch((/** @type {unknown} */ error) => {
  fail(error instanceof Error ? error.message : String(error));
});
