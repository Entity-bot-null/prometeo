// ESLint for the Audit Hub API (`pnpm --filter audit-api lint`; `pnpm lint`
// runs every package's). Strict, type-aware TypeScript and the rules of a
// NestJS API (@prometeo/eslint-config): configuration only through src/env,
// no raw SQL, Redis, Sentry and the OpenTelemetry SDK only through their
// adapters. Prettier owns formatting.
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
  // The Prisma client, written by `prisma generate` (the generate task).
  base({ ignores: ['src/prisma/generated/'] }),
  javascript(),
  typescript({ tsconfigRootDir: import.meta.dirname }),
  { rules: UNUSED_UNDERSCORED },
  javascriptFiles(),
  unitTests(),
  nestApi({
    envModule: 'apps/audit-api/src/env/env.ts',
    // The command-line entry points, test helpers, configuration and scripts:
    // the only files that may read process.env or print to the console.
    entryPoints: [
      'src/env/env.ts',
      'src/openapi/export.ts',
      'src/seed/run.ts',
      'src/users/create-user.cli.ts',
      'src/users/reset-mfa.cli.ts',
      'src/infrastructure/mail/mail.cli.ts',
      'src/integrity/audit.cli.ts',
      'test/**',
      'scripts/**',
      '*.config.ts',
    ],
  }),
  prettier,
]);
