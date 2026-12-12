import { test } from '@playwright/test';

/** Every one-time link in a message: an address, then a 43-character token. */
const TOKEN_LINKS = /https?:\/\/[^\s"'<>]+#token=[A-Za-z0-9_-]{43}/g;

/**
 * The one-time link to `path` on the panel the suite opens (the audit project's
 * baseURL, e2e/playwright.config.ts) in `text`, a message as the API writes it;
 * undefined when there is none. Called inside a test.
 */
export function tokenLinkIn(text: string, path: string): string | undefined {
  const origin = test.info().project.use.baseURL;
  if (origin === undefined) throw new Error('The audit project has no baseURL');
  const wanted = `${origin}${path}#token=`;
  return text.match(TOKEN_LINKS)?.find((link) => link.startsWith(wanted));
}
