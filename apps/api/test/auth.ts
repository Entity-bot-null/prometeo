import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { hashPassword } from '../src/auth/password.js';
import type { Role, SessionClient } from '../src/common/types/request-user.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { envelopeOf } from './http.js';

export const TEST_PASSWORD = 'correct-horse-battery';

/** Creates a user with a real argon2 hash; the role defaults to member. */
export async function seedUser(
  prisma: PrismaService,
  data: { email: string; name?: string; role?: Role },
) {
  return prisma.user.create({
    data: {
      email: data.email,
      name: data.name ?? data.email.split('@')[0] ?? data.email,
      role: data.role ?? 'member',
      passwordHash: await hashPassword(TEST_PASSWORD),
    },
  });
}

// The mobile app's session (docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md),
// under /api/mobile: the tokens in the bodies.

export interface SignedIn {
  accessToken: string;
  /** Sent back once, to POST /api/mobile/auth/refresh or /logout: each one works once. */
  refreshToken: string;
  user: { id: string; email: string; name: string; role: Role };
}

/** Signs in through the mobile app's route and returns the session the app would keep. */
export async function signIn(
  server: Server,
  email: string,
  password = TEST_PASSWORD,
): Promise<SignedIn> {
  const res = await request(server)
    .post('/api/mobile/auth/sign-in')
    .send({ email, password })
    .expect(200);
  return sessionOf(res);
}

/** The session a response carries (sign-in, refresh, sign-up confirmation...). */
export function sessionOf(res: request.Response): SignedIn {
  return envelopeOf<SignedIn>(res).data;
}

// A browser's session (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md):
// the access token in the body, the refresh token in an httpOnly cookie.

export interface BrowserSignedIn {
  accessToken: string;
  /** The session's id (its family), the same across refreshes. */
  sessionId: string;
  /** The Set-Cookie headers of the response. */
  setCookies: string[];
  /** `refresh_token=<value>`, ready for a Cookie header. */
  refreshCookie: string;
}

/** Signs in through the web app's route and returns what a browser would hold. */
export async function signInBrowser(
  server: Server,
  email: string,
  password = TEST_PASSWORD,
): Promise<BrowserSignedIn> {
  const res = await request(server).post('/api/auth/sign-in').send({ email, password }).expect(200);
  return browserSessionOf(res);
}

/** What a browser holds after a session response (sign-in, refresh, confirmation...). */
export function browserSessionOf(res: request.Response): BrowserSignedIn {
  const setCookies = cookiesOf(res);
  const refresh = setCookies.find((cookie) => cookie.startsWith('refresh_token='));
  if (refresh === undefined) throw new Error('the response set no refresh cookie');
  const { accessToken, sessionId } = envelopeOf<{ accessToken: string; sessionId: string }>(
    res,
  ).data;
  return {
    accessToken,
    sessionId,
    setCookies,
    refreshCookie: refresh.split(';', 1)[0] ?? refresh,
  };
}

export function cookiesOf(res: request.Response): string[] {
  const header: unknown = res.headers['set-cookie'];
  if (Array.isArray(header)) {
    return header.filter((value): value is string => typeof value === 'string');
  }
  return typeof header === 'string' ? [header] : [];
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/**
 * A bearer header minted with the app's own signer, for a user the suite
 * created (seedUser): the guard checks the token's securityVersion (sv)
 * against the account's, 0 for a new one. The client (cl) defaults to the
 * mobile app's, whose tokens every route but the web app's own takes.
 */
export function asUser(
  app: INestApplication,
  id: string,
  role: Role = 'member',
  sv = 0,
  client: SessionClient = 'mobile',
) {
  return bearer(app.get(JwtService).sign({ sub: id, role, sv, cl: client }));
}
