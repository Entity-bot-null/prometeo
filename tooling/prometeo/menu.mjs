// The menu of `pnpm prometeo init` run with neither --profile nor --targets:
// what the project will have, chosen with the arrow keys and the space bar
// (or by number where the terminal cannot read single keys), and what that
// keeps (docs/monorepo.md#creating-a-project). The state and the drawing are
// plain functions, tested without a terminal; selectWithKeys and
// selectByNumber talk to one.
import { emitKeypressEvents } from 'node:readline';
import { createInterface } from 'node:readline/promises';

import { CHOICES, profileOf, withRequirements } from './targets.mjs';

/** @typedef {import('./targets.mjs').TargetName} TargetName */
/**
 * @typedef {{ cursor: number, selected: readonly string[], message: string }} MenuState
 * @typedef {'confirm' | 'cancel' | undefined} MenuOutcome
 */

export const TITLE = 'What will this project have?';
const HELP = 'up/down: move · space: select · enter: confirm · esc: cancel';

/** @returns {MenuState} */
export function initialState() {
  return { cursor: 0, selected: [], message: '' };
}

/**
 * The targets a selection keeps, with those its choices need.
 * @param {readonly string[]} keys choice keys (CHOICES)
 * @returns {{ profile: string, kept: TargetName[], added: { target: TargetName, by: TargetName }[] }}
 */
export function targetsOf(keys) {
  const chosen = CHOICES.filter(({ key }) => keys.includes(key)).flatMap(({ targets }) => targets);
  const { kept, added } = withRequirements(chosen);
  return { profile: profileOf(kept), kept, added };
}

/**
 * The state after one key, and whether it ends the menu.
 * @param {MenuState} state
 * @param {string | undefined} key the key's name (readline's keypress), or the character typed
 * @returns {{ state: MenuState, outcome: MenuOutcome }}
 */
export function pressKey(state, key) {
  const count = CHOICES.length;
  const toggle = (/** @type {number} */ index) => {
    const { key: choice } = /** @type {(typeof CHOICES)[number]} */ (CHOICES[index]);
    const selected = state.selected.includes(choice)
      ? state.selected.filter((other) => other !== choice)
      : CHOICES.map((other) => other.key).filter(
          (other) => other === choice || state.selected.includes(other),
        );
    return { cursor: index, selected, message: '' };
  };
  switch (key) {
    case 'up':
    case 'k':
      return {
        state: { ...state, cursor: (state.cursor - 1 + count) % count },
        outcome: undefined,
      };
    case 'down':
    case 'j':
    case 'tab':
      return { state: { ...state, cursor: (state.cursor + 1) % count }, outcome: undefined };
    case 'space':
    case ' ':
      return { state: toggle(state.cursor), outcome: undefined };
    case 'return':
    case 'enter':
      return state.selected.length > 0
        ? { state, outcome: 'confirm' }
        : {
            state: { ...state, message: 'Select at least one, with the space bar.' },
            outcome: undefined,
          };
    case 'escape':
    case 'q':
      return { state, outcome: 'cancel' };
    default: {
      const index = Number(key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < count) {
        return { state: toggle(index), outcome: undefined };
      }
      return { state, outcome: undefined };
    }
  }
}

/**
 * What the selection keeps, in one line.
 * @param {readonly string[]} keys
 */
export function describeSelection(keys) {
  if (keys.length === 0) return 'Nothing selected yet.';
  const { profile, kept } = targetsOf(keys);
  return `Keeps ${kept.join(', ')} (profile ${profile}).`;
}

/**
 * The menu as drawn: every line cut to the terminal's width, so redrawing
 * it moves up exactly as many lines.
 * @param {MenuState} state
 * @param {number} [width]
 * @returns {string[]}
 */
export function renderMenu(state, width = 80) {
  const labelWidth = Math.max(...CHOICES.map(({ label }) => label.length));
  const fit = (/** @type {string} */ line) =>
    line.length < width ? line : `${line.slice(0, Math.max(width - 2, 0))}…`;
  const lines = [
    TITLE,
    `  ${HELP}`,
    '',
    ...CHOICES.map(({ key, label, description }, index) => {
      const pointer = index === state.cursor ? '>' : ' ';
      const box = state.selected.includes(key) ? '[x]' : '[ ]';
      return `${pointer} ${box} ${String(index + 1)}. ${label.padEnd(labelWidth)}  ${description}`;
    }),
    '',
    `  ${state.message || describeSelection(state.selected)}`,
  ];
  return lines.map(fit);
}

/**
 * The choices a line of numbers names ("1,3" or "1 3").
 * @param {string} answer
 * @returns {string[]} choice keys, in the menu's order
 */
export function parseNumbers(answer) {
  const numbers = answer
    .split(/[\s,]+/)
    .filter((part) => part !== '')
    .map(Number);
  const wrong = numbers.filter((n) => !Number.isInteger(n) || n < 1 || n > CHOICES.length);
  if (wrong.length > 0) {
    throw new Error(`no choice ${wrong.join(', ')}: choose among 1 to ${String(CHOICES.length)}`);
  }
  if (numbers.length === 0) throw new Error('choose at least one');
  return CHOICES.filter((_, index) => numbers.includes(index + 1)).map(({ key }) => key);
}

/**
 * The menu on a terminal that reads single keys: drawn again after each one.
 * @param {{ input: NodeJS.ReadStream, output: NodeJS.WriteStream }} io
 * @returns {Promise<string[] | undefined>} the choice keys, or undefined when cancelled
 */
export function selectWithKeys({ input, output }) {
  return new Promise((resolve) => {
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    let state = initialState();
    let drawn = 0;
    const draw = () => {
      const lines = renderMenu(state, output.columns || 80);
      // Back to the menu's first line, clear down, draw again.
      if (drawn > 0) output.write(`\x1b[${String(drawn)}F\x1b[0J`);
      output.write(`${lines.join('\n')}\n`);
      drawn = lines.length;
    };
    const finish = (/** @type {string[] | undefined} */ result) => {
      input.off('keypress', onKey);
      input.setRawMode(false);
      input.pause();
      output.write('\x1b[?25h');
      resolve(result);
    };
    const onKey = (/** @type {string | undefined} */ text, /** @type {any} */ key) => {
      if (key?.ctrl && key.name === 'c') {
        finish(undefined);
        return;
      }
      const next = pressKey(state, key?.name ?? text);
      state = next.state;
      draw();
      if (next.outcome === 'confirm') finish([...state.selected]);
      if (next.outcome === 'cancel') finish(undefined);
    };
    output.write('\x1b[?25l');
    input.on('keypress', onKey);
    draw();
  });
}

/**
 * The menu where single keys cannot be read (input piped in, some
 * terminals): numbered, answered with one line.
 * @param {{ input: NodeJS.ReadableStream, output: NodeJS.WritableStream }} io
 * @returns {Promise<string[]>}
 */
export async function selectByNumber({ input, output }) {
  const labelWidth = Math.max(...CHOICES.map(({ label }) => label.length));
  output.write(
    [
      TITLE,
      ...CHOICES.map(
        ({ label, description }, index) =>
          `  ${String(index + 1)}. ${label.padEnd(labelWidth)}  ${description}`,
      ),
      '',
    ].join('\n'),
  );
  const readline = createInterface({ input, output, terminal: false });
  try {
    const answer = await ask(readline, 'Numbers, separated by commas (such as 1,3): ');
    // A piped answer is not echoed: what follows starts on a line of its own.
    output.write('\n');
    return parseNumbers(answer);
  } finally {
    readline.close();
  }
}

/**
 * One question's answer; the input ending first (Ctrl+D, an empty pipe) is
 * an error, never a question left waiting while the process exits.
 * @param {import('node:readline/promises').Interface} readline
 * @param {string} question
 * @returns {Promise<string>}
 */
export function ask(readline, question) {
  return new Promise((resolve, reject) => {
    // After the answer's own callbacks: a last line and the end of the input
    // arrive together, and the line wins.
    const onClose = () => {
      setImmediate(() => {
        reject(new Error('the input ended before an answer'));
      });
    };
    readline.once('close', onClose);
    readline.question(question).then(
      (answer) => {
        readline.off('close', onClose);
        resolve(answer);
      },
      (/** @type {unknown} */ error) => {
        readline.off('close', onClose);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
