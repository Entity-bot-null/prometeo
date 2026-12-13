// Tests of the `pnpm dev` runner (scripts/dev.mjs). Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
  answers,
  API_SERVICES,
  apiReadyWatcher,
  DEV_SERVERS,
  devPlan,
  parseOnly,
  pnpmCommand,
  readMailStatus,
  resolvedExecPath,
} from './dev.mjs';
import { apps, hasApp } from './lib/workspace.mjs';

/** pnpm's prefix of an app's output (apps/<name> dev:). */
const API = 'api';
const PREFIX = `apps/${API} dev:`;
const READY = `${PREFIX} [Nest] 158233  - 12/10/2026, 16:44:24     LOG [NestApplication] Nest application successfully started`;

/** A watcher and how many times it has called back. */
function counting() {
  let calls = 0;
  const watch = apiReadyWatcher(() => {
    calls++;
  });
  return { watch, calls: () => calls };
}

describe('apiReadyWatcher', () => {
  test("calls back on the API's start-up line, with pnpm's prefix", () => {
    const { watch, calls } = counting();
    watch(`${PREFIX} [Nest] LOG [InstanceLoader] AppModule dependencies initialized\n`);
    assert.equal(calls(), 0);
    watch(`${READY}\n`);
    assert.equal(calls(), 1);
  });

  test('colors around the words do not hide it', () => {
    const { watch, calls } = counting();
    watch(
      '\u001b[32m[Nest] 1  - \u001b[39m\u001b[32m    LOG\u001b[39m \u001b[33m[NestApplication] \u001b[39m\u001b[32mNest application successfully started\u001b[39m\n',
    );
    assert.equal(calls(), 1);
  });

  test('a line split across chunks counts once it is complete', () => {
    const { watch, calls } = counting();
    const middle = READY.indexOf('successfully');
    watch(READY.slice(0, middle));
    assert.equal(calls(), 0);
    watch(`${READY.slice(middle)}\n${PREFIX} Watching for file changes.\n`);
    assert.equal(calls(), 1);
  });

  test('each restart after a change calls back again', () => {
    const { watch, calls } = counting();
    watch(`${READY}\n${PREFIX} File change detected. Starting incremental compilation...\n`);
    watch(`${READY}\n`);
    assert.equal(calls(), 2);
  });
});

describe('DEV_SERVERS', () => {
  test('each one present in this repository is an app of that name with a dev script', () => {
    for (const name of DEV_SERVERS.filter((server) => apps().includes(server))) {
      const manifest = /** @type {{ name: string; scripts?: Record<string, string> }} */ (
        JSON.parse(readFileSync(new URL(`../apps/${name}/package.json`, import.meta.url), 'utf8'))
      );
      assert.equal(manifest.name, name);
      assert.ok(manifest.scripts?.dev, `apps/${name} has no dev script`);
    }
  });

  test('the APIs are among them, each with the Compose services it needs', () => {
    for (const [api, services] of Object.entries(API_SERVICES)) {
      assert.ok(DEV_SERVERS.includes(api), api);
      assert.ok(services.includes('db') && services.includes('mailpit'), api);
    }
  });

  test(
    'every service the APIs need is one docker-compose.yml defines',
    { skip: !Object.keys(API_SERVICES).some((api) => hasApp(api)) && 'no API in this project' },
    () => {
      const compose = readFileSync(new URL('../docker-compose.yml', import.meta.url), 'utf8');
      for (const service of new Set(Object.values(API_SERVICES).flat())) {
        assert.match(compose, new RegExp(`^  ${service}:$`, 'm'), service);
      }
    },
  );
});

describe('devPlan', () => {
  const EVERY = ['api', 'audit-api', 'web', 'audit-panel', 'landing', 'site'];

  test('every dev server present, and the services of the APIs among them', () => {
    assert.deepEqual(devPlan({ present: EVERY }), {
      servers: EVERY,
      services: ['db', 'redis', 'mailpit'],
    });
  });

  test('a profile without some apps starts the others only', () => {
    // The app profile: api, mobile (no dev server here) and landing.
    assert.deepEqual(devPlan({ present: ['api', 'landing'] }), {
      servers: ['api', 'landing'],
      services: ['db', 'redis', 'mailpit'],
    });
    // The audit profile: Audit Hub runs without Redis.
    assert.deepEqual(devPlan({ present: ['audit-api', 'audit-panel'] }), {
      servers: ['audit-api', 'audit-panel'],
      services: ['db', 'mailpit'],
    });
  });

  test('--only narrows them, and needs no service without an API', () => {
    assert.deepEqual(devPlan({ only: ['web', 'api'], present: EVERY }), {
      servers: ['api', 'web'],
      services: ['db', 'redis', 'mailpit'],
    });
    assert.deepEqual(devPlan({ only: ['landing'], present: EVERY }), {
      servers: ['landing'],
      services: [],
    });
  });

  test('--only refuses an unknown name and an app this project does not have', () => {
    assert.throws(
      () => devPlan({ only: ['mobile'], present: EVERY }),
      /no dev server named mobile/,
    );
    assert.throws(
      () => devPlan({ only: ['audit-panel'], present: ['api', 'web'] }),
      /this project has no audit-panel/,
    );
  });
});

describe('parseOnly', () => {
  test('comma-separated, repeated, or both; blanks dropped', () => {
    assert.equal(parseOnly(undefined), undefined);
    assert.deepEqual(parseOnly(['api,web', 'landing', ' audit-api , ']), [
      'api',
      'web',
      'landing',
      'audit-api',
    ]);
  });
});

describe('pnpmCommand', () => {
  const ARGS = ['--parallel', 'dev'];

  test('a JavaScript entry point runs with this Node.js, never through a shell', () => {
    for (const entry of ['/opt/pnpm/bin/pnpm.mjs', 'C:\\pnpm\\bin\\pnpm.cjs', '/x/pnpm.js']) {
      assert.deepEqual(pnpmCommand(entry, ARGS), [process.execPath, [entry, ...ARGS]]);
    }
  });

  test('a native binary runs as it is', () => {
    assert.deepEqual(pnpmCommand('/usr/local/bin/pnpm', ARGS), ['/usr/local/bin/pnpm', ARGS]);
    assert.deepEqual(pnpmCommand('C:\\pnpm\\pnpm.exe', ARGS), ['C:\\pnpm\\pnpm.exe', ARGS]);
  });

  test('without npm_execpath, pnpm from the PATH', () => {
    assert.deepEqual(pnpmCommand(undefined, ARGS), ['pnpm', ARGS]);
    assert.deepEqual(pnpmCommand('', ARGS), ['pnpm', ARGS]);
  });
});

describe('resolvedExecPath', () => {
  test('a link is followed to the file it points at (npm installs pnpm as a link)', (context) => {
    const dir = mkdtempSync(join(tmpdir(), 'dev-execpath-'));
    context.after(() => {
      rmSync(dir, { recursive: true, force: true });
    });
    const entry = join(dir, 'pnpm.mjs');
    writeFileSync(entry, '');
    symlinkSync(entry, join(dir, 'pnpm'));
    assert.equal(resolvedExecPath(join(dir, 'pnpm')), entry);
  });

  test('a path that cannot be resolved is kept as given, never a crash', () => {
    const missing = join(tmpdir(), 'no-such-dir-dev-execpath', 'pnpm.mjs');
    assert.equal(resolvedExecPath(missing), missing);
  });

  test('unset or empty stays unset', () => {
    assert.equal(resolvedExecPath(undefined), undefined);
    assert.equal(resolvedExecPath(''), undefined);
  });
});

describe('answers', () => {
  /** A local HTTP server; its URL and a way to close it. */
  async function server() {
    const http = createServer((_request, response) => response.end('ok'));
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const address = /** @type {import('node:net').AddressInfo} */ (http.address());
    return { url: `http://127.0.0.1:${String(address.port)}/`, close: () => http.close() };
  }

  test('true as soon as the URL answers', async () => {
    const { url, close } = await server();
    try {
      assert.equal(await answers(url, new AbortController().signal), true);
    } finally {
      close();
    }
  });

  test('false at once when the servers stop while it waits, instead of waiting it out', async () => {
    const { url, close } = await server();
    close(); // nothing listens there any more: every attempt is refused
    const stopped = new AbortController();
    setTimeout(() => {
      stopped.abort();
    }, 300);
    const started = Date.now();
    assert.equal(await answers(url, stopped.signal), false);
    assert.ok(Date.now() - started < 2_000, `took ${String(Date.now() - started)} ms`);
  });

  test('false without trying when already stopped', async () => {
    const stopped = new AbortController();
    stopped.abort();
    assert.equal(await answers('http://127.0.0.1:9/', stopped.signal), false);
  });
});

describe('readMailStatus', () => {
  /** @param {number} status @param {string} body */
  async function api(status, body) {
    const http = createServer((_request, response) => {
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(body);
    });
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const address = /** @type {import('node:net').AddressInfo} */ (http.address());
    return { url: `http://127.0.0.1:${String(address.port)}/api`, close: () => http.close() };
  }

  test("reads email's state from the readiness answer", async () => {
    for (const mail of ['ok', 'degraded', 'disabled']) {
      const { url, close } = await api(200, JSON.stringify({ data: { checks: { mail } } }));
      try {
        assert.equal(await readMailStatus(url, new AbortController().signal), mail);
      } finally {
        close();
      }
    }
  });

  test('cannot tell from anything else: an older API, an error, nobody listening', async () => {
    for (const [status, body] of [
      [200, JSON.stringify({ data: { checks: { database: 'ok' } } })],
      [503, JSON.stringify({ data: null, message: 'Database unreachable' })],
      [200, 'not json'],
    ]) {
      const { url, close } = await api(
        /** @type {number} */ (status),
        /** @type {string} */ (body),
      );
      try {
        assert.equal(await readMailStatus(url, new AbortController().signal), undefined);
      } finally {
        close();
      }
    }
    assert.equal(
      await readMailStatus('http://127.0.0.1:9/api', new AbortController().signal),
      undefined,
    );
  });
});
