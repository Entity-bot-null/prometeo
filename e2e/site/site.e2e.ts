import { expect, test } from '@playwright/test';
import { SITE_URL } from '../support/site.js';

// The portfolio site, as built: both languages, the way from the name to a
// project and on to the next, the way to write, and what search engines are
// told while the site still shows the sample person.

test('the home page names its owner and leads to the work', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Ada Ferrer · Designer and front-end developer');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Ada Ferrer');
  await page.getByRole('link', { name: 'See the work' }).click();
  await expect(page).toHaveURL(`${SITE_URL}/#work`);
  await expect(page.getByRole('heading', { name: 'Selected work', level: 2 })).toBeInViewport();
  for (const title of ['Tidal', 'Herbarium', 'Ledger']) {
    await expect(page.getByRole('heading', { name: title, level: 3 })).toBeAttached();
  }
});

test('a visitor opens a project and moves on to the next one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'View the project: Tidal' }).click();
  await expect(page).toHaveURL(`${SITE_URL}/work/tidal/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tidal');
  await expect(page.getByRole('img', { name: /The Tidal wordmark/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The brief' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Next project' }).getByRole('link').click();
  await expect(page).toHaveURL(`${SITE_URL}/work/herbarium/`);
});

test('the work index lists every project, the ones the home page leaves out too', async ({
  page,
}) => {
  await page.goto('/work/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Work');
  for (const slug of ['tidal', 'herbarium', 'ledger', 'night-lines']) {
    await expect(page.locator(`a[href="/work/${slug}/"]`).first()).toBeVisible();
  }
});

test('a visitor reads the site in Spanish and comes back to English', async ({ page }) => {
  await page.goto('/work/tidal/');
  await page.getByRole('link', { name: 'Leer esta página en español' }).click();
  await expect(page).toHaveURL(`${SITE_URL}/es/work/tidal/`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { name: 'El encargo' })).toBeVisible();
  await page.getByRole('link', { name: 'Read this page in English' }).click();
  await expect(page).toHaveURL(`${SITE_URL}/work/tidal/`);
});

test('the way to write opens an email with its subject', async ({ page }) => {
  await page.goto('/');
  const write = page.getByRole('link', { name: 'Write to me' });
  await expect(write).toHaveAttribute('href', /^mailto:hello@example\.com\?subject=/);
});

test('the first key press offers to skip to the content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
});

test('the sample site stays out of search results', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Disallow: /');
});

test('the pages run no script and load nothing from another origin', async ({ page }) => {
  const foreign: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(SITE_URL)) foreign.push(request.url());
  });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect(foreign).toEqual([]);
  await expect(page.locator('script')).toHaveCount(0);
});
