import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { describe, it } from 'node:test';

import {
  describeSelection,
  initialState,
  parseNumbers,
  pressKey,
  renderMenu,
  selectByNumber,
  targetsOf,
} from './menu.mjs';
import { CHOICES } from './targets.mjs';

/**
 * The state after a run of keys, and the outcome of the last one.
 * @param {string[]} keys
 */
function press(keys) {
  let state = initialState();
  /** @type {import('./menu.mjs').MenuOutcome} */
  let outcome;
  for (const key of keys) ({ state, outcome } = pressKey(state, key));
  return { state, outcome };
}

describe('the menu of pnpm prometeo init', () => {
  it('moves with the arrows, around the ends, and selects with the space bar', () => {
    assert.equal(press(['up']).state.cursor, CHOICES.length - 1);
    assert.equal(press(['down', 'down']).state.cursor, 2);
    assert.deepEqual(press(['space', 'down', 'down', 'space']).state.selected, [
      'mobile',
      'landing',
    ]);
    // Selected again: left out. A number selects its line and moves there.
    assert.deepEqual(press(['space', 'space']).state.selected, []);
    assert.deepEqual(press(['3', '1']).state, {
      cursor: 0,
      selected: ['mobile', 'landing'],
      message: '',
    });
  });

  it('confirms a selection, asks for one when there is none, and can be left', () => {
    const empty = press(['return']);
    assert.equal(empty.outcome, undefined);
    assert.match(empty.state.message, /Select at least one/);
    assert.equal(press(['2', 'return']).outcome, 'confirm');
    assert.equal(press(['escape']).outcome, 'cancel');
    assert.equal(press(['q']).outcome, 'cancel');
  });

  it('keeps what each choice needs: the API, and the pages the stores require', () => {
    assert.deepEqual(targetsOf(['mobile']).kept, ['api', 'mobile', 'landing']);
    assert.equal(targetsOf(['mobile']).profile, 'app');
    assert.deepEqual(targetsOf(['web']).kept, ['api', 'web']);
    assert.equal(targetsOf(['mobile', 'web', 'landing']).profile, 'platform-landing');
    assert.equal(targetsOf(['landing']).profile, 'landing');
    assert.equal(targetsOf(['mobile', 'audit']).profile, 'app-audit');
    assert.equal(targetsOf(CHOICES.map(({ key }) => key)).profile, 'full');
    assert.equal(describeSelection(['web']), 'Keeps api, web (profile web).');
  });

  it('draws every choice on its own line, cut to the width', () => {
    const lines = renderMenu(press(['down', 'space']).state, 60);
    assert.ok(lines.every((line) => line.length <= 60));
    const choices = lines.filter((line) => /^[> ] \[[x ]\] \d\. /.test(line));
    assert.equal(choices.length, CHOICES.length);
    assert.match(choices[1] ?? '', /^> \[x\] 2\. Web app/);
    assert.match(lines.at(-1) ?? '', /Keeps api, web \(profile web\)/);
  });

  it('reads numbers where single keys cannot be read', async () => {
    assert.deepEqual(parseNumbers('3, 1'), ['mobile', 'landing']);
    assert.deepEqual(parseNumbers('2 2'), ['web']);
    assert.throws(() => parseNumbers('0,6'), /no choice 0, 6/);
    assert.throws(() => parseNumbers(' '), /at least one/);

    const input = new PassThrough();
    const output = new PassThrough();
    input.end('1,3\n');
    assert.deepEqual(await selectByNumber({ input, output }), ['mobile', 'landing']);
    assert.match(String(output.read()), /1\. Mobile app/);

    // An input that ends first is an error, not a question left waiting.
    const ended = new PassThrough();
    ended.end('');
    await assert.rejects(
      selectByNumber({ input: ended, output: new PassThrough() }),
      /input ended/,
    );
  });
});
