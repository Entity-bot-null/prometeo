/**
 * robots.txt: crawlers read every page and find them all in the sitemap
 * (built at the site's folder, `base`). While the site still shows the
 * template's sample content (src/lib/site.ts, SAMPLE), nothing is indexed.
 */
export function robotsTxt(site: URL, base: string, sample: boolean): string {
  return [
    'User-agent: *',
    sample ? 'Disallow: /' : 'Allow: /',
    '',
    `Sitemap: ${new URL(`${base}sitemap-index.xml`, site).href}`,
    '',
  ].join('\n');
}
