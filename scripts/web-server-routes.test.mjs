// Tests of the public web image's routes (deploy/web-image: nginx/ and
// stage.sh) against the apps they serve (`node --test
// scripts/web-server-routes.test.mjs`): a language of the landing, or a
// screen the API's emails link to, added on one side only would answer 404
// in production, or open the browser instead of the app, while every other
// test passes. Each check runs for the apps this repository holds
// (scripts/lib/workspace.mjs): a project keeps the apps of its profile only.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hasApp } from './lib/workspace.mjs';

/** @param {string} path from the repository root */
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
/** @param {string} path from the repository root */
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));

const IMAGE = 'deploy/web-image';
const STAGE = fileURLToPath(new URL(`../${IMAGE}/stage.sh`, import.meta.url));
const server = read(`${IMAGE}/nginx/default.conf.template`);
/** @param {string} name a route file of nginx/routes/ */
const route = (name) => read(`${IMAGE}/nginx/routes/${name}.conf.template`);

/**
 * The block of the location that starts with `opening`, up to its closing
 * brace at the indent the location has.
 * @param {string} config
 * @param {string} opening
 */
function block(config, opening) {
  const start = config.indexOf(opening);
  assert.ok(start !== -1, opening);
  const indent = /[ \t]*$/.exec(config.slice(0, start))?.[0] ?? '';
  return config.slice(start, config.indexOf(`\n${indent}}`, start));
}

/** A POSIX sh: on PATH, or on Windows the one Git ships (the hooks run with it). */
function findShell() {
  if (spawnSync('sh', ['-c', 'exit 0']).status === 0) return 'sh';
  const gitExec = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim() ?? '';
  const gitSh = join(gitExec, '..', '..', '..', 'bin', 'sh.exe');
  if (gitExec !== '' && existsSync(gitSh)) return gitSh;
  throw new Error('No POSIX sh found: install one (Git for Windows ships it) to run this test.');
}

/**
 * The routes stage.sh stages for a repository that holds `apps`.
 * @param {string[]} apps
 * @param {string} [narrowed] WEB_IMAGE_APPS, the image's build argument
 */
function stagedRoutes(apps, narrowed = '') {
  const root = mkdtempSync(join(tmpdir(), 'web-image-'));
  try {
    for (const app of apps) {
      mkdirSync(join(root, 'apps', app), { recursive: true });
      writeFileSync(join(root, 'apps', app, 'package.json'), '{}');
    }
    const run = spawnSync(findShell(), [STAGE, 'routes'], {
      cwd: root,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, WEB_IMAGE_APPS: narrowed },
    });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.split('\n').filter((line) => line !== '');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// prometeo:begin landing
/** The landing's languages (apps/landing/src/i18n/locales.ts): the default one, then the others. */
function landingLanguages() {
  const source = read('apps/landing/src/i18n/locales.ts');
  const list = /export const LOCALES = \[([^\]]*)\]/.exec(source)?.[1] ?? '';
  const all = [...list.matchAll(/'([a-z]{2,3}(?:-[A-Za-z]{2,4})?)'/g)].map((match) => match[1]);
  const fallback = /export const DEFAULT_LOCALE: Locale = '([^']+)'/.exec(source)?.[1];
  assert.ok(fallback !== undefined && all.includes(fallback), 'DEFAULT_LOCALE is one of LOCALES');
  return { fallback, others: all.filter((code) => code !== fallback) };
}
// prometeo:end landing

// prometeo:begin web,mobile
/** The screens the API's emails link to: `${appUrl}/<screen>`. */
function emailedScreens() {
  const linked = new Set();
  const templates = 'apps/api/src/infrastructure/mail/templates';
  for (const file of readdirSync(new URL(`../${templates}`, import.meta.url))) {
    if (!file.endsWith('.template.ts')) continue;
    for (const [, screen] of read(`${templates}/${file}`).matchAll(/\$\{appUrl\}\/([a-z-]+)/g)) {
      linked.add(screen);
    }
  }
  assert.ok(linked.size > 0, 'the emails link to screens of the app');
  return linked;
}
// prometeo:end web,mobile

/**
 * The routes this project's image can stage, in order: each route file goes
 * with its target (pnpm prometeo init), and stage.sh with them, so a project
 * expects only the routes it can still serve.
 * @param {string[]} names
 */
const servable = (names) =>
  names.filter((name) => exists(`${IMAGE}/nginx/routes/${name}.conf.template`));

describe('which routes the image serves, by the apps the repository holds', () => {
  test('every profile with a landing or a web app (docs/monorepo.md#profiles)', () => {
    // web-landing: api, web, landing; app: api, mobile, landing; platform and
    // full: all; landing: the landing alone.
    assert.deepEqual(stagedRoutes(['api', 'web', 'landing']), servable(['landing', 'web']));
    assert.deepEqual(stagedRoutes(['landing']), servable(['landing']));
    assert.deepEqual(
      stagedRoutes(['api', 'mobile', 'landing']),
      servable(['landing', 'app-links', 'open-in-app']),
    );
    // With the web app, it serves /app/*; the phones still open those links
    // in the mobile app.
    assert.deepEqual(
      stagedRoutes(['api', 'web', 'mobile', 'landing']),
      servable(['landing', 'web', 'app-links']),
    );
  });

  test('without a landing, the root leads to the web app', () => {
    assert.deepEqual(stagedRoutes(['api', 'web']), servable(['no-landing', 'web']));
    assert.match(block(route('no-landing'), 'location = / {'), /return 302 \/app\/;/);
  });

  test('a test can build the image of another profile, never with an app the repository lacks', () => {
    const all = ['api', 'web', 'mobile', 'landing'];
    assert.deepEqual(
      stagedRoutes(all, 'landing mobile'),
      servable(['landing', 'app-links', 'open-in-app']),
    );
    assert.deepEqual(stagedRoutes(['api', 'landing'], 'landing mobile'), servable(['landing']));
  });

  test('every route it can stage exists, and none is staged twice', () => {
    for (const apps of [
      ['landing'],
      ['web'],
      ['landing', 'web', 'mobile'],
      ['landing', 'mobile'],
    ]) {
      const routes = stagedRoutes(apps);
      assert.equal(new Set(routes).size, routes.length, apps.join(','));
      for (const name of routes)
        assert.ok(exists(`${IMAGE}/nginx/routes/${name}.conf.template`), name);
    }
  });

  test('the server includes the staged routes, after its own locations', () => {
    assert.match(server, /^ {4}include \/etc\/nginx\/conf\.d\/routes\/\*\.conf;\n\}\n$/m);
    const dockerfile = read(`${IMAGE}/Dockerfile`);
    assert.match(dockerfile, /sh deploy\/web-image\/stage\.sh build \/stage/);
    assert.match(dockerfile, /COPY --from=build \/stage\/templates\/ \/etc\/nginx\/templates\//);
  });
});

// prometeo:begin landing
describe('the landing', { skip: !hasApp('landing') && 'no apps/landing' }, () => {
  test('an unknown address is answered with the not-found page of its language', () => {
    const { others } = landingLanguages();
    const map = /map \$uri \$landing_not_found \{([^}]*)\}/.exec(server)?.[1] ?? '';
    assert.match(map, /^\s*default \/404\.html;$/m);
    const entries = [...map.matchAll(/^\s*~\^\/([^/]+)\/ (\S+);$/gm)].map(([, code, page]) => [
      code,
      page,
    ]);
    assert.deepEqual(
      entries,
      others.map((code) => [code, `/${code}/404/index.html`]),
      'one map line per language of the landing besides the default',
    );
    assert.match(block(route('landing'), 'location / {'), /error_page 404 \$landing_not_found;/);
  });

  test('every language of the landing has each of its pages', () => {
    const { others } = landingLanguages();
    const pages = ['index', '404', 'privacy'];
    // The account deletion page, with the product API's accounts.
    if (hasApp('api')) pages.push('delete-account');
    // The open-in-app page answers the mobile app's links when there is no web app.
    if (hasApp('mobile')) pages.push('open-in-app');
    for (const page of pages) assert.ok(exists(`apps/landing/src/pages/${page}.astro`), page);
    for (const code of others) {
      for (const page of pages) {
        assert.ok(exists(`apps/landing/src/pages/${code}/${page}.astro`), `${code}/${page}.astro`);
      }
    }
  });

  test('its absolute links get the public origin as they are served', () => {
    const site = block(route('landing'), 'location / {');
    assert.match(site, /sub_filter 'https:\/\/public-origin\.invalid' '\$\{APP_ORIGIN\}';/);
    assert.match(
      read(`${IMAGE}/stage.sh`),
      /PUBLIC_URL=https:\/\/public-origin\.invalid pnpm --filter 'landing\.\.\.' build/,
    );
  });
});
// prometeo:end landing

// prometeo:begin web
describe('the web app', { skip: !hasApp('web') && 'no apps/web' }, () => {
  const web = route('web');

  test('it is served under /app/, every unknown path its entry point', () => {
    assert.match(block(web, 'location = /app {'), /return 301 \/app\/\$is_args\$args;/);
    const app = block(web, 'location ^~ /app/ {');
    assert.match(app, /try_files \$uri \/app\/index\.html;/);
    assert.match(app, /location = \/app\/app-config\.json \{/);
    // The fallback, after the nested locations, carries the app's headers;
    // the web app's CSP, never the landing's (which allows no script).
    assert.match(
      app.slice(app.lastIndexOf('\n    }')),
      /include \/etc\/nginx\/snippets\/spa-security-headers\.conf;/,
    );
    assert.doesNotMatch(web, /snippets\/security-headers\.conf/);
  });

  test(
    'the screens emails link to are redirected under /app/, and are screens of the app',
    { skip: !hasApp('api') && 'no apps/api' },
    () => {
      const redirected =
        /location ~ "\^\/\(([^)]*)\)\/\?\$" \{[^}]*return 301 \/app\/\$1\$is_args\$args;/.exec(
          web,
        )?.[1];
      assert.ok(redirected !== undefined, 'the redirect of the old app paths');
      const linked = emailedScreens();
      assert.deepEqual(redirected.split('|').sort(), [...linked].sort());
      const router = read('apps/web/src/router.tsx');
      for (const screen of linked) assert.match(router, new RegExp(`path="${screen}"`), screen);
    },
  );
});
// prometeo:end web

// prometeo:begin mobile
describe('the mobile app', { skip: !hasApp('mobile') && 'no apps/mobile' }, () => {
  test('without a web app, its links are answered with the open-in-app page, at their own address', () => {
    const page = route('open-in-app');
    for (const location of ['location = /app {', 'location ^~ /app/ {']) {
      const found = block(page, location);
      assert.match(found, /try_files \/open-in-app\/index\.html =404;/, location);
      // No redirect: the link's token rides in the fragment of this address.
      assert.doesNotMatch(found, /return 30[12]/, location);
      assert.match(found, /X-Robots-Tag "noindex"/, location);
    }
  });

  test(
    "the screens the API's emails link to are links the app accepts",
    { skip: !hasApp('api') && 'no apps/api' },
    () => {
      const linked = emailedScreens();
      const links = read('apps/mobile/src/lib/links.ts');
      const list = /export const LINK_TOKEN_SCREENS = \[([^\]]*)\]/.exec(links)?.[1] ?? '';
      const tokenScreens = [...list.matchAll(/'([a-z-]+)'/g)].map(([, screen]) => screen);
      // A screen with a token, or a route of its own without one (sign-in).
      for (const screen of linked) {
        assert.ok(
          tokenScreens.includes(screen) || links.includes(`pattern: /^\\/${screen}$/`),
          `the app does not accept the emailed link /app/${screen}`,
        );
      }
      // And every screen that reads a token is one an email links to.
      for (const screen of tokenScreens)
        assert.ok(linked.has(screen), `no email links to ${screen}`);
    },
  );

  test(
    "the screens the API's push notifications open are links the app accepts",
    { skip: !hasApp('api') && 'no apps/api' },
    () => {
      const templates = read('apps/api/src/infrastructure/push/push.templates.ts');
      const urls = [...templates.matchAll(/\burl: '([^']*)'/g)].map(([, url = '']) => url);
      assert.ok(urls.length > 0, 'the push notifications open screens of the app');
      const links = read('apps/mobile/src/lib/links.ts');
      for (const url of urls) {
        // An internal path: the app opens data.url only through its allowlist.
        assert.match(
          url,
          /^\/[a-z-]+$/,
          `the push notification's link ${url} is not a screen of the app`,
        );
        assert.ok(
          links.includes(`pattern: /^\\${url}$/`),
          `the app does not accept the push notification's link ${url}`,
        );
      }
    },
  );
});
// prometeo:end mobile

describe('every location that serves content carries the security headers', () => {
  const files = {
    'default.conf.template': server,
    ...Object.fromEntries(
      readdirSync(new URL(`../${IMAGE}/nginx/routes/`, import.meta.url)).map((name) => [
        name,
        route(name.replace(/\.conf\.template$/, '')),
      ]),
    ),
  };
  for (const [name, config] of Object.entries(files)) {
    test(name, () => {
      // nginx drops inherited add_header directives in a location that
      // declares its own: each location with add_header or content includes
      // a header snippet. /healthz (plain "ok") is the one exception.
      for (const [, path = '', body = ''] of config.matchAll(/location ([^{]+)\{([^]*?)\n\s*\}/g)) {
        if (path.trim() === '= /healthz') continue;
        if (!/add_header|return [0-9]{3} '|try_files|alias/.test(body)) continue;
        assert.match(
          body,
          /include \/etc\/nginx\/snippets\/(spa-)?security-headers\.conf;/,
          `${name}: location ${path.trim()}`,
        );
      }
    });
  }

  test('the landing and the open-in-app page allow no script at all', () => {
    assert.match(read(`${IMAGE}/nginx/security-headers.conf`), /script-src 'none'/);
  });
});
