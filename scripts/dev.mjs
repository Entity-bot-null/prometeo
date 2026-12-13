// `pnpm dev`: the services the APIs need (PostgreSQL, Redis and Mailpit, with
// Docker Compose), then the dev servers of this project's apps (pnpm
// --parallel, their output passed through as it comes): the product API
// (3070), Audit Hub's API (3071), the web app (5170), the Audit Hub panel
// (5171), the landing (4370) and the portfolio site (4371), whichever the
// project has (scripts/lib/workspace.mjs). Then the box of scripts/dev-banner.mjs under
// their logs, each time an API has started or restarted after a change and
// the servers answer: the addresses stay at the bottom of the terminal
// instead of scrolling away with the start-up logs. The mobile app runs apart
// (`pnpm start`): Metro is interactive.
//
//   node scripts/dev.mjs [--only <app>[,<app>...]] [--no-services]
//   node scripts/dev.mjs --services-only        (pnpm services:up)
//
// --only starts those apps' servers only (and the services only when one of
// them is an API); --no-services skips Compose (the services run elsewhere);
// --services-only starts the services the APIs present need, and returns.
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { currentBanner, currentSettings } from './dev-banner.mjs';
import { pnpmCommand, resolvedExecPath } from './lib/pnpm.mjs';
import { appHasScript, ROOT_PATH } from './lib/workspace.mjs';

export { pnpmCommand, resolvedExecPath };

// NestApplication's last start-up line, logged once app.listen has returned
// (each API's src/server.ts): the API answers from then on.
const API_READY = /Nest application successfully started/;

/** The apps `pnpm dev` can start, in this order: their `dev` scripts. */
export const DEV_SERVERS = ['api', 'audit-api', 'web', 'audit-panel', 'landing', 'site'];

/** The APIs among them, and the Compose services they need. */
export const API_SERVICES = /** @type {Record<string, string[]>} */ ({
  api: ['db', 'redis', 'mailpit'],
  // Redis is optional for Audit Hub: its .env names one to use it.
  'audit-api': ['db', 'mailpit'],
});

/**
 * What to start: the dev servers present (an app with a `dev` script), or
 * those of `only`, and the Compose services the APIs among them need.
 * @param {{ only?: string[]; present: string[] }} options
 *   `present`: the apps that exist and have a dev script
 * @returns {{ servers: string[]; services: string[] }}
 */
export function devPlan({ only, present }) {
  if (only !== undefined) {
    const unknown = only.filter((name) => !DEV_SERVERS.includes(name));
    if (unknown.length > 0) {
      throw new Error(
        `--only: no dev server named ${unknown.join(', ')} (one of ${DEV_SERVERS.join(', ')}).`,
      );
    }
    const missing = only.filter((name) => !present.includes(name));
    if (missing.length > 0) {
      throw new Error(`--only: this project has no ${missing.join(', ')} (apps/).`);
    }
  }
  const servers = DEV_SERVERS.filter(
    (name) => present.includes(name) && (only === undefined || only.includes(name)),
  );
  const services = [...new Set(servers.flatMap((name) => API_SERVICES[name] ?? []))];
  return { servers, services };
}

/**
 * The names `--only` lists, comma-separated, repeated, or both.
 * @param {string[] | undefined} values
 */
export function parseOnly(values) {
  if (values === undefined) return undefined;
  return values
    .flatMap((value) => value.split(','))
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}

/**
 * A consumer of the servers' output that calls `onReady` for every line that
 * says an API has started. Output comes in chunks that can split a line, and
 * with colors and pnpm's "apps/<name> dev:" prefix.
 * @param {() => void} onReady
 */
export function apiReadyWatcher(onReady) {
  let pending = '';
  return (/** @type {string} */ chunk) => {
    const lines = (pending + chunk).split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) {
      if (API_READY.test(stripVTControlCharacters(line))) onReady();
    }
  };
}

/**
 * Whether `url` answers within `timeoutMs` (any HTTP status will do). Gives
 * up at once when `signal` aborts: the servers have exited.
 * @param {string} url
 * @param {AbortSignal} signal
 */
export async function answers(url, signal, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !signal.aborted) {
    try {
      await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(2_000)]) });
      return true;
    } catch {
      // Not up yet, or this script is stopping (then the pause ends at once).
      await delay(250, undefined, { signal }).catch(() => undefined);
    }
  }
  return false;
}

/**
 * What an API's readiness probe says about email (ok, degraded, disabled);
 * undefined when it cannot tell (the box is printed without it).
 * @param {string} apiUrl the API's base URL, .../api
 * @param {AbortSignal} signal
 * @returns {Promise<import('./dev-banner.mjs').MailStatus | undefined>}
 */
export async function readMailStatus(apiUrl, signal) {
  try {
    const response = await fetch(`${apiUrl}/health/ready`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(2_000)]),
    });
    const body = /** @type {{ data?: { checks?: { mail?: unknown } } }} */ (await response.json());
    const mail = body.data?.checks?.mail;
    return mail === 'ok' || mail === 'degraded' || mail === 'disabled' ? mail : undefined;
  } catch {
    return undefined;
  }
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const { values } = parseArgs({
    options: {
      only: { type: 'string', multiple: true },
      'no-services': { type: 'boolean', default: false },
      'services-only': { type: 'boolean', default: false },
    },
  });
  /** @type {{ servers: string[]; services: string[] }} */
  let plan;
  try {
    plan = devPlan({
      only: parseOnly(values.only),
      present: DEV_SERVERS.filter((name) => appHasScript(name, 'dev')),
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
  if (plan.servers.length === 0 && !values['services-only']) {
    console.error('No dev server to start: this project has none of the apps `pnpm dev` runs.');
    process.exit(1);
  }

  if (plan.services.length > 0 && !values['no-services']) {
    // As `pnpm services:up`: wait until each one reports healthy.
    const compose = spawnSync('docker', ['compose', 'up', '--detach', '--wait', ...plan.services], {
      cwd: ROOT_PATH,
      stdio: 'inherit',
    });
    if (compose.status !== 0) {
      console.error(
        `Could not start ${plan.services.join(', ')} with Docker Compose: is Docker running? (--no-services skips them.)`,
      );
      process.exit(compose.status ?? 1);
    }
  }
  if (values['services-only']) {
    if (plan.services.length === 0) console.log('No API in this project: no service to start.');
    process.exit(0);
  }

  // Piped, the servers would drop their colors: keep them when this output
  // is a terminal, as it would be without this script.
  const colors = process.stdout.isTTY && !process.env.NO_COLOR ? { FORCE_COLOR: '1' } : {};
  const [command, args] = pnpmCommand(resolvedExecPath(process.env.npm_execpath), [
    '--parallel',
    ...plan.servers.flatMap((name) => ['--filter', name]),
    'dev',
  ]);
  const servers = spawn(command, args, {
    cwd: ROOT_PATH,
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env, ...colors },
  });
  servers.on('error', (error) => {
    console.error(`Could not start pnpm (${error.message}): run this through \`pnpm dev\`.`);
    process.exitCode = 1;
  });

  // Aborted once the servers have exited: a pending wait ends at once (it
  // would keep this script alive) and prints nothing.
  const stopped = new AbortController();

  // One box at a time, after the APIs and the web servers answer (at most
  // 30 s each, all at once: a server that does not start still gets the box,
  // under its error).
  let shown = Promise.resolve();
  const showBanner = () => {
    shown = shown.then(async () => {
      const settings = currentSettings({ apps: plan.servers });
      await Promise.all([
        ...settings.apis.map((api) => answers(`${api.url}/health/live`, stopped.signal)),
        ...settings.servers.map((url) => answers(url, stopped.signal)),
      ]);
      /** @type {Partial<Record<import('./dev-banner.mjs').ApiName, import('./dev-banner.mjs').MailStatus>>} */
      const mailStatus = {};
      for (const api of settings.apis) {
        const status = await readMailStatus(api.url, stopped.signal);
        if (status !== undefined) mailStatus[api.name] = status;
      }
      if (!stopped.signal.aborted) {
        // The mobile app's row goes with the product API, though Metro runs apart.
        const apps = appHasScript('mobile', 'start') ? [...plan.servers, 'mobile'] : plan.servers;
        process.stdout.write(`\n${currentBanner({ apps, mailStatus })}\n\n`);
      }
    });
  };
  const watch = apiReadyWatcher(showBanner);
  servers.stdout.setEncoding('utf8').on('data', (/** @type {string} */ chunk) => {
    process.stdout.write(chunk);
    watch(chunk);
  });
  servers.stderr.setEncoding('utf8').on('data', (/** @type {string} */ chunk) => {
    process.stderr.write(chunk);
  });
  // Without an API, no start-up line will come: the box once the servers answer.
  if (!plan.servers.some((name) => name in API_SERVICES)) showBanner();

  // Ctrl+C reaches the servers directly (same process group): this script
  // waits for them to stop and exits with their status.
  process.on('SIGINT', () => {
    // Nothing: the servers got it too, and their exit ends this script.
  });
  process.on('SIGTERM', () => servers.kill('SIGTERM'));
  servers.on('exit', (code, signal) => {
    stopped.abort();
    process.exitCode = code ?? (signal ? 130 : 1);
  });
}
