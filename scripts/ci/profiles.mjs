// `pnpm profiles:check` and the CI workflow "Profiles": every profile a
// project can be created with keeps working. For each profile, a throwaway
// copy of this repository (the files git would ship) is shaped with
// `pnpm prometeo init`, installed, and put through the gates that need no
// services: the consistency check, lint, type checking, the unit suites and
// the repository's script tests. A marker in the wrong place, an import of a
// dropped app or a test that assumed every app was there fails here, not in
// the first project that hits it.
//
//   node scripts/ci/profiles.mjs [--profile web,app] [--keep]
//
// --profile limits the profiles (default: every profile but full, which is
// this repository itself and is checked by the quality gates); --keep leaves
// the copies to inspect, in the work folder (scripts/lib/work-folder.mjs:
// ~/.cache/prometeo/profiles by default, on disk).
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { newWorkCopy } from '../lib/work-folder.mjs';
import { projectFiles } from '../../tooling/prometeo/project.mjs';
import { PROFILES } from '../../tooling/prometeo/targets.mjs';
import { ROOT_PATH } from '../lib/workspace.mjs';

/**
 * The gates run in each shaped copy, in order; the first failure stops it.
 * `pnpm lint` and `pnpm typecheck` include the root's own files.
 * @type {readonly { name: string, command: string[] }[]}
 */
export const GATES = Object.freeze([
  { name: 'consistency', command: ['node', 'tooling/prometeo/cli.mjs', 'check'] },
  { name: 'docs links', command: ['pnpm', 'docs:check'] },
  { name: 'lint', command: ['pnpm', 'lint'] },
  { name: 'typecheck', command: ['pnpm', 'typecheck'] },
  { name: 'unit tests', command: ['pnpm', 'test'] },
  { name: 'script tests', command: ['pnpm', 'test:scripts'] },
]);

/**
 * The profiles to check: those asked for, or every one but full.
 * @param {string | undefined} asked comma-separated
 * @returns {string[]}
 */
export function profilesToCheck(asked) {
  const known = Object.keys(PROFILES);
  if (asked === undefined) return known.filter((name) => name !== 'full');
  const names = asked
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
  const unknown = names.filter((name) => !known.includes(name));
  if (unknown.length > 0) {
    throw new Error(`unknown profiles: ${unknown.join(', ')} (known: ${known.join(', ')})`);
  }
  return names;
}

/**
 * Runs a command in a folder, its output passed through.
 * @param {string[]} command
 * @param {string} cwd
 * @returns {boolean}
 */
function run(command, cwd) {
  const [file, ...args] = command;
  const result = spawnSync(/** @type {string} */ (file), args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, CI: process.env['CI'] ?? 'true', HUSKY: '0' },
  });
  return result.status === 0;
}

/**
 * Copies the repository's files to a fresh folder, shapes it to a profile
 * and runs every gate there.
 * @param {string} profile
 * @param {{ keep: boolean }} options
 * @returns {{ profile: string, failed?: string, dir: string }}
 */
function checkProfile(profile, options) {
  const dir = newWorkCopy('profiles', `${profile}-`);
  // Every file, the binary ones included: the copy builds and tests the apps,
  // and their images and fonts are part of them.
  for (const file of projectFiles(ROOT_PATH, { binary: true })) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    cpSync(join(ROOT_PATH, file), join(dir, file));
  }
  /** @type {{ name: string, command: string[] }[]} */
  const steps = [
    {
      name: 'init',
      command: [
        'node',
        'tooling/prometeo/cli.mjs',
        'init',
        '--profile',
        profile,
        '--yes',
        '--no-install',
      ],
    },
    // The lockfile still lists the dropped packages: the install updates it,
    // from the store and the registry, within the same release-delay policy.
    { name: 'install', command: ['pnpm', 'install', '--no-frozen-lockfile'] },
    // What `init` runs after its install, skipped here with it: the contracts,
    // then Prettier on the files it rewrote (the copy had no Prettier when
    // `init` ran; the rest of the tree is formatted already).
    { name: 'contract', command: ['pnpm', 'run', '--if-present', 'contract'] },
    {
      name: 'format',
      command: ['pnpm', 'exec', 'prettier', '--write', '--log-level', 'warn', '.'],
    },
    ...GATES,
  ];
  try {
    for (const step of steps) {
      process.stdout.write(`\n=== ${profile}: ${step.name} (${step.command.join(' ')})\n`);
      if (!run(step.command, dir)) return { profile, failed: step.name, dir };
    }
    return { profile, dir };
  } finally {
    if (!options.keep) rmSync(dir, { recursive: true, force: true });
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      profile: { type: 'string' },
      keep: { type: 'boolean', default: false },
    },
  });
  const results = profilesToCheck(values.profile).map((profile) =>
    checkProfile(profile, { keep: values.keep }),
  );
  process.stdout.write('\nProfiles:\n');
  const width = Math.max(...results.map(({ profile }) => profile.length));
  for (const { profile, failed, dir } of results) {
    const where = values.keep ? ` (${dir})` : '';
    process.stdout.write(
      `  ${profile.padEnd(width)} ${failed ? `FAILED at ${failed}` : 'ok'}${where}\n`,
    );
  }
  if (results.some(({ failed }) => failed !== undefined)) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
