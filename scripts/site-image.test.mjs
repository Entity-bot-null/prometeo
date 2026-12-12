// The portfolio site's image (apps/site/Dockerfile, apps/site/nginx/): what
// its server answers must agree with what the site builds. Run by
// `pnpm test:scripts`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/** @param {string} path */
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const config = read('apps/site/nginx/default.conf.template');
const locales = read('apps/site/src/i18n/locales.ts');
const dockerfile = read('apps/site/Dockerfile');
const headers = read('apps/site/nginx/security-headers.conf');
const layout = read('apps/site/src/layouts/Base.astro');

/** The languages of the site, from locales.ts: the default first. */
function siteLocales() {
  const list = /export const LOCALES = \[([^\]]*)\]/.exec(locales)?.[1] ?? '';
  const codes = [...list.matchAll(/'([a-z-]+)'/g)].map(([, code]) => code);
  const fallback = /export const DEFAULT_LOCALE: Locale = '([a-z-]+)'/.exec(locales)?.[1];
  return { codes, fallback };
}

describe('the site image', () => {
  it('answers an unknown address with the not-found page of its language', () => {
    const { codes, fallback } = siteLocales();
    assert.ok(codes.includes(fallback ?? ''), 'the default language is one of the languages');
    const map = /map \$uri \$site_not_found \{([^}]*)\}/.exec(config)?.[1] ?? '';
    assert.match(map, /default \/404\.html;/);
    const mapped = [...map.matchAll(/~\^\/([a-z-]+)\/ \/\1\/404\/index\.html;/g)].map(
      ([, code]) => code,
    );
    assert.deepEqual(
      mapped.sort(),
      codes.filter((code) => code !== fallback).sort(),
      'one line per language besides the default',
    );
  });

  it('builds the pages for the placeholder origin the server replaces', () => {
    const placeholder = 'https://public-origin.invalid';
    assert.ok(dockerfile.includes(`PUBLIC_URL=${placeholder}`));
    assert.ok(config.includes(`sub_filter '${placeholder}' '\${SITE_ORIGIN}';`));
  });

  it('sends the same script and style policy the pages carry', () => {
    const header = /Content-Security-Policy "([^"]+)"/.exec(headers)?.[1] ?? '';
    const meta = /const contentSecurityPolicy =[^"]*"([^"]+)"/.exec(layout)?.[1];
    assert.ok(meta, 'Base.astro holds the meta policy in contentSecurityPolicy');
    for (const directive of meta.split(';').map((part) => part.trim())) {
      assert.ok(header.includes(directive), `the header carries "${directive}"`);
    }
    assert.ok(header.includes("frame-ancestors 'none'"));
  });

  it('pins its base images by digest', () => {
    const images = [...dockerfile.matchAll(/^FROM (\S+)/gm)].map(([, image]) => image);
    assert.equal(images.length, 2);
    for (const image of images) assert.match(image ?? '', /:[^@]+@sha256:[0-9a-f]{64}$/);
  });
});
