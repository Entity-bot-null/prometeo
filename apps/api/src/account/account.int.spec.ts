// prometeo:begin mobile
import { randomUUID } from 'node:crypto';
// prometeo:end mobile
import { Logger } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp, resetDatabase, type TestApp } from '../../test/app.js';
import { bearer, seedUser, signIn, TEST_CLIENTS, TEST_PASSWORD } from '../../test/auth.js';
// prometeo:begin web
import { BROWSER, cookiesOf } from '../../test/auth.js';
import { envelopeOf } from '../../test/http.js';
// prometeo:end web
import {
  deleteMessagesTo,
  mailTestOptions,
  messagesTo,
  skipWithoutMailpit,
  testAddress,
} from '../../test/mailpit.js';
import { MailWorker } from '../infrastructure/mail/mail-worker.service.js';
import { MAIL_OPTIONS } from '../infrastructure/mail/mail.constants.js';

// Changing the password and deleting the account while signed in, against
// PostgreSQL and Mailpit, for each client the project keeps (its own password
// route: docs/adr/0014-one-api-for-browser-and-mobile-sessions.md): two
// sessions of one account; the one that changes the password carries on in a
// new session, the other is signed out at once; a deletion signs both out and
// leaves nothing of the account.

const NEW_PASSWORD = 'violet harbour lantern 7';

describe.skipIf(skipWithoutMailpit)('password change (PostgreSQL + Mailpit)', () => {
  describe.each(TEST_CLIENTS)('by the $name client', (client) => {
    let t: TestApp;
    let worker: MailWorker;
    const addresses: string[] = [];

    async function account() {
      const email = testAddress();
      addresses.push(email);
      return seedUser(t.prisma, { email, name: 'Grace Hopper' });
    }

    const change = (accessToken: string, currentPassword: string, newPassword = NEW_PASSWORD) =>
      request(t.server)
        .post(client.paths.password)
        .set(bearer(accessToken))
        .send({ currentPassword, newPassword });

    beforeEach(async () => {
      t = await createTestApp((builder) =>
        builder.overrideProvider(MAIL_OPTIONS).useValue(mailTestOptions()),
      );
      worker = t.app.get(MailWorker);
      vi.spyOn(worker, 'wake').mockImplementation(() => undefined);
      await resetDatabase(t.prisma);
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    });
    afterEach(async () => {
      await t.app.close();
      for (const email of addresses.splice(0)) await deleteMessagesTo(email);
    });

    it('carries this session on in a new one, signs every other one out at once, and notifies', async () => {
      const grace = await account();
      const here = await signIn(t.server, grace.email, TEST_PASSWORD, client);
      const elsewhere = await signIn(t.server, grace.email, TEST_PASSWORD, client);

      const res = await change(here.accessToken, TEST_PASSWORD).expect(200);
      // The session this client adopts, in its own transport.
      const fresh = client.sessionOf(t.server, res);

      // The other session: its access token and its refresh token, both refused now.
      await request(t.server).get('/api/users/me').set(bearer(elsewhere.accessToken)).expect(401);
      await elsewhere.refresh().expect(401);
      // This one: the old tokens ended too; the new session works.
      await request(t.server).get('/api/users/me').set(bearer(here.accessToken)).expect(401);
      await here.refresh().expect(401);
      await request(t.server).get('/api/users/me').set(bearer(fresh.accessToken)).expect(200);
      await fresh.refresh().expect(200);

      await signIn(t.server, grace.email, NEW_PASSWORD, client);
      await request(t.server)
        .post(client.paths.signIn)
        .send({ email: grace.email, password: TEST_PASSWORD })
        .expect(401);
      await worker.runOnce();
      expect((await messagesTo(grace.email)).map((m) => m.Subject)).toEqual([
        'Your Integration password was changed',
      ]);
    });

    it('asks for the current password again: a wrong one changes nothing and signs nobody out', async () => {
      const grace = await account();
      const session = await signIn(t.server, grace.email, TEST_PASSWORD, client);
      await change(session.accessToken, 'not the current password').expect(403);
      await request(t.server).get('/api/users/me').set(bearer(session.accessToken)).expect(200);
      await signIn(t.server, grace.email, TEST_PASSWORD, client);
      expect(await t.prisma.mailMessage.count()).toBe(0);
    });

    it('refuses a weak new password', async () => {
      const grace = await account();
      const session = await signIn(t.server, grace.email, TEST_PASSWORD, client);
      for (const weak of ['short one', 'correcthorsebatterystaple', 'grace hopper was here']) {
        await change(session.accessToken, TEST_PASSWORD, weak).expect(400);
      }
    });

    it('lets one of two simultaneous changes through, the other is told it changed meanwhile', async () => {
      const grace = await account();
      const one = await signIn(t.server, grace.email, TEST_PASSWORD, client);
      const two = await signIn(t.server, grace.email, TEST_PASSWORD, client);
      const results = await Promise.all([
        change(one.accessToken, TEST_PASSWORD, NEW_PASSWORD),
        change(two.accessToken, TEST_PASSWORD, `${NEW_PASSWORD} again`),
      ]);
      // Exactly one wins. The other lost the race inside the transaction (409),
      // or arrived once the winner's new securityVersion had already ended its
      // access token (401): never a second change.
      const statuses = results.map((res) => res.status);
      expect(statuses.filter((status) => status === 200)).toHaveLength(1);
      expect(statuses.filter((status) => status !== 200)).toEqual([
        expect.toSatisfy((status: number) => status === 401 || status === 409),
      ]);
      const account2 = await t.prisma.user.findUniqueOrThrow({ where: { id: grace.id } });
      expect(account2.securityVersion).toBe(1);
    });

    it('needs a session, and refuses a request another site made a browser send', async () => {
      await request(t.server)
        .post(client.paths.password)
        .send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })
        .expect(401);
      const grace = await account();
      const session = await signIn(t.server, grace.email, TEST_PASSWORD, client);
      await request(t.server)
        .post(client.paths.password)
        .set(bearer(session.accessToken))
        .set('Sec-Fetch-Site', 'cross-site')
        .set('Origin', 'https://evil.example')
        .send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })
        .expect(403);
    });
    // prometeo:begin web

    it.runIf(client === BROWSER)(
      'answers a browser with a new httpOnly refresh cookie, and no refresh token in the body',
      async () => {
        const grace = await account();
        const session = await signIn(t.server, grace.email, TEST_PASSWORD, client);
        const res = await change(session.accessToken, TEST_PASSWORD).expect(200);
        const body = envelopeOf<Record<string, unknown>>(res).data;
        expect(Object.keys(body).sort()).toEqual(['accessToken', 'expiresIn', 'sessionId', 'user']);
        expect(cookiesOf(res).find((cookie) => cookie.startsWith('refresh_token='))).toMatch(
          /HttpOnly/,
        );
      },
    );
    // prometeo:end web
  });
});

describe.skipIf(skipWithoutMailpit)('account deletion (PostgreSQL + Mailpit)', () => {
  let t: TestApp;
  let worker: MailWorker;
  const addresses: string[] = [];

  async function account(role: 'admin' | 'member' = 'member') {
    const email = testAddress();
    addresses.push(email);
    return seedUser(t.prisma, { email, name: 'Grace Hopper', role });
  }

  const deletion = (accessToken: string, password: string) =>
    request(t.server).post('/api/account/deletion').set(bearer(accessToken)).send({ password });

  beforeEach(async () => {
    t = await createTestApp((builder) =>
      builder.overrideProvider(MAIL_OPTIONS).useValue(mailTestOptions()),
    );
    worker = t.app.get(MailWorker);
    vi.spyOn(worker, 'wake').mockImplementation(() => undefined);
    await resetDatabase(t.prisma);
  });
  afterEach(async () => {
    await t.app.close();
    for (const email of addresses.splice(0)) await deleteMessagesTo(email);
  });

  it('deletes the account and all it owns, signs every session out, and tells the address', async () => {
    const grace = await account();
    const ada = await account();
    // Two sessions of each client the project keeps.
    const sessions = [];
    for (const client of TEST_CLIENTS) {
      sessions.push(await signIn(t.server, grace.email, TEST_PASSWORD, client));
      sessions.push(await signIn(t.server, grace.email, TEST_PASSWORD, client));
    }
    // prometeo:begin mobile
    await t.prisma.device.createMany({
      data: [
        {
          installationId: randomUUID(),
          userId: grace.id,
          pushToken: 'ExponentPushToken[grace]',
          platform: 'ios',
        },
        {
          installationId: randomUUID(),
          userId: ada.id,
          pushToken: 'ExponentPushToken[ada]',
          platform: 'android',
        },
      ],
    });
    // prometeo:end mobile
    await t.prisma.accountToken.create({
      data: {
        userId: grace.id,
        purpose: 'password_reset',
        tokenHash: 'a'.repeat(64),
        securityVersion: 0,
        email: grace.email,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    const res = await deletion(sessions[0]?.accessToken ?? '', TEST_PASSWORD).expect(204);
    expect(res.body).toEqual({});

    // Every session out at once: access tokens and refresh tokens.
    for (const session of sessions) {
      await request(t.server).get('/api/users/me').set(bearer(session.accessToken)).expect(401);
      await session.refresh().expect(401);
    }
    for (const client of TEST_CLIENTS) {
      await request(t.server)
        .post(client.paths.signIn)
        .send({ email: grace.email, password: TEST_PASSWORD })
        .expect(401);
    }
    // Nothing of the account is left; nobody else's data is touched.
    await expect(t.prisma.user.findUnique({ where: { id: grace.id } })).resolves.toBeNull();
    await expect(t.prisma.user.findUnique({ where: { id: ada.id } })).resolves.not.toBeNull();
    // prometeo:begin mobile
    await expect(t.prisma.device.findMany({ select: { pushToken: true } })).resolves.toEqual([
      { pushToken: 'ExponentPushToken[ada]' },
    ]);
    // prometeo:end mobile
    await expect(t.prisma.session.count({ where: { userId: grace.id } })).resolves.toBe(0);
    await expect(t.prisma.accountToken.count()).resolves.toBe(0);

    // The notice belongs to no account; its address goes once it is sent.
    await worker.runOnce();
    expect((await messagesTo(grace.email)).map((m) => m.Subject)).toEqual([
      'Your Integration account was deleted',
    ]);
    await expect(
      t.prisma.mailMessage.findMany({ select: { kind: true, userId: true, recipient: true } }),
    ).resolves.toEqual([{ kind: 'account_deleted', userId: null, recipient: null }]);
  });

  it('asks for the password again: a wrong one deletes nothing and signs nobody out', async () => {
    const grace = await account();
    const session = await signIn(t.server, grace.email);
    const res = await deletion(session.accessToken, 'not the password').expect(403);
    expect(res.body).toEqual({ data: null, message: 'The password is wrong' });
    await request(t.server).get('/api/users/me').set(bearer(session.accessToken)).expect(200);
    expect(await t.prisma.mailMessage.count()).toBe(0);
  });

  it('refuses the only administrator; one of two may leave, the last one may not', async () => {
    const first = await account('admin');
    const firstSession = await signIn(t.server, first.email);
    const refused = await deletion(firstSession.accessToken, TEST_PASSWORD).expect(409);
    expect(refused.body).toEqual({
      data: null,
      message: 'The only administrator cannot delete their account',
    });

    const second = await account('admin');
    const secondSession = await signIn(t.server, second.email);
    // Both at once: the administrators' lock lets exactly one through.
    const results = await Promise.all([
      deletion(firstSession.accessToken, TEST_PASSWORD),
      deletion(secondSession.accessToken, TEST_PASSWORD),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 409]);
    await expect(t.prisma.user.count({ where: { role: 'admin' } })).resolves.toBe(1);
  });

  it('needs a session and a password, and refuses what another site made a browser send', async () => {
    await request(t.server)
      .post('/api/account/deletion')
      .send({ password: TEST_PASSWORD })
      .expect(401);
    const grace = await account();
    const session = await signIn(t.server, grace.email);
    const invalid = await request(t.server)
      .post('/api/account/deletion')
      .set(bearer(session.accessToken))
      .send({})
      .expect(400);
    expect(invalid.body).toMatchObject({ errors: [{ path: 'password' }] });
    await request(t.server)
      .post('/api/account/deletion')
      .set(bearer(session.accessToken))
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ password: TEST_PASSWORD })
      .expect(403);
    await expect(t.prisma.user.count({ where: { id: grace.id } })).resolves.toBe(1);
  });
});
