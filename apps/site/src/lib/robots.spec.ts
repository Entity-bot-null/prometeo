import type { APIContext } from 'astro';
import { describe, expect, it } from 'vitest';
// The endpoint is tested from here: a spec under src/pages would become a page.
import { GET } from '../pages/robots.txt';
import { robotsTxt } from './robots';
import { SAMPLE } from './site';

const SITE = new URL('https://example.com');

describe('robotsTxt', () => {
  it('lets crawlers read every page and names the absolute sitemap', () => {
    expect(robotsTxt(SITE, '/', false)).toBe(
      ['User-agent: *', 'Allow: /', '', 'Sitemap: https://example.com/sitemap-index.xml', ''].join(
        '\n',
      ),
    );
  });

  it('keeps every page out while the site shows the sample person', () => {
    expect(robotsTxt(SITE, '/', true)).toContain('Disallow: /\n');
  });

  it('finds the sitemap in the folder the site is built for', () => {
    expect(robotsTxt(SITE, '/portfolio/', false)).toContain(
      'Sitemap: https://example.com/portfolio/sitemap-index.xml',
    );
  });
});

describe('GET /robots.txt', () => {
  const call = (site: URL | undefined) => GET({ site } as unknown as APIContext);

  it('answers plain text for the site of the build', async () => {
    const response = await call(SITE);
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe(robotsTxt(SITE, '/', SAMPLE));
  });

  it('refuses to build without the site address', () => {
    expect(() => call(undefined)).toThrow(/needs the site address/);
  });
});
