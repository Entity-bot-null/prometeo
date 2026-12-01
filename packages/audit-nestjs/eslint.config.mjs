// ESLint for Audit Hub's connector for a NestJS API (`pnpm --filter
// @prometeo/audit-nestjs lint`; `pnpm lint` runs every package's): strict,
// type-aware TypeScript and the rules of a NestJS API (@prometeo/eslint-config),
// since it is API code, installed into the API of a connected project
// (docs/adr/0009). Prettier owns formatting.
import { base } from '@prometeo/eslint-config/base';
import { javascript } from '@prometeo/eslint-config/javascript';
import { nestApi } from '@prometeo/eslint-config/nest-api';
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
  nestApi({
    envModule: "the host API's src/env/env.ts",
    entryPoints: ['scripts/**'],
    // A connector has no adapters of its own: it uses the host API's.
    adapters: [],
  }),
  prettier,
]);
