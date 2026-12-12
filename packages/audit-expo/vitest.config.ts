import { defineConfig } from 'vitest/config';

// The connector is copied into the Expo app of a project created from
// Prometeo, or from the former app template (docs/audit/adr/0009), and its
// specs run there under Jest: they use only the globals both runners have
// (describe, it, expect, beforeEach, afterEach) and injected fakes, never
// vi.* or jest.*. The app template's thresholds apply, raised to the
// contract's.
export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/audit/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/audit/contract/**',
        // React hooks over queries.ts: rendered by the screens of the app it
        // is installed in, and covered by their specs there, as the API's
        // controllers are (docs/audit/adr/0017).
        'src/audit/hooks.ts',
      ],
      reporter: ['text-summary', 'html', 'lcov', 'json-summary'],
      // Ratchet: the coverage measured, rounded down; raise it as it grows.
      thresholds: {
        lines: 100,
        functions: 100,
        branches: 100,
        statements: 100,
      },
    },
  },
});
