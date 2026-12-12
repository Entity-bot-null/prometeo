import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hasMarkers, scanMarkers, stripMarkers } from './markers.mjs';

const KNOWN = new Set(['api', 'web', 'mobile', 'landing', 'audit', 'site']);

describe('scanMarkers', () => {
  it('finds blocks in every comment syntax', () => {
    const text = [
      '# prometeo:begin mobile',
      'a',
      '# prometeo:end mobile',
      '// prometeo:begin web,mobile',
      'b',
      '// prometeo:end mobile,web',
      '<!-- prometeo:begin audit -->',
      'c',
      '<!-- prometeo:end audit -->',
      '-- prometeo:begin api',
      'd',
      '-- prometeo:end api',
    ].join('\n');
    const { blocks, problems } = scanMarkers(text, { knownTargets: KNOWN });
    assert.deepEqual(problems, []);
    assert.deepEqual(
      blocks.map((block) => [block.start, block.end, block.targets.join(',')]),
      [
        [1, 3, 'mobile'],
        [4, 6, 'web,mobile'],
        [7, 9, 'audit'],
        [10, 12, 'api'],
      ],
    );
  });

  it('reports nesting, unclosed and unopened blocks', () => {
    const nested = scanMarkers(
      '# prometeo:begin web\n# prometeo:begin mobile\n# prometeo:end web\n',
    );
    assert.match(nested.problems[0]?.message ?? '', /do not nest/);
    const unclosed = scanMarkers('# prometeo:begin web\nx\n');
    assert.match(unclosed.problems[0]?.message ?? '', /never closed/);
    const unopened = scanMarkers('x\n# prometeo:end web\n');
    assert.match(unopened.problems[0]?.message ?? '', /without a prometeo:begin/);
  });

  it('reports an end that does not repeat its begin, and unknown or missing targets', () => {
    const mismatch = scanMarkers('# prometeo:begin web\n# prometeo:end mobile\n');
    assert.match(mismatch.problems[0]?.message ?? '', /closes prometeo:begin web/);
    const unknown = scanMarkers('# prometeo:begin desktop\n# prometeo:end desktop\n', {
      knownTargets: KNOWN,
    });
    assert.match(unknown.problems[0]?.message ?? '', /unknown target "desktop"/);
    const empty = scanMarkers('# prometeo:begin\n');
    assert.match(empty.problems[0]?.message ?? '', /needs a comma-separated list/);
  });
});

describe('marker lines', () => {
  it('are whole comment lines: prose and string literals that mention a marker are not', () => {
    const text = [
      '// Wrap it in `prometeo:begin <targets>` and `prometeo:end <targets>`.',
      "const example = '# prometeo:begin web';",
      '/* prometeo:begin web */',
      '{/* prometeo:end web */}',
    ].join('\n');
    const { blocks, problems } = scanMarkers(text);
    assert.deepEqual(problems, []);
    assert.deepEqual(blocks, [{ start: 3, end: 4, targets: ['web'] }]);
  });

  it('flags a comment that starts like a marker but is not one', () => {
    const { problems } = scanMarkers('# prometeo:begin Web\n# prometeo:ending\n');
    assert.equal(problems.length, 2);
  });

  it('are text inside a Markdown code fence', () => {
    const text = [
      '```yaml',
      '# prometeo:begin mobile',
      '```',
      '<!-- prometeo:begin web -->',
      'x',
      '<!-- prometeo:end web -->',
    ].join('\n');
    const { blocks, problems } = scanMarkers(text, { markdown: true });
    assert.deepEqual(problems, []);
    assert.deepEqual(blocks, [{ start: 4, end: 6, targets: ['web'] }]);
    assert.equal(
      scanMarkers(text).problems.length > 0,
      true,
      'outside Markdown the fence is not special',
    );
  });
});

describe('stripMarkers', () => {
  const text = [
    'shared',
    '# prometeo:begin mobile',
    'mobile only',
    '# prometeo:end mobile',
    '# prometeo:begin web,mobile',
    'web or mobile',
    '# prometeo:end web,mobile',
    'tail',
  ].join('\n');

  it('drops the blocks whose targets are all dropped, markers included', () => {
    const result = stripMarkers(text, new Set(['api', 'web']));
    assert.equal(result.removed, 1);
    assert.equal(
      result.text,
      [
        'shared',
        '# prometeo:begin web,mobile',
        'web or mobile',
        '# prometeo:end web,mobile',
        'tail',
      ].join('\n'),
    );
  });

  it('keeps a block when one of its targets is kept', () => {
    assert.equal(stripMarkers(text, new Set(['mobile'])).text, text);
  });

  it('drops every block when none of their targets is kept', () => {
    assert.equal(stripMarkers(text, new Set(['audit'])).text, ['shared', 'tail'].join('\n'));
  });

  it('refuses a malformed text', () => {
    assert.throws(() => stripMarkers('# prometeo:begin web\n', new Set()), /never closed/);
  });
});

describe('hasMarkers', () => {
  it('spots either marker', () => {
    assert.equal(hasMarkers('x prometeo:end web'), true);
    assert.equal(hasMarkers('nothing here'), false);
  });
});
