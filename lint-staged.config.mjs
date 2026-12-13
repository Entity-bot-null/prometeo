// Pre-commit checks, on the staged files only so they stay fast. Type
// checking and tests run in pre-push; CI runs every gate on everything.
import { isAbsolute, relative, resolve } from 'node:path';
import { packageDirOf, ROOT_PATH } from './scripts/lib/workspace.mjs';

const ESLINT_FLAGS = '--fix --max-warnings=0 --no-warn-ignored';

/** A path as one argument of a lint-staged command (no shell: quotes only). */
const quoted = (/** @type {string} */ path) => JSON.stringify(path.replaceAll('\\', '/'));

/**
 * ESLint on staged files, each through its own package's configuration and
 * ESLint (`pnpm --dir <package> exec eslint`, run in that folder: the mobile
 * app's is ESLint 9, the rest ESLint 10), the repository's own files (scripts/,
 * tooling/, e2e/, the root configuration) through the root's. lint-staged
 * calls this again with fewer files when a command would be too long.
 * @param {string[]} files absolute, or relative to the root (--relative)
 * @returns {string[]}
 */
export function eslintCommands(files) {
  /** @type {Map<string, string[]>} by package folder, '' for the root */
  const byPackage = new Map();
  for (const file of files) {
    const absolute = isAbsolute(file) ? file : resolve(ROOT_PATH, file);
    const dir = packageDirOf(relative(ROOT_PATH, absolute)) ?? '';
    const list = byPackage.get(dir) ?? [];
    list.push(relative(resolve(ROOT_PATH, dir), absolute));
    byPackage.set(dir, list);
  }
  return [...byPackage].map(([dir, list]) => {
    const paths = list.map(quoted).join(' ');
    return dir === ''
      ? `eslint ${ESLINT_FLAGS} ${paths}`
      : `pnpm --dir ${quoted(dir)} exec eslint ${ESLINT_FLAGS} ${paths}`;
  });
}

export default {
  // Real environment files never reach git: only .env.example may be staged.
  '{.env*,*.env,.envrc}': 'node scripts/forbid-env-files.mjs',
  // --no-gitignore: a file forced past .gitignore (git add -f) is scanned too.
  '*': 'secretlint --maskSecrets --no-gitignore',
  '*.{ts,tsx,js,mjs,cjs,astro}': [eslintCommands, 'prettier --write'],
  '*.{json,md,yml,yaml,css,html}': 'prettier --write',
  // prometeo:begin api,audit
  // A contract step (dropping or renaming what the running version reads)
  // needs its reason (docs/database.md#expand-and-contract), in either API.
  'apps/{api,audit-api}/prisma/migrations/**/migration.sql': 'node scripts/check-migrations.mjs',
  // prometeo:end api,audit
};
