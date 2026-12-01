// Tests of scripts/check-docs.mjs (`node --test scripts/check-docs.test.mjs`).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';

import { anchorsOf, checkDocs, linksOf, slug } from './check-docs.mjs';

const root = mkdtempSync(join(tmpdir(), 'check-docs-'));
after(() => rmSync(root, { recursive: true, force: true }));

describe('slug and anchorsOf', () => {
  test("GitHub's anchors: lowercase, punctuation out, repeats numbered", () => {
    assert.equal(slug('2.1 Get the code'), '21-get-the-code');
    assert.equal(slug('`pnpm verify` fails: what now?'), 'pnpm-verify-fails-what-now');
    assert.equal(slug('Rename it (REQUIERE CONFIGURACIÓN)'), 'rename-it-requiere-configuración');
    const anchors = anchorsOf(
      '# A\n## Setup\n```\n## Not a heading\n```\n## Setup\n<a id="here"></a>\n',
    );
    assert.deepEqual([...anchors].sort(), ['a', 'here', 'setup', 'setup-1']);
  });
});

describe('linksOf', () => {
  test('relative links outside code; external ones and code spans left alone', () => {
    const links = linksOf(
      '[a](docs/a.md#x) [b](https://example.com) `[c](c.md)`\n```\n[d](d.md)\n```\n[e]: ./e.md\n',
    );
    assert.deepEqual(
      links.map(({ target }) => target),
      ['docs/a.md#x', './e.md'],
    );
  });
});

describe('checkDocs', () => {
  test('reports a missing file, a missing anchor and a link out of the repository', () => {
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs', 'guide.md'), '# Guide\n\n## Install\n');
    writeFileSync(
      join(root, 'README.md'),
      '[ok](docs/guide.md#install) [self](#readme) [gone](docs/gone.md) [anchor](docs/guide.md#run) [out](../x.md)\n\n# Readme\n',
    );
    const problems = checkDocs(['README.md'], root);
    assert.equal(problems.length, 3);
    assert.match(problems.join('\n'), /docs\/gone\.md does not exist/);
    assert.match(problems.join('\n'), /#run is not a heading of docs\/guide\.md/);
    assert.match(problems.join('\n'), /\.\.\/x\.md leaves the repository/);
  });
});
