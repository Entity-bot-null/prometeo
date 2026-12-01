// Target markers: the blocks of a shared text file that belong to some targets
// only (docs/monorepo.md#rules-every-change-follows). A block opens on a line
// that is only a comment saying `prometeo:begin` and a comma-separated list of
// targets, and closes on the next such line saying `prometeo:end` with the
// same list. Comment syntaxes: `#`, `//`, `--`, `<!-- -->`, `/* */`, `{/* */}`.
// Blocks do not nest. A block is kept when at least one of its targets is
// kept; a dropped block goes with both of its marker lines. In Markdown,
// fenced code blocks are text, never markers, so the docs can show examples.

const COMMENT_OPEN = String.raw`(?:#|\/\/|--|<!--|\/\*|\{\/\*)`;
const COMMENT_CLOSE = String.raw`(?:-->|\*\/\}|\*\/)?`;
/** A marker line: the whole line is one comment holding the marker. */
const MARKER_LINE = new RegExp(
  String.raw`^\s*${COMMENT_OPEN}\s*prometeo:(begin|end)(?:\s+([^\s]*?))?\s*${COMMENT_CLOSE}\s*$`,
);
/** A comment line that starts like a marker: malformed when not one. */
const MARKER_LIKE = new RegExp(String.raw`^\s*${COMMENT_OPEN}\s*prometeo:`);
const TARGET_LIST = /^[a-z][a-z0-9-]*(?:,[a-z][a-z0-9-]*)*$/;
const FENCE = /^\s*(```|~~~)/;

/**
 * @typedef {{ line: number, targets: string[] }} MarkerBlockStart
 * @typedef {{ start: number, end: number, targets: string[] }} MarkerBlock
 * @typedef {{ line: number, message: string }} MarkerProblem
 * @typedef {{ markdown?: boolean, knownTargets?: ReadonlySet<string> }} ScanOptions
 */

/**
 * Whether a file's markers follow Markdown's rules (fences are text).
 * @param {string} file
 */
export function isMarkdown(file) {
  return /\.mdx?$/i.test(file);
}

/**
 * Every marked block of a text, with the problems that make it unusable: a
 * malformed marker, an unclosed or unopened block, a nested one, an end
 * that does not repeat its begin's targets, an unknown target.
 * @param {string} text
 * @param {ScanOptions} [options]
 * @returns {{ blocks: MarkerBlock[], problems: MarkerProblem[] }}
 */
export function scanMarkers(text, options = {}) {
  const lines = text.split('\n');
  /** @type {MarkerBlock[]} */
  const blocks = [];
  /** @type {MarkerProblem[]} */
  const problems = [];
  /** @type {MarkerBlockStart | undefined} */
  let open;
  /** @type {string | undefined} */
  let fence;
  lines.forEach((content, index) => {
    const line = index + 1;
    if (options.markdown) {
      const fenceMatch = FENCE.exec(content);
      if (fenceMatch) {
        const token = /** @type {string} */ (fenceMatch[1]);
        if (fence === undefined) fence = token;
        else if (fence === token) fence = undefined;
        return;
      }
      if (fence !== undefined) return;
    }
    const match = MARKER_LINE.exec(content);
    if (!match) {
      if (MARKER_LIKE.test(content)) {
        problems.push({ line, message: 'malformed marker: expected prometeo:begin|end <targets>' });
      }
      return;
    }
    const kind = /** @type {string} */ (match[1]);
    const list = match[2] ?? '';
    if (!TARGET_LIST.test(list)) {
      problems.push({ line, message: `prometeo:${kind} needs a comma-separated list of targets` });
      return;
    }
    const targets = list.split(',');
    if (options.knownTargets) {
      for (const name of targets) {
        if (!options.knownTargets.has(name))
          problems.push({ line, message: `unknown target "${name}"` });
      }
    }
    if (kind === 'begin') {
      if (open) {
        problems.push({
          line,
          message: `blocks do not nest (one is open since line ${String(open.line)})`,
        });
        return;
      }
      open = { line, targets };
      return;
    }
    if (!open) {
      problems.push({ line, message: 'prometeo:end without a prometeo:begin' });
      return;
    }
    if ([...targets].sort().join(',') !== [...open.targets].sort().join(',')) {
      problems.push({
        line,
        message: `prometeo:end ${targets.join(',')} closes prometeo:begin ${open.targets.join(',')} (line ${String(open.line)})`,
      });
    }
    blocks.push({ start: open.line, end: line, targets: open.targets });
    open = undefined;
  });
  if (open) {
    problems.push({ line: open.line, message: 'prometeo:begin is never closed' });
  }
  return { blocks, problems };
}

/**
 * The text without the blocks whose targets are all dropped. Throws on a
 * malformed text: stripping it could delete the wrong lines.
 * @param {string} text
 * @param {ReadonlySet<string>} kept the targets the project keeps
 * @param {{ markdown?: boolean }} [options]
 * @returns {{ text: string, removed: number }}
 */
export function stripMarkers(text, kept, options = {}) {
  const { blocks, problems } = scanMarkers(text, options);
  if (problems.length > 0) {
    const first = /** @type {MarkerProblem} */ (problems[0]);
    throw new Error(`line ${String(first.line)}: ${first.message}`);
  }
  const dropped = blocks.filter((block) => !block.targets.some((name) => kept.has(name)));
  if (dropped.length === 0) return { text, removed: 0 };
  const lines = text.split('\n');
  const keep = lines.map(() => true);
  for (const block of dropped) {
    for (let line = block.start; line <= block.end; line += 1) keep[line - 1] = false;
  }
  return { text: lines.filter((_, index) => keep[index]).join('\n'), removed: dropped.length };
}

/**
 * Whether a text may hold a marker: a cheap filter before scanning.
 * @param {string} text
 */
export function hasMarkers(text) {
  return text.includes('prometeo:');
}
