// The owner's name as the home page's monument: set as wide as the screen,
// on at most two lines. The size follows the longest line, so any name fills
// the width without running off it; it is chosen at build time, from a few
// steps in src/styles/global.css (.monument-*), since an inline style would
// need the Content-Security-Policy to allow it.

/** The steps of the monument's size, widest letters first. */
export type MonumentSize = 's' | 'm' | 'l' | 'xl';

/**
 * The class of each step in global.css, written out whole: Tailwind and the
 * lint read class names in the source, and a name built from pieces is
 * invisible to both.
 */
export const MONUMENT_CLASS = {
  s: 'monument-s',
  m: 'monument-m',
  l: 'monument-l',
  xl: 'monument-xl',
} as const satisfies Record<MonumentSize, string>;

/** Letters as a reader counts them: an accented letter or an emoji is one. */
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * The name on its lines: the ones given, or the name split at its last space
 * (one word stays on one line). Empty lines are dropped, at most two kept.
 */
export function monumentLines(name: string, lines?: readonly string[]): string[] {
  const given = (lines ?? []).map((line) => line.trim()).filter((line) => line !== '');
  if (given.length > 0) return given.slice(0, 2);
  const words = name.trim().replace(/\s+/g, ' ');
  const cut = words.lastIndexOf(' ');
  return cut === -1 ? [words] : [words.slice(0, cut), words.slice(cut + 1)];
}

/**
 * The size step for these lines: the longer the longest line, the smaller the
 * letters, so it always fits (global.css sets each step's size in vw).
 */
export function monumentSize(lines: readonly string[]): MonumentSize {
  const longest = Math.max(0, ...lines.map((line) => [...graphemes.segment(line)].length));
  if (longest <= 6) return 'xl';
  if (longest <= 8) return 'l';
  if (longest <= 11) return 'm';
  return 's';
}

/** The class of the step for these lines. */
export function monumentClass(lines: readonly string[]): string {
  return MONUMENT_CLASS[monumentSize(lines)];
}

/**
 * The advance of each capital in the display face (Unbounded, weight 800), in
 * hundredths of an em, measured once in a browser. With another display face
 * the estimate drifts a little, and the footer still fits the name: it sets
 * the exact length and lets the spacing take up the difference.
 */
const ADVANCE: Readonly<Record<string, number>> = {
  A: 98,
  B: 90,
  C: 94,
  D: 94,
  E: 80,
  F: 78,
  G: 97,
  H: 95,
  I: 36,
  J: 82,
  K: 88,
  L: 77,
  M: 126,
  N: 98,
  O: 97,
  P: 83,
  Q: 97,
  R: 86,
  S: 86,
  T: 83,
  U: 88,
  V: 95,
  W: 138,
  X: 90,
  Y: 94,
  Z: 82,
  ' ': 20,
  '-': 38,
  "'": 29,
  '.': 31,
};

/** A letter the table lacks: about as wide as an average capital. */
const ADVANCE_FALLBACK = 90;

/**
 * How wide a line is in the display face, in hundredths of an em, set in
 * capitals: an accented letter counts as its base letter.
 */
export function displayWidth(text: string): number {
  let width = 0;
  for (const { segment } of graphemes.segment(text.toLocaleUpperCase())) {
    const base = segment.normalize('NFD').charAt(0);
    width += ADVANCE[base] ?? ADVANCE_FALLBACK;
  }
  return width;
}
