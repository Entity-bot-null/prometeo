import { randomBytes, randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { errorSummary } from '../common/logging/error-summary.js';
import { sha256Hex } from '../common/utils/sha256.js';
import type { SessionClient } from '../common/types/request-user.js';
import { Prisma } from '../prisma/generated/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  REFRESH_FAMILY_MAX_AGE_SEC,
  REFRESH_REUSE_LEEWAY_SEC,
  REFRESH_TOKEN_TTL_SEC,
  SESSION_SWEEP_INTERVAL_SEC,
} from './auth.constants.js';
import {
  AUTH_EVENTS,
  type AuthEvents,
  type AuthEventsTx,
  noAuthEvents,
  type SignInMethod,
} from './auth-events.js';
import type { AuthUser } from './dto/auth.schemas.js';

/**
 * A new refresh token: the app receives it once, in a response body; a
 * browser, in its httpOnly cookie.
 */
export interface IssuedSession {
  token: string;
  expiresAt: Date;
  /**
   * The session's id, the same across rotations (its refresh token family).
   * Not a credential: a browser names it to end only this session (retire).
   */
  familyId: string;
  /** The client the session belongs to: the only one its tokens work for. */
  client: SessionClient;
}

/** A new session, with the account's securityVersion read under its lock: the access token carries it. */
export interface StartedSession extends IssuedSession {
  securityVersion: number;
}

// Refresh tokens are 32 random bytes. The client holds the token, the
// database only its SHA-256: a leaked table cannot be replayed, and since the
// token has full entropy a plain hash is enough (no secret, exact lookup).
export function hashRefreshToken(token: string): string {
  return sha256Hex(token);
}

const newToken = (): string => randomBytes(32).toString('base64url');
const invalidSession = (): UnauthorizedException =>
  new UnauthorizedException('Invalid or expired session');

// Sliding expiry, never past the family's absolute end.
const expiryWithin = (familyExpiresAt: Date, now: number): Date =>
  new Date(Math.min(now + REFRESH_TOKEN_TTL_SEC * 1000, familyExpiresAt.getTime()));

// prometeo:begin web
// Two refreshes with the same cookie within seconds (two tabs, a retry after a
// lost response) are a browser's race, not a theft: the loser is told no
// without touching the session or the cookie the winner just set.
export class RefreshRaceLostException extends UnauthorizedException {
  constructor() {
    super('Refresh token already rotated, retry with the current one');
  }
}

/**
 * What a browser's logout that names its sessions did (retireNamed): it
 * retires a family it names; one it does not name is left alone, and
 * `liveUntil` says that family is a live session (its expiry), one started
 * meanwhile.
 */
export type RetireOutcome = { retired: true } | { retired: false; liveUntil?: Date };

// prometeo:end web
type Tx = Prisma.TransactionClient;

// Every session transaction takes the user's row lock, then reads again what
// it is about to change: once the lock is granted, each statement must see
// what the transaction it waited for committed. That is READ COMMITTED,
// PostgreSQL's default, pinned here: under a stricter default set on the
// database or the role (REPEATABLE READ, SERIALIZABLE), the second read would
// see the snapshot from before the wait, and a renewal that waited for
// another would fail with a serialization error (500) instead of seeing it.
const SESSION_TRANSACTION = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

type RotateOutcome =
  | { user: AuthUser; session: StartedSession }
  | { error: 'invalid' }
  // prometeo:begin web
  | { error: 'race' }
  // prometeo:end web
  | { error: 'reuse'; userId: string }
  | { error: 'wrong-client'; userId: string; owner: SessionClient };

/** A session presented again after its rotation (rotate's read of it). */
interface Rotated {
  userId: string;
  familyId: string;
  familyExpiresAt: Date;
  // prometeo:begin mobile
  /** The session its rotation started. */
  replacedBy: { id: string; revokedAt: Date | null } | null;
  // prometeo:end mobile
}

/** What ending a family under its user's lock found (retire). */
interface EndedFamily {
  userId: string;
  owner: SessionClient;
  familyId: string;
  reused: boolean;
  /** Sessions of the family it revoked: none when it had ended already. */
  revoked: number;
}

// Sessions follow the refresh token rotation pattern with family revocation
// (OAuth 2.0 Security BCP, RFC 9700): every refresh token works once; a
// sign-in starts a family; a token presented again after its rotation is the
// signature of theft and ends its whole family. A family belongs to the
// client that started it (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md):
// a token presented by the other client (a browser's in a body, the app's in
// a cookie) was taken out of its client, and ends its family too. Within
// REFRESH_REUSE_LEEWAY_SEC of a rotation, each client has its exception:
// prometeo:begin mobile
//   - mobile: a phone's renewal loses its answer to a dropped connection. The
//     token presented again while the successor that rotation created was
//     never used is that renewal retried: it gets a new pair, and the
//     successor nobody received is revoked and marked superseded; should it
//     ever be presented, two clients hold the family, which ends
//     (docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md);
// prometeo:end mobile
// prometeo:begin web
//   - browser: two tabs share one cookie jar and may refresh at once. The
//     loser is answered RefreshRaceLostException (401) and nothing changes:
//     the winner's cookie is already in the jar. A new pair would sign the
//     browser out, as the jar may keep the answer that lands last.
// prometeo:end web
// Every change to a user's sessions takes that user's row lock first, so
// rotations, logouts and revocations of one user never interleave.
@Injectable()
export class SessionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionsService.name);
  private sweepTimer: NodeJS.Timeout | undefined;

  constructor(
    private readonly prisma: PrismaService,
    // Sign-ins and sign-outs, reported in the transactions that make them.
    @Inject(AUTH_EVENTS) private readonly events: AuthEvents = noAuthEvents,
  ) {}

  // Expired rows are dead weight: swept at boot, then on an interval that
  // never keeps the process alive.
  async onModuleInit(): Promise<void> {
    await this.sweep();
    this.sweepTimer = setInterval(
      () => void this.sweep(),
      SESSION_SWEEP_INTERVAL_SEC * 1000,
    ).unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.sweepTimer);
  }

  // Starts a new family (a sign-in) for `client`. `verifiedPasswordHash` is the
  // hash the caller checked the password against: if it changed since (a
  // password change and revokeAll ran in between), no session is created, so
  // a sign-in with the old password can never outlive the revocation. With
  // `signIn`, how the person signed in: reported as a sign-in
  // (AuthEvents.signedIn) in the transaction that creates the session; a
  // session that only replaces the caller's own (a password change) is not one.
  async create(
    userId: string,
    verifiedPasswordHash: string,
    client: SessionClient,
    signIn?: SignInMethod,
  ): Promise<StartedSession> {
    const token = newToken();
    const familyId = randomUUID();
    const { expiresAt, securityVersion } = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { passwordHash: true, securityVersion: true },
      });
      if (user?.passwordHash !== verifiedPasswordHash) {
        throw new UnauthorizedException('Invalid email or password');
      }
      const now = Date.now();
      const familyExpiresAt = new Date(now + REFRESH_FAMILY_MAX_AGE_SEC * 1000);
      const sessionExpiresAt = expiryWithin(familyExpiresAt, now);
      await tx.session.create({
        data: {
          userId,
          client,
          familyId,
          familyExpiresAt,
          tokenHash: hashRefreshToken(token),
          expiresAt: sessionExpiresAt,
        },
      });
      if (signIn !== undefined) {
        await this.events.signedIn(tx, { userId, client, sessionId: familyId, method: signIn });
      }
      return { expiresAt: sessionExpiresAt, securityVersion: user.securityVersion };
    }, SESSION_TRANSACTION);
    return { token, expiresAt, familyId, client, securityVersion };
  }

  // Single use: a valid token is revoked as rotated and replaced by a
  // successor in the same family. Presented again within the reuse window, it
  // is a retried renewal (mobile, with its successor still unused) or a race
  // (browser): see the class comment. Otherwise someone else holds a copy, and
  // the family ends; so does a token presented by the other client.
  async rotate(
    token: string,
    client: SessionClient,
  ): Promise<{ user: AuthUser; session: StartedSession }> {
    const tokenHash = hashRefreshToken(token);
    const outcome = await this.prisma.$transaction(async (tx): Promise<RotateOutcome> => {
      const found = await tx.session.findUnique({ where: { tokenHash }, select: { userId: true } });
      if (!found) return { error: 'invalid' };
      await lockUser(tx, found.userId);
      // Re-read under the lock: logout or another rotation may have changed it.
      const current = await tx.session.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: { id: true, email: true, name: true, role: true, securityVersion: true },
          },
          // prometeo:begin mobile
          replacedBy: { select: { id: true, revokedAt: true } },
          // prometeo:end mobile
        },
      });
      if (!current) return { error: 'invalid' };

      const now = Date.now();
      // Another client's token: taken out of the client it was issued to.
      // Returned, not thrown, so the revocation commits.
      if (current.client !== client) {
        await revokeFamily(tx, current.familyId, now);
        return { error: 'wrong-client', userId: current.userId, owner: current.client };
      }
      // prometeo:begin mobile
      // A successor a retried renewal replaced: whoever holds it is a second
      // client of the family. Returned, not thrown, so the revocation commits.
      if (current.superseded) {
        await revokeFamily(tx, current.familyId, now);
        return { error: 'reuse', userId: current.userId };
      }
      // prometeo:end mobile
      if (current.revokedAt) {
        // Revoked by a logout or a theft response: dead, nothing to learn.
        if (!current.rotated) return { error: 'invalid' };
        const withinWindow = now - current.revokedAt.getTime() <= REFRESH_REUSE_LEEWAY_SEC * 1000;
        const again = await this.presentedAgain(tx, current, client, withinWindow, now);
        if (again !== undefined) return again;
      } else if (current.expiresAt.getTime() <= now) {
        return { error: 'invalid' };
      }

      const next = newToken();
      const expiresAt = expiryWithin(current.familyExpiresAt, now);
      const created = await tx.session.create({
        data: {
          userId: current.userId,
          client: current.client,
          familyId: current.familyId,
          familyExpiresAt: current.familyExpiresAt,
          tokenHash: hashRefreshToken(next),
          expiresAt,
        },
        select: { id: true },
      });
      // A retry keeps the first rotation's time: the window never stretches.
      await tx.session.update({
        where: { id: current.id },
        data: {
          revokedAt: current.revokedAt ?? new Date(now),
          rotated: true,
          replacedById: created.id,
        },
      });
      const { securityVersion, ...user } = current.user;
      return {
        user,
        session: {
          token: next,
          expiresAt,
          familyId: current.familyId,
          client: current.client,
          securityVersion,
        },
      };
    }, SESSION_TRANSACTION);

    if ('error' in outcome) {
      // prometeo:begin web
      if (outcome.error === 'race') {
        this.logger.debug('Refresh race lost: the token was rotated moments ago');
        throw new RefreshRaceLostException();
      }
      // prometeo:end web
      if (outcome.error === 'reuse') this.logReuse(outcome.userId, 'refresh');
      if (outcome.error === 'wrong-client') {
        this.logWrongClient(outcome.userId, outcome.owner, client, 'refresh');
      }
      throw invalidSession();
    }
    return outcome;
  }

  // A token presented again after its rotation (rotate): within the reuse
  // window, each client's exception (the class comment); otherwise, or past
  // it, reuse, and its family ends. Undefined: rotate the token again.
  private async presentedAgain(
    tx: Tx,
    current: Rotated,
    client: SessionClient,
    withinWindow: boolean,
    now: number,
  ): Promise<RotateOutcome | undefined> {
    // prometeo:begin web
    // A browser's race: answered, nothing changed.
    if (client === 'browser' && withinWindow) return { error: 'race' };
    // prometeo:end web
    // prometeo:begin mobile
    // The app's renewal whose answer was lost: its successor was never used.
    const successor = current.replacedBy;
    const successorRevokedAt = successor?.revokedAt;
    if (client === 'mobile' && withinWindow && successor !== null && successorRevokedAt === null) {
      // A family ends at its end whatever the activity, a retry included:
      // expiryWithin would only clamp the successor's expiry, and the retry
      // would still get a fresh access token past it.
      if (current.familyExpiresAt.getTime() <= now) return { error: 'invalid' };
      // Replaced, and marked so a late use of it reads as reuse.
      await tx.session.update({
        where: { id: successor.id },
        data: { revokedAt: new Date(now), superseded: true },
      });
      this.logger.debug('Renewal retried within the reuse window: its unused successor replaced');
      return undefined;
    }
    // prometeo:end mobile
    // Returned, not thrown, so the revocation commits.
    await revokeFamily(tx, current.familyId, now);
    return { error: 'reuse', userId: current.userId };
  }

  // Logout, and a browser's sign-in over the session it had: ends the family
  // of the presented token, whatever its state. Presenting a token rotated
  // earlier than the reuse window (or a superseded one) is also reported as
  // theft, naming where it was caught; so is a token of the other client.
  // Idempotent; an unknown token is a no-op. A logout that ends a live
  // session of its own client is reported as a sign-out (signedOut).
  async retire(token: string, client: SessionClient, during: 'sign-in' | 'logout'): Promise<void> {
    const ended = await this.prisma.$transaction(async (tx) => {
      const current = await lockedSession(tx, hashRefreshToken(token));
      if (current === null) return null;
      const family = await endFamily(tx, current, Date.now());
      if (during === 'logout') await this.reportSignOut(tx, family, client);
      return family;
    }, SESSION_TRANSACTION);
    if (ended !== null) this.logEnded(ended, client, during);
  }

  // prometeo:begin web
  // A browser's logout that names the sessions it ends (one it started and
  // discarded after a sign-out it raced, a retried sign-out): the cookie's
  // family ends only when it is one of them, so a session started meanwhile
  // is left alone. A token of the other client ends whatever the names say.
  async retireNamed(token: string, only: readonly string[]): Promise<RetireOutcome> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const current = await lockedSession(tx, hashRefreshToken(token));
      if (current === null) return { retired: false as const };
      const now = Date.now();
      if (current.client === 'browser' && !only.includes(current.familyId)) {
        const live = current.revokedAt === null && current.expiresAt.getTime() > now;
        return { retired: false as const, ...(live && { liveUntil: current.expiresAt }) };
      }
      const ended = await endFamily(tx, current, now);
      await this.reportSignOut(tx, ended, 'browser');
      return { retired: true as const, ended };
    }, SESSION_TRANSACTION);
    if (!outcome.retired) return outcome;
    this.logEnded(outcome.ended, 'browser', 'logout');
    return { retired: true };
  }

  // prometeo:end web
  /** Ends every session of a user at once (password change, account lock). */
  async revokeAll(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }, SESSION_TRANSACTION);
  }

  /** Deletes rows past their own expiry; revoked ones are kept until then. */
  async sweep(now: number = Date.now()): Promise<number> {
    try {
      const { count } = await this.prisma.session.deleteMany({
        where: { expiresAt: { lt: new Date(now) } },
      });
      if (count > 0) this.logger.log(`Swept ${count} expired sessions`);
      return count;
    } catch (error) {
      this.logger.warn(`Session sweep failed: ${errorSummary(error)}`);
      return 0;
    }
  }

  // A sign-out is its own client ending a session that was live: a stolen or
  // reused token presented at a logout is reported as such in the logs
  // (logEnded), and a retried logout finds nothing left to end.
  private async reportSignOut(
    tx: AuthEventsTx,
    ended: EndedFamily,
    client: SessionClient,
  ): Promise<void> {
    if (ended.owner !== client || ended.reused || ended.revoked === 0) return;
    await this.events.signedOut(tx, {
      userId: ended.userId,
      client,
      sessionId: ended.familyId,
    });
  }

  private logEnded(ended: EndedFamily, client: SessionClient, during: 'sign-in' | 'logout'): void {
    if (ended.owner !== client) this.logWrongClient(ended.userId, ended.owner, client, during);
    else if (ended.reused) this.logReuse(ended.userId, during);
  }

  private logReuse(userId: string, during: 'refresh' | 'sign-in' | 'logout'): void {
    this.logger.warn(
      `Refresh token reuse for user ${userId} (at ${during}): its session family was revoked`,
    );
  }

  private logWrongClient(
    userId: string,
    owner: SessionClient,
    presenter: SessionClient,
    during: 'refresh' | 'sign-in' | 'logout',
  ): void {
    this.logger.warn(
      `Refresh token of a ${owner} session presented by a ${presenter} client for user ${userId} (at ${during}): its session family was revoked`,
    );
  }
}

// Serializes every session change of one user (see the class comment), and
// every account change (a new password, a reset, a deletion): they lock the
// same row. Exported for those, which revoke sessions in their own transaction.
export async function lockUser(tx: Tx, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

/** Ends every session of a user, inside a transaction that holds the user's lock. */
export async function revokeSessionsLocked(
  tx: Tx,
  userId: string,
  now = Date.now(),
): Promise<void> {
  await tx.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date(now) },
  });
}

/** A session by its token's hash, read again under its user's lock; null when unknown. */
async function lockedSession(tx: Tx, tokenHash: string) {
  const found = await tx.session.findUnique({ where: { tokenHash }, select: { userId: true } });
  if (!found) return null;
  await lockUser(tx, found.userId);
  return tx.session.findUnique({ where: { tokenHash } });
}

/** Ends the family of a session read under its user's lock: what a logout found. */
async function endFamily(
  tx: Tx,
  current: {
    userId: string;
    client: SessionClient;
    familyId: string;
    rotated: boolean;
    revokedAt: Date | null;
    superseded: boolean;
  },
  now: number,
): Promise<EndedFamily> {
  const revoked = await revokeFamily(tx, current.familyId, now);
  return {
    userId: current.userId,
    owner: current.client,
    familyId: current.familyId,
    reused: isReuse(current, now),
    revoked,
  };
}

/**
 * Whether presenting a session's token now is reuse: rotated earlier than the
 * reuse window, or a successor a retried renewal replaced (superseded).
 */
function isReuse(
  session: { rotated: boolean; revokedAt: Date | null; superseded: boolean },
  now: number,
): boolean {
  // prometeo:begin mobile
  if (session.superseded) return true;
  // prometeo:end mobile
  return (
    session.rotated &&
    session.revokedAt !== null &&
    now - session.revokedAt.getTime() > REFRESH_REUSE_LEEWAY_SEC * 1000
  );
}

/** Ends every session of a family still live; answers how many. */
async function revokeFamily(tx: Tx, familyId: string, now: number): Promise<number> {
  const { count } = await tx.session.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date(now) },
  });
  return count;
}
