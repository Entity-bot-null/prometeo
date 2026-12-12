// The box `pnpm dev` prints under the servers' logs once they are up
// (scripts/dev.mjs): where each dev server of this project is (the site, the
// web app, the APIs and their docs, the Audit Hub panel), the address the
// mobile app points at (EXPO_PUBLIC_API_URL in the app's .env; Metro runs
// apart, `pnpm start`), and the databases, Redis and the mail catcher the APIs
// use. Only the apps the project has (scripts/lib/workspace.mjs). Read from
// the settings those processes read (each API's .env, the root .env for the
// ports Compose publishes), so it shows what runs, not what the defaults
// would be; email's state is what each API's readiness probe answered.
//
//   node scripts/dev-banner.mjs     print it
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseEnv, styleText } from 'node:util';
import { apps as presentApps, ROOT } from './lib/workspace.mjs';

/**
 * The web dev servers: their configuration, which sets the port with
 * strictPort (the server fails rather than move to another one), the port
 * when it cannot be read there (docs/monorepo.md, local ports), and the path
 * the app lives under (the web app under /app/, as in production).
 */
export const WEB_SERVERS = /** @type {const} */ ({
  landing: { label: 'Site', config: 'astro.config.mjs', port: '4370', path: '/' },
  web: { label: 'Web app', config: 'vite.config.ts', port: '5170', path: '/app/' },
  'audit-panel': { label: 'Audit Hub', config: 'vite.config.ts', port: '5171', path: '/' },
  site: { label: 'Portfolio', config: 'astro.config.mjs', port: '4371', path: '/' },
});

/**
 * The port of a dev server's configuration: `port` in its first `server`
 * block (Vite's server.port, Astro's server.port), the default of an
 * expression such as `Number(process.env.PORT ?? 5170)` included.
 * @param {string | undefined} config the configuration's text
 * @returns {string | undefined}
 */
export function configuredPort(config) {
  const server = /\bserver:\s*\{([^}]*)/.exec(config ?? '')?.[1];
  return /\bport:[^,\n]*?(\d{2,5})/.exec(server ?? '')?.[1];
}

/**
 * The APIs: the port each listens on when its .env sets no PORT, and the
 * names of its rows.
 */
export const APIS = /** @type {const} */ ({
  api: {
    port: '3070',
    labels: { api: 'API', docs: 'API docs', database: 'Database', redis: 'Redis', mail: 'Mail' },
  },
  'audit-api': {
    port: '3071',
    labels: {
      api: 'Audit API',
      docs: 'Audit API docs',
      database: 'Audit database',
      redis: 'Audit Redis',
      mail: 'Audit mail',
    },
  },
});

/**
 * The ports the db, redis and mailpit services of docker-compose.yml publish
 * without DB_PORT, REDIS_PORT, MAILPIT_SMTP_PORT and MAILPIT_UI_PORT, when the
 * file cannot tell (composeDefaults reads them from it).
 */
export const FALLBACK_COMPOSE_PORTS = /** @type {const} */ ({
  DB_PORT: '5470',
  REDIS_PORT: '6470',
  MAILPIT_SMTP_PORT: '1070',
  MAILPIT_UI_PORT: '8070',
});

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * @typedef {Record<string, string | undefined>} Env
 * @typedef {'ok' | 'degraded' | 'disabled'} MailStatus what readiness said (checks.mail)
 * @typedef {keyof typeof APIS} ApiName
 * @typedef {keyof typeof WEB_SERVERS} WebServerName
 * @typedef {Record<keyof typeof FALLBACK_COMPOSE_PORTS, string>} ComposePorts
 * @typedef {{ name: ApiName; url: string; docs: string; port: string; database?: string; redis?: string; mail: string; warnings: string[] }} ApiSettings
 * @typedef {{ rows: [label: string, value: string][]; apis: ApiSettings[]; servers: string[]; warnings: string[] }} Settings
 *   `servers`: the web servers' addresses (dev.mjs waits for them)
 */

/**
 * The ports docker-compose.yml publishes by default, from its
 * `${NAME:-port}` substitutions: the file is the one source of truth.
 * @param {string | undefined} compose the file's text
 * @returns {ComposePorts}
 */
export function composeDefaults(compose) {
  /** @type {ComposePorts} */
  const ports = { ...FALLBACK_COMPOSE_PORTS };
  for (const name of /** @type {(keyof ComposePorts)[]} */ (Object.keys(ports))) {
    const port = new RegExp(String.raw`\$\{${name}:-(\d+)\}`).exec(compose ?? '')?.[1];
    if (port !== undefined) ports[name] = port;
  }
  return ports;
}

/**
 * The addresses of one API and the services it uses.
 * @param {ApiName} name
 * @param {Env} env its settings (its .env under the environment, as it reads them)
 * @param {Env} compose the variables Compose reads (the root .env under the environment)
 * @param {ComposePorts} defaults what Compose publishes without them
 * @param {{ redisWhenOff?: boolean }} [options] show Redis even when it is off
 * @returns {ApiSettings}
 */
export function apiSettings(name, env, compose, defaults, { redisWhenOff = true } = {}) {
  const envFile = `apps/${name}/.env`;
  // Outside production an API listens on loopback (its src/env/env.schema.ts).
  const host = env.HOST || '127.0.0.1';
  const port = env.PORT || APIS[name].port;
  const url = `http://${host.includes(':') ? `[${host}]` : host}:${port}/api`;
  const mail = mailSettings(env, compose, defaults, envFile);
  const redis =
    env.REDIS_URL || redisWhenOff ? redisSettings(env, compose, defaults, envFile) : undefined;
  const warnings = [...(redis?.warnings ?? []), ...mail.warnings];
  const settings = {
    name,
    url,
    docs: `${url}/docs`,
    port,
    ...(redis ? { redis: redis.value } : {}),
    mail: mail.value,
  };
  if (!env.DATABASE_URL) {
    return {
      ...settings,
      warnings: [
        `DATABASE_URL is not set: copy apps/${name}/.env.example to ${envFile}`,
        ...warnings,
      ],
    };
  }
  if (!URL.canParse(env.DATABASE_URL)) {
    return { ...settings, database: 'invalid DATABASE_URL', warnings };
  }
  const database = new URL(env.DATABASE_URL);
  const dbPort = database.port || '5432';
  const published = compose.DB_PORT || defaults.DB_PORT;
  return {
    ...settings,
    // Host, port and database only: never the credentials.
    database: `${database.hostname}:${dbPort}${database.pathname}`,
    warnings: [
      ...(LOOPBACK.has(database.hostname) && dbPort !== published
        ? [
            `DATABASE_URL in ${envFile} uses port ${dbPort}, but pnpm db:up publishes ${published} (DB_PORT): set the same port in both`,
          ]
        : []),
      ...warnings,
    ],
  };
}

/**
 * Where an API's Redis is (host and port, never the password): the one
 * `pnpm services:up` starts when REDIS_URL names this machine.
 * @param {Env} env
 * @param {Env} compose
 * @param {ComposePorts} defaults
 * @param {string} envFile
 * @returns {{ value: string; warnings: string[] }}
 */
function redisSettings(env, compose, defaults, envFile) {
  if (!env.REDIS_URL) {
    return { value: `off (in-process stores; set REDIS_URL in ${envFile})`, warnings: [] };
  }
  if (!URL.canParse(env.REDIS_URL)) return { value: 'invalid REDIS_URL', warnings: [] };
  const url = new URL(env.REDIS_URL);
  const port = url.port || '6379';
  const published = compose.REDIS_PORT || defaults.REDIS_PORT;
  return {
    value: `${url.hostname}:${port}`,
    warnings:
      LOOPBACK.has(url.hostname) && port !== published
        ? [
            `REDIS_URL in ${envFile} uses port ${port}, but pnpm services:up publishes Redis on ${published} (REDIS_PORT): set the same port in both`,
          ]
        : [],
  };
}

/**
 * Where an API's messages go: Mailpit's web UI when MAIL_SMTP_URL is the
 * local Mailpit, else the SMTP server (host and port, never its credentials).
 * @param {Env} env
 * @param {Env} compose
 * @param {ComposePorts} defaults
 * @param {string} envFile
 * @returns {{ value: string; warnings: string[] }}
 */
function mailSettings(env, compose, defaults, envFile) {
  if (!env.MAIL_SMTP_URL) {
    return { value: `off (set MAIL_SMTP_URL in ${envFile})`, warnings: [] };
  }
  if (!URL.canParse(env.MAIL_SMTP_URL)) return { value: 'invalid MAIL_SMTP_URL', warnings: [] };
  const url = new URL(env.MAIL_SMTP_URL);
  const port = url.port || (url.protocol === 'smtps:' ? '465' : '587');
  const smtpPort = compose.MAILPIT_SMTP_PORT || defaults.MAILPIT_SMTP_PORT;
  if (!LOOPBACK.has(url.hostname)) return { value: `${url.protocol}//${url.host}`, warnings: [] };
  if (port === smtpPort) {
    return {
      value: `http://localhost:${compose.MAILPIT_UI_PORT || defaults.MAILPIT_UI_PORT} (Mailpit)`,
      warnings: [],
    };
  }
  // Another local SMTP server on that port (another project's Mailpit, say)
  // would receive this project's messages without anyone noticing.
  return {
    value: `${url.protocol}//${url.host}`,
    warnings: [
      `MAIL_SMTP_URL in ${envFile} uses port ${port}, but pnpm services:up publishes Mailpit on ${smtpPort} (MAILPIT_SMTP_PORT): set the same port in both`,
    ],
  };
}

/**
 * The addresses of the development stack: one row per address, for the apps
 * the project has.
 * @param {{ apps: string[]; apis?: Partial<Record<ApiName, Env>>; compose: Env; defaults?: ComposePorts; ports?: Partial<Record<string, string>>; mailStatus?: Partial<Record<ApiName, MailStatus>> }} sources
 *   `apps`: the apps present; `apis`: each API's settings; `ports`: each web
 *   dev server's, from its configuration; `mailStatus`: what each API's
 *   readiness said about email
 * @returns {Settings}
 */
export function devSettings({
  apps,
  apis = {},
  compose,
  defaults = FALLBACK_COMPOSE_PORTS,
  ports = {},
  mailStatus = {},
}) {
  const present = new Set(apps);
  /** @type {[string, string][]} */
  const rows = [];
  /** @type {string[]} */
  const servers = [];
  for (const [name, server] of Object.entries(WEB_SERVERS)) {
    if (!present.has(name)) continue;
    const url = `http://localhost:${ports[name] ?? server.port}${server.path === '/' ? '' : server.path}`;
    rows.push([server.label, url]);
    servers.push(url);
  }
  /** @type {ApiSettings[]} */
  const apiList = [];
  for (const name of /** @type {ApiName[]} */ (Object.keys(APIS))) {
    if (!present.has(name)) continue;
    // Audit Hub runs without Redis unless its .env names one.
    const settings = apiSettings(name, apis[name] ?? {}, compose, defaults, {
      redisWhenOff: name === 'api',
    });
    apiList.push(settings);
    const { labels } = APIS[name];
    rows.push([labels.api, settings.url], [labels.docs, settings.docs]);
    if (name === 'api' && present.has('mobile')) {
      // The device reaches this machine's loopback through `adb reverse` (the
      // Android emulator) or as itself (the iOS simulator): localhost either way.
      rows.push([
        'Mobile app',
        `EXPO_PUBLIC_API_URL=http://localhost:${settings.port} · adb reverse tcp:${settings.port} tcp:${settings.port}`,
      ]);
    }
  }
  /** @type {string[]} */
  const mails = [];
  for (const settings of apiList) {
    const { labels } = APIS[settings.name];
    if (settings.database) rows.push([labels.database, settings.database]);
    if (settings.redis) rows.push([labels.redis, settings.redis]);
    const status = mailStatus[settings.name];
    const mail =
      status === undefined || status === 'disabled'
        ? settings.mail
        : `${settings.mail} · ${status}`;
    // One mail row when both APIs send to the same place and say the same.
    if (!mails.includes(mail)) rows.push([labels.mail, mail]);
    mails.push(mail);
  }
  return {
    rows,
    apis: apiList,
    servers,
    warnings: apiList.flatMap((settings) => settings.warnings),
  };
}

/**
 * The box, one string, and the warnings under it (outside, so a long one does
 * not widen the box). `style` colors a part (util.styleText, which leaves the
 * text plain when the output is not a terminal or NO_COLOR is set).
 * @param {Settings} settings
 * @param {{ name: string; version: string }} app
 * @param {(format: Parameters<typeof styleText>[0], text: string) => string} [style]
 */
export function renderBanner(settings, app, style = styleText) {
  const { rows } = settings;
  const labelWidth = Math.max(0, ...rows.map(([label]) => label.length));
  const title = `${app.name} ${app.version} · development`;
  /** @type {[plain: string, styled: string][]} */
  const lines = [
    ['', ''],
    [title, style('bold', title)],
    ['', ''],
    ...rows.map(([label, value]) => {
      const name = label.padEnd(labelWidth);
      return /** @type {[string, string]} */ ([
        `➜  ${name}   ${value}`,
        `${style('green', '➜')}  ${style('bold', name)}   ${style('cyan', value)}`,
      ]);
    }),
    ['', ''],
  ];
  const width = Math.max(...lines.map(([plain]) => plain.length));
  const edge = style('dim', '─'.repeat(width + 6));
  const side = style('dim', '│');
  return [
    `${style('dim', '╭')}${edge}${style('dim', '╮')}`,
    ...lines.map(
      ([plain, styled]) => `${side}   ${styled}${' '.repeat(width - plain.length)}   ${side}`,
    ),
    `${style('dim', '╰')}${edge}${style('dim', '╯')}`,
    ...(settings.warnings.length > 0 ? [''] : []),
    ...settings.warnings.map((warning) => style('yellow', `!  ${warning}`)),
  ]
    .map((line) => (line ? `  ${line}` : line))
    .join('\n');
}

/** @param {URL} file */
function readEnv(file) {
  return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
}

/**
 * The settings as they are now: read again after each restart of an API.
 * @param {{ apps?: string[]; mailStatus?: Partial<Record<ApiName, MailStatus>> }} [options]
 *   `apps`: the apps to show (default: every app present)
 */
export function currentSettings({ apps = presentApps(), mailStatus = {} } = {}) {
  const compose = new URL('docker-compose.yml', ROOT);
  // The environment wins over a .env file, for the APIs (process.loadEnvFile)
  // as for Compose.
  /** @type {Partial<Record<ApiName, Env>>} */
  const apis = {};
  for (const name of /** @type {ApiName[]} */ (Object.keys(APIS))) {
    apis[name] = { ...readEnv(new URL(`apps/${name}/.env`, ROOT)), ...process.env };
  }
  /** @type {Record<string, string>} */
  const ports = {};
  for (const [name, server] of Object.entries(WEB_SERVERS)) {
    const config = new URL(`apps/${name}/${server.config}`, ROOT);
    const port = configuredPort(existsSync(config) ? readFileSync(config, 'utf8') : undefined);
    if (port !== undefined) ports[name] = port;
  }
  return devSettings({
    apps,
    apis,
    compose: { ...readEnv(new URL('.env', ROOT)), ...process.env },
    defaults: composeDefaults(existsSync(compose) ? readFileSync(compose, 'utf8') : undefined),
    ports,
    mailStatus,
  });
}

/**
 * The box for the current settings.
 * @param {Parameters<typeof currentSettings>[0]} [options]
 */
export function currentBanner(options = {}) {
  const app = /** @type {{ name: string; version: string }} */ (
    JSON.parse(readFileSync(new URL('package.json', ROOT), 'utf8'))
  );
  return renderBanner(currentSettings(options), app, styleText);
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) console.log(`\n${currentBanner()}\n`);
