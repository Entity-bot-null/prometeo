// Every address the site links to goes through here, so the site works in a
// folder of its host as well as at its root: a GitHub Pages project site
// lives at /<repository>/ (PUBLIC_BASE_PATH, astro.config.mjs).

/**
 * A path of the site inside the folder `base`: `base` starts and ends with a
 * slash ('/', '/portfolio/'), `path` starts with one ('/', '/work/').
 */
export function joinBase(base: string, path: string): string {
  if (!base.startsWith('/') || !base.endsWith('/')) {
    throw new Error(`A base folder starts and ends with a slash, such as "/": "${base}"`);
  }
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error(`A site path starts with one slash, such as "/work/": "${path}"`);
  }
  return `${base.slice(0, -1)}${path}`;
}

/** A path of the site as the browser must ask for it, in this build's folder. */
export function withBase(path: string): string {
  return joinBase(import.meta.env.BASE_URL, path);
}
