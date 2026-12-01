// Tests of `pnpm db:migrate|db:deploy|db:seed` (scripts/db.mjs): which API's
// script runs, with which arguments. Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dbPlan } from './db.mjs';

const BOTH = ['api', 'audit-api'];

describe('dbPlan', () => {
  test('the only API present, without --app', () => {
    assert.deepEqual(dbPlan(['migrate'], ['api']), { app: 'api', script: 'db:migrate', args: [] });
    assert.deepEqual(dbPlan(['seed'], ['audit-api']), {
      app: 'audit-api',
      script: 'db:seed',
      args: [],
    });
  });

  test('with both, --app is required and names the one', () => {
    assert.throws(() => dbPlan(['deploy'], BOTH), /api and audit-api: name the one with --app/);
    assert.deepEqual(dbPlan(['deploy', '--app', 'audit-api'], BOTH), {
      app: 'audit-api',
      script: 'db:deploy',
      args: [],
    });
    assert.deepEqual(dbPlan(['deploy', '--app=api'], BOTH).app, 'api');
  });

  test("every other argument goes to the API's script", () => {
    assert.deepEqual(dbPlan(['migrate', '--name', 'add_notes', '--app', 'api'], BOTH), {
      app: 'api',
      script: 'db:migrate',
      args: ['--name', 'add_notes'],
    });
  });

  test('refuses an unknown command, an app that is no API, and one the project lacks', () => {
    assert.throws(() => dbPlan([], BOTH), /Usage/);
    assert.throws(() => dbPlan(['reset'], BOTH), /Usage/);
    assert.throws(() => dbPlan(['migrate', '--app', 'web'], BOTH), /web is not an API/);
    assert.throws(() => dbPlan(['migrate', '--app', 'audit-api'], ['api']), /has no audit-api/);
    assert.throws(() => dbPlan(['migrate'], []), /no API/);
  });
});
