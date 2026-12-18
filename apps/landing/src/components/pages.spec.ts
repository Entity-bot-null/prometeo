import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import { LOCALES, messages, type Locale } from '../i18n';
import { clientActions, mainActions } from '../lib/actions';
import { PRIVACY_EMAIL } from '../lib/site';
// prometeo:begin api
import DeleteAccount from './DeleteAccount.astro';
// prometeo:end api
import Home from './Home.astro';
import NotFound from './NotFound.astro';
// prometeo:begin mobile
import OpenInApp from './OpenInApp.astro';
// prometeo:end mobile
import Privacy from './Privacy.astro';

// The pages as the build renders them, for a site at https://example.com.
let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: 'https://example.com' } });
});

const render = (component: typeof Home, locale: Locale) =>
  container.renderToString(component, { props: { locale } });

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

/** How many times the presentation's closing section repeats the hero's actions. */
const CLOSES = [
  // prometeo:begin marketing
  'the closing call to action',
  // prometeo:end marketing
].length;

/** The address of a page in one language, absolute. */
const at = (locale: Locale, path: string) =>
  `https://example.com${locale === 'en' ? '' : `/${locale}`}${path}`;

describe.each(LOCALES)('the home page in %s', (locale) => {
  const t = messages(locale);
  const home = locale === 'en' ? '/' : `/${locale}/`;

  it('is written in its language, with one main heading', async () => {
    const html = await render(Home, locale);
    expect(html).toContain(`<html lang="${locale}">`);
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(html).toContain(t.home.heading[0]);
    expect(html).toContain(t.home.lead);
  });

  it('tells search engines its address and its twin in every language', async () => {
    const html = await render(Home, locale);
    expect(html).toContain(`<link rel="canonical" href="${at(locale, '/')}">`);
    expect(html).toContain('<link rel="alternate" hreflang="en" href="https://example.com/">');
    expect(html).toContain('<link rel="alternate" hreflang="es" href="https://example.com/es/">');
    expect(html).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://example.com/">',
    );
    expect(html).not.toContain('noindex');
  });

  it('marks its language as the current one', async () => {
    const html = await render(Home, locale);
    expect(html).toContain(`hreflang="${locale}" lang="${locale}" aria-current="true"`);
  });

  it('offers its main actions in the hero, and again in the close', async () => {
    const html = await render(Home, locale);
    for (const { href, label } of mainActions(locale)) {
      expect(html.split(`<a href="${href}" class="button">`).length - 1).toBe(1 + CLOSES);
      expect(html).toContain(label);
    }
  });

  // prometeo:begin marketing
  it('presents the product: what it does, how it works, and a closing call', async () => {
    const html = await render(Home, locale);
    expect(html).toContain(t.capabilities.heading);
    expect(html).toContain(t.howItWorks.heading);
    expect(html).toContain(t.callToAction.heading[0]);
  });
  // prometeo:end marketing

  // prometeo:begin web,mobile
  it('has a place to start from, on each client', async () => {
    const html = await render(Home, locale);
    expect(html).toContain('id="get-started"');
    expect(html).toContain(t.getStarted.heading);
  });
  // prometeo:end web,mobile

  // prometeo:begin web
  it('opens the web app from the header, the hero, the place to start and the footer', async () => {
    const html = await render(Home, locale);
    // And from the presentation's close, where the landing has it.
    expect(count(html, /href="\/app\/"/g)).toBe(4 + CLOSES);
    expect(html).toContain(t.actions.openWeb);
    expect(html).toContain(t.actions.signIn);
    expect(html).toContain(t.getStarted.web.heading);
  });
  // prometeo:end web

  // prometeo:begin mobile
  it('leads to the store badges from the hero, the header and the footer', async () => {
    const html = await render(Home, locale);
    // The hero (and the presentation's close) on this page; the header and
    // the footer from any page.
    expect(count(html, /href="#get-started"/g)).toBe(1 + CLOSES);
    expect(html.split(`href="${home}#get-started"`).length - 1).toBe(2);
    expect(html).toContain(t.actions.getApp);
    expect(html).toContain(t.getStarted.mobile.heading);
    // No store listing yet (lib/stores.ts): no badge leads anywhere.
    expect(html).toContain(t.getStarted.mobile.soon);
    expect(html).not.toContain('data-store=');
  });
  // prometeo:end mobile

  it('links to its privacy page in its language', async () => {
    const html = await render(Home, locale);
    expect(html).toContain(`href="${home}privacy/"`);
  });

  // prometeo:begin api
  it('links to its account deletion page in its language', async () => {
    const html = await render(Home, locale);
    expect(html).toContain(`href="${home}delete-account/"`);
  });
  // prometeo:end api

  it('shows its picture when shared, described in its language', async () => {
    const html = await render(Home, locale);
    expect(html).toContain('<meta property="og:image" content="https://example.com/og.png">');
    expect(html).toContain('<meta property="og:image:width" content="1200">');
    expect(html).toContain('<meta property="og:image:height" content="630">');
    expect(html).toContain(`<meta property="og:image:alt" content="${t.shareImageAlt}">`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  });

  it('pictures the product on each client it has, described in its language', async () => {
    const html = await render(Home, locale);
    const pictures = count(html, /data-ui role="img"/g);
    // prometeo:begin web
    expect(html).toContain(`aria-label="${t.home.browser}"`);
    // prometeo:end web
    // prometeo:begin mobile
    expect(html).toContain(`aria-label="${t.home.phone}"`);
    // prometeo:end mobile
    expect(pictures).toBe(count(html, /aria-label="[^"]+" class="(?:browser|phone)"/g));
    expect(pictures).toBe(clientActions(locale).length);
  });

  it('ships no script: the pages are HTML and CSS', async () => {
    const html = await render(Home, locale);
    expect(html).not.toMatch(/<script\b/);
  });
});

describe.each(LOCALES)('the not-found page in %s', (locale) => {
  it('stays out of search results and leads home in its language', async () => {
    const html = await render(NotFound, locale);
    expect(html).toContain(`<html lang="${locale}">`);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain(messages(locale).notFound.action);
    expect(html).toContain(`href="${locale === 'en' ? '/' : `/${locale}/`}" class="button`);
  });
});

// prometeo:begin mobile
describe.each(LOCALES)('the open-in-app page in %s', (locale) => {
  const t = messages(locale);

  it('explains how to open the link in the app, out of search results', async () => {
    const html = await render(OpenInApp, locale);
    expect(html).toContain(`<html lang="${locale}">`);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(count(html, /<h1\b/g)).toBe(1);
    for (const step of t.openInApp.steps) expect(html).toContain(step);
    expect(html).toContain(t.getStarted.mobile.soon);
  });

  it('offers the page in the other language', async () => {
    const html = await render(OpenInApp, locale);
    expect(html).toContain('href="/es/open-in-app/"');
    expect(html).toContain('href="/open-in-app/"');
  });
});
// prometeo:end mobile

describe.each(LOCALES)('the privacy page in %s', (locale) => {
  const t = messages(locale).privacy;

  it('is indexed under its address, with every section of the inventory', async () => {
    const html = await render(Privacy, locale);
    expect(html).toContain(`<link rel="canonical" href="${at(locale, '/privacy/')}">`);
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(count(html, /<h2\b/g)).toBe(t.sections.length);
    for (const { heading } of t.sections) expect(html).toContain(heading);
    expect(html).toContain(PRIVACY_EMAIL);
  });

  it('says it is a template until the project writes its legal text', async () => {
    expect(await render(Privacy, locale)).toContain(t.templateNotice);
  });
});

// prometeo:begin api
describe.each(LOCALES)('the account deletion page in %s', (locale) => {
  const t = messages(locale).deleteAccount;

  it('is indexed under its address, the one Google Play asks for', async () => {
    const html = await render(DeleteAccount, locale);
    expect(html).toContain(`<link rel="canonical" href="${at(locale, '/delete-account/')}">`);
    expect(html).not.toContain('noindex');
  });

  it('explains how to delete the account by email, and what is deleted and kept', async () => {
    const html = await render(DeleteAccount, locale);
    expect(html).toContain(
      `href="mailto:${PRIVACY_EMAIL}?subject=${encodeURIComponent(t.byEmail.subject)}"`,
    );
    expect(html).toContain(t.deleted.heading);
    expect(html).toContain(t.kept.heading);
  });
});
// prometeo:end api

// prometeo:begin mobile
describe.each(LOCALES)('the account deletion page in %s, for the app', (locale) => {
  it('explains each step in the app', async () => {
    const html = await render(DeleteAccount, locale);
    for (const step of messages(locale).deleteInApp.steps) expect(html).toContain(step);
  });
});
// prometeo:end mobile

// prometeo:begin web
describe.each(LOCALES)('the account deletion page in %s, for the web app', (locale) => {
  it('explains each step on the web', async () => {
    const html = await render(DeleteAccount, locale);
    for (const step of messages(locale).deleteOnWeb.steps) expect(html).toContain(step);
  });
});
// prometeo:end web
