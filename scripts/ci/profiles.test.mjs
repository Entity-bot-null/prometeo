// Tests of scripts/ci/profiles.mjs (`node --test scripts/ci/profiles.test.mjs`).
// The check itself shapes and installs copies of the repository: CI runs it
// (`pnpm profiles:check`); these tests cover what it decides alone.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { PROFILES } from '../../tooling/prometeo/targets.mjs';
import { GATES, profilesToCheck } from './profiles.mjs';

describe('profilesToCheck', () => {
  test('every profile but full by default: full is this repository, checked by the gates', () => {
    const names = profilesToCheck(undefined);
    assert.deepEqual(
      names,
      Object.keys(PROFILES).filter((name) => name !== 'full'),
    );
    assert.ok(names.length > 0);
  });

  test('the ones asked for, refusing an unknown one', () => {
    assert.deepEqual(profilesToCheck('web, audit'), ['web', 'audit']);
    assert.throws(() => profilesToCheck('web,desktop'), /unknown profiles: desktop/);
  });
});

describe('GATES', () => {
  test('starts with the consistency check and runs the links, lint, types and unit suites', () => {
    assert.equal(GATES[0]?.name, 'consistency');
    for (const name of ['docs links', 'lint', 'typecheck', 'unit tests']) {
      assert.ok(
        GATES.some((gate) => gate.name === name),
        name,
      );
    }
  });
});
