// Tests of scripts/lib/workspace.mjs: which apps and packages a project has.
// Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  apps,
  appHasScript,
  hasApp,
  hasPackage,
  packageDirOf,
  packages,
  workspacePackages,
} from './workspace.mjs';

/** An app's folder (apps/<name>). */
const app = (/** @type {string} */ name) => `apps/${name}`;

/** A project of the app profile after `pnpm prometeo init`, in a folder of its own. */
const dir = mkdtempSync(join(tmpdir(), 'workspace-'));
after(() => {
  rmSync(dir, { recursive: true, force: true });
});
const root = pathToFileURL(`${dir}/`);
/**
 * @param {string} folder
 * @param {object} [manifest]
 */
function member(folder, manifest) {
  mkdirSync(join(dir, folder), { recursive: true });
  if (manifest) writeFileSync(join(dir, folder, 'package.json'), JSON.stringify(manifest));
}
member(app('api'), { name: 'api', scripts: { dev: 'nest start --watch' } });
member(app('mobile'), { name: 'mobile', scripts: { start: 'expo start' } });
member(app('landing'), { name: 'landing', scripts: { dev: 'astro dev' } });
// A folder left behind without its manifest (an emptied app) is no app.
member(app('web'));
member('packages/eslint-config', { name: '@prometeo/eslint-config' });
writeFileSync(join(dir, 'apps', 'README.md'), 'not an app');

describe('apps', () => {
  test('the folders of apps/ with a package.json, sorted', () => {
    assert.deepEqual(apps(root), ['api', 'landing', 'mobile']);
  });

  test('hasApp tells one that is there from one that is not', () => {
    assert.equal(hasApp('mobile', root), true);
    assert.equal(hasApp('web', root), false);
    assert.equal(hasApp('audit-api', root), false);
  });

  test('appHasScript: present and with that script', () => {
    assert.equal(appHasScript('api', 'dev', root), true);
    assert.equal(appHasScript('mobile', 'dev', root), false);
    assert.equal(appHasScript('audit-panel', 'dev', root), false);
  });

  test('none at all when apps/ is gone', () => {
    const empty = mkdtempSync(join(tmpdir(), 'workspace-empty-'));
    try {
      assert.deepEqual(apps(pathToFileURL(`${empty}/`)), []);
      assert.deepEqual(packages(pathToFileURL(`${empty}/`)), []);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  test("this repository's apps are named by their folders", () => {
    for (const { dir: folder, name } of workspacePackages()) {
      if (folder.startsWith('apps/')) assert.equal(name, folder.slice('apps/'.length));
    }
  });
});

describe('packages', () => {
  test('the folders of packages/ with a package.json', () => {
    assert.deepEqual(packages(root), ['eslint-config']);
    assert.equal(hasPackage('eslint-config', root), true);
    assert.equal(hasPackage('audit-contract', root), false);
  });
});

describe('workspacePackages', () => {
  test('apps first, then packages, with their manifests', () => {
    assert.deepEqual(
      workspacePackages(root).map(({ dir: folder, name }) => [folder, name]),
      [
        [app('api'), 'api'],
        [app('landing'), 'landing'],
        [app('mobile'), 'mobile'],
        ['packages/eslint-config', '@prometeo/eslint-config'],
      ],
    );
  });
});

describe('packageDirOf', () => {
  test("the package a file belongs to, or none for the repository's own files", () => {
    assert.equal(packageDirOf(`${app('mobile')}/src/app/_layout.tsx`, root), app('mobile'));
    assert.equal(packageDirOf(['apps', 'api', 'src', 'main.ts'].join('\\'), root), app('api'));
    assert.equal(
      packageDirOf('./packages/eslint-config/src/base.mjs', root),
      'packages/eslint-config',
    );
    assert.equal(packageDirOf(`${app('web')}/src/main.tsx`, root), undefined);
    assert.equal(packageDirOf('scripts/dev.mjs', root), undefined);
    assert.equal(packageDirOf('eslint.config.mjs', root), undefined);
  });
});
