// Account roles, least to most privileged. The database enum (Role in
// prisma/schema.prisma) must list the same values; a unit spec checks it.
export const ROLES = ['member', 'admin'] as const;

export type Role = (typeof ROLES)[number];

// The clients a session belongs to (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md):
// a browser, whose refresh token is an httpOnly cookie, or the mobile app,
// which keeps it in secure storage and sends it in the body. The database
// enum (SessionClient in prisma/schema.prisma) must list the same values; a
// unit spec checks it.
export const SESSION_CLIENTS = ['browser', 'mobile'] as const;

export type SessionClient = (typeof SESSION_CLIENTS)[number];

/** The authenticated caller, as the access token describes it. */
export interface RequestUser {
  id: string;
  role: Role;
  /** The client whose session minted the access token (claim cl). */
  client: SessionClient;
}
