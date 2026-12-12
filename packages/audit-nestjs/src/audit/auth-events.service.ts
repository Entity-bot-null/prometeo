import { Injectable } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import type { AuditTx } from './host.js';

// The product API's authentication events (its src/auth/auth-events.ts, a
// port that records nothing by default), recorded as the base catalog's
// auth.session.* events. `pnpm connector add` provides this class as the
// API's AUTH_EVENTS in a project created from Prometeo (src/auth/auth.module.ts);
// a project without that port never calls it. The shapes below are the
// port's, declared here so the connector needs nothing more of the project:
// the project's typecheck holds them to its own (the provider's factory
// answers an AuthEvents).

/** The client a session belongs to (the product API's SessionClient). */
export type AuthEventClient = 'browser' | 'mobile';

export interface SignedIn {
  userId: string;
  client: AuthEventClient;
  /** The session family's id: not recorded (the catalog has no field for it). */
  sessionId: string;
  method: 'password' | 'mfa' | 'sign_up' | 'invitation';
}

export type SignInFailed =
  | { reason: 'unknown_account'; client: AuthEventClient; email: string }
  | {
      reason: 'wrong_password' | 'password_changed';
      client: AuthEventClient;
      userId: string;
    };

export interface SignedOut {
  userId: string;
  client: AuthEventClient;
  sessionId: string;
}

/** A refused sign-in's reason, as Audit Hub's rules know it: one code for both wrong credentials. */
const FAILURE_REASONS: Record<SignInFailed['reason'], string> = {
  unknown_account: 'invalid_credentials',
  wrong_password: 'invalid_credentials',
  password_changed: 'credentials_changed',
};

/**
 * Sign-ins and sign-outs, recorded in the transaction of the session they
 * start or end (AuditService.record: they reach Audit Hub if it commits);
 * a refused sign-in in a transaction of its own (recordAlone: never a 500
 * for the queue). The request's address, route and client come from the
 * request being handled (AuditScopeInterceptor): TRUST_PROXY decides the
 * address. An email is sent only as its pseudonym.
 */
@Injectable()
export class AuditAuthEvents {
  constructor(private readonly audit: AuditService) {}

  async signedIn(tx: AuditTx, event: SignedIn): Promise<void> {
    await this.audit.record(tx, {
      action: 'auth.session.signed_in',
      actor: { type: 'user', id: event.userId },
      details: { method: event.method },
    });
  }

  async signInFailed(event: SignInFailed): Promise<void> {
    await this.audit.recordAlone({
      action: 'auth.session.sign_in_failed',
      outcome: 'failure',
      reason: FAILURE_REASONS[event.reason],
      actor:
        event.reason === 'unknown_account'
          ? { type: 'anonymous', email: event.email }
          : { type: 'user', id: event.userId },
      status: 401,
    });
  }

  async signedOut(tx: AuditTx, event: SignedOut): Promise<void> {
    await this.audit.record(tx, {
      action: 'auth.session.signed_out',
      actor: { type: 'user', id: event.userId },
    });
  }
}
