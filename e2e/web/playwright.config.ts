import { defineConfig, devices } from '@playwright/test';

// The web app's end-to-end suite (e2e/web/*.e2e.ts): a real browser against
// the built web app and the built API on their own ports, the API on its own
// database (`<db>_e2e`, reseeded every run) and in production mode (Secure,
// __Host- cookies, as a deployment sets them). Needs `pnpm build` and the
// development services (`pnpm services:up`: the database, and Mailpit for the
// email flows) first, and the browser once: `pnpm exec playwright install chromium`.
//   pnpm exec playwright test --config e2e/web/playwright.config.ts
const CI = process.env.CI !== undefined;
// The API's end-to-end port, and the web app's preview server (apps/web/vite.config.ts):
// the links the API puts in emails point there (the specs match them).
const API_PORT = 3170;
const WEB_URL = 'http://localhost:4170';
// The servers start from the repository root, as the commands below expect;
// results and reports go next to the root package.json, where they are ignored.
const ROOT = '../..';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  outputDir: `${ROOT}/test-results/web`,
  // One database, so one worker: tests never see each other's writes mid-run.
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  reporter: CI
    ? [['github'], ['html', { open: 'never', outputFolder: `${ROOT}/playwright-report/web` }]]
    : [['list'], ['html', { open: 'never', outputFolder: `${ROOT}/playwright-report/web` }]],
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm --filter api e2e:server',
      cwd: ROOT,
      url: `http://127.0.0.1:${String(API_PORT)}/api/health/ready`,
      // APP_ORIGIN: where links in messages point (the web server below).
      env: { PORT: String(API_PORT), APP_ORIGIN: WEB_URL },
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      // The built SPA under /app/, with /api forwarded to the API above: one
      // origin, as in production. The specs open /app/... on it.
      command: 'pnpm --filter web preview',
      cwd: ROOT,
      url: `${WEB_URL}/app/`,
      env: { API_PROXY_TARGET: `http://127.0.0.1:${String(API_PORT)}` },
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
