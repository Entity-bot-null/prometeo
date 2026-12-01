// Tests of the development proxies (`node --test scripts/dev-proxy.test.mjs`,
// part of pnpm test:scripts): the real dev servers of the apps present, with
// their own configurations, in front of a stand-in for the API that records
// what reaches it. The web app's and the Audit Hub panel's Vite servers
// (vite.config.ts) and the site's Astro server (astro.config.mjs) forward /api.
// A browser that sends no Fetch Metadata (Safari before 16.4, and any browser
// on a page over plain HTTP from a non-local address: a phone on the LAN
// testing the dev server) passes the API's CSRF guard only when its Origin is
// the address the request was sent to, read from Host (each API's
// src/common/guards/fetch-metadata.guard.ts). So a proxy must hand the API
// the Host the browser sent, not the API's own address. An app the project
// does not have is skipped (scripts/lib/workspace.mjs).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer as createHttpServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hasApp } from './lib/workspace.mjs';

/** @type {{ host?: string; origin?: string; url?: string }[]} */
const received = [];
const api = createHttpServer((req, res) => {
  received.push({ host: req.headers.host, origin: req.headers.origin, url: req.url });
  res.writeHead(204).end();
});

before(async () => {
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const address = api.address();
  assert.ok(address !== null && typeof address === 'object');
  // Read by each configuration when it loads.
  process.env.API_PROXY_TARGET = `http://127.0.0.1:${String(address.port)}`;
  process.env.ASTRO_TELEMETRY_DISABLED = '1';
});

after(() => {
  api.close();
});

/**
 * A request through a dev server on this machine, as a browser at `host`
 * sends it.
 * @param {{ port: number; method: string; path: string; host: string }} options
 * @returns {Promise<{ status: number | undefined; body: string }>}
 */
function through({ port, method, path, host }) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: { Host: host, Origin: `http://${host}` },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8').on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode, body });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

/**
 * The hosts a browser reaches a dev server by.
 * @param {() => number} port
 */
const hosts = (port) => [
  { where: 'on this machine', host: () => `localhost:${String(port())}` },
  {
    where: 'from another device on the network (dev server started with --host)',
    host: () => `192.168.1.20:${String(port())}`,
  },
];

/**
 * The part of a Vite dev server this test uses (Vite is each app's
 * dependency, resolved from there, so its types are not visible here).
 * @typedef {{
 *   listen(): Promise<unknown>;
 *   close(): Promise<void>;
 *   httpServer: import('node:http').Server | null;
 * }} ViteDevServer
 */

for (const app of ['web', 'audit-panel']) {
  describe(`the ${app} dev server (apps/${app}/vite.config.ts)`, { skip: !hasApp(app) }, () => {
    const root = fileURLToPath(new URL(`../apps/${app}/`, import.meta.url));
    /** @type {ViteDevServer} */
    let dev;
    let port = 0;

    before(async () => {
      /** @type {{ createServer(config: object): Promise<ViteDevServer> }} */
      const vite = await import(
        pathToFileURL(createRequire(join(root, 'package.json')).resolve('vite')).href
      );
      dev = await vite.createServer({
        configFile: join(root, 'vite.config.ts'),
        root,
        logLevel: 'silent',
        // An address the request below can reach whatever localhost resolves to.
        server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
      });
      await dev.listen();
      const address = dev.httpServer?.address();
      assert.ok(address !== null && typeof address === 'object');
      port = address.port;
    });

    after(async () => {
      await dev.close();
    });

    for (const { where, host } of hosts(() => port)) {
      test(`forwards /api with the Host the browser sent, ${where}`, async () => {
        const answer = await through({
          port,
          method: 'POST',
          path: '/api/auth/refresh',
          host: host(),
        });
        assert.equal(answer.status, 204);
        assert.deepEqual(received.at(-1), {
          host: host(),
          origin: `http://${host()}`,
          url: '/api/auth/refresh',
        });
      });
    }
  });
}

// prometeo:begin landing
// The site's dev server (apps/landing/astro.config.mjs) is its single entry in
// development: /api to the API, with the Host the browser sent; every other
// path stays the site's, the app's links (/app/*) included (the web image
// answers those).
describe(
  'the site dev server (apps/landing/astro.config.mjs)',
  { skip: !hasApp('landing') },
  () => {
    const root = fileURLToPath(new URL('../apps/landing/', import.meta.url));
    /**
     * The part of Astro's programmatic dev server this test uses (Astro is the
     * site's dependency, resolved from there).
     * @typedef {{ address: import('node:net').AddressInfo; stop(): Promise<void> }} AstroDevServer
     */
    /** @type {AstroDevServer} */
    let landing;

    before(async () => {
      /** @type {{ dev(config: object): Promise<AstroDevServer> }} */
      const astro = await import(
        pathToFileURL(createRequire(join(root, 'package.json')).resolve('astro')).href
      );
      landing = await astro.dev({
        root,
        logLevel: 'silent',
        // An address the requests below can reach, on a free port.
        server: { host: '127.0.0.1', port: 0 },
        devToolbar: { enabled: false },
      });
    });

    after(async () => {
      await landing.stop();
    });

    for (const { where, host } of hosts(() => landing.address.port)) {
      test(`forwards /api with the Host the browser sent, ${where}`, async () => {
        const answer = await through({
          port: landing.address.port,
          method: 'POST',
          path: '/api/auth/refresh',
          host: host(),
        });
        assert.equal(answer.status, 204);
        assert.deepEqual(received.at(-1), {
          host: host(),
          origin: `http://${host()}`,
          url: '/api/auth/refresh',
        });
      });
    }

    test('keeps its own pages, even when their names start like the proxied path', async () => {
      const port = landing.address.port;
      const host = `localhost:${String(port)}`;
      const before = received.length;
      const home = await through({ port, method: 'GET', path: '/', host });
      assert.equal(home.status, 200);
      assert.match(home.body, /<html lang="en">/);
      assert.equal((await through({ port, method: 'GET', path: '/apiary/', host })).status, 404);
      // The app's links are the web image's: never forwarded to the API.
      assert.equal(
        (await through({ port, method: 'GET', path: '/app/reset-password', host })).status,
        404,
      );
      assert.equal(received.length, before);
    });
  },
);
// prometeo:end landing
