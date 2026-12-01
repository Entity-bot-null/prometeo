// ESLint for Audit Hub's integration contract (`pnpm --filter
// @prometeo/audit-contract lint`; `pnpm lint` runs every package's): strict,
// type-aware TypeScript (@prometeo/eslint-config). Prettier owns formatting.
import { base } from '@prometeo/eslint-config/base';
import { configurationOnlyIn, javascript } from '@prometeo/eslint-config/javascript';
import prettier from '@prometeo/eslint-config/prettier';
import { unitTests } from '@prometeo/eslint-config/tests';
import {
  javascriptFiles,
  typescript,
  UNUSED_UNDERSCORED,
} from '@prometeo/eslint-config/typescript';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  base(),
  javascript(),
  typescript({ tsconfigRootDir: import.meta.dirname }),
  { rules: UNUSED_UNDERSCORED },
  javascriptFiles(),
  unitTests(),
  configurationOnlyIn({
    message: 'A library takes its settings from its caller, never from the environment.',
    allowedIn: ['scripts/**'],
  }),
  prettier,
]);
