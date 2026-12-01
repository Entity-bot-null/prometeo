// A NestJS API (the api and audit-api apps) and the code installed into one
// (packages/audit-nestjs): configuration read once from the validated env
// module, no SQL built from strings, and the optional infrastructure (Redis,
// Sentry, the OpenTelemetry SDK) reached only through its adapters
// (docs/architecture.md).
import globals from 'globals';
import { RAW_SQL_BAN } from './javascript.mjs';

/** @typedef {import('./base.mjs').Block} Block */

export { RAW_SQL_BAN };

/**
 * The infrastructure bans: optional infrastructure stays behind its
 * adapters, so a project that does not configure it never depends on it
 * (docs/architecture.md). The options of no-restricted-imports.
 */
export const INFRASTRUCTURE_IMPORTS = {
  paths: ['@redis/client', 'redis', 'ioredis'].map((name) => ({
    name,
    message:
      'Use CacheService, LockService or IdempotencyService; only src/infrastructure talks to Redis (docs/architecture.md#redis).',
  })),
  patterns: [
    {
      group: ['**/infrastructure/redis/redis.service*'],
      importNames: ['RedisService'],
      message:
        'Feature code uses the adapters (CacheService, LockService, IdempotencyService), not raw Redis commands (docs/architecture.md#redis).',
    },
    {
      group: ['@sentry/*'],
      message:
        'Report through errorTracker() (src/observability/error-tracker.ts): Sentry stays optional and swappable.',
    },
    {
      group: [
        '@opentelemetry/sdk-*',
        '@opentelemetry/exporter-*',
        '@opentelemetry/instrumentation*',
        '@opentelemetry/resources',
      ],
      message:
        'The OpenTelemetry SDK loads only when telemetry is on (src/observability/telemetry-sdk.ts). Use @opentelemetry/api or src/observability/metrics.ts.',
    },
  ],
};

/**
 * The adapters the infrastructure imports are reserved for, the readiness
 * probe, and the specs and test helper that read metrics from an in-memory
 * SDK: an API's layout, relative to its folder.
 */
export const INFRASTRUCTURE_ADAPTERS = [
  'src/infrastructure/**',
  'src/health/**',
  'src/observability/sentry*.ts',
  'src/observability/telemetry-sdk.ts',
  'src/observability/telemetry.spec.ts',
  'src/observability/metrics-catalog.spec.ts',
  'test/metrics.ts',
];

/**
 * The rules of a NestJS API.
 * @param {{ envModule: string; entryPoints: string[]; adapters?: string[]; files?: string[] }} options
 *   `envModule`: where the validated configuration lives (named in the
 *   message); `entryPoints`: the only files that may read process.env or print
 *   to the console (the env module itself, command-line entry points, test
 *   helpers, configuration files, scripts); the raw SQL ban stays there.
 *   `adapters`: where the infrastructure imports are allowed.
 * @returns {Block[]}
 */
export function nestApi({
  envModule,
  entryPoints,
  adapters = INFRASTRUCTURE_ADAPTERS,
  files = ['**/*.{ts,mjs,js,cjs}'],
}) {
  return [
    {
      name: 'prometeo/nest-api',
      files,
      languageOptions: { globals: globals.node },
      rules: {
        // Nest modules are empty classes that carry decorators.
        '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
        // Configuration is parsed and validated once; the rest of the code
        // imports the result instead of reading raw strings.
        'no-restricted-properties': [
          'error',
          {
            object: 'process',
            property: 'env',
            message: `Import the validated \`env\` (${envModule}) instead.`,
          },
          ...RAW_SQL_BAN,
        ],
        'no-restricted-imports': ['error', INFRASTRUCTURE_IMPORTS],
      },
    },
    ...(adapters.length > 0
      ? [
          {
            name: 'prometeo/nest-api/adapters',
            files: adapters,
            rules: { 'no-restricted-imports': 'off' },
          },
        ]
      : []),
    {
      name: 'prometeo/nest-api/entry-points',
      files: entryPoints,
      rules: {
        'no-restricted-properties': ['error', ...RAW_SQL_BAN],
        'no-console': 'off',
      },
    },
  ];
}
