import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ACCESS_TOKEN_TTL_SEC } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { dummyPasswordHash, hashPassword } from './password.js';
import type { SessionsService } from './sessions.service.js';

const USER = {
  id: '0190b6a1-0000-7000-8000-000000000001',
  email: 'user@example.com',
  name: 'User',
  role: 'member' as const,
};
const FAMILY = '0190b6a1-0000-7000-8000-00000000000a';
const REFRESH = {
  token: 'refresh-token',
  expiresAt: new Date('2030-01-01T00:00:00Z'),
  familyId: FAMILY,
  client: 'mobile' as const,
  securityVersion: 3,
};
const jwt = new JwtService({ secret: 'spec-only-secret-not-for-real-use-'.padEnd(64, '0') });

let passwordHash: string;
beforeAll(async () => {
  passwordHash = await hashPassword('right password');
});

function setup(found: (typeof USER & { passwordHash: string }) | null) {
  const findUnique = vi.fn().mockResolvedValue(found);
  const sessions = {
    create: vi.fn().mockResolvedValue(REFRESH),
    rotate: vi.fn().mockResolvedValue({ user: USER, session: { ...REFRESH, securityVersion: 5 } }),
    retire: vi.fn().mockResolvedValue(undefined),
    // prometeo:begin web
    retireNamed: vi.fn().mockResolvedValue({ retired: true }),
    // prometeo:end web
  };
  const prisma = { user: { findUnique } } as unknown as PrismaService;
  const service = new AuthService(prisma, jwt, sessions as unknown as SessionsService);
  return { service, findUnique, sessions };
}

describe('AuthService at boot', () => {
  it('builds the timing dummy hash, so the first unknown-email sign-in pays no extra hash', async () => {
    const { service } = setup(null);
    await service.onModuleInit();
    const started = performance.now();
    await dummyPasswordHash();
    expect(performance.now() - started).toBeLessThan(5);
  });
});

describe('AuthService', () => {
  it('signs in: a session row for the client, an access token carrying id, role, version and client', async () => {
    const { service, sessions } = setup({ ...USER, passwordHash });
    const { session, refresh } = await service.signIn(USER.email, 'right password', {
      client: 'mobile',
    });

    // With the hash it verified, re-checked under the user lock.
    expect(sessions.create).toHaveBeenCalledWith(USER.id, passwordHash, 'mobile');
    expect(session).toEqual({
      accessToken: expect.any(String) as string,
      expiresIn: ACCESS_TOKEN_TTL_SEC,
      sessionId: FAMILY,
      user: USER,
    });
    // The refresh token apart: each client's controller decides where it goes.
    expect(refresh).toEqual({
      token: REFRESH.token,
      expiresAt: REFRESH.expiresAt,
      familyId: FAMILY,
      client: 'mobile',
    });
    expect(JSON.stringify(session)).not.toContain(REFRESH.token);
    expect(session.user).not.toHaveProperty('passwordHash');
    const claims = await jwt.verifyAsync<Record<string, unknown>>(session.accessToken);
    // sv: the version SessionsService read under the user's lock; cl: its client.
    expect(claims).toMatchObject({ sub: USER.id, role: 'member', sv: 3, cl: 'mobile' });
  });

  it('starts a family of its own at every sign-in of the app, leaving the others alone', async () => {
    const { service, sessions } = setup({ ...USER, passwordHash });
    await service.signIn(USER.email, 'right password', { client: 'mobile' });
    await service.signIn(USER.email, 'right password', { client: 'mobile' });
    // A device that had a session logs it out itself (the app does, at sign-out).
    expect(sessions.create).toHaveBeenCalledTimes(2);
    expect(sessions.retire).not.toHaveBeenCalled();
  });

  // prometeo:begin web
  it("ends the session a browser's cookie held before the one it starts", async () => {
    const { service, sessions } = setup({ ...USER, passwordHash });
    sessions.create.mockResolvedValueOnce({ ...REFRESH, client: 'browser' });
    const { session } = await service.signIn(USER.email, 'right password', {
      client: 'browser',
      previousToken: 'previous-token',
    });
    expect(sessions.retire).toHaveBeenCalledWith('previous-token', 'browser', 'sign-in');
    expect(sessions.retire.mock.invocationCallOrder[0]).toBeLessThan(
      sessions.create.mock.invocationCallOrder[0] ?? 0,
    );
    await expect(jwt.verifyAsync(session.accessToken)).resolves.toMatchObject({ cl: 'browser' });
  });

  // prometeo:end web
  it('looks the email up trimmed and lowercased', async () => {
    const { service, findUnique } = setup({ ...USER, passwordHash });
    await service.signIn('  User@Example.COM ', 'right password', { client: 'mobile' });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'user@example.com' } }),
    );
  });

  it('gives one answer for a wrong password and an unknown email', async () => {
    const wrong = setup({ ...USER, passwordHash }).service.signIn(USER.email, 'wrong', {
      client: 'mobile',
    });
    const unknown = setup(null).service.signIn('nobody@example.com', 'whatever', {
      client: 'browser',
    });
    // Both handlers attached at once: either may reject first.
    await Promise.all([
      expect(wrong).rejects.toThrow(new UnauthorizedException('Invalid email or password')),
      expect(unknown).rejects.toThrow(new UnauthorizedException('Invalid email or password')),
    ]);
  });

  it('touches no session when the credentials are wrong', async () => {
    const { service, sessions } = setup({ ...USER, passwordHash });
    await expect(service.signIn(USER.email, 'wrong', { client: 'mobile' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(sessions.create).not.toHaveBeenCalled();
    expect(sessions.retire).not.toHaveBeenCalled();
  });

  it('refreshes by rotating the session: a new pair and the user, as at sign-in', async () => {
    const { service, sessions } = setup(null);
    const { session, refresh } = await service.refresh('old-token', 'mobile');
    expect(sessions.rotate).toHaveBeenCalledWith('old-token', 'mobile');
    expect(refresh.token).toBe(REFRESH.token);
    expect(session).toMatchObject({ sessionId: FAMILY, user: USER });
    await expect(jwt.verifyAsync(session.accessToken)).resolves.toMatchObject({
      sub: USER.id,
      sv: 5,
      cl: 'mobile',
    });
  });

  it('logs out by retiring the session family', async () => {
    const { service, sessions } = setup(null);
    await expect(service.logout('a-token', 'mobile')).resolves.toBeUndefined();
    expect(sessions.retire).toHaveBeenCalledWith('a-token', 'mobile', 'logout');
  });
  // prometeo:begin web

  it("logs a browser out of the sessions it names only, and touches none when it has no cookie's token", async () => {
    const { service, sessions } = setup(null);
    sessions.retireNamed.mockResolvedValueOnce({ retired: false, liveUntil: REFRESH.expiresAt });
    await expect(service.logoutNamed('a-token', [FAMILY])).resolves.toEqual({
      retired: false,
      liveUntil: REFRESH.expiresAt,
    });
    expect(sessions.retireNamed).toHaveBeenCalledWith('a-token', [FAMILY]);
    await service.retirePrevious({ client: 'browser' });
    expect(sessions.retire).not.toHaveBeenCalled();
  });
  // prometeo:end web
});
