import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuditConfig } from './audit-env.js';
import { AuditService } from './audit.service.js';
import { MemoryStore, TEST_CONFIG, TEST_TX } from './audit.testing.js';
import { AuditAuthEvents } from './auth-events.service.js';
import { emailHmac, secretKey } from './contract/index.js';
import { runInScope } from './request-scope.js';

const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
const USER_ID = '0199f0c4-0000-7000-8000-00000000c001';
const SESSION_ID = '0199f0c4-0000-7000-8000-00000000f001';

function setup(config: AuditConfig | null = TEST_CONFIG) {
  const store = new MemoryStore();
  const events = new AuditAuthEvents(new AuditService(config, store, () => NOW));
  const drafts = () => store.rows.map((row) => row.draft);
  return { store, events, drafts };
}

describe('AuditAuthEvents', () => {
  it('records a sign-in in its transaction, with how it happened', async () => {
    const { events, drafts } = setup();
    await events.signedIn(TEST_TX, {
      userId: USER_ID,
      client: 'mobile',
      sessionId: SESSION_ID,
      method: 'invitation',
    });

    expect(drafts()).toMatchObject([
      {
        action: 'auth.session.signed_in',
        outcome: 'success',
        actor: { type: 'user', id: USER_ID },
        details: { method: 'invitation' },
      },
    ]);
    // The session's id is not the catalog's: never sent.
    expect(JSON.stringify(drafts())).not.toContain(SESSION_ID);
  });

  it('records nothing of a sign-in whose transaction rolled back', async () => {
    const { store, events } = setup();
    await expect(
      store.transaction(async (tx) => {
        await events.signedIn(tx, {
          userId: USER_ID,
          client: 'browser',
          sessionId: SESSION_ID,
          method: 'password',
        });
        throw new Error('rolled back');
      }),
    ).rejects.toThrow('rolled back');
    expect(store.rows).toEqual([]);
  });

  it('records a refused sign-in: an unknown address as its pseudonym, never in clear', async () => {
    const { events, drafts } = setup();
    await runInScope({ ip: '203.0.113.9', method: 'POST', route: '/api/auth/sign-in' }, () =>
      events.signInFailed({
        reason: 'unknown_account',
        client: 'browser',
        email: 'nobody@example.com',
      }),
    );
    await events.signInFailed({ reason: 'wrong_password', client: 'mobile', userId: USER_ID });
    await events.signInFailed({ reason: 'password_changed', client: 'mobile', userId: USER_ID });

    expect(drafts()).toMatchObject([
      {
        action: 'auth.session.sign_in_failed',
        outcome: 'failure',
        reason: 'invalid_credentials',
        actor: {
          type: 'anonymous',
          emailHmac: emailHmac(secretKey(TEST_CONFIG.pseudonymKey), 'nobody@example.com'),
        },
        request: { method: 'POST', route: '/api/auth/sign-in', status: 401 },
        network: { ip: '203.0.113.9' },
      },
      {
        action: 'auth.session.sign_in_failed',
        reason: 'invalid_credentials',
        actor: { type: 'user', id: USER_ID },
      },
      {
        action: 'auth.session.sign_in_failed',
        reason: 'credentials_changed',
        actor: { type: 'user', id: USER_ID },
      },
    ]);
    expect(JSON.stringify(drafts())).not.toContain('nobody@example.com');
  });

  it('records a sign-out in its transaction', async () => {
    const { events, drafts } = setup();
    await events.signedOut(TEST_TX, { userId: USER_ID, client: 'browser', sessionId: SESSION_ID });
    expect(drafts()).toMatchObject([
      {
        action: 'auth.session.signed_out',
        outcome: 'success',
        actor: { type: 'user', id: USER_ID },
      },
    ]);
  });

  it('queues nothing while the connector is off', async () => {
    const { events, store } = setup(null);
    await events.signedIn(TEST_TX, {
      userId: USER_ID,
      client: 'mobile',
      sessionId: SESSION_ID,
      method: 'password',
    });
    await events.signInFailed({ reason: 'wrong_password', client: 'mobile', userId: USER_ID });
    await events.signedOut(TEST_TX, { userId: USER_ID, client: 'mobile', sessionId: SESSION_ID });
    expect(store.rows).toEqual([]);
  });

  it('keeps the answer a 401 when the queue cannot be written', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { events, store } = setup();
    store.enqueueAlone = () => Promise.reject(new Error('database down'));
    await expect(
      events.signInFailed({ reason: 'wrong_password', client: 'browser', userId: USER_ID }),
    ).resolves.toBeUndefined();
    // Logged, without who it was about.
    expect(error).toHaveBeenCalledWith(expect.not.stringContaining(USER_ID));
    error.mockRestore();
  });
});
