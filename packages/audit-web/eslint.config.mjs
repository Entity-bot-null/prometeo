// ESLint for Audit Hub's connector for a web app (`pnpm --filter
// @prometeo/audit-web lint`; `pnpm lint` runs every package's): strict,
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
  // The adapter templates import the host project's modules: linted, typed
  // and tested where they are installed (docs/adr/0010).
  base({ ignores: ['install/'] }),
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
