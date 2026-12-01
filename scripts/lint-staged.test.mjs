// Tests of the pre-commit ESLint commands (lint-staged.config.mjs): each
// staged file goes through the ESLint and the configuration of the package it
// belongs to. Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { eslintCommands } from '../lint-staged.config.mjs';
import { packages, ROOT_PATH } from './lib/workspace.mjs';

const FLAGS = '--fix --max-warnings=0 --no-warn-ignored';

describe('eslintCommands', () => {
  test("the repository's own files through the root's ESLint", () => {
    assert.deepEqual(eslintCommands(['scripts/dev.mjs', 'e2e/landing.e2e.ts']), [
      `eslint ${FLAGS} "scripts/dev.mjs" "e2e/landing.e2e.ts"`,
    ]);
  });

  test("a package's files through its own ESLint, in its folder, relative to it", () => {
    // packages/eslint-config is always there: the root's configuration uses it.
    assert.ok(packages().includes('eslint-config'));
    assert.deepEqual(
      eslintCommands([
        join(ROOT_PATH, 'packages', 'eslint-config', 'src', 'base.mjs'),
        'eslint.config.mjs',
        'packages/eslint-config/eslint.config.mjs',
      ]),
      [
        `pnpm --dir "packages/eslint-config" exec eslint ${FLAGS} "src/base.mjs" "eslint.config.mjs"`,
        `eslint ${FLAGS} "eslint.config.mjs"`,
      ],
    );
  });

  test('a file of a folder that is no package goes to the root (which ignores apps/)', () => {
    assert.deepEqual(eslintCommands(['apps/no-such-app/index.ts']), [
      `eslint ${FLAGS} "apps/no-such-app/index.ts"`,
    ]);
  });
});
