import { describe, expect, it } from 'vitest';
import { Role, SessionClient } from '../../prisma/generated/client.js';
import { ROLES, SESSION_CLIENTS } from './request-user.js';

describe('ROLES', () => {
  it('lists exactly the roles of the database enum', () => {
    expect([...ROLES].sort()).toEqual(Object.values(Role).sort());
  });
});

describe('SESSION_CLIENTS', () => {
  it('lists exactly the clients of the database enum', () => {
    expect([...SESSION_CLIENTS].sort()).toEqual(Object.values(SessionClient).sort());
  });
});
