// typescript-eslint's strict, type-aware rules (and its stylistic ones): each
// file is checked with the types of the tsconfig that includes it, found by
// the project service from the package's folder. Plain JavaScript (the
// configuration files and scripts) keeps the rules that need no type
// information (javascriptFiles).
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** @typedef {import('./base.mjs').Block} Block */

/**
 * typescript-eslint's plugin and parser: a configuration that brings its own
 * copy of the plugin (Expo's) is given this one instead, since ESLint refuses
 * two plugin objects under one name for a file.
 */
export const tsPlugin = tseslint.plugin;
export const tsParser = tseslint.parser;
export const disableTypeChecked = tseslint.configs.disableTypeChecked;

export const TS_FILES = ['**/*.{ts,tsx,mts,cts}'];
export const JS_FILES = ['**/*.{js,jsx,mjs,cjs}'];

/**
 * Unused variables, parameters and caught errors are errors unless their name
 * starts with an underscore (a parameter an interface requires, a value left
 * out of a destructuring on purpose).
 */
export const UNUSED_UNDERSCORED = {
  '@typescript-eslint/no-unused-vars': [
    'error',
    { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
  ],
};

/**
 * Strict, type-aware TypeScript.
 * @param {{ tsconfigRootDir: string; files?: string[] }} options `tsconfigRootDir`:
 *   the package's folder (import.meta.dirname of its eslint.config.mjs);
 *   `files`: what the rules apply to, every file by default (plain JavaScript
 *   then needs javascriptFiles() after this block)
 * @returns {Block}
 */
export function typescript({ tsconfigRootDir, files }) {
  return {
    name: 'prometeo/typescript',
    ...(files ? { files } : {}),
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  };
}

/**
 * Plain JavaScript (configuration files, scripts): the rules that need no
 * type information, on Node.js.
 * @param {{ files?: string[] }} [options]
 * @returns {Block}
 */
export function javascriptFiles({ files = JS_FILES } = {}) {
  return {
    name: 'prometeo/javascript-files',
    files,
    extends: [disableTypeChecked],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
  };
}
