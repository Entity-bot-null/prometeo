// Where Audit Hub's browser suite reaches what it tests, and the servers that
// serve it: the built API on its own database (`<db>_e2e`, reseeded every
// run, apps/audit-api/scripts/e2e-server.mjs) and the built panel on Vite's
// preview server, which forwards /api to that API: one origin, as in
// production. e2e/audit/playwright.config.ts uses them; the shared
// e2e/playwright.config.ts can include them as they are (a project with
// AUDIT_WEB_URL as its baseURL, these servers among its webServer list).
//
// Ports of their own, apart from the development servers (API 3071, panel
// 5171, docs/monorepo.md) and from the product's suites, so all can run at
// once on one machine.
import type { PlaywrightTestConfig } from '@playwright/test';

export const AUDIT_API_PORT = 3371;
export const AUDIT_WEB_URL = 'http://localhost:4171';

/** The servers, started from `root`: the repository's root, as the commands expect. */
export function auditWebServers(root: string): NonNullable<PlaywrightTestConfig['webServer']> {
  return [
    {
      command: 'pnpm --filter audit-api e2e:server',
      cwd: root,
      url: `http://127.0.0.1:${String(AUDIT_API_PORT)}/api/health/ready`,
      // APP_ORIGIN: where links in messages point (the panel below).
      env: { PORT: String(AUDIT_API_PORT), APP_ORIGIN: AUDIT_WEB_URL },
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      // The built panel, with /api forwarded to the API above.
      command: 'pnpm --filter audit-panel preview',
      cwd: root,
      url: AUDIT_WEB_URL,
      env: { API_PROXY_TARGET: `http://127.0.0.1:${String(AUDIT_API_PORT)}` },
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ];
}

/** A one-time link to `path` on the panel, as the API writes it in a message. */
export function tokenLink(path: string): RegExp {
  const origin = AUDIT_WEB_URL.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`${origin}${path.replaceAll('/', '\\/')}#token=[A-Za-z0-9_-]{43}`);
}
