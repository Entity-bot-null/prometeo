import { Logger } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp, resetDatabase, type TestApp } from '../../test/app.js';
import {
  bearer,
  cookiesOf,
  seedUser,
  signInBrowser,
  signInMobile as signIn,
  TEST_PASSWORD,
} from '../../test/auth.js';
import { envelopeOf } from '../../test/http.js';
import { MailWorker } from '../infrastructure/mail/mail-worker.service.js';
import { BROWSER_REFUSED } from './mobile-client.guard.js';

// What keeps the web app's sessions and the mobile app's apart on one API
// (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md): a browser never
// obtains a refresh token in a body, a cookie never authenticates the app's
// routes, a refresh token works only for the client that started its family,
// and an access token only on the routes of its client. Each transport's own
// behavior: browser-sessions.int.spec.ts, mobile-sessions.int.spec.ts.

const EMAIL = 'both@example.com';
const tokenOf = (cookie: string) => cookie.slice(cookie.indexOf('=') + 1);
const liveSessions = (t: TestApp) => t.prisma.session.count({ where: { revokedAt: null } });

describe('Session clients (integration)', () => {
  let t: TestApp;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    t = await createTestApp();
    await resetDatabase(t.prisma);
    await seedUser(t.prisma, { email: EMAIL });
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await t.app.close();
  });

  const credentials = { email: EMAIL, password: TEST_PASSWORD };

  describe("the mobile app's routes refuse browsers", () => {
    // What a browser adds to a request by itself: no script can remove any of
    // them, so no page can get past this check.
    const browserMarks: Record<string, Record<string, string>> = {
      'an Origin (even its own)': { Origin: 'https://app.example.com' },
      'Fetch Metadata (same-origin)': {
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
      },
      'Sec-Fetch-Mode alone': { 'Sec-Fetch-Mode': 'cors' },
      'Sec-Fetch-Dest alone': { 'Sec-Fetch-Dest': 'empty' },
      'a refresh cookie': { Cookie: 'refresh_token=abc' },
      "production's refresh cookie": { Cookie: 'theme=dark; __Host-refresh_token=abc' },
    };

    for (const [what, headers] of Object.entries(browserMarks)) {
      it(`refuses a request with ${what}, before it signs anyone in`, async () => {
        const res = await request(t.server)
          .post('/api/mobile/auth/sign-in')
          .set(headers)
          .send(credentials)
          .expect(403);
        expect(res.body).toEqual({ data: null, message: BROWSER_REFUSED });
        expect(cookiesOf(res)).toEqual([]);
        await expect(t.prisma.session.count()).resolves.toBe(0);
      });
    }

    it('refuses a browser on every route under /api/mobile, and lets its refresh token live', async () => {
      const phone = await signIn(t.server, EMAIL);
      const origin = { Origin: 'https://app.example.com' };
      await request(t.server)
        .post('/api/mobile/auth/refresh')
        .set(origin)
        .send({ refreshToken: phone.refreshToken })
        .expect(403);
      await request(t.server)
        .post('/api/mobile/auth/logout')
        .set(origin)
        .send({ refreshToken: phone.refreshToken })
        .expect(403);
      await request(t.server)
        .post('/api/mobile/auth/sign-ups/confirm')
        .set(origin)
        .send({ token: 'a'.repeat(43), password: TEST_PASSWORD })
        .expect(403);
      await request(t.server)
        .post('/api/mobile/auth/invitations/accept')
        .set(origin)
        .send({ token: 'a'.repeat(43), name: 'X', password: TEST_PASSWORD })
        .expect(403);
      await request(t.server)
        .post('/api/mobile/account/password')
        .set(bearer(phone.accessToken))
        .set(origin)
        .send({ currentPassword: TEST_PASSWORD, newPassword: 'violet harbour lantern 7' })
        .expect(403);
      // None of them touched the session.
      await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken: phone.refreshToken })
        .expect(200);
    });

    it('sets no cookie for the app, and the web app gets no refresh token in a body', async () => {
      const phone = await request(t.server)
        .post('/api/mobile/auth/sign-in')
        .send(credentials)
        .expect(200);
      expect(cookiesOf(phone)).toEqual([]);
      const refreshToken = envelopeOf<{ refreshToken: string }>(phone).data.refreshToken;
      const renewed = await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken })
        .expect(200);
      expect(cookiesOf(renewed)).toEqual([]);

      const browser = await request(t.server).post('/api/auth/sign-in').send(credentials);
      const cookie = cookiesOf(browser).find((value) => value.startsWith('refresh_token='));
      expect(Object.keys(envelopeOf<object>(browser).data).sort()).toEqual([
        'accessToken',
        'expiresIn',
        'sessionId',
        'user',
      ]);
      expect(JSON.stringify(browser.body)).not.toContain(tokenOf(cookie?.split(';')[0] ?? ''));
    });
  });

  describe('a refresh token works only for the client that started its family', () => {
    it("treats a browser's refresh token presented in a body as stolen: its family ends", async () => {
      const browser = await signInBrowser(t.server, EMAIL);
      const res = await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken: tokenOf(browser.refreshCookie) })
        .expect(401);
      expect(res.body).toEqual({ data: null, message: 'Invalid or expired session' });
      expect(cookiesOf(res)).toEqual([]);
      // The browser's own session ended with it.
      await request(t.server)
        .post('/api/auth/refresh')
        .set('Cookie', browser.refreshCookie)
        .expect(401);
      await expect(liveSessions(t)).resolves.toBe(0);
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(
          /^Refresh token of a browser session presented by a mobile client for user [0-9a-f-]{36} \(at refresh\)/,
        ),
      );
    });

    it("treats the app's refresh token presented in a cookie as stolen: its family ends", async () => {
      const phone = await signIn(t.server, EMAIL);
      const res = await request(t.server)
        .post('/api/auth/refresh')
        .set('Cookie', `refresh_token=${phone.refreshToken}`)
        .expect(401);
      // The browser is told to drop its cookies.
      expect(cookiesOf(res).some((cookie) => cookie.startsWith('refresh_token=;'))).toBe(true);
      await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken: phone.refreshToken })
        .expect(401);
      await expect(liveSessions(t)).resolves.toBe(0);
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(/^Refresh token of a mobile session presented by a browser client/),
      );
    });

    it("ends the family of the other client's token presented at a logout or a sign-in", async () => {
      const browser = await signInBrowser(t.server, EMAIL);
      await request(t.server)
        .post('/api/mobile/auth/logout')
        .send({ refreshToken: tokenOf(browser.refreshCookie) })
        .expect(204);
      await request(t.server)
        .post('/api/auth/refresh')
        .set('Cookie', browser.refreshCookie)
        .expect(401);

      const phone = await signIn(t.server, EMAIL);
      // Planted in the browser's jar, the app's token ends at the browser's next sign-in.
      await request(t.server)
        .post('/api/auth/sign-in')
        .set('Cookie', `refresh_token=${phone.refreshToken}`)
        .send(credentials)
        .expect(200);
      await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken: phone.refreshToken })
        .expect(401);
      // A logout that names other sessions still ends a token of the other client.
      const another = await signIn(t.server, EMAIL);
      await request(t.server)
        .post('/api/auth/logout')
        .set('Cookie', `refresh_token=${another.refreshToken}`)
        .send({ sessionIds: ['0190b6a1-0000-7000-8000-000000000001'] })
        .expect(204);
      await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken: another.refreshToken })
        .expect(401);
    });

    it("keeps each client's sessions apart: signing in or out on one leaves the other", async () => {
      const phone = await signIn(t.server, EMAIL);
      const browser = await signInBrowser(t.server, EMAIL);
      await request(t.server)
        .post('/api/auth/logout')
        .set('Cookie', browser.refreshCookie)
        .expect(204);
      await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken: phone.refreshToken })
        .expect(200);
      await expect(
        t.prisma.session.groupBy({ by: ['client'], where: { revokedAt: null }, _count: true }),
      ).resolves.toEqual([{ client: 'mobile', _count: 1 }]);
    });
  });

  describe("a password change on one client ends the other client's sessions", () => {
    const change = { currentPassword: TEST_PASSWORD, newPassword: 'violet harbour lantern 7' };

    beforeEach(() => {
      // The notice of the change stays in the outbox: no mail is sent.
      vi.spyOn(t.app.get(MailWorker), 'wake').mockImplementation(() => undefined);
    });

    it('signs the phones out when the web app changes the password', async () => {
      const phone = await signIn(t.server, EMAIL);
      const browser = await signInBrowser(t.server, EMAIL);
      await request(t.server)
        .post('/api/account/password')
        .set(bearer(browser.accessToken))
        .send(change)
        .expect(200);
      await request(t.server).get('/api/users/me').set(bearer(phone.accessToken)).expect(401);
      await request(t.server)
        .post('/api/mobile/auth/refresh')
        .send({ refreshToken: phone.refreshToken })
        .expect(401);
    });

    it('signs the browsers out when the app changes the password', async () => {
      const phone = await signIn(t.server, EMAIL);
      const browser = await signInBrowser(t.server, EMAIL);
      await request(t.server)
        .post('/api/mobile/account/password')
        .set(bearer(phone.accessToken))
        .send(change)
        .expect(200);
      await request(t.server).get('/api/users/me').set(bearer(browser.accessToken)).expect(401);
      await request(t.server)
        .post('/api/auth/refresh')
        .set('Cookie', browser.refreshCookie)
        .expect(401);
    });
  });

  describe('an access token works on the routes of its client', () => {
    it('lets both clients use the shared routes', async () => {
      const phone = await signIn(t.server, EMAIL);
      const browser = await signInBrowser(t.server, EMAIL);
      for (const accessToken of [phone.accessToken, browser.accessToken]) {
        await request(t.server).get('/api/users/me').set(bearer(accessToken)).expect(200);
      }
    });

    it("refuses the web app's token on the app's routes, and the app's on the web app's", async () => {
      const phone = await signIn(t.server, EMAIL);
      const browser = await signInBrowser(t.server, EMAIL);
      const change = { currentPassword: TEST_PASSWORD, newPassword: 'violet harbour lantern 7' };
      await request(t.server)
        .put('/api/mobile/devices/0190b6a1-0000-4000-8000-0000000000a1')
        .set(bearer(browser.accessToken))
        .send({ pushToken: 'ExponentPushToken[x]', platform: 'ios' })
        .expect(403);
      await request(t.server)
        .post('/api/mobile/account/password')
        .set(bearer(browser.accessToken))
        .send(change)
        .expect(403);
      await request(t.server)
        .post('/api/account/password')
        .set(bearer(phone.accessToken))
        .send(change)
        .expect(403);
      await expect(t.prisma.device.count()).resolves.toBe(0);
      await expect(
        t.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } }),
      ).resolves.toMatchObject({ securityVersion: 0 });
    });
  });
});
