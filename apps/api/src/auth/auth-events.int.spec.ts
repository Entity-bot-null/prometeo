import { Logger } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp, resetDatabase, type TestApp } from '../../test/app.js';
import { seedUser, TEST_CLIENTS, TEST_PASSWORD } from '../../test/auth.js';
import {
  AUTH_EVENTS,
  type AuthEvents,
  type AuthEventsTx,
  type SignedInEvent,
  type SignedOutEvent,
} from './auth-events.js';

// The authentication events (auth-events.ts) through every client the
// project keeps (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md),
// against PostgreSQL: a sign-in and a sign-out are reported in the
// transaction that starts or ends the session, so a receiver that writes in
// it (Audit Hub's connector queues its event there) commits with the session
// or not at all; a refused sign-in is reported before its 401.

const WRONG_PASSWORD = 'not-the-password-123';

/** What the API reported, with what each transaction already held when it did. */
class RecordedEvents implements AuthEvents {
  readonly calls: { name: keyof AuthEvents; event: unknown; liveInTx?: number }[] = [];
  /** Throws in the next call of this name: its transaction must roll back. */
  failNext: keyof AuthEvents | undefined;

  async signedIn(tx: AuthEventsTx, event: SignedInEvent): Promise<void> {
    const liveInTx = await tx.session.count({
      where: { familyId: event.sessionId, revokedAt: null },
    });
    this.record('signedIn', event, liveInTx);
  }

  signInFailed(event: Parameters<AuthEvents['signInFailed']>[0]): Promise<void> {
    this.record('signInFailed', event);
    return Promise.resolve();
  }

  async signedOut(tx: AuthEventsTx, event: SignedOutEvent): Promise<void> {
    const liveInTx = await tx.session.count({
      where: { familyId: event.sessionId, revokedAt: null },
    });
    this.record('signedOut', event, liveInTx);
  }

  private record(name: keyof AuthEvents, event: unknown, liveInTx?: number): void {
    if (this.failNext === name) {
      this.failNext = undefined;
      throw new Error(`${name} receiver failed`);
    }
    this.calls.push({ name, event, ...(liveInTx === undefined ? {} : { liveInTx }) });
  }
}

describe('Authentication events (integration)', () => {
  const events = new RecordedEvents();
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp((builder) => builder.overrideProvider(AUTH_EVENTS).useValue(events));
  });

  afterAll(async () => {
    await t.app.close();
  });

  beforeEach(async () => {
    await resetDatabase(t.prisma);
    events.calls.length = 0;
    events.failNext = undefined;
  });

  describe.each(TEST_CLIENTS)('$name sessions', (client) => {
    const signInWith = (email: string, password: string) =>
      request(t.server).post(client.paths.signIn).send({ email, password });

    it('reports refused sign-ins, the sign-in and the sign-out, each once', async () => {
      const user = await seedUser(t.prisma, { email: 'ana@example.com' });

      await signInWith('Nobody@Example.com', WRONG_PASSWORD).expect(401);
      await signInWith('ana@example.com', WRONG_PASSWORD).expect(401);
      const signedIn = await signInWith('ana@example.com', TEST_PASSWORD).expect(200);
      await client.signOut(t.server, signedIn).expect(204);
      // Retried: the session had ended, nothing more to report.
      await client.signOut(t.server, signedIn).expect(204);

      const family = await t.prisma.session.findFirstOrThrow({
        where: { userId: user.id },
        select: { familyId: true },
      });
      expect(events.calls).toEqual([
        {
          name: 'signInFailed',
          event: { reason: 'unknown_account', client: client.name, email: 'nobody@example.com' },
        },
        {
          name: 'signInFailed',
          event: { reason: 'wrong_password', client: client.name, userId: user.id },
        },
        {
          name: 'signedIn',
          event: {
            userId: user.id,
            client: client.name,
            sessionId: family.familyId,
            method: 'password',
          },
          // The session's row, already written in the transaction it joined.
          liveInTx: 1,
        },
        {
          name: 'signedOut',
          event: { userId: user.id, client: client.name, sessionId: family.familyId },
          // Already ended in the transaction it joined.
          liveInTx: 0,
        },
      ]);
      // The password, in no event.
      expect(JSON.stringify(events.calls)).not.toContain(WRONG_PASSWORD);
      expect(JSON.stringify(events.calls)).not.toContain(TEST_PASSWORD);
    });

    it('starts no session when the sign-in cannot be reported in its transaction', async () => {
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const user = await seedUser(t.prisma, { email: 'ana@example.com' });
      events.failNext = 'signedIn';

      await signInWith('ana@example.com', TEST_PASSWORD).expect(500);

      expect(await t.prisma.session.count({ where: { userId: user.id } })).toBe(0);
      expect(events.calls).toEqual([]);
      error.mockRestore();
    });

    it('keeps the session when its sign-out cannot be reported in its transaction', async () => {
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      await seedUser(t.prisma, { email: 'ana@example.com' });
      const res = await signInWith('ana@example.com', TEST_PASSWORD).expect(200);
      events.failNext = 'signedOut';

      await client.signOut(t.server, res).expect(500);

      // Still live: the logout rolled back with its event; retried, it ends it.
      expect(await t.prisma.session.count({ where: { revokedAt: null } })).toBe(1);
      await client.signOut(t.server, res).expect(204);
      expect(await t.prisma.session.count({ where: { revokedAt: null } })).toBe(0);
      expect(events.calls.map((call) => call.name)).toEqual(['signedIn', 'signedOut']);
      error.mockRestore();
    });
  });
});
