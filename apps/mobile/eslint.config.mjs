// ESLint for the app (`pnpm --filter mobile lint`; `pnpm lint` runs every
// package's): Expo's recommended rules (React, hooks, imports, Expo), the
// strict type-aware rules of typescript-eslint, and the architecture rules of
// docs/mobile-architecture.md: which layer may import what. Prettier owns
// formatting; zero warnings.
//
// ESLint 9, not the 10 of the other packages: eslint-config-expo's plugins
// (eslint-plugin-react 7, eslint-plugin-import 2) support ESLint 9 at most.
// The shared building blocks (@prometeo/eslint-config) are plain
// configuration objects that ESLint 9 reads too.
import { createRequire } from 'node:module';

import { base } from '@prometeo/eslint-config/base';
import prettier from '@prometeo/eslint-config/prettier';
import { unitTests } from '@prometeo/eslint-config/tests';
import { disableTypeChecked, tsPlugin, typescript } from '@prometeo/eslint-config/typescript';
import { defineConfig } from 'eslint/config';

// eslint-config-expo is versioned with the Expo SDK (expo/bundledNativeModules.json):
// this package declares it, so expo-doctor and `expo install --fix` keep it in
// step with the SDK (docs/adr/0002-pnpm-monorepo.md).
const require = createRequire(import.meta.url);
/** @type {import('eslint').Linter.Config[]} */
const expoConfig = require('eslint-config-expo/flat.js');

/**
 * Expo's blocks bring their own copy of typescript-eslint's plugin, which a
 * typescript-eslint update leaves behind at its older version; ESLint refuses
 * two plugin objects under one name for a file, so those blocks get the shared
 * configuration's (the same major), which also serves Expo's
 * @typescript-eslint rules.
 * @param {import('eslint').Linter.Config[]} configs
 * @returns {import('eslint').Linter.Config[]}
 */
function withSharedTypescriptPlugin(configs) {
  return configs.map((config) =>
    config.plugins?.['@typescript-eslint']
      ? { ...config, plugins: { ...config.plugins, '@typescript-eslint': tsPlugin } }
      : config,
  );
}

// Raw colors belong to the theme only (src/ui/theme): one palette, light and
// dark mode from the same tokens. Caught: hex, rgb(), hsl() and hwb() values,
// and every named color React Native resolves, in lowercase as React Native
// matches them (@react-native/normalize-colors). 'transparent' stays allowed:
// it is the absence of a color, with no contrast or dark mode to get wrong.
const NAMED_COLORS = `aliceblue antiquewhite aqua aquamarine azure beige bisque black
  blanchedalmond blue blueviolet brown burlywood burntsienna cadetblue chartreuse chocolate
  coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen
  darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon
  darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink
  deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro
  ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory
  khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen
  lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen
  magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen
  mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
  mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
  palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
  powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen
  seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal
  thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/);
const COLOR_LITERAL = String.raw`/^(?:#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\(|hwb\(|(?:${NAMED_COLORS.join('|')})$)/`;

// What only one layer may import (docs/mobile-architecture.md#layers-and-dependency-rules),
// by the layer that owns it. Every block below builds no-restricted-imports
// from this list with restrictedImports(): in flat config a later block's
// options replace the earlier ones, so a block that restated the rule by hand,
// or switched it off, would drop every other boundary for its files.
const LAYER_IMPORTS = {
  designSystem: {
    name: 'react-native',
    importNames: [
      'Text',
      'TextInput',
      'Button',
      'Image',
      'TouchableOpacity',
      'TouchableHighlight',
      'TouchableWithoutFeedback',
      'TouchableNativeFeedback',
    ],
    message:
      'Use the design system (src/ui: Text, TextField, Button, Card, Image): consistent typography, theming and accessibility.',
  },
  image: {
    name: 'expo-image',
    message: 'Use Image from src/ui: caching, transitions and a required accessibility label.',
  },
  observability: {
    name: '@sentry/react-native',
    message:
      'Report through src/lib/observability (errorReporter); only its Sentry adapter imports the SDK.',
  },
  secureStorage: {
    name: 'expo-secure-store',
    message: 'Use src/lib/storage (secureStorage).',
  },
  persistentStorage: {
    name: 'expo-sqlite/kv-store',
    message: 'Use src/lib/storage (persistentStorage).',
  },
  apiClient: {
    name: 'openapi-fetch',
    message: 'Use the API client of src/api.',
  },
};

/**
 * The no-restricted-imports rule for a layer: every boundary of LAYER_IMPORTS
 * except the imports the layer owns, plus the layer's own patterns.
 * @param {{ owns?: (keyof typeof LAYER_IMPORTS)[]; patterns?: { group: string[]; message: string }[] }} [layer]
 */
function restrictedImports({ owns = [], patterns = [] } = {}) {
  const paths = Object.entries(LAYER_IMPORTS)
    .filter(([layer]) => !owns.includes(/** @type {keyof typeof LAYER_IMPORTS} */ (layer)))
    .map(([, path]) => path);
  return ['error', patterns.length > 0 ? { paths, patterns } : { paths }];
}

export default defineConfig([
  base({
    ignores: [
      // Generated native projects (expo prebuild).
      'android/',
      'ios/',
      // Written by `expo customize tsconfig.json` (the generate task).
      'expo-env.d.ts',
      // The API's types, generated from openapi/api.json (pnpm contract).
      'src/api/schema.d.ts',
      // Maestro's reports (pnpm test:e2e:mobile).
      '.maestro/results/',
    ],
  }),

  withSharedTypescriptPlugin(expoConfig),
  // Expo's import rules resolve the app's path aliases (@/) through its tsconfig.
  {
    settings: {
      'import/resolver': {
        typescript: { project: `${import.meta.dirname}/tsconfig.json` },
      },
    },
  },

  // The app's TypeScript: strict, type-aware.
  typescript({ tsconfigRootDir: import.meta.dirname, files: ['**/*.{ts,tsx}'] }),
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      // Type-only aliases and interfaces both have their place.
      '@typescript-eslint/consistent-type-definitions': 'off',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always'],
    },
  },

  // Application code: the architecture rules.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=${COLOR_LITERAL}]`,
          message: 'Use a theme color (useTheme().colors): raw colors live in src/ui/theme only.',
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Read configuration from apps/mobile/src/config/env.ts (validated at startup).',
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: 'Call the API through src/api (timeouts, auth, errors) and TanStack Query.',
        },
      ],
      'no-restricted-imports': restrictedImports(),
    },
  },

  // The layers allowed to use what the rules above keep from everyone else:
  // each one lifts only what it owns.
  {
    files: ['src/ui/theme/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['src/config/env.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
  {
    files: ['src/lib/observability/logger.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['src/api/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-imports': restrictedImports({ owns: ['apiClient'] }),
    },
  },
  {
    files: ['src/ui/**'],
    rules: { 'no-restricted-imports': restrictedImports({ owns: ['designSystem', 'image'] }) },
  },
  {
    files: ['src/lib/storage/**'],
    rules: {
      'no-restricted-imports': restrictedImports({ owns: ['secureStorage', 'persistentStorage'] }),
    },
  },
  {
    files: ['src/lib/observability/sentry.ts'],
    rules: { 'no-restricted-imports': restrictedImports({ owns: ['observability'] }) },
  },

  // Routes (src/app) stay thin: they compose screens from features and never
  // reach the API or storage themselves.
  {
    files: ['src/app/**'],
    rules: {
      'no-restricted-imports': restrictedImports({
        patterns: [
          {
            group: ['@/api', '@/api/*', '@/lib/storage', '@/lib/storage/*'],
            message:
              'Routes compose screens from src/features; data access belongs to the feature (docs/mobile-architecture.md#navigation).',
          },
        ],
      }),
    },
  },

  // Tests: jest mocks are loosely typed by nature.
  unitTests({ files: ['**/*.spec.{ts,tsx}', 'src/test/**'] }),
  {
    files: ['**/*.spec.{ts,tsx}', 'src/test/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-imports': 'off',
      // Tests set the configuration the app reads.
      'no-restricted-properties': 'off',
    },
  },

  // No JavaScript in src/ (docs/engineering-standards.md): TypeScript never
  // reads a .js file nothing imports, and Expo Router would still load one
  // under src/app as a route.
  {
    files: ['src/**/*.{js,jsx,mjs,cjs}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'Program', message: 'Write it in TypeScript: no JavaScript in src/.' },
      ],
    },
  },

  // Node.js: the configuration files and scripts.
  {
    files: ['*.{js,mjs,cjs}', 'scripts/**/*.mjs'],
    extends: [disableTypeChecked],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        __dirname: 'readonly',
        module: 'writable',
        require: 'readonly',
      },
    },
  },
  // Maestro's JavaScript (runScript in .maestro): its own globals, and each
  // variable of the flow's `env` as a global of the same name.
  {
    files: ['.maestro/**/*.js'],
    extends: [disableTypeChecked],
    languageOptions: {
      globals: {
        http: 'readonly',
        json: 'readonly',
        output: 'writable',
        maestro: 'readonly',
        E2E_PROXY_URL: 'readonly',
        CONTROL: 'readonly',
        ROUTE: 'readonly',
        STATUS: 'readonly',
        MAILPIT_URL: 'readonly',
        SCHEME: 'readonly',
        SCREEN: 'readonly',
        TO: 'readonly',
      },
    },
  },
  {
    files: ['app.config.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },

  prettier,
]);
