// `pnpm docs:check` and CI's static job: every relative link in the
// repository's Markdown reaches a file that exists, and every #anchor a
// heading of that file (GitHub's slugs), so a renamed section or a moved
// document never leaves a dead link behind. External links (http, mailto)
// are not fetched.
//
//   node scripts/check-docs.mjs [file.md ...]
//
// Without arguments, every Markdown file git tracks or would add.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ROOT_PATH } from './lib/workspace.mjs';

/**
 * GitHub's anchor for a heading: lowercased, punctuation dropped (letters,
 * digits, spaces, hyphens and underscores kept), spaces to hyphens; a repeated
 * one gets -1, -2...
 * @param {string} heading the heading's text, Markdown included
 */
export function slug(heading) {
  const text = heading
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~]/g, (match) => (match === '_' ? '_' : ''))
    .trim()
    .toLowerCase();
  return text.replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

/**
 * The anchors a Markdown text offers: its headings' slugs, deduplicated the
 * way GitHub does, and explicit `<a id>`/`<a name>` targets.
 * @param {string} text
 * @returns {Set<string>}
 */
export function anchorsOf(text) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  const anchors = new Set();
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const base = slug(heading[1] ?? '');
      const count = seen.get(base) ?? 0;
      anchors.add(count === 0 ? base : `${base}-${String(count)}`);
      seen.set(base, count + 1);
    }
    for (const match of line.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) anchors.add(match[1] ?? '');
  }
  return anchors;
}

/**
 * The relative links of a Markdown text, outside code: inline links and
 * reference definitions.
 * @param {string} text
 * @returns {{ line: number, target: string }[]}
 */
export function linksOf(text) {
  /** @type {{ line: number, target: string }[]} */
  const links = [];
  let fence = false;
  text.split('\n').forEach((content, index) => {
    if (/^\s*(```|~~~)/.test(content)) {
      fence = !fence;
      return;
    }
    if (fence) return;
    const withoutCode = content.replace(/`[^`]*`/g, '');
    for (const match of withoutCode.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      links.push({ line: index + 1, target: match[1] ?? '' });
    }
    const definition = /^\s*\[[^\]]+\]:\s*<?([^\s>]+)>?/.exec(withoutCode);
    if (definition) links.push({ line: index + 1, target: definition[1] ?? '' });
  });
  return links.filter(({ target }) => !/^[a-z][a-z0-9+.-]*:/i.test(target));
}

/**
 * Every broken link of the given Markdown files (relative to `root`).
 * @param {string[]} files
 * @param {string} [root]
 * @returns {string[]}
 */
export function checkDocs(files, root = ROOT_PATH) {
  /** @type {Map<string, Set<string>>} */
  const anchorCache = new Map();
  const anchorsFor = (/** @type {string} */ file) => {
    let anchors = anchorCache.get(file);
    if (!anchors) {
      anchors = anchorsOf(readFileSync(join(root, file), 'utf8'));
      anchorCache.set(file, anchors);
    }
    return anchors;
  };
  /** @type {string[]} */
  const problems = [];
  for (const file of files) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const { line, target } of linksOf(text)) {
      const [pathPart = '', anchor] = target.split('#');
      const path = decodeURI(pathPart);
      const resolved =
        path === ''
          ? file
          : normalize(join(dirname(file), path))
              .split(sep)
              .join('/');
      if (resolved.startsWith('..')) {
        problems.push(`${file}:${String(line)}: ${target} leaves the repository`);
        continue;
      }
      if (!existsSync(join(root, resolved))) {
        problems.push(`${file}:${String(line)}: ${target} does not exist`);
        continue;
      }
      if (anchor === undefined || anchor === '') continue;
      if (!/\.mdx?$/i.test(resolved) || statSync(join(root, resolved)).isDirectory()) continue;
      if (/^L\d+(-L\d+)?$/.test(anchor)) continue;
      if (!anchorsFor(resolved).has(decodeURIComponent(anchor).toLowerCase())) {
        problems.push(`${file}:${String(line)}: #${anchor} is not a heading of ${resolved}`);
      }
    }
  }
  return problems;
}

/** @returns {string[]} the Markdown files git tracks or would add */
function markdownFiles() {
  const output = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.md'],
    { cwd: ROOT_PATH, encoding: 'utf8' },
  );
  return output
    .split('\0')
    .filter((file) => file !== '' && existsSync(join(ROOT_PATH, file)))
    .filter((file) => !file.endsWith('CHANGELOG.md'));
}

function main() {
  const asked = process.argv.slice(2).map((file) => relative(ROOT_PATH, join(process.cwd(), file)));
  const files = asked.length > 0 ? asked : markdownFiles();
  const problems = checkDocs(files);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(`\n${String(problems.length)} broken links in ${String(files.length)} files.`);
    process.exit(1);
  }
  console.log(`${String(files.length)} Markdown files, every relative link and anchor resolves.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
