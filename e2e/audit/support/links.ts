import { test } from '@playwright/test';

/**
 * A one-time link to `path` on the panel the suite opens (the audit project's
 * baseURL, e2e/playwright.config.ts), as the API writes it in a message. Called
 * inside a test.
 */
export function tokenLink(path: string): RegExp {
  const origin = test.info().project.use.baseURL;
  if (origin === undefined) throw new Error('The audit project has no baseURL');
  const escaped = `${origin}${path}`.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`${escaped}#token=[A-Za-z0-9_-]{43}`);
}
