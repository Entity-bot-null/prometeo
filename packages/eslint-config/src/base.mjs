// What every package's configuration starts with (the mobile app's on
// ESLint 9 included): the generated folders no one lints, unused disable
// directives as errors, and directive comments that name their rules and say
// why. Plain configuration objects, so each package's own ESLint (and its
// defineConfig) reads them.
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';

/**
 * A block of a flat configuration as the building blocks write it: a plain
 * object, which may extend others (each package's defineConfig flattens it).
 * @typedef {Omit<import('eslint').Linter.Config, 'rules'> & { rules?: Record<string, unknown>; extends?: unknown[] }} Block
 */

/** Written by tools, in any package: builds, coverage, caches and reports. */
export const GENERATED = [
  '**/dist/',
  '**/dist-dev/',
  '**/coverage/',
  '**/.turbo/',
  // Types Astro generates (astro sync, astro check).
  '**/.astro/',
  '**/.expo/',
  // Playwright's reports (pnpm test:e2e).
  '**/playwright-report/',
  '**/test-results/',
  '**/blob-report/',
];

/**
 * The first blocks of a package's configuration.
 * @param {{ ignores?: string[] }} [options] what else the package never lints
 *   (its generated sources), relative to its folder
 * @returns {Block[]}
 */
export function base({ ignores = [] } = {}) {
  return [
    { name: 'prometeo/ignores', ignores: [...GENERATED, ...ignores] },
    {
      name: 'prometeo/linter-options',
      linterOptions: { reportUnusedDisableDirectives: 'error' },
    },
    // Directive comments: an eslint-disable names its rules and says why on
    // the same line (`// eslint-disable-next-line <rule> -- <why>`), so review
    // sees the reason. Unused ones are errors too (reportUnusedDisableDirectives).
    {
      name: 'prometeo/directive-comments',
      plugins: comments.recommended.plugins,
      rules: {
        '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
        '@eslint-community/eslint-comments/require-description': [
          'error',
          { ignore: ['eslint-enable'] },
        ],
      },
    },
  ];
}
