import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { carriesRefreshCookie, cookieValues, REFRESH_COOKIE_NAMES } from './refresh-cookie.js';

const withCookie = (cookie?: string) =>
  ({ get: (name: string) => (name === 'Cookie' ? cookie : undefined) }) as unknown as Request;

describe('cookieValues', () => {
  it('reads the named cookies of the header, in order, decoded', () => {
    expect(cookieValues(withCookie('a=1; b=x%2Dy; a=2'), ['a'])).toEqual(['1', '2']);
    expect(cookieValues(withCookie('b=x%2Dy'), ['b'])).toEqual(['x-y']);
    expect(cookieValues(withCookie('b="quoted"'), ['b'])).toEqual(['quoted']);
    // Kept as written when it is not valid percent-encoding.
    expect(cookieValues(withCookie('b=100%'), ['b'])).toEqual(['100%']);
    expect(cookieValues(withCookie('novalue; b'), ['b'])).toEqual([]);
    expect(cookieValues(withCookie(), ['b'])).toEqual([]);
  });
});

describe('carriesRefreshCookie', () => {
  it("tells a browser's jar by either name of the refresh cookie, whatever this process runs as", () => {
    expect(REFRESH_COOKIE_NAMES).toEqual(['__Host-refresh_token', 'refresh_token']);
    expect(carriesRefreshCookie(withCookie('refresh_token=a'))).toBe(true);
    expect(carriesRefreshCookie(withCookie('AWSALB=x; __Host-refresh_token=a'))).toBe(true);
    expect(carriesRefreshCookie(withCookie('refresh_token='))).toBe(true);
    // A load balancer's or another cookie is not a browser's session.
    expect(carriesRefreshCookie(withCookie('AWSALB=x; has_session=1'))).toBe(false);
    expect(carriesRefreshCookie(withCookie())).toBe(false);
  });
});
