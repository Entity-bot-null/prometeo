// Tests of scripts/e2e.mjs: what `pnpm test:e2e` builds before the suites.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { appsToBuild, SUITE_APPS } from './e2e.mjs';

const everything = () => true;

describe('SUITE_APPS', () => {
  test("names the suites of Playwright's configuration, no more and no fewer", () => {
    const config = readFileSync(new URL('../e2e/playwright.config.ts', import.meta.url), 'utf8');
    const body = config.slice(config.indexOf('const suites'), config.indexOf('const requested'));
    const suites = [...body.matchAll(/^ {2}'?([a-z][a-z-]*)'?: /gm)].map((match) => match[1]);
    assert.deepEqual([...suites].sort(), Object.keys(SUITE_APPS).sort());
  });
});

describe('appsToBuild', () => {
  test('builds the apps every suite serves when none is asked for', () => {
    const apps = appsToBuild(undefined, everything);
    for (const served of Object.values(SUITE_APPS)) {
      for (const app of served) assert.ok(apps.includes(app), app);
    }
    assert.equal(new Set(apps).size, apps.length);
  });

  test('adds nothing for a suite it does not know (Playwright refuses it)', () => {
    assert.deepEqual(appsToBuild('nope', everything), []);
  });

  // prometeo:begin web
  test('builds only what the suites asked for serve', () => {
    assert.deepEqual(appsToBuild(' web , ', everything), ['api', 'web']);
  });

  test('leaves out an app this project does not have', () => {
    assert.deepEqual(
      appsToBuild('web', (app) => app !== 'api'),
      ['web'],
    );
  });
  // prometeo:end web
});
