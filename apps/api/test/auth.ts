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

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/**
 * A signed-in session, whichever client started it: what the specs of the
 * flows every client shares need (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md).
 */
export interface TestSession {
  accessToken: string;
  /** Renews it through its client's own route: 200 while it lives, 401 once it ended. */
  refresh(): request.Test;
}

/** A client of the API, by its own session routes. */
export interface TestClient {
  name: SessionClient;
  /** Its routes that start a session. */
  paths: { signIn: string; signUpConfirm: string; invitationAccept: string; password: string };
  /** The session a response of one of them started. */
  sessionOf(server: Server, res: request.Response): TestSession;
  /** Ends that session through the client's own logout route: 204. */
  signOut(server: Server, res: request.Response): request.Test;
}

// prometeo:begin mobile
// The mobile app's session (docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md),
// under /api/mobile: the tokens in the bodies.

export interface SignedIn {
  accessToken: string;
  /** Sent back once, to POST /api/mobile/auth/refresh or /logout: each one works once. */
  refreshToken: string;
  user: { id: string; email: string; name: string; role: Role };
}

/** Signs in through the mobile app's route and returns the session the app would keep. */
export async function signInMobile(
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

/** The mobile session a response carries (sign-in, refresh, sign-up confirmation...). */
export function sessionOf(res: request.Response): SignedIn {
  return envelopeOf<SignedIn>(res).data;
}

export const MOBILE: TestClient = {
  name: 'mobile',
  paths: {
    signIn: '/api/mobile/auth/sign-in',
    signUpConfirm: '/api/mobile/auth/sign-ups/confirm',
    invitationAccept: '/api/mobile/auth/invitations/accept',
    password: '/api/mobile/account/password',
  },
  sessionOf: (server, res) => {
    const { accessToken, refreshToken } = sessionOf(res);
    return {
      accessToken,
      refresh: () => request(server).post('/api/mobile/auth/refresh').send({ refreshToken }),
    };
  },
  signOut: (server, res) =>
    request(server)
      .post('/api/mobile/auth/logout')
      .send({ refreshToken: sessionOf(res).refreshToken }),
};

// prometeo:end mobile
// prometeo:begin web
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

export const BROWSER: TestClient = {
  name: 'browser',
  paths: {
    signIn: '/api/auth/sign-in',
    signUpConfirm: '/api/auth/sign-ups/confirm',
    invitationAccept: '/api/auth/invitations/accept',
    password: '/api/account/password',
  },
  sessionOf: (server, res) => {
    const { accessToken, refreshCookie } = browserSessionOf(res);
    return {
      accessToken,
      refresh: () => request(server).post('/api/auth/refresh').set('Cookie', refreshCookie),
    };
  },
  signOut: (server, res) =>
    request(server).post('/api/auth/logout').set('Cookie', browserSessionOf(res).refreshCookie),
};
// prometeo:end web

/** The clients the project keeps: the shared specs run their flows for each. */
export const TEST_CLIENTS: readonly TestClient[] = [
  // prometeo:begin mobile
  MOBILE,
  // prometeo:end mobile
  // prometeo:begin web
  BROWSER,
  // prometeo:end web
];

/** The client a spec signs in with when any will do: the first one the project keeps. */
export function anyClient(): TestClient {
  const [client] = TEST_CLIENTS;
  if (client === undefined) throw new Error('the project keeps no client of the API');
  return client;
}

/** Signs in through a client's own route (any client the project keeps by default). */
export async function signIn(
  server: Server,
  email: string,
  password = TEST_PASSWORD,
  client: TestClient = anyClient(),
): Promise<TestSession> {
  const res = await request(server).post(client.paths.signIn).send({ email, password }).expect(200);
  return client.sessionOf(server, res);
}

/**
 * A bearer header minted with the app's own signer, for a user the suite
 * created (seedUser): the guard checks the token's securityVersion (sv)
 * against the account's, 0 for a new one. The client (cl) defaults to the
 * first one the project keeps, whose tokens every shared route takes.
 */
export function asUser(
  app: INestApplication,
  id: string,
  role: Role = 'member',
  sv = 0,
  client: SessionClient = anyClient().name,
) {
  return bearer(app.get(JwtService).sign({ sub: id, role, sv, cl: client }));
}
