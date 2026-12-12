import { readdirSync, readFileSync } from 'node:fs';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import { LOCALES, messages, type Locale } from '../i18n';
import { EMAIL, OWNER } from '../lib/site';
import type { ProjectView } from '../lib/work';
import Home from './Home.astro';
import NotFound from './NotFound.astro';
import Project from './Project.astro';
import WorkIndex from './WorkIndex.astro';

// The pages as the build renders them, for a site at https://example.com.
let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: 'https://example.com' } });
});

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

/** A project as the pages receive it. */
function project(slug: string, title: string, data: Partial<ProjectView> = {}): ProjectView {
  return {
    slug,
    title,
    summary: `What ${title} was for.`,
    discipline: 'Identity',
    year: 2025,
    featured: true,
    draft: false,
    cover: { src: `/_astro/${slug}.webp`, width: 2000, height: 1250 },
    coverAlt: `The cover of ${title}.`,
    facts: [{ label: 'Client', value: 'A cooperative' }],
    links: [{ label: 'The site', href: 'https://example.com/tidal' }],
    ...data,
  };
}

const PROJECTS = [
  project('tidal', 'Tidal'),
  project('herbarium-mediterranean', 'Herbarium Mediterranean'),
];

const home = (locale: Locale) => (locale === 'en' ? '/' : `/${locale}/`);

describe.each(LOCALES)('the home page in %s', (locale) => {
  const t = messages(locale);
  const render = () => container.renderToString(Home, { props: { locale, projects: PROJECTS } });

  it('is written in its language, with the name as its one main heading', async () => {
    const html = await render();
    expect(html).toContain(`<html lang="${locale}">`);
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(html).toContain(`aria-label="${OWNER.name}"`);
    expect(html).toContain(t.hero.sentence);
  });

  it('has a heading for every section the navigation leads to', async () => {
    const html = await render();
    for (const id of ['work', 'about', 'contact']) {
      expect(html).toContain(`id="${id}"`);
      expect(html).toContain(`href="${home(locale)}#${id}"`);
    }
    expect(html).toContain(t.services.heading);
  });

  it('shows each project on the seam: its picture once described, its title once read', async () => {
    const html = await render();
    for (const { slug, title, coverAlt } of PROJECTS) {
      expect(count(html, new RegExp(`src="/_astro/${slug}\\.webp"`, 'g'))).toBe(2);
      expect(count(html, new RegExp(`alt="${coverAlt}"`, 'g'))).toBe(1);
      expect(html).toContain(`href="${home(locale)}work/${slug}/"`);
      expect(html).toMatch(new RegExp(`aria-hidden="true"[^>]*>\\s*${title}`));
    }
    expect(html).toContain('monument-s');
    expect(html).toContain('monument-m');
  });

  it('is written to with the subject filled in', async () => {
    const html = await render();
    expect(html).toContain(`href="mailto:${EMAIL}?subject=`);
  });

  it('stays out of search results while it shows the sample person', async () => {
    const html = await render();
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain(`<link rel="canonical" href="https://example.com${home(locale)}">`);
    expect(html).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://example.com/">',
    );
  });

  it('ships no script and no inline style: the policy allows neither', async () => {
    const html = await render();
    expect(html).not.toMatch(/<script\b/);
    expect(html).not.toMatch(/\sstyle="/);
    expect(html).toContain("script-src 'none'");
  });

  it('offers the page in the other language', async () => {
    const html = await render();
    for (const other of LOCALES.filter((code) => code !== locale)) {
      expect(html).toContain(`href="${home(other)}" hreflang="${other}" lang="${other}"`);
    }
  });
});

describe.each(LOCALES)('the work index in %s', (locale) => {
  it('lists every project with its picture and its page', async () => {
    const html = await container.renderToString(WorkIndex, {
      props: { locale, projects: PROJECTS },
    });
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(html).toContain(messages(locale).work.indexTitle);
    for (const { slug, coverAlt } of PROJECTS) {
      expect(html).toContain(`href="${home(locale)}work/${slug}/"`);
      expect(html).toContain(`alt="${coverAlt}"`);
    }
    expect(html).toContain(`<link rel="canonical" href="https://example.com${home(locale)}work/">`);
  });
});

describe.each(LOCALES)('a project page in %s', (locale) => {
  const t = messages(locale).work;
  const [tidal, herbarium] = PROJECTS as [ProjectView, ProjectView];
  const render = (next?: ProjectView) =>
    container.renderToString(Project, {
      props: { locale, project: tidal, next },
      slots: { default: '<h2>The brief</h2><p>Four boats.</p>' },
    });

  it('shows the project, its facts, its links and its text', async () => {
    const html = await render(herbarium);
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(html).toContain(`<title>Tidal · ${OWNER.name}</title>`);
    expect(html).toContain(tidal.coverAlt);
    expect(html).toContain(t.discipline);
    expect(html).toContain('A cooperative');
    expect(html).toContain('href="https://example.com/tidal"');
    expect(html).toContain('<h2>The brief</h2><p>Four boats.</p>');
    expect(html).toContain(
      `<link rel="canonical" href="https://example.com${home(locale)}work/tidal/">`,
    );
  });

  it('leads on to the next project, when there is one', async () => {
    expect(await render(herbarium)).toContain(
      `href="${home(locale)}work/herbarium-mediterranean/"`,
    );
    expect(await render()).not.toContain(t.next);
  });
});

describe.each(LOCALES)('the not-found page in %s', (locale) => {
  it('stays out of search results and leads home in its language', async () => {
    const html = await container.renderToString(NotFound, { props: { locale } });
    expect(html).toContain(`<html lang="${locale}">`);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain(messages(locale).notFound.action);
    expect(html).toContain(`href="${home(locale)}"`);
  });
});

describe('the sample projects', () => {
  const folder = new URL('../content/work/', import.meta.url);
  const files = (locale: Locale) => readdirSync(new URL(`${locale}/`, folder)).sort();

  it('exist in every language under the same names', () => {
    const reference = files('en');
    expect(reference.length).toBeGreaterThan(0);
    for (const locale of LOCALES) expect(files(locale)).toEqual(reference);
  });

  it('point at covers that exist', () => {
    for (const locale of LOCALES) {
      for (const file of files(locale)) {
        const text = readFileSync(new URL(`${locale}/${file}`, folder), 'utf8');
        const cover = /^cover: (.+)$/m.exec(text)?.[1];
        expect(cover, file).toBeDefined();
        expect(() => readFileSync(new URL(`${locale}/${cover}`, folder))).not.toThrow();
      }
    }
  });
});
