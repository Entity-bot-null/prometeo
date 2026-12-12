#!/usr/bin/env node
// `pnpm prometeo`: shape a project created from Prometeo to its profile
// (docs/monorepo.md).
//
//   pnpm prometeo profiles                         the profiles and their targets
//   pnpm prometeo status                           the profile and targets of this project
//   pnpm prometeo init --profile <name> [options]  keep the profile's targets, drop the rest
//   pnpm prometeo init --targets api,web [options] the same, with an explicit target list
//   pnpm prometeo remove <target> [options]        drop one more target
//   pnpm prometeo check                            find what refers to a dropped target
//   pnpm prometeo check --profile <name>           the same, for a copy shaped to a profile
//
// Options: --name <package name> (init: the root package's new name),
// --dry-run (print the plan, change nothing), --yes (no confirmation),
// --force (run on a working tree with uncommitted changes), --no-install
// (skip the `pnpm install` that updates the lockfile, and the `pnpm contract`
// that regenerates the contracts after it).
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import {
  applyPlan,
  checkProject,
  planInit,
  previewProfile,
  readManifest,
  resolveTargets,
} from './project.mjs';
import { isTargetName, PROFILE_DESCRIPTIONS, PROFILES, TARGET_NAMES, TARGETS } from './targets.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const USAGE = `Usage:
  pnpm prometeo profiles
  pnpm prometeo status
  pnpm prometeo init (--profile <name> | --targets <a,b>) [--name <package>] [--dry-run] [--yes] [--force] [--no-install]
  pnpm prometeo remove <target> [--dry-run] [--yes] [--force] [--no-install]
  pnpm prometeo check [--profile <name> | --targets <a,b>]`;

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
  lines.push('', 'Targets:');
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
  const answer = await readline.question(`${question} [y/N] `);
  readline.close();
  return /^y(es)?$/i.test(answer.trim()) || /^s[ií]?$/i.test(answer.trim());
}

/**
 * @param {{ profile: string, kept: import('./targets.mjs').TargetName[] }} choice
 * @param {{ name?: string, dryRun: boolean, yes: boolean, force: boolean, install: boolean }} options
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
  if (options.name) lines.push('', `Renames the root package to ${options.name}.`);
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
  applyPlan(ROOT, plan, {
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
      const shaped = values.profile !== undefined || values.targets !== undefined;
      const choice = shaped ? resolveTargets(values) : undefined;
      const findings = choice
        ? previewProfile(ROOT, choice.kept, choice.profile)
        : checkProject(ROOT);
      if (findings.length === 0) {
        process.stdout.write(
          choice
            ? `A project shaped to ${choice.profile} would be consistent.\n`
            : 'The project is consistent with prometeo.json.\n',
        );
        return;
      }
      reportFindings(findings);
      fail(`${String(findings.length)} findings`);
      break;
    }
    case 'init': {
      if (!values.profile && !values.targets) fail(`init needs --profile or --targets\n${USAGE}`);
      await shape(resolveTargets(values), options);
      return;
    }
    case 'remove': {
      const [target] = rest;
      if (!target || !isTargetName(target)) {
        fail(`remove needs a target: ${TARGET_NAMES.join(', ')}`);
      }
      const manifest = readManifest(ROOT);
      const kept = manifest.targets.filter((name) => name !== target);
      const { profile } = resolveTargets({ targets: kept.join(',') });
      await shape({ profile, kept }, options);
      return;
    }
    default:
      fail(`unknown command "${command}"\n${USAGE}`);
  }
}

main().catch((/** @type {unknown} */ error) => {
  fail(error instanceof Error ? error.message : String(error));
});
