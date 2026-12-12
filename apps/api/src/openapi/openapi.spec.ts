import { readFileSync } from 'node:fs';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { configureApp } from '../app.setup.js';
import { buildOpenApiDocument, OPENAPI_JSON_PATH } from './openapi.js';

// Contract drift guard: the committed openapi/api.json (what the web app and
// the mobile app generate their client types from) must match what the
// controllers produce.
// When it fails, run `pnpm contract` at the repository root and commit both
// generated files.
describe('OpenAPI contract', () => {
  let document: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    document = buildOpenApiDocument(app);
  });

  const operations = () =>
    Object.entries(document.paths).flatMap(([path, item]) =>
      Object.values(item)
        .filter((op): op is { responses: Record<string, unknown> } => {
          return typeof op === 'object' && op !== null && 'responses' in op;
        })
        .map((op) => ({ path, op })),
    );

  it('matches the committed openapi/api.json (run `pnpm contract` when this fails)', () => {
    const committed: unknown = JSON.parse(readFileSync(OPENAPI_JSON_PATH, 'utf8'));
    expect(document).toEqual(committed);
  });

  // Every route anyone may call, each with its reason: a new public route is a
  // decision, added here. The auth namespaces (ANONYMOUS_PREFIXES) are
  // anonymous: the clients never send their bearer token there, so a route
  // that needs a session does not belong under them.
  // prometeo:begin web
  // The web app: apps/web/src/auth/middleware.ts.
  // prometeo:end web
  // prometeo:begin mobile
  // The mobile app calls them through publicApi: apps/mobile/src/api/client.ts.
  // prometeo:end mobile
  const PUBLIC_ROUTES = new Set([
    // prometeo:begin web
    // Sign-in, and the session it starts, renews and ends: the web app's
    // (refresh cookie), its sign-up confirmation and invitation acceptance,
    // and its Web Vitals, sent signed in or not.
    'POST /api/auth/sign-in',
    'POST /api/auth/refresh',
    'POST /api/auth/logout',
    'POST /api/auth/sign-ups/confirm',
    'POST /api/auth/invitations/accept',
    'POST /api/telemetry/web-vitals',
    // prometeo:end web
    // prometeo:begin mobile
    // The same for the mobile app (refresh token in the body).
    'POST /api/mobile/auth/sign-in',
    'POST /api/mobile/auth/refresh',
    'POST /api/mobile/auth/logout',
    'POST /api/mobile/auth/sign-ups/confirm',
    'POST /api/mobile/auth/invitations/accept',
    // prometeo:end mobile
    // What the deployment offers, read before anyone signs in.
    'GET /api/auth/capabilities',
    // Asking for an emailed link, and using one: sign-up, password recovery,
    // change of email, invitations.
    'POST /api/auth/sign-ups',
    'POST /api/auth/password-resets',
    'POST /api/auth/password-resets/confirm',
    'POST /api/auth/email-changes/confirm',
    'POST /api/auth/email-changes/revert',
    // The probes.
    'GET /api/health/live',
    'GET /api/health/ready',
  ]);

  const routes = () =>
    Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item)
        .filter(([, op]) => typeof op === 'object' && op !== null && 'responses' in op)
        .map(([method, op]) => ({
          route: `${method.toUpperCase()} ${path}`,
          path,
          bearer: ((op as { security?: Record<string, unknown>[] }).security ?? []).some(
            (requirement) => 'bearer' in requirement,
          ),
        })),
    );

  it('declares the bearer requirement on every route but the listed public ones', () => {
    const unprotected = routes()
      .filter(({ route, bearer }) => !bearer && !PUBLIC_ROUTES.has(route))
      .map(({ route }) => route);
    expect(unprotected).toEqual([]);
  });

  const ANONYMOUS_PREFIXES = [
    // Shared, and the web app's sessions.
    '/api/auth/',
    // prometeo:begin mobile
    '/api/mobile/auth/',
    // prometeo:end mobile
  ];

  it('keeps the auth namespaces anonymous: the clients send no token there', () => {
    const authenticated = routes()
      .filter(
        ({ path, bearer }) =>
          bearer && ANONYMOUS_PREFIXES.some((prefix) => path.startsWith(prefix)),
      )
      .map(({ route }) => route);
    expect(authenticated).toEqual([]);
  });

  // prometeo:begin mobile
  it("documents the browser refusal (403) on every mobile app's route", () => {
    for (const { path, op } of operations()) {
      if (path.startsWith('/api/mobile/')) expect('403' in op.responses, path).toBe(true);
    }
  });

  // prometeo:end mobile
  // prometeo:begin web
  it("never puts a refresh token in a web app's session (docs/adr/0014)", () => {
    const schemas = document.components?.schemas ?? {};
    expect(JSON.stringify(schemas.BrowserSession)).not.toContain('refreshToken');
    const browserRoutes = routes().filter(({ path }) => !path.startsWith('/api/mobile/'));
    for (const { route } of browserRoutes) {
      const [method = '', path = ''] = route.split(' ');
      const operation = (document.paths[path] as Record<string, unknown>)[method.toLowerCase()];
      expect(JSON.stringify(operation), route).not.toContain('#/components/schemas/Session"');
      expect(JSON.stringify(operation), route).not.toContain('refreshToken');
    }
  });

  // prometeo:end web
  it('lists as public only routes that exist and are public', () => {
    const publicOnes = new Set(
      routes()
        .filter(({ bearer }) => !bearer)
        .map(({ route }) => route),
    );
    expect([...PUBLIC_ROUTES].filter((route) => !publicOnes.has(route))).toEqual([]);
  });

  it('keeps every route under /api with a documented success response', () => {
    expect(operations().length).toBeGreaterThan(0);
    for (const { path, op } of operations()) {
      expect(path.startsWith('/api/'), path).toBe(true);
      const statuses = Object.keys(op.responses);
      expect(
        statuses.some((status) => status.startsWith('2')),
        path,
      ).toBe(true);
    }
  });

  it('documents the rate limit on every route except the health probes', () => {
    for (const { path, op } of operations()) {
      expect('429' in op.responses, path).toBe(!path.startsWith('/api/health/'));
    }
  });

  // prometeo:begin mobile
  it('documents the minimum app version (426) on every route except the health probes', () => {
    for (const { path, op } of operations()) {
      expect('426' in op.responses, path).toBe(!path.startsWith('/api/health/'));
    }
  });

  // prometeo:end mobile
  it('names the schemas the app refers to, and every error envelope can list fields', () => {
    const schemas = document.components?.schemas ?? {};
    for (const name of ['User', 'UserPage', 'SessionUser']) {
      expect(schemas, name).toHaveProperty(name);
    }
    // prometeo:begin web
    expect(schemas).toHaveProperty('BrowserSession');
    // prometeo:end web
    // prometeo:begin mobile
    expect(schemas).toHaveProperty('Session');
    // prometeo:end mobile
    expect(schemas.ErrorResponse).toMatchObject({
      properties: { errors: { items: { $ref: '#/components/schemas/FieldError' } } },
    });
    // Every reference resolves.
    const refs = JSON.stringify(document).match(/#\/components\/schemas\/[A-Za-z]+/g) ?? [];
    for (const ref of new Set(refs)) {
      expect(schemas, ref).toHaveProperty(ref.split('/').at(-1) ?? '');
    }
  });
});
