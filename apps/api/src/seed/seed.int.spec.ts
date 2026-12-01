import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, resetDatabase, type TestApp } from '../../test/app.js';
import { checkPassword } from '../auth/password.js';
import type { PrismaClient } from '../prisma/generated/client.js';
import { SEED_USERS, seed } from './seed.js';

// The development data (`pnpm db:seed`): the accounts the end-to-end flows
// (apps/mobile/.maestro, e2e/web) sign in with, and nothing else: the
// template ships identity only.

describe('seed (integration)', () => {
  let t: TestApp;
  const client = () => t.prisma as unknown as PrismaClient;

  beforeAll(async () => {
    t = await createTestApp();
    await resetDatabase(t.prisma);
  });
  afterAll(async () => {
    await t.app.close();
  });

  it('creates the accounts with their public passwords and roles', async () => {
    await seed(client());
    for (const account of SEED_USERS) {
      const user = await t.prisma.user.findUniqueOrThrow({ where: { email: account.email } });
      expect(user.role).toBe(account.role);
      await expect(checkPassword(user.passwordHash, account.password)).resolves.toBe(true);
    }
  });

  it('runs again without duplicating anything, resetting what it owns', async () => {
    const member = await t.prisma.user.findUniqueOrThrow({
      where: { email: 'member@example.com' },
    });
    await t.prisma.user.update({
      where: { id: member.id },
      data: { name: 'Edited', role: 'admin', passwordHash: 'not-a-hash' },
    });
    await seed(client());
    await expect(t.prisma.user.count()).resolves.toBe(SEED_USERS.length);
    const reset = await t.prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(reset).toMatchObject({ name: 'Member', role: 'member' });
    await expect(checkPassword(reset.passwordHash, 'member-password')).resolves.toBe(true);
  });

  it('leaves other accounts alone', async () => {
    const other = await t.prisma.user.create({
      data: { email: 'someone@example.test', name: 'Someone', passwordHash: 'not-a-hash' },
    });
    await seed(client());
    await expect(t.prisma.user.findUnique({ where: { id: other.id } })).resolves.toMatchObject({
      name: 'Someone',
    });
  });
});
