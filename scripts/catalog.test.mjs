// Tests of the default catalog (scripts/catalog.mjs): which dependencies it
// holds, at which version, and what `pnpm deps:check` refuses. Run: pnpm
// test:scripts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  catalogProblems,
  chooseVersion,
  keptOut,
  parseSpec,
  planCatalog,
  writeCatalogBlock,
} from './catalog.mjs';

// Fixture packages: an Expo app (it depends on expo) and two that are not.
const EXPO_APP = 'apps/phone';
const SITE = 'apps/brochure';
const SERVER = 'apps/server';
const EXPO = { dependencies: { expo: '~58.0.0' } };
const PLAIN = { dependencies: {} };

/**
 * @param {string} dir
 * @param {Record<string, string>} devDependencies
 * @param {Record<string, string>} [dependencies]
 */
const importer = (dir, devDependencies, dependencies = {}) => ({
  dir,
  manifest: { dependencies, devDependencies },
});

describe('parseSpec', () => {
  test('a caret, a tilde or an exact version; anything else is unreadable', () => {
    assert.deepEqual(parseSpec('^5.1.1'), { operator: '^', version: [5, 1, 1], pre: '' });
    assert.deepEqual(parseSpec('~6.0.3'), { operator: '~', version: [6, 0, 3], pre: '' });
    assert.deepEqual(parseSpec('7.10.1'), { operator: '', version: [7, 10, 1], pre: '' });
    assert.equal(parseSpec('>=1.0.0'), undefined);
    assert.equal(parseSpec('latest'), undefined);
  });
});

describe('chooseVersion', () => {
  test('the newest version its users declare, within one major', () => {
    assert.deepEqual(chooseVersion('vitest', ['^5.0.4', '^5.1.1', '^5.1.0']), { spec: '^5.1.1' });
    assert.deepEqual(chooseVersion('prisma', ['7.10.0', '7.10.1']), { spec: '7.10.1' });
    assert.deepEqual(chooseVersion('next', ['^2.0.0-rc.1', '^2.0.0']), { spec: '^2.0.0' });
  });

  test('different majors or operators need a recorded choice', () => {
    assert.match(
      /** @type {{ problem: string }} */ (chooseVersion('left-pad', ['^1.0.0', '^2.0.0'], {}))
        .problem,
      /left-pad: its users declare \^1\.0\.0, \^2\.0\.0/,
    );
    assert.ok('problem' in chooseVersion('left-pad', ['~1.2.0', '^1.2.0'], {}));
    assert.deepEqual(chooseVersion('left-pad', ['^1.0.0', '^2.0.0'], { 'left-pad': '^2.0.0' }), {
      spec: '^2.0.0',
    });
  });
});

describe('keptOut', () => {
  test('the Expo-managed dependencies, in an Expo app only', () => {
    for (const name of ['react', 'expo', 'expo-router', 'react-native-screens', 'typescript']) {
      assert.equal(keptOut(name, EXPO), true, name);
    }
    assert.equal(keptOut('zod', EXPO), false);
    assert.equal(keptOut('react', PLAIN), false);
  });

  test('the OpenTelemetry packages join it: both APIs share their versions', () => {
    assert.equal(keptOut('@opentelemetry/api', PLAIN), false);
    assert.equal(keptOut('@opentelemetry/sdk-trace', PLAIN), false);
  });
});

describe('planCatalog and catalogProblems', () => {
  const importers = [
    importer('', { typescript: '~6.0.3' }),
    importer(SITE, { typescript: '~6.0.3', vitest: '^5.1.1' }, { react: '^19.3.1' }),
    importer(SERVER, { typescript: '~6.0.3', vitest: '^5.0.4' }, { zod: '^4.6.7' }),
    importer(
      EXPO_APP,
      { typescript: '~6.0.3' },
      { expo: '~58.0.0', react: '19.3.0', zod: '^4.6.7' },
    ),
  ];

  test("what two packages or more share, at its newest version, an Expo app's Expo-managed ones aside", () => {
    assert.deepEqual(planCatalog(importers, {}), {
      catalog: { typescript: '~6.0.3', vitest: '^5.1.1', zod: '^4.6.7' },
      problems: [],
    });
  });

  test('a shared dependency declared apart, an unused entry, a missing one', () => {
    const problems = catalogProblems(
      [
        importer('', { typescript: 'catalog:' }),
        importer(SITE, { typescript: '~6.0.3', vitest: 'catalog:' }),
      ],
      { typescript: '~6.0.3', zod: '^4.6.7' },
    );
    assert.equal(problems.length, 3);
    assert.match(
      problems[0] ?? '',
      /typescript: used by the root, apps\/brochure, but apps\/brochure/,
    );
    assert.match(problems.join('\n'), /vitest is "catalog:", but the catalog has no vitest/);
    assert.match(problems.join('\n'), /the catalog's zod is used by no package/);
  });

  test('nothing to say once every shared dependency is "catalog:"', () => {
    assert.deepEqual(
      catalogProblems(
        [
          importer('', { typescript: 'catalog:' }),
          importer(SITE, { typescript: 'catalog:' }),
          importer(EXPO_APP, { typescript: '~6.0.3' }, { expo: '~58.0.0' }),
        ],
        { typescript: '~6.0.3' },
      ),
      [],
    );
  });
});

describe('writeCatalogBlock', () => {
  test('after the packages, then replaced in place, its comment included', () => {
    const text = 'packages:\n  - apps/*\n\nengineStrict: true\n';
    const once = writeCatalogBlock(text, { '@types/node': '^24.19.2', zod: '^4.6.7' });
    assert.match(
      once,
      /packages:\n {2}- apps\/\*\n\n#[^\n]*\n(#[^\n]*\n)*catalog:\n {2}'@types\/node': \^24\.19\.2\n {2}zod: \^4\.6\.7\n\nengineStrict: true\n$/,
    );
    const twice = writeCatalogBlock(once, { zod: '^4.7.0' });
    assert.equal((twice.match(/^catalog:$/gm) ?? []).length, 1);
    assert.equal((twice.match(/^# Every dependency/gm) ?? []).length, 1);
    assert.match(twice, /catalog:\n {2}zod: \^4\.7\.0\n\nengineStrict: true\n$/);
  });
});
