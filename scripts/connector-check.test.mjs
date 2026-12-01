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
import { copyRepository, kindsToCheck, sdkRange, withZod } from './connector-check.mjs';
import { PRODUCT } from './connector.mjs';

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
  test('every kind whose app the repository has, or those asked for', () => {
    const root = join(TMP, 'kinds');
    write(root, `${PRODUCT.api}/package.json`, '{}');
    write(root, `${PRODUCT.mobile}/package.json`, '{}');
    assert.deepEqual(kindsToCheck(root, undefined), ['api', 'expo']);
    assert.deepEqual(kindsToCheck(root, 'expo, spa'), ['expo']);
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

describe('withZod', () => {
  const contract = JSON.stringify({ dependencies: { zod: '^4.6.7' } });

  test('adds the range the contract declares, the development dependencies kept in order', () => {
    const web = JSON.stringify({
      name: 'web',
      devDependencies: { vite: '^8', '@types/node': '^24' },
    });
    const next = JSON.parse(withZod(web, contract) ?? '{}');
    assert.deepEqual(Object.entries(next.devDependencies), [
      ['@types/node', '^24'],
      ['vite', '^8'],
      ['zod', '^4.6.7'],
    ]);
  });

  test('nothing when the app has zod already', () => {
    assert.equal(withZod(JSON.stringify({ dependencies: { zod: '^4' } }), contract), undefined);
    assert.equal(withZod(JSON.stringify({ devDependencies: { zod: '^4' } }), contract), undefined);
  });
});

describe('sdkRange', () => {
  test("an Expo module's range from the app's SDK", () => {
    assert.equal(sdkRange(JSON.stringify({ dependencies: { expo: '~58.0.23' } })), '~58.0.0');
    assert.throws(() => sdkRange(JSON.stringify({ dependencies: {} })), /declares no expo version/);
  });
});
