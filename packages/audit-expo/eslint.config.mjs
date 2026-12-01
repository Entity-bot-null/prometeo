// ESLint for Audit Hub's connector for an Expo app (`pnpm --filter
// @prometeo/audit-expo lint`; `pnpm lint` runs every package's): strict,
// type-aware TypeScript (@prometeo/eslint-config), React's rules of hooks and
// the import and equality rules the app's own configuration has. It is React
// Native code, installed into an app (docs/adr/0009), where the app's rules
// lint it again. Prettier owns formatting.
import { base } from '@prometeo/eslint-config/base';
import { configurationOnlyIn, javascript } from '@prometeo/eslint-config/javascript';
import prettier from '@prometeo/eslint-config/prettier';
import { reactHooks } from '@prometeo/eslint-config/react-spa';
import { unitTests } from '@prometeo/eslint-config/tests';
import {
  javascriptFiles,
  typescript,
  UNUSED_UNDERSCORED,
} from '@prometeo/eslint-config/typescript';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  // The adapter templates import the host project's modules: linted, typed
  // and tested where they are installed (docs/adr/0010).
  base({ ignores: ['install/'] }),
  javascript(),
  typescript({ tsconfigRootDir: import.meta.dirname }),
  { rules: UNUSED_UNDERSCORED },
  javascriptFiles(),
  {
    files: ['**/*.ts'],
    extends: [reactHooks.configs.flat.recommended],
    rules: {
      // As the app's own configuration has them.
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      eqeqeq: ['error', 'always'],
      // It reaches the API only through its transport (the app's client).
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: "Reach the API through AuditTransport (src/api/audit.ts, the app's api client).",
        },
      ],
    },
  },
  unitTests(),
  configurationOnlyIn({
    message: 'A library takes its settings from its caller, never from the environment.',
    allowedIn: ['scripts/**'],
  }),
  prettier,
]);
