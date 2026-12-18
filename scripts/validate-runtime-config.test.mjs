// Tests of the start-time validation of the nginx images
// (`node --test scripts/validate-runtime-config.test.mjs`): the real
// 18-validate-runtime-config.sh of each, run with sh as the image's
// entrypoint runs it, against valid and invalid runtime settings:
//   - the public web image (deploy/web-image/nginx), for the landing, the web
//     app and the mobile app's link files;
// prometeo:begin audit
//   - Audit Hub's panel image (apps/audit-panel/nginx).
// prometeo:end audit
// The values end up inside nginx strings (default.conf.template and the
// routes) and inside JSON (/release.json, app-config.json, the mobile app's
// link files from 19-app-links.sh): a newline, a quote, a backslash or a `$`
// must stop the container with the variable's name, never pass. Each image is
// tested when its files exist, and each group of settings when the app that
// reads them does (a project keeps the apps of its profile only).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
// prometeo:begin api,web,mobile
import { hasApp } from './lib/workspace.mjs';
// prometeo:end api,web,mobile

/** A POSIX sh: on PATH, or on Windows the one Git ships (the hooks run with it). */
function findShell() {
  if (spawnSync('sh', ['-c', 'exit 0']).status === 0) return 'sh';
  const gitExec = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim() ?? '';
  const gitSh = join(gitExec, '..', '..', '..', 'bin', 'sh.exe');
  if (gitExec !== '' && existsSync(gitSh)) return gitSh;
  throw new Error('No POSIX sh found: install one (Git for Windows ships it) to run this test.');
}
const SH = findShell();

// prometeo:begin mobile
const FINGERPRINT = Array.from({ length: 32 }, (_, index) =>
  index.toString(16).toUpperCase().padStart(2, '0'),
).join(':');

/** The mobile app's identity, set by a deployment for its link files. */
const APP_IDENTITY = {
  APPLE_TEAM_ID: 'ABCDE12345',
  IOS_BUNDLE_ID: 'com.example.templateapp',
  ANDROID_PACKAGE: 'com.example.templateapp',
  ANDROID_SHA256_CERT_FINGERPRINTS: FINGERPRINT,
};
// prometeo:end mobile

/** @typedef {Record<string, string>} Settings */

/**
 * The validation of one image.
 * @param {string} path the script, from the repository root
 * @param {Settings} valid what the image sets, a deployment's required
 *   values, and what 15-local-resolvers.envsh exports
 */
function validator(path, valid) {
  const script = fileURLToPath(new URL(`../${path}`, import.meta.url));
  /**
   * @param {Settings} [overrides]
   * @returns {{ status: number | null; stderr: string }}
   */
  function validate(overrides = {}) {
    const run = spawnSync(SH, [script], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, ...valid, ...overrides },
    });
    assert.equal(run.error, undefined);
    return { status: run.status, stderr: run.stderr };
  }
  /**
   * @param {string} name
   * @param {string} value
   * @param {Settings} [context] the other settings it needs
   */
  function assertRefused(name, value, context = {}) {
    const { status, stderr } = validate({ ...context, [name]: value });
    assert.equal(status, 1, `${name}=${JSON.stringify(value)} was accepted`);
    assert.ok(stderr.includes(`Environment variable ${name} is invalid`), stderr);
    // The message names the variable, never its value.
    assert.ok(!stderr.includes('evil'), stderr);
  }
  return { exists: existsSync(script), validate, assertRefused };
}

/**
 * The settings both images take: the release, where /api goes and what
 * 15-local-resolvers.envsh exports to look it up (the public web image has an
 * API behind /api only with the product API).
 */
const COMMON = {
  APP_RELEASE: 'unversioned',
  API_UPSTREAM: 'http://api:3000',
  NGINX_LOCAL_RESOLVERS: '127.0.0.11',
};

/** The single-page app's settings (the web app's, the audit panel's): app-config.json. */
const SPA = {
  APP_ENVIRONMENT: 'production',
  WEB_SENTRY_DSN: '',
  WEB_SENTRY_SAMPLE_RATE: '1',
  WEB_VITALS_SAMPLE_RATE: '1',
};

/**
 * The checks of the release every image serves.
 * @param {ReturnType<typeof validator>} image
 */
function releaseChecks({ validate, assertRefused }) {
  test('refuses a release that is not a plain build name: it is served inside JSON', () => {
    // The image's default, a commit SHA, and a version name pass.
    for (const release of ['unversioned', '97557ea1f0c2', 'v1.0.0+45', 'v1.4.0+build.7']) {
      assert.equal(validate({ APP_RELEASE: release }).status, 0, release);
    }
    for (const value of ['', '-rc', 'a b', 'a/b', 'x'.repeat(129)])
      assertRefused('APP_RELEASE', value);
  });

  test('refuses a release with a newline or a quote, a backslash or $, even when the rest is valid', () => {
    // grep matches line by line: the first line would carry the rest in.
    assertRefused('APP_RELEASE', 'unversioned\nevil');
    assertRefused('APP_RELEASE', 'abc\n"};evil');
    assertRefused('APP_RELEASE', 'abc\revil');
    for (const character of ['"', "'", '\\', '$']) {
      assertRefused('APP_RELEASE', `unversioned${character}evil`);
    }
  });
}

// prometeo:begin api,audit
/**
 * The checks of the API an image forwards /api to.
 * @param {ReturnType<typeof validator>} image
 */
function apiChecks({ validate, assertRefused }) {
  test('refuses an API upstream that is not an origin: proxy_pass would send every call to its path', () => {
    // The image's default, the one of the browser tests, and an https one pass.
    for (const upstream of ['http://api:3000', 'http://127.0.0.1:9', 'https://api.internal']) {
      assert.equal(validate({ API_UPSTREAM: upstream }).status, 0, upstream);
    }
    for (const value of [
      '',
      'api:3000',
      'ftp://api:3000',
      'http://api:3000/',
      'http://api:3000/api',
      'http://api:3000?evil',
      'http://user@api:3000',
      'http://api:3000"; return 200 "evil',
      'http://api:3000;evil',
    ]) {
      assertRefused('API_UPSTREAM', value);
    }
  });

  test('refuses an API upstream with a newline or a quote, a backslash or $', () => {
    assertRefused('API_UPSTREAM', 'http://api:3000\nevil');
    for (const character of ['"', "'", '\\', '$']) {
      assertRefused('API_UPSTREAM', `http://api:3000${character}evil`);
    }
  });

  test('refuses to start without a nameserver to look the API up with', () => {
    assertRefused('NGINX_LOCAL_RESOLVERS', '');
  });
}
// prometeo:end api,audit

// prometeo:begin web,audit
/**
 * The checks of a single-page app's runtime configuration.
 * @param {ReturnType<typeof validator>} image
 */
function spaChecks({ validate, assertRefused }) {
  test("accepts well-formed values of the app's runtime configuration", () => {
    assert.equal(
      validate({
        APP_ENVIRONMENT: 'staging-eu',
        WEB_SENTRY_DSN: 'https://0123abcd@o42.ingest.sentry.io/4504',
        WEB_SENTRY_SAMPLE_RATE: '0.25',
        WEB_VITALS_SAMPLE_RATE: '0',
      }).status,
      0,
    );
  });

  test("refuses the app's runtime configuration with a newline, a quote, a backslash or $", () => {
    assertRefused('APP_ENVIRONMENT', 'staging\nevil');
    assertRefused('WEB_SENTRY_DSN', 'https://0123abcd@o42.ingest.sentry.io/4504\nevil');
    assertRefused('WEB_SENTRY_SAMPLE_RATE', '1\nevil');
    assertRefused('WEB_VITALS_SAMPLE_RATE', '0.5\nevil');
    for (const character of ['"', "'", '\\', '$']) {
      assertRefused('APP_ENVIRONMENT', `staging${character}evil`);
      assertRefused('WEB_SENTRY_DSN', `https://0123abcd@o42.ingest.sentry.io/4504${character}evil`);
      assertRefused('WEB_SENTRY_SAMPLE_RATE', `1${character}`);
      assertRefused('WEB_VITALS_SAMPLE_RATE', `1${character}`);
    }
  });

  test("refuses the app's runtime configuration of the wrong shape", () => {
    assertRefused('APP_ENVIRONMENT', 'Production');
    assertRefused('WEB_SENTRY_DSN', 'http://0123abcd@o42.ingest.sentry.io/4504');
    assertRefused('WEB_SENTRY_SAMPLE_RATE', '1.5');
    assertRefused('WEB_VITALS_SAMPLE_RATE', '');
    assertRefused('WEB_VITALS_SAMPLE_RATE', '2');
  });
}
// prometeo:end web,audit

const web = validator('deploy/web-image/nginx/18-validate-runtime-config.sh', {
  ...COMMON,
  APP_ORIGIN: 'https://app.example.com',
  ...SPA,
  APPLE_TEAM_ID: '',
  IOS_BUNDLE_ID: '',
  ANDROID_PACKAGE: '',
  ANDROID_SHA256_CERT_FINGERPRINTS: '',
});

describe(
  'the public web image (deploy/web-image)',
  { skip: !web.exists && 'not in this project' },
  () => {
    const { validate, assertRefused } = web;

    test('accepts the image defaults with an origin', () => {
      assert.deepEqual(validate(), { status: 0, stderr: '' });
      for (const origin of ['http://localhost:8090', 'https://www.example.co.uk:8443']) {
        assert.equal(validate({ APP_ORIGIN: origin }).status, 0, origin);
      }
    });

    test('refuses to start without the public origin, or with more than an origin', () => {
      // The image's default: a deployment must say where the site is.
      assertRefused('APP_ORIGIN', '');
      for (const value of [
        'app.example.com',
        'ftp://app.example.com',
        'https://app.example.com/',
        'https://app.example.com/app',
        'https://app.example.com?evil',
        'https://user@app.example.com',
        'https://app.example.com\nevil',
      ]) {
        assertRefused('APP_ORIGIN', value);
      }
      for (const character of ['"', "'", '\\', '$']) {
        assertRefused('APP_ORIGIN', `https://app.example.com${character}evil`);
      }
    });

    releaseChecks(web);

    // prometeo:begin api
    describe('the API behind /api', { skip: !hasApp('api') && 'no apps/api' }, () => {
      apiChecks(web);
    });
    // prometeo:end api

    // prometeo:begin web
    describe('the web app', { skip: !hasApp('web') && 'no apps/web' }, () => {
      spaChecks(web);
    });
    // prometeo:end web

    // prometeo:begin mobile
    describe("the mobile app's identity", { skip: !hasApp('mobile') && 'no apps/mobile' }, () => {
      test('accepts a full identity, with several certificates', () => {
        assert.deepEqual(validate(APP_IDENTITY), { status: 0, stderr: '' });
        assert.equal(
          validate({
            ...APP_IDENTITY,
            ANDROID_SHA256_CERT_FINGERPRINTS: `${FINGERPRINT},${FINGERPRINT.replaceAll('0', 'F')}`,
          }).status,
          0,
        );
      });

      test('refuses a value with a newline, a quote, a backslash or $', () => {
        assertRefused('APPLE_TEAM_ID', 'ABCDE12345\nevil', APP_IDENTITY);
        assertRefused('IOS_BUNDLE_ID', 'com.example.app\nevil', APP_IDENTITY);
        assertRefused('ANDROID_PACKAGE', 'com.example.app\revil', APP_IDENTITY);
        assertRefused('ANDROID_SHA256_CERT_FINGERPRINTS', `${FINGERPRINT}\nevil`, APP_IDENTITY);
        for (const character of ['"', "'", '\\', '$']) {
          assertRefused('IOS_BUNDLE_ID', `com.example.app${character}evil`, APP_IDENTITY);
          assertRefused('ANDROID_PACKAGE', `com.example.app${character}evil`, APP_IDENTITY);
        }
      });

      test('refuses half of an identity: a pair is set together or not at all', () => {
        assertRefused('IOS_BUNDLE_ID', '', { APPLE_TEAM_ID: APP_IDENTITY.APPLE_TEAM_ID });
        assertRefused('APPLE_TEAM_ID', '', { IOS_BUNDLE_ID: APP_IDENTITY.IOS_BUNDLE_ID });
        assertRefused('ANDROID_SHA256_CERT_FINGERPRINTS', '', {
          ANDROID_PACKAGE: APP_IDENTITY.ANDROID_PACKAGE,
        });
        assertRefused('ANDROID_PACKAGE', '', {
          ANDROID_SHA256_CERT_FINGERPRINTS: FINGERPRINT,
        });
      });

      test('refuses an identity of the wrong shape', () => {
        for (const value of ['abcde12345', 'ABCDE1234', 'ABCDE123456']) {
          assertRefused('APPLE_TEAM_ID', value, APP_IDENTITY);
        }
        for (const value of ['templateapp', '.com.example', 'com..example']) {
          assertRefused('IOS_BUNDLE_ID', value, APP_IDENTITY);
        }
        for (const value of ['templateapp', 'com.example.1app', 'com-example.app']) {
          assertRefused('ANDROID_PACKAGE', value, APP_IDENTITY);
        }
        for (const value of [
          FINGERPRINT.toLowerCase(),
          FINGERPRINT.slice(3),
          `${FINGERPRINT}, ${FINGERPRINT}`,
          `${FINGERPRINT},`,
        ]) {
          assertRefused('ANDROID_SHA256_CERT_FINGERPRINTS', value, APP_IDENTITY);
        }
      });
    });
    // prometeo:end mobile
  },
);

// prometeo:begin audit
const panel = validator('apps/audit-panel/nginx/18-validate-runtime-config.sh', {
  ...COMMON,
  ...SPA,
});

describe(
  "Audit Hub's panel image (apps/audit-panel)",
  { skip: !panel.exists && 'no apps/audit-panel' },
  () => {
    test('accepts the image defaults', () => {
      assert.deepEqual(panel.validate(), { status: 0, stderr: '' });
    });
    releaseChecks(panel);
    apiChecks(panel);
    spaChecks(panel);
  },
);
// prometeo:end audit
