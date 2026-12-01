// ESLint for the repository's own files: the tooling (scripts/, the `pnpm
// prometeo` CLI in tooling/, the root configuration files) and the browser
// suites (e2e/). Every app and package has its own eslint.config.mjs, composed
// from @prometeo/eslint-config, and its own `lint` script: `pnpm lint` runs
// them all (turbo run lint), then this one (pnpm lint:root). The pre-commit
// hook runs each staged file through its package's (lint-staged.config.mjs).
// Prettier owns formatting; zero warnings.
import { base } from '@prometeo/eslint-config/base';
import { configurationOnlyIn, javascript } from '@prometeo/eslint-config/javascript';
import { nodeTooling } from '@prometeo/eslint-config/node';
import prettier from '@prometeo/eslint-config/prettier';
import { browserTests } from '@prometeo/eslint-config/tests';
import { javascriptFiles, typescript } from '@prometeo/eslint-config/typescript';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  // Each app and package is linted by its own configuration (and its own
  // ESLint: the mobile app's is ESLint 9).
  base({ ignores: ['apps/', 'packages/'] }),
  javascript(),
  // The browser suites (e2e/, their Playwright configurations included):
  // strict, type-aware TypeScript.
  typescript({ tsconfigRootDir: import.meta.dirname }),
  javascriptFiles(),
  // The repository tooling: plain JavaScript on Node.js, checked through JSDoc
  // by tsc (pnpm typecheck).
  nodeTooling({ files: ['*.{js,mjs,cjs}', 'scripts/**/*.mjs', 'tooling/**/*.{js,mjs}'] }),
  // The suites' fixtures need some latitude; their configurations keep the
  // strict rules.
  browserTests({ files: ['e2e/**'] }),
  // The tooling and the suites run on Node.js with the environment of the
  // machine: the only files that may read process.env or print to the console.
  configurationOnlyIn({
    message: 'Only the tooling (scripts/, tooling/) and the suites (e2e/) read the environment.',
    allowedIn: ['scripts/**', 'tooling/**', 'e2e/**'],
  }),
  prettier,
]);
