import type { Request, Response } from 'express';
import type { ApiEnvelope } from '../common/interceptors/transform.interceptor.js';
import {
  REFRESH_COOKIE,
  refreshCookieOptions,
  SESSION_HINT_COOKIE,
  sessionHintCookieOptions,
} from './auth.constants.js';
import type { SignInResult } from './auth.service.js';
import type { BrowserSession } from './dto/auth.schemas.js';
import { cookieValues } from './refresh-cookie.js';

// A browser's session transport (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md):
// the refresh token in an httpOnly cookie, never in a body. Only the browser
// routes (browser-sessions.controller.ts) use these helpers.

/**
 * Answers with a new session: the refresh token as its httpOnly cookie, the
 * readable session hint, the access token in the body. Sign-in, refresh and a
 * password change (which starts a new session for this browser) answer alike.
 * The body is built field by field: nothing else, the refresh token least of
 * all, can reach it.
 */
export function respondWithSession(
  res: Response,
  { session, refresh }: SignInResult,
  message: string,
): ApiEnvelope<BrowserSession> {
  res.cookie(REFRESH_COOKIE, refresh.token, refreshCookieOptions(refresh.expiresAt));
  setSessionHint(res, refresh.expiresAt);
  const { accessToken, expiresIn, sessionId, user } = session;
  return { data: { accessToken, expiresIn, sessionId, user }, message };
}

/** The readable hint that a session lives, until it expires (see respondWithSession). */
export function setSessionHint(res: Response, expiresAt: Date): void {
  res.cookie(SESSION_HINT_COOKIE, '1', sessionHintCookieOptions(expiresAt));
}

// A browser deletes a cookie by name, domain and path, so clearing uses the
// same options it was set with.
export function clearSessionCookies(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  res.clearCookie(SESSION_HINT_COOKIE, sessionHintCookieOptions());
}

// Two refresh cookies (a parent-domain cookie a sibling site planted next to
// ours, for instance) are never guessed between: whichever one a parser kept
// could be an attacker's session.
export function hasAmbiguousRefreshCookie(req: Request): boolean {
  return cookieValues(req, [REFRESH_COOKIE]).length > 1;
}

/** The request's refresh token: undefined when absent, empty or ambiguous. */
export function refreshTokenOf(req: Request): string | undefined {
  const values = cookieValues(req, [REFRESH_COOKIE]);
  const [value] = values;
  return values.length === 1 && value !== undefined && value.length > 0 ? value : undefined;
}

/** How many refresh cookies of one request a logout tries (refreshTokensOf). */
const MAX_REFRESH_COOKIES = 4;

/**
 * Every refresh token the request's Cookie header carries, in order: more
 * than one when a cookie was planted next to ours. Only for a logout that
 * names the sessions it ends, which cannot end another one by trying it.
 */
export function refreshTokensOf(req: Request): string[] {
  return cookieValues(req, [REFRESH_COOKIE])
    .filter((value) => value.length > 0)
    .slice(0, MAX_REFRESH_COOKIES);
}
