import type { components } from '../api/client';

// Shapes come from the generated contract: a browser's session body (sign-in,
// refresh, a confirmation, an acceptance, a password change), which never
// carries the refresh token: that is an httpOnly cookie
// (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md).
export type AuthSession = components['schemas']['BrowserSession'];
export type AuthUser = AuthSession['user'];
export type Role = AuthUser['role'];

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated';

export type AuthState =
  | { status: 'loading'; user: null }
  // signedOut: the user signed out on this page; 'failed' when the server
  // could not be reached to end the session (the sign-in page offers a retry);
  // 'deleted' when the account was deleted from this page.
  | { status: 'anonymous'; user: null; signedOut?: 'done' | 'failed' | 'deleted' }
  | { status: 'authenticated'; user: AuthUser };
