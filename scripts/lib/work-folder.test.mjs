// Tests of scripts/lib/work-folder.mjs: where the copying checks put their copies.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { workFolder } from './work-folder.mjs';

describe('workFolder', () => {
  test('takes PROMETEO_WORK_DIR first', () => {
    assert.equal(
      workFolder('profiles', { PROMETEO_WORK_DIR: '/disk/work' }),
      '/disk/work/profiles',
    );
  });

  test("else the user's cache folder, never the temporary one", () => {
    assert.equal(
      workFolder('profiles', { XDG_CACHE_HOME: '/home/u/.cache' }),
      '/home/u/.cache/prometeo/profiles',
    );
    assert.match(workFolder('profiles', {}), /[\\/]\.cache[\\/]prometeo[\\/]profiles$/);
  });
});
