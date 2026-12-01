import { APP_LINK_PATHS, LINK_TOKEN_SCREENS, parseLink, toInternalPath } from './links';

const TOKEN = 'Ab3_-9'.repeat(8).slice(0, 43);

describe('toInternalPath', () => {
  it.each([
    ['templateapp://settings', '/settings'],
    ['templateapp-dev://settings', '/settings'],
    ['https://app.example.com/app/settings?utm_source=mail#top', '/settings'],
    ['https://app.example.com/app', '/'],
    ['https://app.example.com/app/', '/'],
    ['https://app.example.com//app//settings/', '/settings'],
    ['/settings/', '/settings'],
    ['settings', '/settings'],
    ['templateapp://sign-in', '/sign-in'],
    ['https://app.example.com/app/forgot-password', '/forgot-password'],
    ['templateapp://', '/'],
    ['/', '/'],
  ])('accepts %s as %s', (link, path) => {
    expect(toInternalPath(link)).toBe(path);
  });

  it.each([
    ['an unknown route', 'templateapp://admin/delete-everything'],
    ['an encoded path', 'templateapp://settings%2F..%2F..%2Fsecret'],
    ['a path traversal', '/sign-in/../settings'],
    ['nested paths', '/settings/delete'],
    ['a route only starting like an accepted one', '/settingsx'],
    ['an https link outside the app prefix (the website)', 'https://app.example.com/settings'],
    ['an https link to a path that only starts like the prefix', 'https://app.example.com/apps'],
    ['the prefix twice', 'https://app.example.com/app/app/settings'],
  ])('refuses %s', (_name, link) => {
    expect(toInternalPath(link)).toBeNull();
  });

  it('drops query parameters instead of passing them to screens', () => {
    expect(toInternalPath('templateapp://settings?admin=true&token=abc')).toBe('/settings');
  });
});

describe('parseLink: the token of an emailed link', () => {
  it.each(LINK_TOKEN_SCREENS)('reads it from the fragment for %s, out of the path', (screen) => {
    expect(parseLink(`https://app.example.com/app/${screen}#token=${TOKEN}`)).toEqual({
      path: `/${screen}`,
      token: { screen, value: TOKEN },
    });
    expect(parseLink(`templateapp-e2e://${screen}#token=${TOKEN}`)).toEqual({
      path: `/${screen}`,
      token: { screen, value: TOKEN },
    });
  });

  it.each([
    ['too short', `#token=${TOKEN.slice(1)}`],
    ['too long', `#token=${TOKEN}A`],
    ['outside base64url', `#token=${TOKEN.slice(1)}+`],
    ['padded', `#token=${TOKEN.slice(2)}==`],
    ['among other parameters', `#token=${TOKEN}&next=/admin`],
    ['under another name', `#t=${TOKEN}`],
    ['in the query string instead (it would reach the server)', `?token=${TOKEN}`],
    ['missing', ''],
  ])('opens the screen without a token when it is %s', (_name, suffix) => {
    expect(parseLink(`https://app.example.com/app/reset-password${suffix}`)).toEqual({
      path: '/reset-password',
      token: null,
    });
  });

  it('never reads a token for any other screen', () => {
    expect(parseLink(`templateapp://settings#token=${TOKEN}`)).toEqual({
      path: '/settings',
      token: null,
    });
    expect(parseLink(`templateapp://sign-in#token=${TOKEN}`)).toEqual({
      path: '/sign-in',
      token: null,
    });
  });

  it('refuses a link that is not the app’s, token or not', () => {
    expect(parseLink(`https://app.example.com/reset-password#token=${TOKEN}`)).toBeNull();
  });
});

// app.config.ts declares APP_LINK_PATHS as the Android App Links intent
// filter: the https paths Android opens in the app instead of the browser.
// They must be the paths the allowlist accepts, or a link opens the browser
// although the app handles it, or opens the app only to land on the home
// screen.
describe('APP_LINK_PATHS', () => {
  const DOMAIN = 'https://app.example.com';

  /** How Android matches a <data> element's path: exactly, or by prefix. */
  function opensApp(path: string): boolean {
    return APP_LINK_PATHS.some((entry) =>
      'path' in entry ? entry.path === path : path.startsWith(entry.pathPrefix),
    );
  }

  it.each([
    '/app',
    '/app/settings',
    '/app/sign-in',
    '/app/forgot-password',
    ...LINK_TOKEN_SCREENS.map((screen) => `/app/${screen}`),
  ])('opens the app for %s, a path the allowlist accepts', (path) => {
    expect(toInternalPath(`${DOMAIN}${path}`)).not.toBeNull();
    expect(opensApp(path)).toBe(true);
  });

  it.each([
    '/',
    '/settings',
    '/reset-password',
    '/app/admin',
    '/app/setting',
    '/app/settingsx',
    '/app/settings/delete',
    '/privacy',
    '/es/',
  ])('leaves %s to the browser, a path the allowlist refuses', (path) => {
    expect(toInternalPath(`${DOMAIN}${path}`)).toBeNull();
    expect(opensApp(path)).toBe(false);
  });

  it('declares only paths the allowlist accepts', () => {
    for (const entry of APP_LINK_PATHS) {
      // A prefix stands for a parameter: any valid value must be accepted.
      const path = 'path' in entry ? entry.path : `${entry.pathPrefix}abc_DEF-9`;
      expect(toInternalPath(`${DOMAIN}${path}`)).not.toBeNull();
    }
  });
});
