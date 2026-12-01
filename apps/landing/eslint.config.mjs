// ESLint for the public site (`pnpm --filter landing lint`; `pnpm lint` runs
// every package's). Strict, type-aware TypeScript for its dictionaries,
// helpers and specs; Astro's rules, the jsx-a11y checks of its markup and its
// Tailwind classes read against src/styles/global.css (@prometeo/eslint-config).
// Prettier owns formatting.
import { astroSite } from '@prometeo/eslint-config/astro';
import { base } from '@prometeo/eslint-config/base';
import { configurationOnlyIn, javascript } from '@prometeo/eslint-config/javascript';
import prettier from '@prometeo/eslint-config/prettier';
import { browserTests } from '@prometeo/eslint-config/tests';
import { javascriptFiles, typescript } from '@prometeo/eslint-config/typescript';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  base(),
  javascript(),
  typescript({ tsconfigRootDir: import.meta.dirname }),
  // Its Node.js files: the Astro configuration and the wrapper of the Astro
  // CLI, plain JavaScript checked by `astro check`'s TypeScript.
  javascriptFiles(),
  astroSite({
    cwd: import.meta.dirname,
    entryPoint: 'src/styles/global.css',
    // The motion classes of global.css stay outside @layer components on
    // purpose: they exist only under prefers-reduced-motion: no-preference,
    // unlayered so no utility overrides them. A new one is listed here.
    unlayeredClasses: ['^reveal$', '^reveal-load$', '^reveal-line$', '^reveal-lines$', '^settle$'],
  }),
  // The specs: fixtures need some latitude.
  browserTests({ files: ['**/*.spec.ts'] }),
  // Pages are rendered at build time: the settings they need are read once,
  // in the Astro configuration.
  configurationOnlyIn({
    message: 'Read settings in astro.config.mjs (build time), never from a page or a helper.',
    allowedIn: ['astro.config.mjs', 'scripts/**'],
  }),
  prettier,
]);
