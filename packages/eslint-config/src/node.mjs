// The repository's Node.js tooling (scripts, hooks, the CLI, configuration
// files): plain JavaScript checked through JSDoc by tsc, on the Node.js of
// .nvmrc. Besides the shared JavaScript rules, the import rules (what an
// import names exists, imports first) and the rules of Expo's core set that
// ESLint's recommended set lacks: Expo's configuration checked these files
// before the app moved into its own package.
//
// eslint-plugin-import-x: the maintained fork of eslint-plugin-import (same
// rules, prefixed import-x/), since eslint-plugin-import 2.x supports ESLint 9
// at most.
import { createNodeResolver, importX } from 'eslint-plugin-import-x';
import globals from 'globals';

/** @typedef {import('./base.mjs').Block} Block */

/**
 * @param {{ files: string[] }} options
 * @returns {Block}
 */
export function nodeTooling({ files }) {
  return {
    name: 'prometeo/node-tooling',
    files,
    extends: [importX.flatConfigs.recommended],
    // The import plugin's preset parses as ES2018: these scripts run on the
    // Node.js of .nvmrc.
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    // import-x's resolver (unrs-resolver) reads package.json "exports"
    // (eslint/config, the shared configuration's entry points), as Node.js does.
    settings: { 'import-x/resolver-next': [createNodeResolver()] },
    rules: {
      eqeqeq: ['error', 'smart'],
      'import-x/first': 'error',
      'no-extend-native': 'error',
      'no-extra-bind': 'error',
      'no-unused-expressions': ['error', { allowShortCircuit: true }],
      'no-var': 'error',
      'unicode-bom': ['error', 'never'],
    },
  };
}
