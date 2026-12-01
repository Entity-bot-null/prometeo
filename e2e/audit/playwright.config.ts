import { defineConfig, devices } from '@playwright/test';
import { AUDIT_WEB_URL, auditWebServers } from './support/servers.js';

// Audit Hub's browser suite (e2e/audit/*.e2e.ts; `pnpm test:e2e:audit` passes
// --config): a real browser against the built panel and the built API on
// ports of their own, the API on its own database (`<db>_e2e` of the
// DATABASE_URL in apps/audit-api/.env, or of DATABASE_URL in CI; reseeded
// every run). Needs the apps built (`pnpm --filter audit-api --filter
// audit-panel build`, or `pnpm build`), PostgreSQL (`pnpm db:up`), Mailpit for
// the email specs (`pnpm services:up`; they skip without it, except in CI),
// and the browser once: `pnpm exec playwright install chromium`.
const CI = process.env.CI !== undefined;
// The servers start from the repository root, as their commands expect.
const ROOT = '../..';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  // One database, so one worker: tests never see each other's writes mid-run.
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  // Results and report of their own, next to the shared suite's (whose
  // defaults are test-results/ and playwright-report/ at the root).
  outputDir: `${ROOT}/test-results/audit`,
  reporter: CI
    ? [['github'], ['html', { open: 'never', outputFolder: `${ROOT}/playwright-report/audit` }]]
    : [['list'], ['html', { open: 'never', outputFolder: `${ROOT}/playwright-report/audit` }]],
  use: {
    baseURL: AUDIT_WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'audit', use: { ...devices['Desktop Chrome'] } }],
  webServer: auditWebServers(ROOT),
});
