// Tests of `pnpm contract` (scripts/contract.mjs): which steps run, in which
// order, for the apps a project has. Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { CONTRACTS, contractSteps, EXPORT_ENV } from './contract.mjs';
import { hasApp, workspacePackages } from './lib/workspace.mjs';

/** An app's folder (apps/<name>). */
const app = (/** @type {string} */ name) => `apps/${name}`;

/** A workspace package as contractSteps reads it. */
const pkg = (
  /** @type {string} */ dir,
  /** @type {string[]} */ scripts,
  name = dir.split('/')[1] ?? dir,
) => ({
  dir,
  name,
  scripts,
});

const API = pkg(app('api'), ['openapi:export']);
const WEB = pkg(app('web'), ['api:types']);
const MOBILE = pkg(app('mobile'), ['api:types']);
const AUDIT_API = pkg(app('audit-api'), ['openapi:export']);
const PANEL = pkg(app('audit-panel'), ['api:types']);
const CONTRACT = pkg('packages/audit-contract', ['schemas'], '@prometeo/audit-contract');

/** @param {ReturnType<typeof contractSteps>} steps */
const summary = (steps) => steps.map((step) => `${step.dir} ${step.script} ${step.contract}`);

describe('contractSteps', () => {
  test('every target: the event contract first, then each API, then each client', () => {
    assert.deepEqual(summary(contractSteps([API, WEB, MOBILE, AUDIT_API, PANEL, CONTRACT])), [
      'packages/audit-contract schemas packages/audit-contract/schema/',
      `${app('api')} openapi:export openapi/api.json`,
      `${app('audit-api')} openapi:export openapi/audit-api.json`,
      `${app('web')} api:types openapi/api.json`,
      `${app('mobile')} api:types openapi/api.json`,
      `${app('audit-panel')} api:types openapi/audit-api.json`,
    ]);
  });

  test('the packages run by their package names', () => {
    assert.equal(contractSteps([CONTRACT])[0]?.package, '@prometeo/audit-contract');
  });

  test('a profile runs the steps of its own apps only', () => {
    // web: api, web, landing.
    assert.deepEqual(summary(contractSteps([API, WEB, pkg(app('landing'), [])])), [
      `${app('api')} openapi:export openapi/api.json`,
      `${app('web')} api:types openapi/api.json`,
    ]);
    // audit.
    assert.deepEqual(summary(contractSteps([AUDIT_API, PANEL, CONTRACT])), [
      'packages/audit-contract schemas packages/audit-contract/schema/',
      `${app('audit-api')} openapi:export openapi/audit-api.json`,
      `${app('audit-panel')} api:types openapi/audit-api.json`,
    ]);
    assert.deepEqual(contractSteps([pkg(app('landing'), [])]), []);
  });

  test('a package that should take part but lacks its script is an error, not a skip', () => {
    assert.throws(
      () => contractSteps([pkg(app('api'), [])]),
      /apps\/[a-z-]+ has no "openapi:export"/,
    );
  });

  test("this repository's packages have the scripts their steps run", () => {
    const steps = contractSteps(
      workspacePackages().map(({ dir, name, manifest }) => ({
        dir,
        name,
        scripts: Object.keys(manifest.scripts ?? {}),
      })),
    );
    // One export at least per API this project has; none without an API (the site).
    const apis = CONTRACTS.filter(({ api }) => hasApp(api));
    assert.equal(steps.length > 0, apis.length > 0);
    for (const { api } of apis) {
      assert.ok(
        steps.some((step) => step.dir === `apps/${api}` && step.script === 'openapi:export'),
        api,
      );
    }
  });
});

describe('EXPORT_ENV', () => {
  test("is each API's unit-spec environment, so the export is what its drift spec builds", () => {
    for (const { api } of CONTRACTS) {
      if (!hasApp(api)) continue;
      const config = readFileSync(
        new URL(`../apps/${api}/vitest.config.ts`, import.meta.url),
        'utf8',
      );
      assert.ok(config.includes(`NODE_ENV: '${EXPORT_ENV.NODE_ENV}'`), `${api}: NODE_ENV`);
      assert.ok(
        config.includes(`DATABASE_URL: '${EXPORT_ENV.DATABASE_URL}'`),
        `${api}: DATABASE_URL`,
      );
      assert.ok(
        config.includes("JWT_ACCESS_SECRET: 'unit-only-secret-not-for-real-use-'.padEnd(64, '0')"),
        `${api}: JWT_ACCESS_SECRET`,
      );
    }
  });
});
