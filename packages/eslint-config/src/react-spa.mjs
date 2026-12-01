// A React single-page app built with Vite (the web and audit-panel apps): the
// rules of hooks, components that keep Fast Refresh working, browser globals,
// console output for warnings and errors only, and error tracking that stays
// optional and lazy (its SDK imported in one place).
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import globals from 'globals';
import { configurationOnlyIn } from './javascript.mjs';

/** @typedef {import('./base.mjs').Block} Block */

/** React's rules of hooks, for a package that uses hooks without being an app. */
export { reactHooks };

/**
 * @param {{ files?: string[]; sentryAdapters?: string[]; errorReporter?: string; tooling?: string[] }} [options]
 *   `sentryAdapters`: the only files that import the Sentry SDK;
 *   `errorReporter`: what the rest of the code reports through (in the message);
 *   `tooling`: the files that run on Node.js (the Vite configuration, the
 *   scripts), the only ones that may read process.env or print to the console
 * @returns {Block[]}
 */
export function reactSpa({
  files = ['**/*.{ts,tsx}'],
  sentryAdapters = ['src/monitoring/sentry*.ts'],
  errorReporter = 'reportError() (src/monitoring/errorTracking.ts)',
  tooling = ['vite.config.ts', 'scripts/**'],
} = {}) {
  return [
    {
      name: 'prometeo/react-spa',
      files,
      extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
      languageOptions: { globals: globals.browser },
      rules: {
        'no-console': ['error', { allow: ['warn', 'error'] }],
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['@sentry/*'],
                message: `Report through ${errorReporter}: the SDK loads only when configured.`,
              },
            ],
          },
        ],
      },
    },
    {
      name: 'prometeo/react-spa/sentry',
      files: sentryAdapters,
      rules: { 'no-restricted-imports': 'off' },
    },
    // The browser has no process.env: the app's settings come from its
    // runtime configuration, read at start. Last, so the tooling's exemption
    // from no-console stands.
    ...configurationOnlyIn({
      message:
        'The browser has no process.env: read the runtime configuration (src/monitoring/runtimeConfig.ts).',
      allowedIn: tooling,
    }),
  ];
}
