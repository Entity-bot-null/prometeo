import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { REFRESH_COOKIE, SESSION_HINT_COOKIE } from './auth.constants.js';
import {
  carriesRefreshCookie,
  clearSessionCookies,
  hasAmbiguousRefreshCookie,
  refreshTokenOf,
  refreshTokensOf,
  respondWithSession,
} from './session-cookies.js';

const session = {
  accessToken: 'access',
  expiresIn: 900,
  sessionId: '7d3c1c2e-5f1a-4b8e-9a51-0c6f2b9e4d10',
  user: { id: 'u1', email: 'a@example.test', name: 'A', role: 'member' as const },
};
const refresh = {
  token: 'refresh',
  expiresAt: new Date('2030-01-01T00:00:00Z'),
  familyId: '7d3c1c2e-5f1a-4b8e-9a51-0c6f2b9e4d10',
  client: 'browser' as const,
};

function response() {
  return { cookie: vi.fn(), clearCookie: vi.fn() };
}

const withCookie = (cookie?: string) =>
  ({ get: (name: string) => (name === 'Cookie' ? cookie : undefined) }) as unknown as Request;

describe('session cookies', () => {
  it('answers with the refresh token as its httpOnly cookie, the hint, and the access token in the body', () => {
    const res = response();
    const body = respondWithSession(res as unknown as Response, { session, refresh }, 'Signed in');
    expect(body).toEqual({ data: session, message: 'Signed in' });
    expect(res.cookie).toHaveBeenCalledWith(
      REFRESH_COOKIE,
      'refresh',
      expect.objectContaining({ httpOnly: true, expires: refresh.expiresAt }),
    );
    expect(res.cookie).toHaveBeenCalledWith(
      SESSION_HINT_COOKIE,
      '1',
      expect.objectContaining({ httpOnly: false }),
    );
    expect(JSON.stringify(body)).not.toContain('refresh');
  });

  it('builds the body from its fields only: nothing else a session carries reaches it', () => {
    const res = response();
    const extended = { ...session, refreshToken: 'leaked' } as typeof session;
    const body = respondWithSession(
      res as unknown as Response,
      { session: extended, refresh },
      'Signed in',
    );
    expect(Object.keys(body.data ?? {}).sort()).toEqual([
      'accessToken',
      'expiresIn',
      'sessionId',
      'user',
    ]);
    expect(JSON.stringify(body)).not.toContain('leaked');
  });

  it('clears both cookies with the options they were set with', () => {
    const res = response();
    clearSessionCookies(res as unknown as Response);
    expect(res.clearCookie).toHaveBeenCalledWith(
      REFRESH_COOKIE,
      expect.objectContaining({ httpOnly: true }),
    );
    expect(res.clearCookie).toHaveBeenCalledWith(SESSION_HINT_COOKIE, expect.anything());
  });
});

describe('reading the refresh cookie', () => {
  it('reads the one refresh cookie of the header, decoded, among others', () => {
    expect(refreshTokenOf(withCookie('theme=dark; refresh_token=abc%2Ddef; has_session=1'))).toBe(
      'abc-def',
    );
    expect(refreshTokenOf(withCookie('refresh_token="quoted"'))).toBe('quoted');
    // Kept as written when it is not valid percent-encoding.
    expect(refreshTokenOf(withCookie('refresh_token=100%'))).toBe('100%');
  });

  it('reads nothing without one, from an empty one, or from two (never guessing between them)', () => {
    expect(refreshTokenOf(withCookie())).toBeUndefined();
    expect(refreshTokenOf(withCookie('theme=dark; refresh_token_old=x'))).toBeUndefined();
    expect(refreshTokenOf(withCookie('refresh_token='))).toBeUndefined();
    const planted = withCookie('refresh_token=ours; refresh_token=planted');
    expect(refreshTokenOf(planted)).toBeUndefined();
    expect(hasAmbiguousRefreshCookie(planted)).toBe(true);
    expect(hasAmbiguousRefreshCookie(withCookie('refresh_token=a; refresh_token='))).toBe(true);
    expect(hasAmbiguousRefreshCookie(withCookie('refresh_token=a'))).toBe(false);
  });

  it('lists every refresh cookie for a logout that names its sessions, at most four', () => {
    expect(refreshTokensOf(withCookie('refresh_token=a; x=1; refresh_token=b'))).toEqual([
      'a',
      'b',
    ]);
    expect(refreshTokensOf(withCookie('refresh_token=; refresh_token=b'))).toEqual(['b']);
    const many = Array.from({ length: 6 }, (_, i) => `refresh_token=t${String(i)}`).join('; ');
    expect(refreshTokensOf(withCookie(many))).toEqual(['t0', 't1', 't2', 't3']);
  });

  it("tells a browser's jar by either name of the refresh cookie, whatever this process runs as", () => {
    expect(carriesRefreshCookie(withCookie('refresh_token=a'))).toBe(true);
    expect(carriesRefreshCookie(withCookie('AWSALB=x; __Host-refresh_token=a'))).toBe(true);
    expect(carriesRefreshCookie(withCookie('refresh_token='))).toBe(true);
    // A load balancer's or another cookie is not a browser's session.
    expect(carriesRefreshCookie(withCookie('AWSALB=x; has_session=1'))).toBe(false);
    expect(carriesRefreshCookie(withCookie())).toBe(false);
  });
});
