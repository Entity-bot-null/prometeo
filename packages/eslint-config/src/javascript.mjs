// ESLint's recommended rules and the code-safety rules every package of the
// web and audit templates had on all of its files: strict equality (null
// checks aside), no console output, no code built from strings, no raw HTML
// in JSX.
import js from '@eslint/js';

/** @typedef {import('./base.mjs').Block} Block */

/**
 * Raw HTML bypasses React's escaping (XSS). Sanitize first (DOMPurify) and
 * disable the rule on that line with the reason (docs/security.md#csrf-cors-xss).
 */
export const RAW_HTML = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: 'Raw HTML skips React escaping: sanitize it and justify the exception.',
};

/** The rules, for a block that restates one of them. */
export const SAFE_CODE_RULES = {
  eqeqeq: ['error', 'smart'],
  'no-console': 'error',
  'no-eval': 'error',
  'no-new-func': 'error',
  'no-restricted-syntax': ['error', RAW_HTML],
};

// SQL injection: the tagged templates ($queryRaw`...${value}`) parameterize
// every value; the *Unsafe variants do not. Banned everywhere, scripts and
// tests included.
export const RAW_SQL_BAN = [
  {
    property: '$queryRawUnsafe',
    message: 'Use the $queryRaw tagged template (docs/security.md#sql-injection).',
  },
  {
    property: '$executeRawUnsafe',
    message: 'Use the $executeRaw tagged template (docs/security.md#sql-injection).',
  },
];

/**
 * Configuration is read in a few files only (an env module, configuration
 * files, command-line entry points, scripts): everywhere else process.env is
 * an error, and so is printing to the console. The raw SQL ban stays in those
 * files too.
 * @param {{ message: string; allowedIn: string[]; files?: string[] }} options
 *   `message`: where the code gets its configuration instead
 * @returns {Block[]}
 */
export function configurationOnlyIn({ message, allowedIn, files }) {
  return [
    {
      name: 'prometeo/configuration',
      ...(files ? { files } : {}),
      rules: {
        'no-restricted-properties': [
          'error',
          { object: 'process', property: 'env', message },
          ...RAW_SQL_BAN,
        ],
      },
    },
    ...(allowedIn.length > 0
      ? [
          {
            name: 'prometeo/configuration/allowed',
            files: allowedIn,
            rules: {
              'no-restricted-properties': ['error', ...RAW_SQL_BAN],
              'no-console': 'off',
            },
          },
        ]
      : []),
  ];
}

/**
 * @param {{ files?: string[] }} [options] the files (default: all of them)
 * @returns {Block[]}
 */
export function javascript({ files } = {}) {
  return [
    {
      name: 'prometeo/javascript',
      ...(files ? { files } : {}),
      ...js.configs.recommended,
    },
    {
      name: 'prometeo/safe-code',
      ...(files ? { files } : {}),
      rules: SAFE_CODE_RULES,
    },
  ];
}
