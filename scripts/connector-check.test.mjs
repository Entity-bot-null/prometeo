// Tests of scripts/connector-check.mjs (`pnpm connector:check`): which kinds
// it checks, the copy of the repository it works in, and the dependencies it
// adds (the integration points `pnpm connector add` wires are tested with it,
// in connector.test.mjs). The full check installs and runs every app's gates: CI runs it.
// Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { copyRepository, kindsToCheck } from './connector-check.mjs';
import { KINDS, PRODUCT } from './connector.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const TMP = mkdtempSync(join(tmpdir(), 'connector-check-test-'));

after(() => {
  rmSync(TMP, { recursive: true, force: true });
});

/**
 * @param {string} dir
 * @param {string} path
 * @param {string} content
 */
function write(dir, path, content) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), content);
}

describe('kindsToCheck', () => {
  test('every kind whose app and connector the repository has, or those asked for', () => {
    const root = join(TMP, 'kinds');
    for (const kind of Object.values(KINDS)) write(root, `${kind.packageDir}/package.json`, '{}');
    write(root, `${PRODUCT.api}/package.json`, '{}');
    write(root, `${PRODUCT.mobile}/package.json`, '{}');
    assert.deepEqual(kindsToCheck(root, undefined), ['api', 'expo']);
    assert.deepEqual(kindsToCheck(root, 'expo, spa'), ['expo']);
  });

  test("an app whose connector this Audit Hub left out (a product's other client) is not checked", () => {
    const root = join(TMP, 'embedded');
    write(root, `${KINDS.api?.packageDir ?? ''}/package.json`, '{}');
    write(root, `${PRODUCT.api}/package.json`, '{}');
    write(root, `${PRODUCT.mobile}/package.json`, '{}');
    assert.deepEqual(kindsToCheck(root, undefined), ['api']);
  });

  test('an unknown kind is refused', () => {
    assert.throws(
      () => kindsToCheck(REPO, 'api,cli'),
      /^Error: Unknown kind cli: one of api, spa, expo$/,
    );
  });
});

describe('copyRepository', () => {
  test('what is on disk: tracked and untracked files, never ignored ones or deleted ones', () => {
    const from = join(TMP, 'repo');
    const git = (/** @type {string[]} */ args) =>
      assert.equal(spawnSync('git', args, { cwd: from }).status, 0, args.join(' '));
    write(from, '.gitignore', 'node_modules/\n.env\n');
    write(from, 'tracked.txt', 'committed\n');
    write(from, 'gone.txt', 'committed, then deleted\n');
    git(['init', '--quiet']);
    git(['add', '.']);
    write(from, 'tracked.txt', 'edited, not committed\n');
    rmSync(join(from, 'gone.txt'));
    write(from, 'apps/new/file.ts', 'untracked\n');
    write(from, 'node_modules/x/index.js', 'ignored\n');
    write(from, '.env', 'SECRET=ignored\n');

    const to = join(TMP, 'copy');
    copyRepository(from, to);
    assert.equal(readFileSync(join(to, 'tracked.txt'), 'utf8'), 'edited, not committed\n');
    assert.equal(readFileSync(join(to, 'apps/new/file.ts'), 'utf8'), 'untracked\n');
    for (const path of ['gone.txt', 'node_modules', '.env']) {
      assert.equal(existsSync(join(to, path)), false, path);
    }
  });
});
