// Tests of `pnpm contract` (scripts/contract.mjs): which steps run, in which
// order, for the apps a project has. Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { contractSteps } from './contract.mjs';
import { workspacePackages } from './lib/workspace.mjs';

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

const API = pkg('apps/api', ['openapi:export']);
const WEB = pkg('apps/web', ['api:types']);
const MOBILE = pkg('apps/mobile', ['api:types']);
const AUDIT_API = pkg('apps/audit-api', ['openapi:export']);
const PANEL = pkg('apps/audit-panel', ['api:types']);
const CONTRACT = pkg('packages/audit-contract', ['schemas'], '@prometeo/audit-contract');

/** @param {ReturnType<typeof contractSteps>} steps */
const summary = (steps) => steps.map((step) => `${step.dir} ${step.script} ${step.contract}`);

describe('contractSteps', () => {
  test('every target: the event contract first, then each API, then each client', () => {
    assert.deepEqual(summary(contractSteps([API, WEB, MOBILE, AUDIT_API, PANEL, CONTRACT])), [
      'packages/audit-contract schemas packages/audit-contract/schema/',
      'apps/api openapi:export openapi/api.json',
      'apps/audit-api openapi:export openapi/audit-api.json',
      'apps/web api:types openapi/api.json',
      'apps/mobile api:types openapi/api.json',
      'apps/audit-panel api:types openapi/audit-api.json',
    ]);
  });

  test('the packages run by their package names', () => {
    assert.equal(contractSteps([CONTRACT])[0]?.package, '@prometeo/audit-contract');
  });

  test('a profile runs the steps of its own apps only', () => {
    // web: api, web, landing.
    assert.deepEqual(summary(contractSteps([API, WEB, pkg('apps/landing', [])])), [
      'apps/api openapi:export openapi/api.json',
      'apps/web api:types openapi/api.json',
    ]);
    // audit.
    assert.deepEqual(summary(contractSteps([AUDIT_API, PANEL, CONTRACT])), [
      'packages/audit-contract schemas packages/audit-contract/schema/',
      'apps/audit-api openapi:export openapi/audit-api.json',
      'apps/audit-panel api:types openapi/audit-api.json',
    ]);
    assert.deepEqual(contractSteps([pkg('apps/landing', [])]), []);
  });

  test('a package that should take part but lacks its script is an error, not a skip', () => {
    assert.throws(() => contractSteps([pkg('apps/api', [])]), /apps\/api has no "openapi:export"/);
  });

  test("this repository's packages have the scripts their steps run", () => {
    const steps = contractSteps(
      workspacePackages().map(({ dir, name, manifest }) => ({
        dir,
        name,
        scripts: Object.keys(manifest.scripts ?? {}),
      })),
    );
    assert.ok(steps.length > 0);
  });
});
