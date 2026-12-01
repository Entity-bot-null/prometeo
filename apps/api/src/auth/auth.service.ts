import { Injectable, type OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { SessionClient } from '../common/types/request-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ACCESS_TOKEN_TTL_SEC, normalizeEmail } from './auth.constants.js';
import type { AccessTokenPayload, AuthUser } from './dto/auth.schemas.js';
import { checkPassword, dummyPasswordHash } from './password.js';
import {
  type IssuedSession,
  type RetireOutcome,
  SessionsService,
  type StartedSession,
} from './sessions.service.js';

/**
 * A session that just started or was renewed, whatever the client: what goes
 * in every client's response body, and the refresh token apart. Each client's
 * controller decides where the token goes (a browser's cookie, the app's body:
 * docs/adr/0014-one-api-for-browser-and-mobile-sessions.md); nothing here
 * puts it in a body.
 */
export interface SignInResult {
  session: {
    accessToken: string;
    /** Seconds until the access token expires. */
    expiresIn: number;
    /** The session family's id, the same across refreshes: not a credential. */
    sessionId: string;
    user: AuthUser;
  };
  /** The refresh token, for the client's own transport only. */
  refresh: IssuedSession;
}

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sessions: SessionsService,
  ) {}

  // The dummy hash is built at boot: built on first use, the first sign-in with
  // an unknown email after every start would pay a hash on top of the verify,
  // a timing signal that the account does not exist. A failure here is retried
  // on first use instead of stopping the boot.
  async onModuleInit(): Promise<void> {
    await dummyPasswordHash().catch(() => undefined);
  }

  // One answer for an unknown email and a wrong password, in the same time
  // (an unknown email is checked against a dummy hash): the response never
  // reveals whether an account exists. Every sign-in starts its own family.
  // A device that had a session ends it with a logout first; a browser hands
  // the session its cookie held (previousToken), which ends here: one family
  // per browser, and a stale token presented here after its rotation is
  // reported as theft like at refresh.
  async signIn(
    email: string,
    password: string,
    client: SessionClient,
    previousToken?: string,
  ): Promise<SignInResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true, email: true, name: true, role: true, passwordHash: true },
    });
    const valid = await checkPassword(user?.passwordHash ?? (await dummyPasswordHash()), password);
    if (!user || !valid) throw new UnauthorizedException('Invalid email or password');
    const { passwordHash, ...authUser } = user;
    await this.retirePrevious(client, previousToken);
    return this.sessionFor(authUser, await this.sessions.create(authUser.id, passwordHash, client));
  }

  async refresh(token: string, client: SessionClient): Promise<SignInResult> {
    const { user, session } = await this.sessions.rotate(token, client);
    return this.sessionFor(user, session);
  }

  /** `only`: the sessions this logout ends; any other one is left alone (SessionsService.retire). */
  logout(token: string, client: SessionClient, only?: readonly string[]): Promise<RetireOutcome> {
    return this.sessions.retire(token, client, 'logout', only);
  }

  /**
   * Ends the session a browser's cookie held before one that starts now (a
   * sign-in, a sign-up's confirmation, an accepted invitation): one family
   * per browser. The app has no such token: each of its sign-ins is a family.
   */
  async retirePrevious(client: SessionClient, previousToken: string | undefined): Promise<void> {
    if (previousToken !== undefined) await this.sessions.retire(previousToken, client, 'sign-in');
  }

  // The access token carries the id, the role, the securityVersion and the
  // client, read fresh from the database at sign-in and at every refresh: a
  // role change applies at the next refresh, at most ACCESS_TOKEN_TTL_SEC
  // later; a new password at once (the guard compares the securityVersion).
  // Also used by the account flows that start a session (a sign-up's
  // confirmation, an accepted invitation, a password change).
  async sessionFor(user: AuthUser, session: StartedSession): Promise<SignInResult> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      role: user.role,
      sv: session.securityVersion,
      cl: session.client,
    };
    const { securityVersion: _version, ...refresh } = session;
    return {
      session: {
        accessToken: await this.jwt.signAsync(payload),
        expiresIn: ACCESS_TOKEN_TTL_SEC,
        sessionId: session.familyId,
        user,
      },
      refresh,
    };
  }
}
