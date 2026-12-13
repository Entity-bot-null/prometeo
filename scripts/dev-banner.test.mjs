// Tests of the `pnpm dev` banner (scripts/dev-banner.mjs). Run: pnpm test:scripts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { parseEnv, stripVTControlCharacters, styleText } from 'node:util';
import {
  apiSettings,
  APIS,
  composeDefaults,
  configuredPort,
  devSettings,
  FALLBACK_COMPOSE_PORTS,
  renderBanner,
  WEB_SERVERS,
} from './dev-banner.mjs';
import { hasApp } from './lib/workspace.mjs';

const APP = { name: 'prometeo', version: '1.2.3' };
/** An API's .env (apps/<name>/.env), as the messages name it. */
const envOf = (/** @type {string} */ name) => `apps/${name}/.env`;
/** @type {(format: unknown, text: string) => string} */
const plain = (_format, text) => text;
const DEFAULTS = FALLBACK_COMPOSE_PORTS;
const EVERY_APP = ['api', 'audit-api', 'audit-panel', 'landing', 'mobile', 'web'];
/** The development services (docker-compose.yml) exist only for an API: none in a project without one. */
const NO_API =
  !hasApp('api') && !hasApp('audit-api') && 'no API in this project, so no docker-compose.yml';

/** @param {string} path relative to the root */
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** The labels of the rows, in order. */
const labels = (/** @type {import('./dev-banner.mjs').Settings} */ settings) =>
  settings.rows.map(([label]) => label);

describe('composeDefaults', () => {
  test("reads the ports Compose publishes from the file's substitutions", () => {
    const compose = `
      ports:
        - '127.0.0.1:\${DB_PORT:-5999}:5432'
        - '127.0.0.1:\${MAILPIT_SMTP_PORT:-1999}:1025'
        - '127.0.0.1:\${MAILPIT_UI_PORT:-8999}:8025'
        - '127.0.0.1:\${REDIS_PORT:-6999}:6379'`;
    assert.deepEqual(composeDefaults(compose), {
      DB_PORT: '5999',
      REDIS_PORT: '6999',
      MAILPIT_SMTP_PORT: '1999',
      MAILPIT_UI_PORT: '8999',
    });
  });

  test('the documented ports when the file cannot tell (or there is none)', () => {
    assert.deepEqual(composeDefaults(undefined), FALLBACK_COMPOSE_PORTS);
    assert.deepEqual(composeDefaults('services: {}'), FALLBACK_COMPOSE_PORTS);
  });

  test("this repository's docker-compose.yml names every one of them", { skip: NO_API }, () => {
    const compose = read('docker-compose.yml');
    for (const name of Object.keys(FALLBACK_COMPOSE_PORTS)) {
      assert.match(compose, new RegExp(String.raw`\$\{${name}:-\d+\}`), name);
    }
  });
});

describe('configuredPort', () => {
  test("Vite's and Astro's server.port, an expression's default included", () => {
    assert.equal(configuredPort('server: { port: 4370 },'), '4370');
    assert.equal(
      configuredPort(
        'server: {\n    port: 5170,\n    strictPort: true,\n  },\n  preview: { port: 4170 }',
      ),
      '5170',
    );
    assert.equal(
      configuredPort('server: { port: Number(process.env.WEB_PORT ?? 5170), strictPort: true }'),
      '5170',
    );
    assert.equal(configuredPort('export default {}'), undefined);
    assert.equal(configuredPort(undefined), undefined);
  });

  for (const [name, server] of Object.entries(WEB_SERVERS)) {
    test(
      `apps/${name}/${server.config} sets the port it insists on`,
      { skip: !hasApp(name) },
      () => {
        const config = read(`apps/${name}/${server.config}`);
        assert.match(configuredPort(config) ?? '', /^\d+$/);
        assert.match(config, /strictPort: true/, 'the dev server fails rather than move');
      },
    );
  }
});

describe('apiSettings', () => {
  test('the defaults: on loopback at its own port, the database without its credentials', () => {
    assert.deepEqual(
      apiSettings(
        'api',
        { DATABASE_URL: `postgresql://app:secret@localhost:${DEFAULTS.DB_PORT}/app` },
        {},
        DEFAULTS,
      ),
      {
        name: 'api',
        url: `http://127.0.0.1:${APIS.api.port}/api`,
        docs: `http://127.0.0.1:${APIS.api.port}/api/docs`,
        port: APIS.api.port,
        database: `localhost:${DEFAULTS.DB_PORT}/app`,
        redis: `off (in-process stores; set REDIS_URL in ${envOf('api')})`,
        mail: `off (set MAIL_SMTP_URL in ${envOf('api')})`,
        warnings: [],
      },
    );
    assert.equal(apiSettings('audit-api', {}, {}, DEFAULTS).port, APIS['audit-api'].port);
    assert.notEqual(APIS.api.port, APIS['audit-api'].port);
  });

  test('HOST and PORT are used, an IPv6 host in brackets', () => {
    const settings = apiSettings(
      'api',
      { HOST: '::1', PORT: '4000', DATABASE_URL: 'postgresql://db.internal/app' },
      {},
      DEFAULTS,
    );
    assert.equal(settings.url, 'http://[::1]:4000/api');
    assert.equal(settings.docs, 'http://[::1]:4000/api/docs');
  });

  test('a local DATABASE_URL on another port than DB_PORT is pointed out, with its file', () => {
    const settings = apiSettings(
      'audit-api',
      { DATABASE_URL: 'postgresql://app:app@localhost:5433/audit' },
      { DB_PORT: '5444' },
      DEFAULTS,
    );
    assert.equal(settings.warnings.length, 1);
    assert.match(
      settings.warnings[0] ?? '',
      /DATABASE_URL in apps\/audit-api\/\.env uses port 5433, but pnpm db:up publishes 5444/,
    );
  });

  test('the same port on both sides, or a remote database, is not', () => {
    for (const [url, dbPort] of [
      ['postgresql://app:app@127.0.0.1:5444/app', '5444'],
      ['postgresql://app:app@db.example.com:5432/app', undefined],
    ]) {
      assert.deepEqual(
        apiSettings('api', { DATABASE_URL: url }, { DB_PORT: dbPort }, DEFAULTS).warnings,
        [],
      );
    }
  });

  test('without DATABASE_URL, it says where to copy it from; an unreadable one is said so', () => {
    const settings = apiSettings('audit-api', {}, {}, DEFAULTS);
    assert.equal(settings.database, undefined);
    assert.match(settings.warnings[0] ?? '', /apps\/audit-api\/\.env\.example/);
    assert.equal(
      apiSettings('api', { DATABASE_URL: 'not a url' }, {}, DEFAULTS).database,
      'invalid DATABASE_URL',
    );
  });

  test('mail: the local Mailpit is shown as its web UI, another server by host only', () => {
    const local = apiSettings(
      'api',
      { MAIL_SMTP_URL: `smtp://localhost:${DEFAULTS.MAILPIT_SMTP_PORT}` },
      {},
      DEFAULTS,
    );
    assert.equal(local.mail, `http://localhost:${DEFAULTS.MAILPIT_UI_PORT} (Mailpit)`);
    const ports = apiSettings(
      'api',
      { MAIL_SMTP_URL: 'smtp://127.0.0.1:2025' },
      { MAILPIT_SMTP_PORT: '2025', MAILPIT_UI_PORT: '9025' },
      DEFAULTS,
    );
    assert.equal(ports.mail, 'http://localhost:9025 (Mailpit)');
    const remote = apiSettings(
      'api',
      { MAIL_SMTP_URL: 'smtps://user:secret@smtp.example.com:465' },
      {},
      DEFAULTS,
    );
    assert.equal(remote.mail, 'smtps://smtp.example.com:465');
    assert.ok(!JSON.stringify(remote).includes('secret'));
  });

  test("mail: a local SMTP port that is not this project's Mailpit is pointed out", () => {
    // The usual case: 1025, the port another project's Mailpit holds.
    const settings = apiSettings('api', { MAIL_SMTP_URL: 'smtp://localhost:1025' }, {}, DEFAULTS);
    assert.equal(settings.mail, 'smtp://localhost:1025');
    assert.match(
      settings.warnings.join('\n'),
      new RegExp(
        `MAIL_SMTP_URL in ${envOf('api')} uses port 1025, but pnpm services:up publishes Mailpit on ${DEFAULTS.MAILPIT_SMTP_PORT}`,
      ),
    );
  });

  test('mail: off, or an unreadable URL, is said as much', () => {
    assert.equal(
      apiSettings('api', {}, {}, DEFAULTS).mail,
      `off (set MAIL_SMTP_URL in ${envOf('api')})`,
    );
    assert.equal(
      apiSettings('api', { MAIL_SMTP_URL: 'not a url' }, {}, DEFAULTS).mail,
      'invalid MAIL_SMTP_URL',
    );
  });

  test('Redis: host and port only, a local one on the port Compose publishes', () => {
    const local = apiSettings(
      'api',
      { REDIS_URL: `redis://:secret@localhost:${DEFAULTS.REDIS_PORT}` },
      {},
      DEFAULTS,
    );
    assert.equal(local.redis, `localhost:${DEFAULTS.REDIS_PORT}`);
    assert.deepEqual(local.warnings, [
      `DATABASE_URL is not set: copy ${envOf('api')}.example to ${envOf('api')}`,
    ]);
    assert.ok(!JSON.stringify(local).includes('secret'));
    const remote = apiSettings(
      'api',
      { REDIS_URL: 'rediss://app:secret@cache.example.com:6380' },
      {},
      DEFAULTS,
    );
    assert.equal(remote.redis, 'cache.example.com:6380');
  });

  test('Redis: a local port that is not the one Compose publishes is pointed out', () => {
    // The usual case: 6379, Redis's own port, from an older .env.
    const settings = apiSettings('api', { REDIS_URL: 'redis://:app@127.0.0.1:6379' }, {}, DEFAULTS);
    assert.match(
      settings.warnings.join('\n'),
      new RegExp(
        `REDIS_URL in ${envOf('api')} uses port 6379, but pnpm services:up publishes Redis on ${DEFAULTS.REDIS_PORT}`,
      ),
    );
    assert.deepEqual(
      apiSettings(
        'api',
        { REDIS_URL: 'redis://:app@localhost:7000' },
        { REDIS_PORT: '7000' },
        DEFAULTS,
      ).warnings.filter((warning) => warning.startsWith('REDIS_URL')),
      [],
    );
  });

  test('Redis: off, or an unreadable URL, is said as much; left out when asked', () => {
    assert.equal(
      apiSettings('api', {}, {}, DEFAULTS).redis,
      `off (in-process stores; set REDIS_URL in ${envOf('api')})`,
    );
    assert.equal(
      apiSettings('api', { REDIS_URL: 'not a url' }, {}, DEFAULTS).redis,
      'invalid REDIS_URL',
    );
    assert.equal(
      apiSettings('audit-api', {}, {}, DEFAULTS, { redisWhenOff: false }).redis,
      undefined,
    );
  });
});

describe("each API's .env.example", () => {
  const defaults = composeDefaults(NO_API ? undefined : read('docker-compose.yml'));
  for (const name of /** @type {(keyof typeof APIS)[]} */ (Object.keys(APIS))) {
    test(
      `apps/${name}/.env.example points at the services Compose publishes`,
      { skip: !existsSync(new URL(`../apps/${name}/.env.example`, import.meta.url)) },
      () => {
        const example = parseEnv(read(`apps/${name}/.env.example`));
        const settings = apiSettings(name, example, {}, defaults);
        assert.deepEqual(settings.warnings, []);
        if (example.MAIL_SMTP_URL) assert.match(settings.mail, /\(Mailpit\)$/);
      },
    );
  }

  // prometeo:begin mobile
  test(
    "the mobile app's row is the product API's port in apps/api/.env.example",
    { skip: !hasApp('api') || !hasApp('mobile') },
    () => {
      const port = parseEnv(read('apps/api/.env.example')).PORT ?? APIS.api.port;
      const settings = devSettings({
        apps: ['api', 'mobile'],
        apis: { api: { PORT: port } },
        compose: {},
      });
      assert.ok(
        settings.rows.some(
          ([label, value]) => label === 'Mobile app' && value.includes(`localhost:${port}`),
        ),
      );
    },
  );
  // prometeo:end mobile
});

describe('devSettings', () => {
  test('every app: one row per address, the web servers first', () => {
    const settings = devSettings({ apps: EVERY_APP, compose: {} });
    assert.deepEqual(labels(settings), [
      'Site',
      'Web app',
      'Audit Hub',
      'API',
      'API docs',
      'Mobile app',
      'Audit API',
      'Audit API docs',
      'Redis',
      'Mail',
      'Audit mail',
    ]);
    assert.deepEqual(settings.servers, [
      `http://localhost:${WEB_SERVERS.landing.port}`,
      `http://localhost:${WEB_SERVERS.web.port}/app/`,
      `http://localhost:${WEB_SERVERS['audit-panel'].port}`,
    ]);
    assert.deepEqual(
      settings.apis.map((api) => api.name),
      ['api', 'audit-api'],
    );
  });

  test('a profile shows its own apps only', () => {
    // app: api, mobile, landing.
    assert.deepEqual(labels(devSettings({ apps: ['api', 'landing', 'mobile'], compose: {} })), [
      'Site',
      'API',
      'API docs',
      'Mobile app',
      'Redis',
      'Mail',
    ]);
    // audit: Audit Hub's API and panel.
    assert.deepEqual(labels(devSettings({ apps: ['audit-api', 'audit-panel'], compose: {} })), [
      'Audit Hub',
      'Audit API',
      'Audit API docs',
      'Audit mail',
    ]);
    // The mobile app without the product API has no address to point at.
    assert.ok(
      !labels(devSettings({ apps: ['mobile', 'landing'], compose: {} })).includes('Mobile app'),
    );
  });

  test('the ports the configurations set are the ones shown', () => {
    const settings = devSettings({
      apps: ['web', 'landing'],
      compose: {},
      ports: { web: '5999', landing: '4999' },
    });
    assert.deepEqual(settings.servers, ['http://localhost:4999', 'http://localhost:5999/app/']);
  });

  test('one mail row when both APIs send to the same Mailpit', () => {
    const mail = { MAIL_SMTP_URL: `smtp://localhost:${DEFAULTS.MAILPIT_SMTP_PORT}` };
    const settings = devSettings({
      apps: ['api', 'audit-api'],
      apis: { api: mail, 'audit-api': mail },
      compose: {},
    });
    assert.equal(labels(settings).filter((label) => /mail/i.test(label)).length, 1);
  });

  test("email's state from readiness follows the mail row, except when it is off", () => {
    const mail = { MAIL_SMTP_URL: `smtp://localhost:${DEFAULTS.MAILPIT_SMTP_PORT}` };
    const row = (/** @type {import('./dev-banner.mjs').MailStatus} */ status) =>
      devSettings({
        apps: ['api'],
        apis: { api: mail },
        compose: {},
        mailStatus: { api: status },
      }).rows.find(([label]) => label === 'Mail')?.[1];
    assert.equal(row('ok'), `http://localhost:${DEFAULTS.MAILPIT_UI_PORT} (Mailpit) · ok`);
    assert.match(row('degraded') ?? '', /· degraded$/);
    assert.doesNotMatch(row('disabled') ?? '', /·/);
  });

  test('the warnings of every API, each naming its own file', () => {
    const { warnings } = devSettings({ apps: ['api', 'audit-api'], compose: {} });
    assert.deepEqual(warnings, [
      `DATABASE_URL is not set: copy ${envOf('api')}.example to ${envOf('api')}`,
      `DATABASE_URL is not set: copy ${envOf('audit-api')}.example to ${envOf('audit-api')}`,
    ]);
  });
});

describe('renderBanner', () => {
  const settings = devSettings({
    apps: EVERY_APP,
    apis: { api: { DATABASE_URL: `postgresql://app:secret@localhost:${DEFAULTS.DB_PORT}/app` } },
    compose: {},
  });

  test('a closed box with the title and one row per address', () => {
    const lines = renderBanner(settings, APP, plain).split('\n');
    assert.match(lines[0] ?? '', /^ {2}╭─+╮$/);
    assert.match(lines.find((line) => line.includes('╰')) ?? '', /^ {2}╰─+╯$/);
    const text = lines.join('\n');
    assert.match(text, /prometeo 1\.2\.3 · development/);
    for (const [label, value] of settings.rows) {
      assert.ok(text.includes(label), label);
      assert.ok(text.includes(value), value);
    }
    assert.ok(!text.includes('secret'));
  });

  test('every line of the box is as wide; warnings go under it, not inside', () => {
    const quiet = { ...settings, warnings: [] };
    const box = renderBanner(quiet, APP, plain).split('\n');
    assert.equal(new Set(box.map((line) => line.length)).size, 1);
    const warning = 'DATABASE_URL uses port 1, but pnpm db:up publishes 2 '.repeat(3);
    const lines = renderBanner({ ...quiet, warnings: [warning, 'second'] }, APP, plain).split('\n');
    assert.deepEqual(lines.slice(0, box.length), box);
    assert.deepEqual(lines.slice(-2), [`  !  ${warning}`, '  !  second']);
  });

  test('colors wrap the parts, never change the layout', () => {
    // The terminal's own color codes, as on a terminal, whatever runs the test.
    /** @type {(format: Parameters<typeof styleText>[0], text: string) => string} */
    const colored = (format, text) => styleText(format, text, { validateStream: false });
    const output = renderBanner(settings, APP, colored);
    assert.notEqual(output, renderBanner(settings, APP, plain));
    assert.equal(stripVTControlCharacters(output), renderBanner(settings, APP, plain));
  });
});
