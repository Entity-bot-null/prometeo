// The files the two APIs keep identical (scripts/api-twins.json): the
// plumbing both carry (infrastructure, common, observability, the auth
// primitives…). Audit Hub shares no code with the product at run time, so
// each API holds its own copy; this test keeps the copies in step, so a fix to
// one reaches the other in the same change. Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

import { readManifest } from '../tooling/prometeo/project.mjs';
import { droppedPaths } from '../tooling/prometeo/targets.mjs';

const REPO = join(import.meta.dirname, '..');
const APIS = ['apps/api', 'apps/audit-api'];

/** @type {{ files: string[] }} */
const { files } = JSON.parse(readFileSync(join(import.meta.dirname, 'api-twins.json'), 'utf8'));

// A copy a project's profile dropped (the product API's web telemetry without
// the web app, say) is not missing: only the copies the project keeps compare.
const dropped = droppedPaths(new Set(readManifest(REPO).targets));
/** @param {string} path */
const isDropped = (path) => dropped.some((owned) => path === owned || path.startsWith(`${owned}/`));

/** @param {string} path */
const read = (path) => {
  try {
    return readFileSync(join(REPO, path), 'utf8');
  } catch {
    return undefined;
  }
};

describe('the twin files of the two APIs', () => {
  test('are listed once, in order', () => {
    assert.deepEqual(files, [...new Set(files)].sort());
  });

  test('are identical in both', () => {
    /** @type {string[]} */
    const problems = [];
    for (const file of files) {
      const [product, audit] = APIS.map((app) => read(`${app}/${file}`));
      if (product === undefined || audit === undefined) {
        const missing = APIS.filter(
          (app) => read(`${app}/${file}`) === undefined && !isDropped(`${app}/${file}`),
        );
        if (missing.length > 0) problems.push(`${file}: missing in ${missing.join(' and ')}`);
      } else if (product !== audit) {
        problems.push(`${file}: differs (diff ${APIS.map((app) => `${app}/${file}`).join(' ')})`);
      }
    }
    assert.deepEqual(
      problems,
      [],
      'Apply the change to both copies, or remove the file from scripts/api-twins.json if the two ' +
        'APIs mean it to differ.',
    );
  });
});
