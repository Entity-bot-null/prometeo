import type { SessionClient } from '../common/types/request-user.js';
import type { Prisma } from '../prisma/generated/client.js';

// What the authentication flows report as they happen: a sign-in that
// started a session, one that was refused, a sign-out. A port, not a feature:
// the API records nothing by default (noAuthEvents below), and something
// that wants them (an audit log) provides AUTH_EVENTS in AuthModule instead.
// prometeo:begin audit
// Audit Hub's connector does, once installed
// (docs/audit/connection-guide.md#integration-points).
// prometeo:end audit
// Every kind of session reports them, each naming its client
// (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md). The request
// that caused an event (its address, its route) is the receiver's to read
// from its own request context: these events carry no request.

/** The transaction an event joins: it commits with the change it reports, or not at all. */
export type AuthEventsTx = Prisma.TransactionClient;

/** How the session started: a password sign-in, a sign-up's confirmation, an accepted invitation. */
export type SignInMethod = 'password' | 'sign_up' | 'invitation';

export interface SignedInEvent {
  userId: string;
  client: SessionClient;
  /** The session family's id (not a credential). */
  sessionId: string;
  method: SignInMethod;
}

/**
 * A refused password sign-in. Never the password; the email only for an
 * address no account has (there is no account to name), as the person typed
 * it, normalized: a receiver that keeps it turns it into a pseudonym first.
 */
export type SignInFailedEvent =
  | { reason: 'unknown_account'; client: SessionClient; email: string }
  /** The password does not match. */
  | { reason: 'wrong_password'; client: SessionClient; userId: string }
  /** The password matched one that changed while the session was being started. */
  | { reason: 'password_changed'; client: SessionClient; userId: string };

/** A session its own client ended (a logout): not a theft response, not an expiry. */
export interface SignedOutEvent {
  userId: string;
  client: SessionClient;
  sessionId: string;
}

export interface AuthEvents {
  /** In the transaction that creates the session: a rolled back sign-in reports nothing. */
  signedIn(tx: AuthEventsTx, event: SignedInEvent): Promise<void>;
  /**
   * Before the refusal is answered, outside any transaction (nothing is
   * written). Must not throw for an outage: the answer stays a 401.
   */
  signInFailed(event: SignInFailedEvent): Promise<void>;
  /** In the transaction that ends the session family. */
  signedOut(tx: AuthEventsTx, event: SignedOutEvent): Promise<void>;
}

/** AuthModule's provider of AuthEvents. */
export const AUTH_EVENTS = Symbol('AUTH_EVENTS');

/** The default: nothing is reported anywhere. */
export const noAuthEvents: AuthEvents = {
  signedIn: () => Promise.resolve(),
  signInFailed: () => Promise.resolve(),
  signedOut: () => Promise.resolve(),
};
