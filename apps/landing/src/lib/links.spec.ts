// prometeo:begin api,mobile
import { readFileSync } from 'node:fs';
// prometeo:end api,mobile
import { describe, expect, it } from 'vitest';
import { APP_LINKS_PATH } from './links';

// prometeo:begin api,mobile
/** A file of the repository, from its root. */
const read = (path: string) =>
  readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
// prometeo:end api,mobile

// The path of the app's links is agreed between the links the API emails
// (APP_BASE_PATH), this site, which keeps crawlers out of it, and each client
// that takes them. One of them changed alone would break every emailed link.
describe('APP_LINKS_PATH', () => {
  // prometeo:begin mobile
  // The links the app accepts (APP_LINK_PREFIX); elsewhere the web image
  // answers them with the open-in-app page.
  it('is where the app takes its links from', () => {
    const prefix = /export const APP_LINK_PREFIX = '([^']+)';/.exec(
      read('apps/mobile/src/lib/links.ts'),
    )?.[1];
    expect(`${String(prefix)}/`).toBe(APP_LINKS_PATH);
  });

  // prometeo:end mobile
  // prometeo:begin api
  it('is where the API points the links of its emails by default', () => {
    const basePath = /APP_BASE_PATH: emptyAsUnset\(urlPath\.default\('([^']+)'\)\)/.exec(
      read('apps/api/src/env/env.schema.ts'),
    )?.[1];
    expect(`${String(basePath)}/`).toBe(APP_LINKS_PATH);
  });
  // prometeo:end api

  it('is a path of its own, from the root, ending in a slash', () => {
    expect(APP_LINKS_PATH).toMatch(/^\/[a-z][a-z0-9-]*\/$/);
  });
});
