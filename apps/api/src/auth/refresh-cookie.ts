import type { Request } from 'express';

// The browser's refresh cookie as the API reads it, whatever clients a project
// keeps (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md).
// prometeo:begin web
// The web app's session routes read their token from it (session-cookies.ts).
// prometeo:end web
// prometeo:begin mobile
// The mobile app's routes refuse a request that carries it
// (mobile-client.guard.ts).
// prometeo:end mobile
// No cookie parser runs for the whole API: only these functions read the
// Cookie header.

/**
 * Both names a refresh cookie can have, whatever this process's NODE_ENV:
 * __Host-refresh_token in production (Secure, Path=/), refresh_token elsewhere.
 */
export const REFRESH_COOKIE_NAMES: readonly string[] = ['__Host-refresh_token', 'refresh_token'];

/**
 * The values of the request's cookies named `names`, in order. A value is
 * percent-decoded, and kept as written when that fails; surrounding double
 * quotes are dropped, as RFC 6265 allows them.
 */
export function cookieValues(req: Request, names: readonly string[]): string[] {
  const values: string[] = [];
  for (const pair of (req.get('Cookie') ?? '').split(';')) {
    const separator = pair.indexOf('=');
    if (separator === -1 || !names.includes(pair.slice(0, separator).trim())) continue;
    values.push(decodedCookie(pair.slice(separator + 1).trim()));
  }
  return values;
}

/**
 * Whether the request carries a refresh cookie under either of its names: it
 * comes from a browser's cookie jar.
 */
export function carriesRefreshCookie(req: Request): boolean {
  return cookieValues(req, REFRESH_COOKIE_NAMES).length > 0;
}

function decodedCookie(raw: string): string {
  const value =
    raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
