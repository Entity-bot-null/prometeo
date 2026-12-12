import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';
// prometeo:begin landing
import { LANDING_URL } from './support/landing.js';
// prometeo:end landing
// prometeo:begin site
import { SITE_URL } from './support/site.js';
// prometeo:end site
// prometeo:begin mobile
import {
  TEST_APP_IDENTITY,
  WEB_IMAGE_APPS,
  WEB_IMAGE_PORT,
  WEB_IMAGE_RELEASE,
  WEB_IMAGE_URL,
} from './support/web-image.js';
// prometeo:end mobile

// The browser suites (`pnpm test:e2e` passes --config): a real browser against
// each public surface, one suite per folder, each with the servers it needs.
// A project keeps the suites of its apps only (docs/monorepo.md: e2e/landing,
// e2e/web and e2e/audit go with their targets; shared helpers in
// e2e/support/).
// prometeo:begin landing
//   landing    the built landing (apps/landing), on its preview server
// prometeo:end landing
// prometeo:begin mobile
//   app-links  the public web image (deploy/web-image) a project without a web
//              app gets, for what only its web server does: the open-in-app
//              page at the mobile app's links and the files that let the
//              phones claim them (Docker)
// prometeo:end mobile
// prometeo:begin web
//   web        the built web app (apps/web) and the product API, on the API's
//              own database (`<db>_e2e`, reseeded every run)
// prometeo:end web
// prometeo:begin audit
//   audit      Audit Hub's built panel (apps/audit-panel) and API, on its own
//              database (`audit_e2e`, reseeded every run)
// prometeo:end audit
// prometeo:begin site
//   site       the built portfolio site (apps/site), on its preview server
// prometeo:end site
// E2E_SUITES (comma-separated) runs some of them only, and starts only their
// servers: `E2E_SUITES=landing,app-links pnpm test:e2e` (CI runs each suite
// in a job of its own). `pnpm test:e2e` (scripts/e2e.mjs) first builds the
// apps the selected suites serve: a suite added here gets its apps there too
// (its test checks both name the same suites). Needs the development services
// for the suites with an API (`pnpm services:up`: PostgreSQL, Mailpit for the
// email flows), and the browser once: `pnpm exec playwright install chromium`.
const CI = process.env.CI !== undefined;
// The servers start from the repository root, as the commands below expect.
// The results (test-results/) and the HTML report (playwright-report/) are
// written next to the root package.json: Playwright's default, unchanged.
const ROOT = '..';

type Project = NonNullable<PlaywrightTestConfig['projects']>[number];
type WebServer = Exclude<NonNullable<PlaywrightTestConfig['webServer']>, unknown[]>;
interface Suite {
  projects: Project[];
  webServer: WebServer[];
}

const suites: Record<string, Suite> = {
  // prometeo:begin landing
  landing: {
    projects: [
      {
        name: 'landing',
        testDir: './landing',
        testMatch: 'landing.e2e.ts',
        fullyParallel: true,
        use: { ...devices['Desktop Chrome'], baseURL: LANDING_URL },
      },
    ],
    webServer: [
      {
        // The built landing: static pages, built for this address.
        command: 'pnpm --filter landing preview',
        cwd: ROOT,
        url: LANDING_URL,
        timeout: 60_000,
        reuseExistingServer: false,
      },
    ],
  },
  // prometeo:end landing
  // prometeo:begin mobile
  'app-links': {
    projects: [
      {
        name: 'app-links',
        testDir: './landing',
        testMatch: 'app-links.e2e.ts',
        fullyParallel: true,
        use: { ...devices['Pixel 7'], baseURL: WEB_IMAGE_URL },
      },
    ],
    webServer: [
      {
        // Built on the first run (a few minutes), from Docker's cache after.
        command: 'node scripts/e2e-web-image.mjs',
        cwd: ROOT,
        env: {
          WEB_IMAGE_PORT: String(WEB_IMAGE_PORT),
          WEB_IMAGE_RELEASE,
          WEB_IMAGE_APPS,
          ...TEST_APP_IDENTITY,
        },
        url: `${WEB_IMAGE_URL}/healthz`,
        timeout: 600_000,
        reuseExistingServer: false,
        gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
      },
    ],
  },
  // prometeo:end mobile
  // prometeo:begin web
  web: ((): Suite => {
    const API_PORT = 3100;
    const WEB_URL = 'http://localhost:4173';
    return {
      projects: [
        {
          name: 'web',
          testDir: './web',
          testMatch: '**/*.e2e.ts',
          // One database: one worker, so tests never see each other's
          // writes mid-run.
          workers: 1,
          use: { ...devices['Desktop Chrome'], baseURL: WEB_URL },
        },
      ],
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
          // The built SPA under /app/, with /api forwarded to the API above:
          // one origin, as in production. The specs open /app/... on it.
          command: 'pnpm --filter web preview',
          cwd: ROOT,
          url: `${WEB_URL}/app/`,
          env: { API_PROXY_TARGET: `http://127.0.0.1:${String(API_PORT)}` },
          timeout: 60_000,
          reuseExistingServer: false,
        },
      ],
    };
  })(),
  // prometeo:end web
  // prometeo:begin audit
  audit: ((): Suite => {
    const API_PORT = 3300;
    const PANEL_URL = 'http://localhost:4273';
    return {
      projects: [
        {
          name: 'audit',
          testDir: './audit',
          testMatch: '**/*.e2e.ts',
          // One database: one worker, so tests never see each other's
          // writes mid-run.
          workers: 1,
          use: { ...devices['Desktop Chrome'], baseURL: PANEL_URL },
        },
      ],
      webServer: [
        {
          command: 'pnpm --filter audit-api e2e:server',
          cwd: ROOT,
          url: `http://127.0.0.1:${String(API_PORT)}/api/health/ready`,
          // APP_ORIGIN: where links in messages point (the panel below).
          env: { PORT: String(API_PORT), APP_ORIGIN: PANEL_URL },
          timeout: 120_000,
          reuseExistingServer: false,
        },
        {
          // The built panel, with /api forwarded to the API above: one
          // origin, as in production.
          command: 'pnpm --filter audit-panel preview',
          cwd: ROOT,
          url: PANEL_URL,
          env: { API_PROXY_TARGET: `http://127.0.0.1:${String(API_PORT)}` },
          timeout: 60_000,
          reuseExistingServer: false,
        },
      ],
    };
  })(),
  // prometeo:end audit
  // prometeo:begin site
  site: {
    projects: [
      {
        name: 'site',
        testDir: './site',
        testMatch: '**/*.e2e.ts',
        fullyParallel: true,
        use: { ...devices['Desktop Chrome'], baseURL: SITE_URL },
      },
    ],
    webServer: [
      {
        // The built site: static pages, built for this address.
        command: 'pnpm --filter site preview',
        cwd: ROOT,
        url: SITE_URL,
        timeout: 60_000,
        reuseExistingServer: false,
      },
    ],
  },
  // prometeo:end site
};

const requested = (process.env.E2E_SUITES ?? '')
  .split(',')
  .map((name) => name.trim())
  .filter((name) => name !== '');
const unknown = requested.filter((name) => !(name in suites));
if (unknown.length > 0) {
  throw new Error(
    `E2E_SUITES: no suite ${unknown.join(', ')} in this project (${Object.keys(suites).join(', ')})`,
  );
}
const selected = (requested.length > 0 ? requested : Object.keys(suites)).flatMap(
  (name) => suites[name] ?? [],
);

export default defineConfig({
  testDir: '.',
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  reporter: CI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: selected.flatMap((suite) => suite.projects),
  webServer: selected.flatMap((suite) => suite.webServer),
});
