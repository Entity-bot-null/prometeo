// ESLint for the shared building blocks themselves: plain JavaScript on
// Node.js (`pnpm --filter @prometeo/eslint-config lint`).
import { defineConfig } from 'eslint/config';
import { base } from './src/base.mjs';
import { configurationOnlyIn, javascript } from './src/javascript.mjs';
import { nodeTooling } from './src/node.mjs';
import prettier from './src/prettier.mjs';
import { javascriptFiles, typescript } from './src/typescript.mjs';

export default defineConfig([
  base(),
  javascript(),
  typescript({ tsconfigRootDir: import.meta.dirname }),
  javascriptFiles(),
  nodeTooling({ files: ['**/*.mjs'] }),
  configurationOnlyIn({
    message: 'A building block takes its settings as options: it never reads the environment.',
    allowedIn: [],
  }),
  prettier,
]);
