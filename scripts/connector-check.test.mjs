// Tests of scripts/connector-check.mjs (`pnpm connector:check`): which kinds
// it checks, the copy of the repository it works in, and the integration
// points it wires, against this repository's own product API when it has one
// (an integration point that moved fails here, long before the full check
// runs). The full check installs and runs every app's gates: CI runs it.
// Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  APPS,
  copyRepository,
  insertAt,
  kindsToCheck,
  sdkRange,
  wireApi,
  withZod,
} from './connector-check.mjs';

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
    write(root, 'apps/api/package.json', '{}');
    write(root, 'apps/mobile/package.json', '{}');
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

describe('insertAt', () => {
  test('after the anchor, before it, or after the first one past `from`', () => {
    const text = 'a\nb\nc\nb\n';
    assert.equal(insertAt({ text, file: 'f', anchor: 'b\n', insertion: 'x\n' }), 'a\nb\nx\nc\nb\n');
    assert.equal(
      insertAt({ text, file: 'f', anchor: 'b\n', insertion: 'x\n', before: true }),
      'a\nx\nb\nc\nb\n',
    );
    assert.equal(
      insertAt({ text, file: 'f', anchor: 'b\n', insertion: 'x\n', from: 'c\n' }),
      'a\nb\nc\nb\nx\n',
    );
  });

  test('an integration point that moved is named, never guessed', () => {
    assert.throws(
      () => insertAt({ text: 'a\n', file: 'src/x.ts', anchor: 'b', insertion: 'x' }),
      /^Error: src\/x\.ts: no "b"\. The integration point moved/,
    );
    assert.throws(
      () => insertAt({ text: 'b\na\n', file: 'src/x.ts', anchor: 'b', insertion: 'x', from: 'a' }),
      /^Error: src\/x\.ts: no "b" after "a"\./,
    );
  });
});

describe('wireApi', () => {
  const hasApi = existsSync(join(REPO, APPS.api, 'package.json'));

  test(
    "this repository's API: the connector's variables, module and webhook route",
    { skip: !hasApi },
    () => {
      const files = wireApi((path) => readFileSync(join(REPO, path), 'utf8'));
      const schema = files.get('apps/api/src/env/env.schema.ts') ?? '';
      assert.match(
        schema,
        /^import \{ AUDIT_ENV_SHAPE, checkAuditEnv \} from '\.\.\/audit\/audit-env\.js';$/m,
      );
      assert.match(
        schema,
        /\.\.\.AUDIT_ENV_SHAPE,\n {2}\}\)\n {2}\.superRefine\(\(values, ctx\) => \{\n {4}checkAuditEnv\(values, ctx\);\n/,
      );
      const module = files.get('apps/api/src/app.module.ts') ?? '';
      assert.match(module, /^import \{ AuditModule \} from '\.\/audit\/audit\.module\.js';$/m);
      assert.match(
        module,
        /^ {4}MailModule,\n(?: {4}\/\/.*\n)* {4}AuditModule\.forRoot\(auditConfigFromEnv\(env\)\),$/m,
      );
      assert.match(
        files.get('apps/api/src/openapi/openapi.spec.ts') ?? '',
        /^ {4}'POST \/api\/audit\/webhooks',$/m,
      );
    },
  );

  test('an API without an anchor is refused', () => {
    assert.throws(
      () => wireApi(() => 'export const nothing = 1;\n'),
      /env\.schema\.ts: no "import \{ z \} from 'zod';\\n"/,
    );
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
