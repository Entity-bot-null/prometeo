// `pnpm test:e2e`: builds what the selected browser suites serve, then runs
// them (e2e/playwright.config.ts). The suites start their servers from the
// built apps (each preview server, the APIs' dist/), so a stale build would
// test old code: Turborepo builds each app the suites need, with what it
// imports, and replays its cache when nothing changed.
//
//   pnpm test:e2e [playwright options]          every suite of this project
//   E2E_SUITES=landing,web pnpm test:e2e        some of them
import { pathToFileURL } from 'node:url';
import { runPnpm } from './lib/pnpm.mjs';
import { hasApp } from './lib/workspace.mjs';

/**
 * The apps each suite serves from their build. The web image of `app-links`
 * builds itself (scripts/e2e-web-image.mjs). Its keys are the suites of
 * e2e/playwright.config.ts (a test checks they agree).
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const SUITE_APPS = Object.freeze({
  // prometeo:begin landing
  landing: ['landing'],
  // prometeo:end landing
  // prometeo:begin mobile
  'app-links': [],
  // prometeo:end mobile
  // prometeo:begin web
  web: ['api', 'web'],
  // prometeo:end web
  // prometeo:begin audit
  audit: ['audit-api', 'audit-panel'],
  // prometeo:end audit
  // prometeo:begin site
  site: ['site'],
  // prometeo:end site
});

/**
 * The apps to build for the suites asked for (all of them when none is), in
 * this project. An unknown suite adds nothing: Playwright's configuration
 * refuses it, naming the suites there are.
 * @param {string | undefined} asked E2E_SUITES, comma-separated
 * @param {(app: string) => boolean} [present]
 * @returns {string[]}
 */
export function appsToBuild(asked, present = hasApp) {
  const names = (asked ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
  const suites = names.length > 0 ? names : Object.keys(SUITE_APPS);
  const apps = suites.flatMap((suite) => SUITE_APPS[suite] ?? []);
  return [...new Set(apps)].filter((app) => present(app));
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const apps = appsToBuild(process.env.E2E_SUITES);
  if (apps.length > 0) {
    console.log(`Building what the suites serve: ${apps.join(', ')}`);
    const filters = apps.map((app) => `--filter=${app}`);
    const built = runPnpm(['exec', 'turbo', 'run', 'build', ...filters]);
    if (built !== 0) process.exit(built);
  }
  process.exit(
    runPnpm([
      'exec',
      'playwright',
      'test',
      '--config',
      'e2e/playwright.config.ts',
      ...process.argv.slice(2),
    ]),
  );
}
