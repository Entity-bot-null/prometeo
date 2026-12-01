import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, resetDatabase, type TestApp } from '../../../test/app.js';
import { bearer, seedUser, signIn } from '../../../test/auth.js';
// prometeo:begin web
import { cookiesOf, signInBrowser } from '../../../test/auth.js';
// prometeo:end web

// Browsers that send no Fetch Metadata (Safari before 16.4, any page served
// over plain HTTP from a non-local address) still name the page that made
// them send a request in its Origin header. The integration env serves the
// app from APP_ORIGIN=https://app.example.com (vitest.config.int.ts).

const EMAIL = 'origin-check@example.com';

describe('CSRF guard without Fetch Metadata (integration)', () => {
  let t: TestApp;
  let ownOrigin: string;

  beforeAll(async () => {
    t = await createTestApp();
    // A fixed address, so the Host every request carries is known.
    await new Promise<void>((resolve) => t.server.listen(0, '127.0.0.1', resolve));
    ownOrigin = `http://127.0.0.1:${String((t.server.address() as AddressInfo).port)}`;
  });

  afterAll(async () => {
    await t.app.close();
  });

  beforeEach(async () => {
    await resetDatabase(t.prisma);
    await seedUser(t.prisma, { email: EMAIL });
  });

  // A signed-in route every client shares.
  const meFrom = (accessToken: string, origin?: string) => {
    const pending = request(ownOrigin).get('/api/users/me').set(bearer(accessToken));
    return origin === undefined ? pending : pending.set('Origin', origin);
  };

  it('refuses a request another site made an older browser send', async () => {
    const { accessToken } = await signIn(t.server, EMAIL);
    const refused = await meFrom(accessToken, 'https://attacker.example.net');
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ data: null, message: 'Cross-origin request refused' });
    // A sibling subdomain is another origin too, and so is an opaque one
    // (a sandboxed frame, a file).
    await meFrom(accessToken, 'https://sibling.example.com').expect(403);
    await meFrom(accessToken, 'null').expect(403);
  });

  it("accepts the app's own origin: APP_ORIGIN, or the address the request was sent to", async () => {
    const { accessToken } = await signIn(t.server, EMAIL);
    await meFrom(accessToken, 'https://app.example.com').expect(200);
    await meFrom(accessToken, ownOrigin).expect(200);
  });

  it('lets non-browser clients through: they send no Origin and carry no victim cookie', async () => {
    const { accessToken } = await signIn(t.server, EMAIL);
    await meFrom(accessToken).expect(200);
  });
  // prometeo:begin web

  // The web app's refresh cookie is an ambient credential: another site must
  // not make a browser spend it.
  const refreshFrom = (cookie: string, origin?: string) => {
    const pending = request(ownOrigin).post('/api/auth/refresh').set('Cookie', cookie);
    return origin === undefined ? pending : pending.set('Origin', origin);
  };

  it("refuses another site's renewal of a browser's session, before it touches the session", async () => {
    const session = await signInBrowser(t.server, EMAIL);
    await refreshFrom(session.refreshCookie, 'https://attacker.example.net').expect(403);
    await refreshFrom(session.refreshCookie, 'null').expect(403);
    // The refresh token was never rotated: it still works once, from the app's own origin.
    const fromApp = await refreshFrom(session.refreshCookie, 'https://app.example.com').expect(200);
    const rotated = cookiesOf(fromApp).find((cookie) => cookie.startsWith('refresh_token='));
    await refreshFrom(rotated?.split(';', 1)[0] ?? '', ownOrigin).expect(200);
  });
  // prometeo:end web
});
