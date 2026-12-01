// Tests (Vitest, Jest) and the browser suites (Playwright): mocks and
// fixtures need some latitude, and only that.

/** @typedef {import('./base.mjs').Block} Block */

/** Unit and integration tests, the API's test helpers included. */
export const TEST_FILES = ['**/*.spec.{ts,tsx}', 'test/**', 'src/test/**'];

/**
 * Unit tests: a non-null assertion on a fixture, a method passed to expect()
 * unbound, a test double that is a partial object literal cast to the class
 * it stands in for (an Express Request is an IncomingMessage), and Nest's
 * testing options, declared as classes but taken as literals.
 * @param {{ files?: string[] }} [options]
 * @returns {Block}
 */
export function unitTests({ files = TEST_FILES } = {}) {
  return {
    name: 'prometeo/tests',
    files,
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
    },
  };
}

/**
 * Browser suites (Playwright) and a site's specs: a non-null assertion on a
 * fixture. A suite's configuration is not a test: it keeps the strict rules.
 * @param {{ files: string[]; ignores?: string[] }} options
 * @returns {Block}
 */
export function browserTests({ files, ignores = ['**/playwright.config.ts'] }) {
  return {
    name: 'prometeo/browser-tests',
    files,
    ignores,
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  };
}
