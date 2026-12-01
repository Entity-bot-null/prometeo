// ESLint for the web app (`pnpm --filter web lint`; `pnpm lint` runs every
// package's). Strict, type-aware TypeScript and the rules of a React SPA
// (@prometeo/eslint-config): hooks, Fast Refresh, no raw HTML, error tracking
// through src/monitoring only. Prettier owns formatting.
import { base } from '@prometeo/eslint-config/base';
import { javascript } from '@prometeo/eslint-config/javascript';
import prettier from '@prometeo/eslint-config/prettier';
import { reactSpa } from '@prometeo/eslint-config/react-spa';
import { unitTests } from '@prometeo/eslint-config/tests';
import {
  javascriptFiles,
  typescript,
  UNUSED_UNDERSCORED,
} from '@prometeo/eslint-config/typescript';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  // The API's types, generated from openapi/api.json (pnpm contract).
  base({ ignores: ['src/api/schema.d.ts'] }),
  javascript(),
  typescript({ tsconfigRootDir: import.meta.dirname }),
  { rules: UNUSED_UNDERSCORED },
  javascriptFiles(),
  unitTests(),
  reactSpa(),
  prettier,
]);
