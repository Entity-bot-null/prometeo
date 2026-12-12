// @ts-check
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { DEFAULT_LOCALE, LOCALES } from './src/i18n/locales.ts';

// The public origin of the site: canonical and alternate links, the share
// picture, the sitemap, robots.txt. An origin only (scheme, host and port),
// from the environment of the build; without it, the address of the dev and
// preview servers. The site's image builds with a placeholder its web server
// replaces with SITE_ORIGIN as it answers (apps/site/Dockerfile,
// apps/site/nginx): one image, every environment.
const site = process.env.PUBLIC_URL ?? 'http://localhost:4371';
if (!URL.canParse(site) || new URL(site).origin !== site) {
  throw new Error(
    `PUBLIC_URL must be an origin such as https://example.com, without a path or a trailing slash: "${site}"`,
  );
}

// The folder the site lives in on its host: / (the default) for a domain of
// its own or the image, /<repository>/ for a GitHub Pages project site
// (.github/workflows/deploy-site.yml). Every link of the site goes through
// it (src/lib/paths.ts).
const base = process.env.PUBLIC_BASE_PATH ?? '/';
if (!/^\/([A-Za-z0-9._~-]+\/)*$/.test(base)) {
  throw new Error(
    `PUBLIC_BASE_PATH must start and end with a slash, such as / or /portfolio/: "${base}"`,
  );
}

export default defineConfig({
  site,
  base,
  // Every address ends in a slash: the built folders (work/index.html)
  // answer to it without a redirect, on any static host.
  trailingSlash: 'always',
  // Static files only: the web server hands them out as they are, nothing
  // runs per request.
  output: 'static',
  i18n: {
    locales: [...LOCALES],
    defaultLocale: DEFAULT_LOCALE,
    // The default language at the root (/), the others under their code (/es/).
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: DEFAULT_LOCALE,
        locales: Object.fromEntries(LOCALES.map((locale) => [locale, locale])),
      },
      // The not-found pages are for people who mistype an address, not for
      // search engines.
      filter: (page) => !/\/404\/?$/.test(new URL(page).pathname),
    }),
  ],
  // No image optimizer to install (sharp, skipped in pnpm-workspace.yaml:
  // ignoredOptionalDependencies): pictures are served as they are committed,
  // so commit them sized and compressed (WebP or AVIF, docs/site.md#pictures).
  // Astro still reads each one's width and height for its <img>.
  image: { service: { entrypoint: 'astro/assets/services/noop' } },
  build: {
    // Every stylesheet as a file, never inlined in a <style> tag, so the
    // Content-Security-Policy can allow styles from this origin only.
    inlineStylesheets: 'never',
  },
  // The dev server's toolbar would sit over the name on every page; the site
  // itself ships no script, so it has nothing to inspect.
  devToolbar: { enabled: false },
  server: { port: 4371 },
  vite: {
    plugins: [tailwindcss()],
    // Astro writes a small script straight into the page (below Vite's inline
    // limit) instead of a file: the Content-Security-Policy would refuse it in
    // production only, and the 0 kB JavaScript budget, which counts files,
    // would not see it. Every asset stays a file of this origin.
    build: { assetsInlineLimit: 0 },
    // The port the box of `pnpm dev` shows (scripts/dev-banner.mjs): fail
    // rather than move to another one.
    server: { strictPort: true },
  },
});
