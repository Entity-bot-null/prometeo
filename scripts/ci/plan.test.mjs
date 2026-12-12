// Tests of scripts/ci/plan.mjs (`node --test scripts/ci/plan.test.mjs`): the
// quality gates skip an app's jobs only when a change cannot affect it, and
// run everything on main, for a release, and when a shared file changes.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { APPS, IMAGES, plan, workspaceGraph } from './plan.mjs';

const ALL = ['api', 'audit-api', 'audit-panel', 'landing', 'mobile', 'site', 'web'];

/** A repository with the workspace packages of Prometeo's full profile. */
const root = mkdtempSync(join(tmpdir(), 'plan-'));
after(() => rmSync(root, { recursive: true, force: true }));
/** @param {string} folder @param {object} manifest */
function pkg(folder, manifest) {
  mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(join(root, folder, 'package.json'), JSON.stringify(manifest));
}
pkg('apps/api', { name: 'api' });
pkg('apps/web', { name: 'web', dependencies: { '@prometeo/audit-web': 'workspace:*' } });
pkg('apps/mobile', { name: 'mobile', dependencies: { '@prometeo/audit-expo': 'workspace:^' } });
pkg('apps/landing', { name: 'landing' });
pkg('apps/site', { name: 'site' });
pkg('apps/audit-api', {
  name: 'audit-api',
  dependencies: { '@prometeo/audit-contract': 'workspace:*' },
});
pkg('apps/audit-panel', { name: 'audit-panel' });
pkg('packages/audit-contract', {
  name: '@prometeo/audit-contract',
  dependencies: { zod: '^4.0.0' },
});
pkg('packages/audit-web', {
  name: '@prometeo/audit-web',
  dependencies: { '@prometeo/audit-contract': 'workspace:*' },
});
pkg('packages/audit-expo', {
  name: '@prometeo/audit-expo',
  devDependencies: { '@prometeo/audit-contract': 'workspace:*' },
});
const graph = workspaceGraph(pathToFileURL(`${root}/`));

/** The apps whose jobs run. @param {ReturnType<typeof plan>} result */
const running = (result) => APPS.filter((app) => result.affected[app]);
/** @param {string[]} changed @param {string[]} [present] */
const forChange = (changed, present = ALL) => plan({ present, graph, changed });

describe('every app runs', () => {
  test('on main, for a release, or when the diff cannot be read (no diff)', () => {
    const result = plan({ present: ALL, graph, changed: null });
    assert.equal(result.all, true);
    assert.deepEqual(running(result).sort(), [...ALL].sort());
    assert.deepEqual(
      result.images.map(({ image }) => image),
      IMAGES.map(({ image }) => image),
    );
    assert.deepEqual(result.publicSuites, ['landing', 'app-links']);
  });

  test('when a file every app depends on changes', () => {
    for (const file of [
      'pnpm-lock.yaml',
      'package.json',
      'pnpm-workspace.yaml',
      'turbo.json',
      'tsconfig.base.json',
      '.dockerignore',
      '.github/workflows/quality-gates.yml',
      '.github/actions/setup/action.yml',
      'scripts/ci/plan.mjs',
      'scripts/tool-images/Dockerfile',
    ]) {
      assert.equal(forChange([file]).all, true, file);
    }
  });
});

describe('a change runs the apps it can affect', () => {
  test("an app's own files", () => {
    assert.deepEqual(running(forChange(['apps/landing/src/pages/index.astro'])), ['landing']);
    const api = forChange(['apps/api/src/main.ts']);
    assert.deepEqual(running(api), ['api']);
    assert.deepEqual(
      api.images.map(({ image }) => image),
      ['api', 'api-migrate'],
    );
    assert.deepEqual(api.publicSuites, []);
  });

  test('a workspace package, for every app that depends on it, directly or not', () => {
    assert.deepEqual(running(forChange(['packages/audit-contract/src/event.ts'])).sort(), [
      'audit-api',
      'mobile',
      'web',
    ]);
    assert.deepEqual(running(forChange(['packages/audit-expo/src/index.ts'])), ['mobile']);
  });

  test('a contract, for the API that generates it and the clients generated from it', () => {
    assert.deepEqual(running(forChange(['openapi/api.json'])).sort(), ['api', 'mobile', 'web']);
    assert.deepEqual(running(forChange(['openapi/audit-api.json'])).sort(), [
      'audit-api',
      'audit-panel',
    ]);
  });

  test('a browser suite, for the apps it tests', () => {
    assert.deepEqual(running(forChange(['e2e/web/auth.e2e.ts'])), ['web']);
    assert.deepEqual(running(forChange(['e2e/audit/panel.e2e.ts'])).sort(), [
      'audit-api',
      'audit-panel',
    ]);
    assert.deepEqual(forChange(['e2e/landing/app-links.e2e.ts']).publicSuites, [
      'landing',
      'app-links',
    ]);
  });

  test("the public web image's files rebuild it and run its suites, nothing else", () => {
    const result = forChange(['deploy/web-image/nginx/routes/web.conf.template']);
    assert.deepEqual(running(result), []);
    assert.deepEqual(
      result.images.map(({ image }) => image),
      ['web'],
    );
    assert.deepEqual(result.publicSuites, ['landing', 'app-links']);
  });

  test('the web app rebuilds the public web image; the mobile app does not', () => {
    assert.ok(forChange(['apps/web/src/main.tsx']).images.some(({ image }) => image === 'web'));
    const mobile = forChange(['apps/mobile/src/app/_layout.tsx']);
    assert.deepEqual(mobile.images, []);
    assert.deepEqual(mobile.publicSuites, ['app-links']);
  });

  test('a file no app owns runs only the repository-wide gates', () => {
    const result = forChange([
      'docs/manual.md',
      'README.md',
      'infra/terraform/digitalocean/main.tf',
    ]);
    assert.equal(result.all, false);
    assert.deepEqual(running(result), []);
    assert.deepEqual(result.images, []);
    assert.deepEqual(result.publicSuites, []);
  });
});

describe('only the apps the repository holds', () => {
  test('an audit project plans no product app, and no product image', () => {
    const result = plan({ present: ['audit-api', 'audit-panel'], graph, changed: null });
    assert.deepEqual(running(result), ['audit-api', 'audit-panel']);
    assert.deepEqual(
      result.images.map(({ image }) => image),
      ['audit-api', 'audit-api-migrate', 'audit-panel'],
    );
    assert.deepEqual(result.publicSuites, []);
  });

  test('a web project builds the public web image from the landing and the web app', () => {
    const result = plan({
      present: ['api', 'landing', 'web'],
      graph,
      changed: ['openapi/api.json'],
    });
    assert.deepEqual(running(result), ['api', 'web']);
    assert.deepEqual(
      result.images.map(({ image }) => image),
      ['api', 'api-migrate', 'web'],
    );
    assert.deepEqual(result.publicSuites, []);
  });
});

describe('the portfolio site', () => {
  test('runs alone when its own files change, with its image', () => {
    for (const file of [
      'apps/site/src/pages/index.astro',
      'e2e/site/site.e2e.ts',
      'scripts/site-image.test.mjs',
    ]) {
      const result = forChange([file]);
      assert.deepEqual(running(result), ['site'], file);
      assert.deepEqual(
        result.images.map(({ image }) => image),
        ['site'],
        file,
      );
      assert.deepEqual(result.publicSuites, [], file);
    }
  });

  test('stays out of a change to the product or Audit Hub', () => {
    for (const file of ['apps/landing/src/pages/index.astro', 'apps/audit-panel/src/main.tsx']) {
      assert.equal(forChange([file]).affected.site, false, file);
    }
  });

  test('is the whole plan of a project that holds only the site', () => {
    const result = plan({ present: ['site'], graph, changed: null });
    assert.deepEqual(running(result), ['site']);
    assert.deepEqual(result.publicSuites, []);
  });
});
