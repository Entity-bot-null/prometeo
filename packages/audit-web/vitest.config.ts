import { defineConfig } from 'vitest/config';

// The connector is copied into the web app of a project created from
// Prometeo, or from the former web template (docs/audit/adr/0009), whose
// Vitest runs its specs: a DOM (jsdom), as there. The web template's
// thresholds apply, raised to the contract's.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/audit/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/audit/contract/**'],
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
