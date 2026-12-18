# How-to recipes

Step-by-step instructions for the changes you make most often, grouped by the part of the project
they change. Each recipe names the files to edit and the checks that prove the change works.

Contents, by the part of the project each recipe changes:
<!-- prometeo:begin api -->

- [The product API](#the-product-api)
  - [Add a table or a column](#add-a-table-or-a-column)
  - [Add an API module (a new resource)](#add-an-api-module)
  - [Add an endpoint to an existing module](#add-an-endpoint-to-an-existing-module)
  - [Change the API contract](#change-the-api-contract)
  - [Add a role](#add-a-role)
  - [Cache a read](#cache-a-read)
  - [Call an external service](#call-an-external-service)
  - [Run a job on one instance, or process a message once](#run-a-job-on-one-instance-or-process-a-message-once)
  - [Send an email](#send-an-email)
  - [Add a metric and an alert](#add-a-metric-and-an-alert)

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- [The web app](#the-web-app)
  - [Add a screen to the web app](#add-a-screen-to-the-web-app)
  - [Add a browser end-to-end test](#add-a-browser-end-to-end-test)

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- [The mobile app](#the-mobile-app)
  - [Add a screen to the mobile app](#add-a-screen-to-the-mobile-app)
  - [Send a push notification](#send-a-push-notification)
  - [Add a deep link](#add-a-deep-link)
  - [Ask for a permission or add a native module](#ask-for-a-permission-or-add-a-native-module)
  - [Ship code behind a feature flag](#ship-code-behind-a-feature-flag)
  - [Track an analytics event](#track-an-analytics-event)
  - [Add an end-to-end flow](#add-an-end-to-end-flow)

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

- [The landing](#the-landing)
  - [Change the landing: a text, a section, a page, a language](#change-the-landing)
  - [The clients on the landing: the web app, the mobile app or both](#the-clients-on-the-landing)

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

- [Audit Hub](#audit-hub)
  - [Run Audit Hub locally](#run-audit-hub-locally)
  - [Change Audit Hub's API or panel](#change-audit-hubs-api-or-panel)
  - [Add an Audit Hub setting](#add-an-audit-hub-setting)
  - [Tune a detection rule](#tune-a-detection-rule)
  - [Connect a product to Audit Hub](#connect-a-product-to-audit-hub)
  - [Record a new action](#record-a-new-action)

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- [The portfolio site](#the-portfolio-site)
  - [Change the portfolio site: a text, a project, the look, a language](#change-the-portfolio-site)

<!-- prometeo:end site -->

- [Every project](#every-project)
  - [Add a dependency](#add-a-dependency)
  - [Add an environment variable](#add-an-environment-variable)
    <!-- prometeo:begin api,audit -->
  - [Run with or without Redis](#run-with-or-without-redis)
  - [Turn on error tracking](#turn-on-error-tracking)
  - [Turn on tracing and metrics](#turn-on-tracing-and-metrics)
    <!-- prometeo:end api,audit -->
  - [Pull changes from the team](#pull-changes-from-the-team)
  - [Raise coverage thresholds or a budget](#raise-coverage-thresholds-or-a-budget)
  - [Add another app or a background worker](#add-another-app-or-a-background-worker)

When something fails along the way, see [troubleshooting.md](troubleshooting.md).
<!-- prometeo:begin api -->

## The product API

The product API (`apps/api`) is a NestJS application on PostgreSQL, through Prisma. It ships
identity only: accounts, sessions, invitations and what supports them. Every feature of your product
is a module you add. Zod schemas are the single source for validation, the contract and the types.
`users/` is the reference for a resource with roles. Deploying, rolling back and rotating secrets
are operations, not recipes: [deploy-vps.md](deploy-vps.md#operations) and
[security.md](security.md#secret-rotation).

The examples build `notes`, a feature this project does not have: a short text that belongs to one
user. Write your own feature in its place, with its own names.

### Add a table or a column

1. Edit `apps/api/prisma/schema.prisma` following [database.md](database.md#conventions): a UUIDv7
   key, `Timestamptz(3)` dates, snake_case names, an index for every foreign key and for the queries
   you will run, a deliberate `onDelete`.

   ```prisma
   model User {
     // ... existing fields
     notes Note[]
   }

   // A short text that belongs to one user.
   model Note {
     id        String   @id @default(uuid(7)) @db.Uuid
     ownerId   String   @map("owner_id") @db.Uuid
     title     String
     body      String   @default("")
     createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
     updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

     owner User @relation(fields: [ownerId], references: [id], onDelete: Cascade)

     // Serves "the notes of one owner, newest first".
     @@index([ownerId, createdAt])
     @@map("notes")
   }
   ```

2. Create the migration, apply it and regenerate the client in one command, with the database
   running (`pnpm services:up`):

   ```sh
   pnpm db:migrate --app api --name add_notes
   ```

   `--app api` picks the product API's database; it is required only when the project also has
   Audit Hub's. Without `--name` the command asks for one. Use snake_case names that say what
   changes.

3. Review `apps/api/prisma/migrations/<timestamp>_add_notes/migration.sql`: locks on big tables,
   defaults, `DROP` statements. A column that existing rows cannot fill needs a default or the
   [expand and contract](database.md#expand-and-contract) steps. A contract step (a drop, a rename,
   a column made required, a required relation to an existing model without `onDelete: Cascade`)
   needs `-- contract: <why it is safe now>` right above it, or the commit and CI stop
   (`scripts/check-migrations.mjs`).
4. Commit the schema and the migration folder together with the code that uses them. Never edit a
   migration that is already on `main`: the migration image refuses a database that applied an
   earlier text of it (`apps/api/scripts/migrate-deploy.mjs` compares their checksums).
5. If the development accounts need data in the new table, extend `apps/api/src/seed/seed.ts`. Keep
   it idempotent: upsert on a unique key.
6. The running version keeps working on the new schema, and so does the previous one, which a
   rollback runs there: add, never drop or rename in the same release
   ([database.md](database.md#expand-and-contract)).

### Add an API module

A module is a folder in `apps/api/src/<name>/` with its schemas, service, controller, module and
tests. The example below is the `notes` resource: every route needs a signed-in user, and each user
sees only their own notes.

**1. Schemas** (`dto/note.schemas.ts`): the input and output shapes. `.meta({ id })` names a shape
in the contract, so the clients' generated types can refer to it.

```ts
import { z } from 'zod';
import { pageOf } from '../../common/pagination.js';

// What the API answers about a note (output).
export const NoteSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    body: z.string(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'Note' });
export type NoteResponse = z.infer<typeof NoteSchema>;

export const NotePageSchema = pageOf(NoteSchema).meta({ id: 'NotePage' });

// What a client may send (input): trimmed, bounded, defaults applied.
export const CreateNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().max(10_000).default(''),
});
export type CreateNoteDto = z.infer<typeof CreateNoteSchema>;

// Every query selects exactly the documented fields.
export const NOTE_SELECT = {
  id: true,
  title: true,
  body: true,
  createdAt: true,
  updatedAt: true,
} as const;
```

**2. Service** (`notes.service.ts`): the rules and the queries. Ownership goes **in the query**.

```ts
import { Injectable, NotFoundException } from '@nestjs/common';
import type { PageQuery } from '../common/pagination.js';
import type { RequestUser } from '../common/types/request-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type CreateNoteDto, NOTE_SELECT } from './dto/note.schemas.js';

@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(owner: RequestUser, { limit, offset }: PageQuery) {
    const where = { ownerId: owner.id };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.note.findMany({
        where,
        select: NOTE_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: offset,
      }),
      this.prisma.note.count({ where }),
    ]);
    return { items, total };
  }

  create(owner: RequestUser, data: CreateNoteDto) {
    return this.prisma.note.create({ data: { ...data, ownerId: owner.id }, select: NOTE_SELECT });
  }

  // Ownership lives in the query: another user's note is "not found",
  // exactly like a missing one.
  async findOwned(owner: RequestUser, id: string) {
    const note = await this.prisma.note.findFirst({
      where: { id, ownerId: owner.id },
      select: NOTE_SELECT,
    });
    if (!note) throw new NotFoundException('Note not found');
    return note;
  }

  async remove(owner: RequestUser, id: string): Promise<void> {
    const { count } = await this.prisma.note.deleteMany({ where: { id, ownerId: owner.id } });
    if (count === 0) throw new NotFoundException('Note not found');
  }
}
```

**3. Controller** (`notes.controller.ts`): thin. It parses (the decorators), authorizes (`@Auth`)
and delegates.

```ts
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/auth.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { ApiData, ApiErrors, ZodBody, ZodQuery } from '../common/openapi/index.js';
import { type PageQuery, PageQuerySchema } from '../common/pagination.js';
import type { RequestUser } from '../common/types/request-user.js';
import {
  type CreateNoteDto,
  CreateNoteSchema,
  NotePageSchema,
  NoteSchema,
} from './dto/note.schemas.js';
import { NotesService } from './notes.service.js';

// Every route needs a signed-in user; each one sees only their own notes.
@ApiTags('notes')
@Controller('notes')
@Auth()
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  @ApiOperation({ summary: "The caller's notes, newest first" })
  @ZodQuery(PageQuerySchema)
  @ApiData(NotePageSchema)
  @ApiErrors(400)
  list(@CurrentUser() owner: RequestUser, @Query() query: PageQuery) {
    return this.notes.list(owner, query);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a note' })
  @ZodBody(CreateNoteSchema)
  @ApiData(NoteSchema, { status: 201 })
  @ApiErrors(400)
  create(@CurrentUser() owner: RequestUser, @Body() body: CreateNoteDto) {
    return this.notes.create(owner, body);
  }

  @Get(':id')
  @ApiOperation({ summary: "One of the caller's notes" })
  @ApiData(NoteSchema)
  @ApiErrors(400, 404)
  findOne(@CurrentUser() owner: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notes.findOwned(owner, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: "Delete one of the caller's notes" })
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiErrors(400, 404)
  async remove(
    @CurrentUser() owner: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.notes.remove(owner, id);
  }
}
```

Admin-only routes: `@Auth('admin')` on the controller, as `invitations/` does, or
`@RequireRoles('admin')` on one handler of an `@Auth()` controller. `@Auth('admin')` on that handler
would register and run the guards twice ([authorization.md](authorization.md#roles)). Public routes
are rare: leave `@Auth()` out, say why in a comment, and add the route, with its reason, to
`PUBLIC_ROUTES` in `apps/api/src/openapi/openapi.spec.ts`, which fails on any other route without
the bearer requirement. `/api/auth/` is for anonymous routes only: a route that needs a session goes
elsewhere, and the same spec fails on one under it.

**4. Module** (`notes.module.ts`), then add `NotesModule` to the `imports` of
`apps/api/src/app.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotesController } from './notes.controller.js';
import { NotesService } from './notes.service.js';

@Module({
  // @Auth() needs the JwtModule that AuthModule exports.
  imports: [AuthModule],
  controllers: [NotesController],
  providers: [NotesService],
})
export class NotesModule {}
```

**5. Contract:** `pnpm contract`, then review the diff of `openapi/api.json` and of the clients'
generated types ([Change the API contract](#change-the-api-contract)). Until you run it,
`pnpm test` fails on the committed contract: that is the drift gate doing its job.

**6. Unit tests** (`notes.service.spec.ts`): the service with Prisma faked, one test per rule.
Cover **every** service method: unit coverage counts services, guards and utilities, and the
coverage gate fails when new code lowers it. Controllers and modules are left to the integration
suite.

```ts
import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { RequestUser } from '../common/types/request-user.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { NotesService } from './notes.service.js';

// Any client: the service never reads it.
const OWNER: RequestUser = {
  id: '0190b6a1-0000-7000-8000-000000000001',
  role: 'member',
  client: 'browser',
};
const NOTE_ID = '0190b6a1-0000-7000-8000-0000000000aa';

// Prisma faked at the method level: the specs check which query the service
// builds (who may match), the integration spec checks the real database.
function setup({ found = null, deleted = 0 }: { found?: unknown; deleted?: number } = {}) {
  const note = {
    findMany: vi.fn().mockReturnValue('findMany-query'),
    count: vi.fn().mockReturnValue('count-query'),
    create: vi.fn().mockResolvedValue({ id: NOTE_ID }),
    findFirst: vi.fn().mockResolvedValue(found),
    deleteMany: vi.fn().mockResolvedValue({ count: deleted }),
  };
  const $transaction = vi.fn().mockResolvedValue([[{ id: NOTE_ID }], 1]);
  const service = new NotesService({ note, $transaction } as unknown as PrismaService);
  return { service, note };
}

describe('NotesService', () => {
  it("lists only the caller's notes, one bounded page in a stable order", async () => {
    const { service, note } = setup();
    await expect(service.list(OWNER, { limit: 10, offset: 20 })).resolves.toEqual({
      items: [{ id: NOTE_ID }],
      total: 1,
    });
    expect(note.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId: OWNER.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 10,
        skip: 20,
      }),
    );
    expect(note.count).toHaveBeenCalledWith({ where: { ownerId: OWNER.id } });
  });

  it('creates the note for the caller, whatever the body says', async () => {
    const { service, note } = setup();
    await service.create(OWNER, { title: 'Groceries', body: '' });
    expect(note.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { title: 'Groceries', body: '', ownerId: OWNER.id } }),
    );
  });

  it('looks a note up by id AND owner, so other owners never match', async () => {
    const { service, note } = setup({ found: { id: NOTE_ID } });
    await service.findOwned(OWNER, NOTE_ID);
    expect(note.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: NOTE_ID, ownerId: OWNER.id } }),
    );
  });

  it('answers 404 when the note is missing or belongs to someone else', async () => {
    await expect(setup().service.findOwned(OWNER, NOTE_ID)).rejects.toThrow(NotFoundException);
  });

  it("deletes only the caller's note and answers 404 otherwise", async () => {
    const { service, note } = setup({ deleted: 1 });
    await service.remove(OWNER, NOTE_ID);
    expect(note.deleteMany).toHaveBeenCalledWith({ where: { id: NOTE_ID, ownerId: OWNER.id } });
    await expect(setup({ deleted: 0 }).service.remove(OWNER, NOTE_ID)).rejects.toThrow(
      'Note not found',
    );
  });
});
```

**7. Integration tests** (`notes.int.spec.ts`): the real app on a real database. For every
protected resource, test anonymous access (401), the owner, **another user (404)** and invalid input
(400). A route on one record gets the access matrix, `expectRecordAccess`
([authorization.md](authorization.md#tests)).

```ts
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectRecordAccess } from '../../test/access.js';
import { createTestApp, resetDatabase, type TestApp } from '../../test/app.js';
import { asUser, seedUser } from '../../test/auth.js';
import { envelopeOf } from '../../test/http.js';
import type { NoteResponse } from './dto/note.schemas.js';

describe('Notes (integration)', () => {
  let t: TestApp;
  let alice: { id: string };
  let bob: { id: string };

  beforeAll(async () => {
    t = await createTestApp();
    await resetDatabase(t.prisma);
    alice = await seedUser(t.prisma, { email: 'alice@example.com' });
    bob = await seedUser(t.prisma, { email: 'bob@example.com' });
  });

  afterAll(async () => {
    await t.app.close();
  });

  const asAlice = () => asUser(t.app, alice.id);
  const asBob = () => asUser(t.app, bob.id);

  it('needs a signed-in user', async () => {
    await request(t.server).get('/api/notes').expect(401);
  });

  it('creates a note and lists it for its owner only', async () => {
    const created = envelopeOf<NoteResponse>(
      await request(t.server)
        .post('/api/notes')
        .set(asAlice())
        .send({ title: '  Groceries ' })
        .expect(201),
    ).data;
    expect(created).toMatchObject({ title: 'Groceries', body: '' });

    const mine = envelopeOf<{ items: NoteResponse[]; total: number }>(
      await request(t.server).get('/api/notes').set(asAlice()).expect(200),
    ).data;
    expect(mine.items.map((note) => note.id)).toEqual([created.id]);

    const theirs = envelopeOf<{ total: number }>(
      await request(t.server).get('/api/notes').set(asBob()).expect(200),
    ).data;
    expect(theirs.total).toBe(0);
  });

  it('lets only the owner read or delete a note; to anyone else it does not exist', async () => {
    const note = await t.prisma.note.create({ data: { ownerId: alice.id, title: 'Private' } });
    const route = { path: (id: string) => `/api/notes/${id}`, id: note.id };
    await expectRecordAccess(t.server, { ...route, owner: asAlice(), other: asBob() });
    await expectRecordAccess(t.server, {
      ...route,
      method: 'delete',
      owner: asAlice(),
      other: asBob(),
      status: 204,
    });
    await request(t.server).get(`/api/notes/${note.id}`).set(asAlice()).expect(404);
  });

  it('validates the body', async () => {
    const res = await request(t.server)
      .post('/api/notes')
      .set(asAlice())
      .send({ title: '' })
      .expect(400);
    expect(envelopeOf(res).message).toMatch(/^title: /);
  });
});
```

`asUser` signs a token for a client the project keeps; the shared routes take any of them.

**8. Check:** `pnpm verify` and `pnpm test:integration`, with the services up.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**Next, the web app:** [Add a screen to the web app](#add-a-screen-to-the-web-app).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**Next, the mobile app:** [Add a screen to the mobile app](#add-a-screen-to-the-mobile-app).

<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Add an endpoint to an existing module

1. Add the input and output Zod schemas to the module's `dto/`, or reuse existing ones.
2. Add the service method (its rules, ownership in the query) and its unit test.
3. Add the handler: the route decorator, `@ZodBody` or `@ZodQuery`, `@ApiData`, `@ApiErrors`, and
   `@Auth(...)` or `@RequireRoles(...)` when its access differs from the controller's.
4. Run `pnpm contract` and review the contract diff.
5. Add integration tests for the new route: allowed, forbidden, another user's record, invalid
   input.

### Change the API contract

The contract changes whenever a controller or a schema in `dto/` changes. Always run
`pnpm contract`: it writes `openapi/api.json` from the API, then each client's types from it.
Commit them in the same pull request as the code, and point reviewers to the contract diff.

- **Safe (additive):** a new route, a new optional input field, a new output field.
- **Breaking:** a field or a route removed or renamed, a new required input, a stricter rule on an
  existing input, a changed type or status code
  ([api-conventions.md](api-conventions.md#versioning-and-compatibility)).

The clients that compile against it:
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app:** `apps/web/src/api/schema.d.ts`. `pnpm typecheck` shows every call a breaking change
breaks: fix them in the same pull request. A page already open in a browser keeps the previous build
until it reloads, so ship a breaking change as additive steps (add the new field, move the app to
it, remove the old one in a later release).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app:** `apps/mobile/src/api/schema.d.ts`. `pnpm typecheck` shows every call a breaking
change breaks, but **the apps already installed do not change**: they keep calling the old contract
until their users update, which can take months. Ship a breaking change as additive steps (add the
new field, move the app to it, remove the old one once no supported version reads it), or combine
it with a raised minimum supported version
([releases.md](releases.md#minimum-supported-version)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Add a role

1. Add the value to `enum Role` in `apps/api/prisma/schema.prisma` and to `ROLES` in
   `apps/api/src/common/types/request-user.ts`, in the same order, least to most privileged. A unit
   spec fails when they differ.
2. Write the migration before applying it:
   `pnpm db:migrate --app api --name add_<role>_role --create-only`. In its `migration.sql`, turn
   `ADD VALUE '<role>'` into `ADD VALUE IF NOT EXISTS '<role>'`: PostgreSQL cannot drop an enum
   value, so a migration that failed after adding it could not run again
   (`scripts/check-migrations.mjs` asks for it). Then apply it with `pnpm db:migrate --app api`.
3. Use it in the API: `@Auth('admin', '<role>')` on the routes it may call, and its ownership rules
   in the services. The clients only hide screens: the API authorizes every request.
4. Run `pnpm contract`: the role appears in the contract, and the clients' `Role` types follow.
5. Write integration tests for what the role may and may not do. Optionally, add a development
   account with it to the seed.

In the clients:
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app:** a route only the role may open goes under a `RequireRole` guard in
`apps/web/src/router.tsx`, as the administration does: `<RequireRole role={['admin', '<role>']} />`.
Its links in `apps/web/src/components/AppLayout.tsx` follow the same role check.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app:** add the role to `SessionUserSchema` in `apps/mobile/src/auth/schemas.ts`, and
put its screens behind a `Stack.Protected` guard that reads `useSessionUser()?.role`, as the
administration in `apps/mobile/src/app/(app)/_layout.tsx` does. The installed versions refuse a
session whose role they do not know, so that user cannot sign in on them: give the role to accounts
only once an app version that accepts it is the minimum
([api-conventions.md](api-conventions.md#versioning-and-compatibility)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Cache a read

Cache only reads that are expensive, frequent and allowed to be up to a TTL old. Read the "never
cache" list first ([architecture.md](architecture.md#cache)).

```ts
import { Injectable } from '@nestjs/common';
import { CacheService, type NamespacedCache } from '../infrastructure/cache/cache.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class NoteStatsService {
  private readonly stats: NamespacedCache<NoteStats>;

  constructor(
    cache: CacheService,
    private readonly prisma: PrismaService,
  ) {
    // One namespace per kind of value, declared once (in the constructor:
    // a field initializer would run before `cache` is assigned).
    this.stats = cache.namespace<NoteStats>('note-stats', { ttlSec: 300 });
  }

  forOwner(ownerId: string): Promise<NoteStats> {
    // The owner is part of the key: entries never cross users.
    return this.stats.getOrSet(ownerId, () => this.compute(ownerId));
  }

  async addNote(ownerId: string, title: string): Promise<void> {
    await this.prisma.note.create({ data: { ownerId, title } });
    await this.stats.delete(ownerId); // in the same code path as the change
  }
}
```

`CacheService` is global: no module import is needed. Unit specs pass a memory store
(`new CacheService(store, redisKeys)`, as `cache.service.spec.ts` does). With several instances,
set `CACHE_STORE=redis`, or keep TTLs short: a memory cache is per instance.

### Call an external service

Call it through the shared client, never a bare `fetch`
([observability.md](observability.md#external-services)).

1. Declare its settings (`BILLING_URL`, `BILLING_API_KEY`) as in
   [Add an environment variable](#add-an-environment-variable). The base URL comes from
   configuration, never from user input.
2. Write a small service that owns the client:

   ```ts
   import { Injectable } from '@nestjs/common';
   import { createExternalHttpClient } from '../common/http/external-http.js';
   import { env } from '../env/env.js';

   @Injectable()
   export class BillingClient {
     private readonly http = createExternalHttpClient({
       name: 'billing', // metric attribute, log field, error report tag
       baseUrl: env.BILLING_URL,
       timeoutMs: 3_000,
       headers: () => ({ Authorization: `Bearer ${env.BILLING_API_KEY}` }), // never logged
     });

     async invoice(id: string): Promise<Invoice> {
       // GET <BILLING_URL>/invoices/<id>: each segment is encoded, so an id holding
       // "/", "?" or ".." stays one segment.
       const { body } = await this.http.request<Invoice>({ path: ['invoices', id] });
       return body;
     }
   }
   ```

   Paths are relative to `baseUrl`, whose own path is kept: `https://billing.example.com/v1`, with
   or without a final `/`, gives `/v1/invoices/...`. Write a fixed path as a string (`'invoices'`)
   and put values in as segments (`['invoices', id]`), never into a string. Before sending anything,
   the client refuses a path that starts with `/` (it would drop the base path), one with a `.` or
   `..` segment, a backslash, a tab or a newline, and one that would leave the base URL. A `baseUrl`
   with a query string or a fragment fails at construction.

3. Let `ExternalServiceError` reach the error filter (502, or 504 on a timeout, reported as a
   dependency failure), or catch it where the feature has a fallback (`error.status === 404`: not
   found upstream). POST and PATCH are not retried unless you pass `idempotent: true` with an
   idempotency key the provider honors.
4. Unit specs inject `fetch` and `sleep`: `common/http/external-http.spec.ts` shows how.

### Run a job on one instance, or process a message once

```ts
// A scheduled job that must not run on every instance at once:
const run = await this.locks.withLock('jobs:nightly-report', 15 * 60_000, () => this.buildReport());
if (!run.acquired) return; // another instance has it

// A webhook the provider may deliver twice, or again while the first delivery is processed:
const outcome = await this.idempotency.claim('webhooks:billing', event.id, {
  processingTtlSec: 5 * 60, // longer than apply() can take
  doneTtlSec: 24 * 60 * 60, // the provider's redelivery window
});
if (outcome.status === 'done') return; // processed already: acknowledge it
if (outcome.status === 'in-progress') {
  // Never a 2xx: the provider would stop retrying, and the event would be lost
  // if the attempt in progress fails.
  throw new ConflictException('This event is being processed: retry later');
}
try {
  await this.apply(event);
} catch (error) {
  await outcome.claim.release(); // let the provider's retry through
  throw error;
}
await outcome.claim.complete();
```

A delivery whose attempt crashed (the process died during `apply`) is processed again by the
provider's first retry after `processingTtlSec`.

`LockService` and `IdempotencyService` (`infrastructure/coordination/coordination.service.ts`) are
global. They hold across instances with `REDIS_URL`, within the process without it, and fail closed
(503) while Redis is down. For money, or anything else that must happen exactly once, make the
write itself idempotent in the database ([architecture.md](architecture.md#locks-and-idempotency)).

### Send an email

Email goes through the outbox ([architecture.md](architecture.md#email)): you queue a message in the
transaction of the change it reports, and never send it from the request. The example reminds a
user of one of their notes.

1. **A kind.** Add it to `MailKind` in `apps/api/prisma/schema.prisma`. Create the migration without
   applying it, `pnpm db:migrate --app api --name add_note_reminder_mail_kind --create-only`, turn
   its `ADD VALUE 'note_reminder'` into `ADD VALUE IF NOT EXISTS 'note_reminder'` (an expand step
   that can run again after a failure: [database.md](database.md#when-a-migration-fails)), then
   apply it with `pnpm db:migrate --app api`.
2. **A template** in `apps/api/src/infrastructure/mail/templates/note-reminder.template.ts`, added
   to `MAIL_TEMPLATE_REGISTRY` in `registry.ts`:

   ```ts
   import { z } from 'zod';
   import { renderMail } from './layout.js';
   import type { MailTemplate } from './registry.js';

   const NoteReminderPayloadSchema = z.object({ noteId: z.uuid() });

   export const noteReminderTemplate: MailTemplate = {
     limited: false, // true when anyone can trigger it (a reset, a confirmation): per-address limits
     ttlMs: 24 * 60 * 60_000, // dropped unsent after this
     async compose({ tx, message, product, appUrl }) {
       const payload = NoteReminderPayloadSchema.safeParse(message.payload);
       if (!payload.success || message.userId === null) return null;
       // Read what the message is about as it is sent: gone, it no longer applies.
       const note = await tx.note.findFirst({
         where: { id: payload.data.noteId, ownerId: message.userId },
         select: { title: true },
       });
       if (note === null) return null;
       return renderMail(
         {
           subject: `A reminder from ${product}`,
           heading: 'A note is waiting for you',
           paragraphs: [`You asked to be reminded of "${note.title}".`],
           action: { label: 'Open your notes', url: `${appUrl}/notes` },
           footer: ['You get this message because you set a reminder on a note.'],
         },
         product,
       );
     },
   };
   ```

   `compose` runs in a short transaction when the message is sent: read what the message is about
   there, and return `null` when it no longer applies. A link that carries a secret mints it there
   too: store only its hash, and put the token after `#` so it never reaches a server log. Links
   are built from `appUrl` (`APP_ORIGIN` + `APP_BASE_PATH`, the addresses the clients claim), never
   from a request. `renderMail` escapes every value.

3. **Queue it** with the change, then wake the worker after the commit:

   ```ts
   await this.prisma.$transaction(async (tx) => {
     // ... the change the message reports
     await this.mail.enqueue(tx, {
       kind: 'note_reminder',
       to: user.email,
       userId: user.id,
       payload: { noteId: note.id },
     });
   });
   this.mail.notifyQueued();
   ```

   `enqueue` answers `queued`, `duplicate` (the same `dedupeKey`), `suppressed` (the per-address
   limits) or `disabled` (email off). Never tell a client which: it would learn whether an address
   has an account.

4. **Tests:** the template's unit spec (escaping, `null` when it no longer applies), and an
   integration spec that queues the message and reads it back from Mailpit
   (`apps/api/test/mailpit.ts`).

The screen a link opens (`${appUrl}/notes` here) must be one every client accepts;
`scripts/web-server-routes.test.mjs` checks each email's links:
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app:** a route with that `path` in `apps/web/src/router.tsx` (`path="notes"`), and the
screen in the redirect of old paths to `/app/` in `deploy/web-image/nginx/routes/web.conf.template`.
A flow a person follows from the message gets a browser test that opens it from Mailpit
(`e2e/web/support/mailpit.ts`).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app:** a route of `apps/mobile/src/lib/links.ts` with that pattern, or the screen in
`LINK_TOKEN_SCREENS` when its link carries a token ([Add a deep link](#add-a-deep-link)). A flow a
person follows from the message gets a Maestro journey of the stack suite
(`apps/mobile/.maestro/stack/`, with the helper `helpers/open-emailed-link.yaml`).

<!-- prometeo:end mobile -->
<!-- prometeo:begin api -->

### Add a metric and an alert

1. **The metric**, with low-cardinality attributes only (never user ids, emails or raw paths): the
   instrument and its `record...` function in `apps/api/src/observability/metrics.ts`, called where
   the event happens.
2. **The catalog:** its entry in `observability/api-metrics.json` under its Prometheus name (dots
   become underscores; the unit and `_total` become suffixes), with its type and attribute keys.
   Call the `record...` function in `apps/api/src/observability/metrics-catalog.spec.ts` with every
   attribute set. `pnpm --filter api test` passes when the code, the spec and the catalog agree
   ([observability.md](observability.md#metric-catalog)).
3. **A panel**, if someone should watch it: in `observability/grafana/dashboards/api-service.json`,
   reading the data source through `${datasource}` and filtering by `$job` and `$environment` like
   the other panels.
4. **An alert**, if it should wake someone or reach the team: a rule in
   `observability/prometheus/rules/api-alerts.yaml` with `severity` (`critical` or `warning`),
   `summary`, `description`, `runbook_url` (a section of
   [incident-response.md](incident-response.md), written first) and `dashboard_uid`. Add a unit test
   in `observability/prometheus/tests/api-alerts.test.yaml` that makes it fire, and one for what it
   must not fire on. Add its row to [observability.md](observability.md#alerts) and
   [alerting.md](alerting.md#alert-catalog).
5. **Check:** `pnpm observability:check` (Docker): the catalog, the runbook, the dashboard, and
   promtool on the rules and their tests.

A metric that only one client's code in the API records goes with that client's target instead:
its `record...` function in the target's marked block of `metrics.ts` (and of the spec), its entry
in the target's catalog, its panels and alerts in the target's files
([observability.md](observability.md#dashboards-and-alerts-as-code)).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

## The web app

The web app (`apps/web`) is a React single-page app served under `/app/`, next to the landing, by
the public web image. It calls the API on its own origin, keeps its refresh token in an httpOnly
cookie, and reports Web Vitals to the API. Run it with `pnpm dev` at http://localhost:5170/app/.

### Add a screen to the web app

1. **The API and the contract** first, when the screen needs data the API does not serve yet
   ([Add an API module](#add-an-api-module)).
2. **The page** in `apps/web/src/pages/` (here `NotesPage.tsx`): data through `api` and `call()`,
   loading and retry through `useLoader`, messages for people through `describeFailure`.

   ```tsx
   import { useState } from 'react';
   import { api } from '../api/client';
   import { call, describeFailure } from '../api/errors';
   import { Alert } from '../components/Alert';
   import { LoadFailed } from '../components/LoadFailed';
   import { TextField } from '../components/TextField';
   import { useLoader } from '../hooks/useLoader';

   const fetchNotes = () => call(api.GET('/api/notes', { params: { query: { limit: 50 } } }));

   export function NotesPage() {
     // Bumping the version reloads the list after a change.
     const [version, setVersion] = useState(0);
     const { state, retry } = useLoader(fetchNotes, version);
     const [title, setTitle] = useState('');
     const [titleError, setTitleError] = useState<string | null>(null);
     const [failure, setFailure] = useState<string | null>(null);
     const [saving, setSaving] = useState(false);

     async function create() {
       if (title.trim().length === 0) {
         setTitleError('Write a title.');
         return;
       }
       setTitleError(null);
       setSaving(true);
       const result = await call(api.POST('/api/notes', { body: { title } }));
       setSaving(false);
       if (!result.ok) {
         setFailure(describeFailure(result.failure));
         return;
       }
       setFailure(null);
       setTitle('');
       setVersion((current) => current + 1);
     }

     return (
       <section className="stack" aria-labelledby="notes-heading">
         <h1 id="notes-heading">Notes</h1>
         <form
           className="stack"
           noValidate
           onSubmit={(event) => {
             event.preventDefault();
             void create();
           }}
         >
           {failure !== null && <Alert>{failure}</Alert>}
           <TextField
             label="Title"
             value={title}
             onChange={setTitle}
             error={titleError}
             maxLength={200}
           />
           <button type="submit" disabled={saving}>
             {saving ? 'Saving…' : 'Add note'}
           </button>
         </form>
         {state.kind === 'loading' && <p role="status">Loading notes…</p>}
         {state.kind === 'failed' && (
           <LoadFailed
             failure={state.failure}
             retrying={state.retrying}
             onRetry={() => void retry()}
           />
         )}
         {state.kind === 'loaded' &&
           (state.data.items.length === 0 ? (
             <p>No notes yet.</p>
           ) : (
             <ul>
               {state.data.items.map((note) => (
                 <li key={note.id}>{note.title}</li>
               ))}
             </ul>
           ))}
       </section>
     );
   }
   ```

3. **The route** in `apps/web/src/router.tsx`, under the guard it needs (`RequireAuth` and
   `AppLayout`, or `RequireRole role="admin"`): `<Route path="notes" element={<NotesPage />} />`. A
   screen few visits need is loaded when opened, with `lazy`, as `account` is: the bundle every
   visit downloads stays within its budget ([testing.md](testing.md#performance-budget)).
4. **The navigation** in `apps/web/src/components/AppLayout.tsx`:
   `<NavLink to="/notes">Notes</NavLink>`, inside a role check if only some roles may see it. The
   API enforces access anyway.
5. **Web Vitals:** add the route's pattern (`'/notes'`) to `WEB_VITALS_ROUTES` in
   `apps/api/src/telemetry/web-vitals.schemas.ts`, then run `pnpm contract`.
   `webVitalsReporter.spec.ts` fails until the pattern is there.
6. **The component test** (`NotesPage.spec.tsx`): the real route tree with `fetch` stubbed. Test the
   happy path **and** the failure paths: the coverage gate counts them.

   ```tsx
   import { screen } from '@testing-library/react';
   import userEvent from '@testing-library/user-event';
   import { afterEach, beforeEach, describe, expect, it } from 'vitest';
   import { resetForTests, setSession } from '../auth/session';
   import { member } from '../test/fixtures';
   import { failure, json, ok, SESSION_ID, stubFetch } from '../test/http';
   import { renderRoute } from '../test/render';

   const note = (id: string, title: string) => ({
     id,
     title,
     body: '',
     createdAt: '2026-01-01T00:00:00.000Z',
     updatedAt: '2026-01-01T00:00:00.000Z',
   });

   beforeEach(() => {
     resetForTests();
     setSession({ accessToken: 'token', expiresIn: 900, sessionId: SESSION_ID, user: member });
   });
   afterEach(() => {
     resetForTests();
   });

   describe('NotesPage', () => {
     it('lists the notes and adds one', async () => {
       let items = [note('n1', 'First')];
       const sent: unknown[] = [];
       stubFetch({
         'GET /api/notes': () => ok({ items, total: items.length }),
         'POST /api/notes': async (request) => {
           const body = (await request.json()) as { title: string };
           sent.push(body);
           items = [note('n2', body.title), ...items];
           return json(201, { data: items[0], message: 'Operation successful' });
         },
       });
       renderRoute('/notes');
       expect(await screen.findByText('First')).toBeInTheDocument();

       const user = userEvent.setup();
       await user.type(screen.getByLabelText('Title'), 'Second');
       await user.click(screen.getByRole('button', { name: 'Add note' }));

       expect(await screen.findByText('Second')).toBeInTheDocument();
       expect(sent).toEqual([{ title: 'Second' }]);
       expect(screen.getByLabelText('Title')).toHaveValue('');
     });

     it('explains a failed save and keeps what was typed', async () => {
       stubFetch({
         'GET /api/notes': () => ok({ items: [], total: 0 }),
         'POST /api/notes': () => failure(503, 'Database unreachable'),
       });
       renderRoute('/notes');
       expect(await screen.findByText('No notes yet.')).toBeInTheDocument();

       const user = userEvent.setup();
       await user.type(screen.getByLabelText('Title'), 'Draft');
       await user.click(screen.getByRole('button', { name: 'Add note' }));

       expect(await screen.findByRole('alert')).toHaveTextContent('The service is unavailable');
       expect(screen.getByLabelText('Title')).toHaveValue('Draft');
     });

     it('asks for a title before calling the API', async () => {
       const { fetchMock } = stubFetch({ 'GET /api/notes': () => ok({ items: [], total: 0 }) });
       renderRoute('/notes');
       expect(await screen.findByText('No notes yet.')).toBeInTheDocument();
       await userEvent.setup().click(screen.getByRole('button', { name: 'Add note' }));
       expect(screen.getByText('Write a title.')).toBeInTheDocument();
       expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
       expect(fetchMock).toHaveBeenCalledTimes(1);
     });
   });
   ```

7. **Check:** `pnpm verify`, then the page with the keyboard alone, at 200% zoom and with a screen
   reader.

### Add a browser end-to-end test

Browser tests cover critical journeys only: signing in, the main thing people come for. Everything
else is cheaper as a component or an integration test. Add a file to `e2e/web/` ending in
`.e2e.ts`; the development accounts of the API's seed are there.

```ts
import { expect, test } from '../support/fixtures.js';

// A development account created by the API seed (apps/api/src/seed/seed.ts).
const MEMBER = { email: 'member@example.com', password: 'member-password' };

test('a member adds a note and finds it again after a reload', async ({ page }) => {
  await page.goto('/app/sign-in');
  await page.getByLabel('Email').fill(MEMBER.email);
  await page.getByLabel('Password', { exact: true }).fill(MEMBER.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await page.getByRole('link', { name: 'Notes' }).click();
  await page.getByLabel('Title').fill('Buy milk');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Buy milk' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('listitem').filter({ hasText: 'Buy milk' })).toBeVisible();
});
```

Run it with the services up (`pnpm services:up`) and the apps built:

```sh
pnpm build
E2E_SUITES=web pnpm test:e2e
```

The suite runs the built API on its own database (`<db>_e2e`), reseeded every run, so tests may
create data freely; keep them independent of each other. A test that changes the account itself
(its password, its deletion) creates one of its own with `createAccount` from
`e2e/web/support/accounts.ts` ([testing.md](testing.md#browser-end-to-end)).

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

## The mobile app

The mobile app (`apps/mobile`) is an Expo app for Android and iOS. It runs in a development build,
never in Expo Go: `pnpm start` for the dev server, `pnpm android` or `pnpm ios` to compile and
install the build. Store builds and OTA updates are releases, started by people through the
workflows ([releases.md](releases.md)).

### Add a screen to the mobile app

The steps of [mobile-architecture.md](mobile-architecture.md#adding-a-feature), with the admin
feature (`apps/mobile/src/features/admin`) as the model:

1. **The API and the contract** first, when the screen needs data the API does not serve yet
   ([Add an API module](#add-an-api-module), [Change the API contract](#change-the-api-contract)).
2. **The data hooks** in `apps/mobile/src/features/<feature>/api.ts`: query keys in one factory, a
   Zod schema per response that `satisfies` its generated type, and one hook per query or mutation,
   through `api` from `@/api/client` and `unwrapWith(..., Schema)`. Never `fetch` (a lint rule), and
   never server data copied into Zustand or React state.

   ```ts
   import { useQuery } from '@tanstack/react-query';
   import { z } from 'zod';

   import { api, type components } from '@/api/client';
   import { unwrapWith } from '@/api/unwrap';

   export type Note = components['schemas']['Note'];

   export const NoteSchema = z.object({
     id: z.string().min(1),
     title: z.string(),
     body: z.string(),
     createdAt: z.iso.datetime({ offset: true }),
     updatedAt: z.iso.datetime({ offset: true }),
   }) satisfies z.ZodType<Note>;

   export const noteKeys = {
     all: ['notes'] as const,
     detail: (id: string) => [...noteKeys.all, 'detail', id] as const,
   };

   export function useNote(id: string) {
     return useQuery({
       queryKey: noteKeys.detail(id),
       queryFn: ({ signal }) =>
         unwrapWith(api.GET('/api/notes/{id}', { params: { path: { id } }, signal }), NoteSchema),
     });
   }
   ```

3. **The screen**, `apps/mobile/src/features/<feature>/<Name>Screen.tsx`: components from `@/ui`
   only (`Text`, `Button`, `TextField`...), theme values only, every control with a role and a
   label, and the loading, empty, error and offline states (`LoadingState`, `EmptyState`,
   `ErrorState`, `AlertText` for messages that appear without navigation).
4. **The route**, a thin file in `apps/mobile/src/app/` that validates its parameters and renders
   the screen, as `apps/mobile/src/app/(app)/admin/users.tsx` does. A route that needs a role goes
   behind a `Stack.Protected` guard. Navigation after a sign-in or a sign-out is the guards' job,
   never the screen's.
5. **Tests:** the hooks and the logic (unit); the screen through the stubbed API, queried by role
   and label (`<name>.int.spec.tsx`, as `features/admin/admin.int.spec.tsx`); the screen's states in
   `apps/mobile/src/a11y.spec.tsx`, where every new screen goes; a Maestro flow when it is a critical
   journey ([Add an end-to-end flow](#add-an-end-to-end-flow)).
6. **Check:** `pnpm verify`, then the screen on Android and iOS, light and dark, at the largest font
   size, with TalkBack and VoiceOver, and offline ([accessibility.md](accessibility.md)).

### Send a push notification

Push goes through its outbox ([architecture.md](architecture.md#push-notifications)), like email:
you queue a notification in the transaction of the change it reports, for every phone of the
account, and the API's worker sends it through Expo's push service. The app registers its phones by
itself ([mobile-architecture.md](mobile-architecture.md#notifications)). Push belongs to the mobile
app: its code in the API (`apps/api/src/infrastructure/push`, `apps/api/src/devices`) goes when a
project drops the app.

1. **A kind.** Add it to `PushKind` in `apps/api/prisma/schema.prisma`. Create the migration without
   applying it, `pnpm db:migrate --app api --name add_note_reminder_push_kind --create-only`, turn
   its `ADD VALUE 'note_reminder'` into `ADD VALUE IF NOT EXISTS 'note_reminder'` (an expand step
   that can run again after a failure: [database.md](database.md#when-a-migration-fails)), then
   apply it with `pnpm db:migrate --app api`. Add the migration's folder to the `mobile` paths of
   `OWNERSHIP` in `tooling/prometeo/targets.mjs`, next to `20261201000050_add_push_notifications`:
   a project that drops the mobile app drops it too.
2. **A template** in `apps/api/src/infrastructure/push/push.templates.ts`, added to
   `PUSH_TEMPLATE_REGISTRY`:

   ```ts
   export const noteReminderPush: PushTemplate = {
     ttlMs: 60 * 60_000, // dropped unsent after this
     render: () => ({
       title: 'A note is waiting for you',
       body: 'Open your notes in the app.',
       data: { url: '/notes' },
     }),
   };
   ```

   The text passes through Expo, Apple and Google and shows on lock screens: no personal data, no
   secret, nothing a user typed. `data.url` is a screen of the app, opened only if
   `apps/mobile/src/lib/links.ts` accepts it ([Add a deep link](#add-a-deep-link));
   `scripts/web-server-routes.test.mjs` checks every fixed `url` of the templates. A template that
   reads `message.payload` validates it with Zod and returns `null` when it cannot use it; the
   payload carries ids only.

3. **Queue it** with the change, then wake the worker after the commit:

   ```ts
   await this.prisma.$transaction(async (tx) => {
     // ... the change the notification reports
     await this.push.enqueue(tx, { kind: 'note_reminder', userId: user.id });
   });
   this.push.notifyQueued();
   ```

   `enqueue` answers how many were queued: 0 when push is off or the account has no working
   device. A notification that matters goes by email too: push is best effort. In API code that
   stays without the mobile app, wrap the push lines (the import, the constructor parameter, the
   calls, and their lines in the specs) in `// prometeo:begin mobile` and `// prometeo:end mobile`,
   as `apps/api/src/account/account.service.ts` does
   ([monorepo.md](monorepo.md#target-markers)).

4. **Tests:** the template's unit spec (`null` for a payload it cannot use, no personal data); the
   service's spec that it queues inside the change's transaction; an integration spec through the
   fake push service of `push-outbox.int.spec.ts` when it changes how sending works; in the app, a
   test that its `data.url` opens the right screen (`apps/mobile/src/lib/notifications`).

### Add a deep link

Links are untrusted input: a path is accepted only when `apps/mobile/src/lib/links.ts` lists it,
and a link never performs an action by itself. It opens a screen; the user acts.

1. Add a route to `ROUTES` in `apps/mobile/src/lib/links.ts`: a literal pattern, what it opens,
   and its https form below `/app` (`appLink`), which also becomes an Android App Links path
   (`APP_LINK_PATHS`, read by `apps/mobile/app.config.ts`):

   ```ts
   { pattern: /^\/notes$/, toPath: () => '/notes', appLink: { path: '/notes' } },
   ```

   iOS takes the paths from the domain's `apple-app-site-association`, which claims `/app/*`
   already (`deploy/web-image/nginx/19-app-links.sh`).

2. Test it in `apps/mobile/src/lib/links.spec.ts`: accepted, and the near misses refused.
3. A link an email carries is built by the API from `APP_ORIGIN` + `APP_BASE_PATH`, with its token
   after `#`, and listed in `LINK_TOKEN_SCREENS` when it carries one
   ([mobile-architecture.md](mobile-architecture.md#deep-links)).
   `scripts/web-server-routes.test.mjs` fails when an email links to a screen the app does not
   accept, or when a token screen of the app has no email.
4. Android's intent filters are native configuration: a new App Links path needs a new build
   (`pnpm prebuild`, then a store build), not an OTA update.

### Ask for a permission or add a native module

1. **Is it needed?** An Expo SDK module first, then a maintained library that supports the New
   Architecture ([React Native Directory](https://reactnative.directory)). Install it with
   `pnpm --filter mobile exec expo install <package>` ([Add a dependency](#add-a-dependency)).
2. **Native configuration** goes in `apps/mobile/app.config.ts` and config plugins, never in
   `android/` or `ios/` (generated, never committed): the module's plugin and, for a permission,
   its usage text (`ios.infoPlist`, the plugin's options), which the stores show and review.
3. **Ask in context:** from the screen that needs it, after saying why, through `usePermission`
   (`apps/mobile/src/lib/permissions/usePermission.ts`) and `PermissionPrompt`, never at launch. A
   blocked permission opens the system settings. Settings' notifications are the example
   ([mobile-architecture.md](mobile-architecture.md#permissions)).
4. **Release impact:** a new native module or permission needs a new development build
   (`pnpm prebuild`, then `pnpm android` or `pnpm ios`) and a new store build: say so in the pull
   request. The store declarations (privacy labels, Data safety) follow
   ([store-compliance.md](store-compliance.md)).

### Ship code behind a feature flag

1. Declare it in `FLAGS` of `apps/mobile/src/lib/flags/index.ts`, with its default and why it
   exists ([mobile-architecture.md](mobile-architecture.md#feature-flags)):

   ```ts
   export const FLAGS = {
     noteReminders: { default: false, description: 'Note reminders, until they ship.' },
   } as const satisfies Record<string, FlagDeclaration>;
   ```

2. Read it with `isEnabled('noteReminders')` where the feature starts, and test both values.
3. Try it in development and preview builds with `EXPO_PUBLIC_FLAGS=noteReminders=true`.
4. Remove the flag and the dead branch once the feature is on for everyone: a flag is temporary.

### Track an analytics event

1. Declare the event and its properties in `AnalyticsEvents` of
   `apps/mobile/src/lib/analytics/types.ts`: ids and enums only, never personal data.
2. Call `analytics.track('<event>', { ... })` where it happens. Nothing is sent before the user's
   consent (Settings → Privacy), and nothing at all until a provider is configured in
   `apps/mobile/src/lib/analytics/providers.ts`.
3. List what the provider receives in the store declarations (Data safety, privacy labels) and in
   the data inventory ([SECURITY.md](../SECURITY.md#data-inventory)).

### Add an end-to-end flow

End-to-end flows cover critical journeys only: signing in, the main thing people come for.
Everything else is cheaper as a component or an integration test ([testing.md](testing.md)).

- **The app's journeys:** a Maestro flow in `apps/mobile/.maestro/flows/`.
- **A journey that goes through an email:** a journey of the stack suite in
  `apps/mobile/.maestro/stack/journeys/`, with the helper `helpers/open-emailed-link.yaml` (Mailpit).

Both run against the real API, seeded, through the e2e proxy, which fails on demand what the API
never fails by itself (`apps/mobile/scripts/e2e-proxy.mjs`). Select by accessibility label or
`testID`, never by a text a translation would change. Run them with `pnpm test:e2e:mobile` (or
`pnpm test:e2e:mobile:stack`), with `pnpm dev` running and the e2e build on a running emulator or
simulator ([testing.md](testing.md#end-to-end)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

## The landing

### Change the landing

The landing (`apps/landing`) is the public site: static pages built by Astro and styled with
Tailwind CSS, in English at `/` and in Spanish at `/es/`. It is HTML and CSS only: no script in the
browser, no inline `style`, nothing loaded from another origin, so the strict
Content-Security-Policy of the web image (`deploy/web-image/nginx/security-headers.conf`) needs no
exception for it. Run it with `pnpm dev` (or `pnpm --filter landing dev`) at http://localhost:4370.

- **A text.** Every text lives in `apps/landing/src/i18n/en.ts` and `es.ts`, in the shape
  `messages.ts` declares. Change both languages in the same commit. A new text goes into
  `messages.ts` first: the site does not compile until both dictionaries have it, and
  `pnpm --filter landing test` fails on an empty text, stray spaces or English left in the Spanish
  dictionary.
- **The product's name.** `SITE_NAME` in `src/lib/site.ts`. The icon is `public/favicon.svg`, and
  the picture a shared link shows is `public/og.png`, with the name drawn in it beside a screen that
  is no device in particular, so it fits every profile: replace it with the product's, at
  1200 × 630 (`SHARE_IMAGE` in the same file; a spec checks the size).
- **The look.** The colours (each with its light and dark value), the five type sizes and the motion
  live in `src/styles/global.css`; components use them through Tailwind classes (`bg-ground`,
  `text-ink`, `text-display`). Keep body text in the full ink and contrast at 4.5:1 or more.
  `pnpm lint` checks the classes against that stylesheet: an unknown, duplicate or conflicting class
  fails, and so does an order other than Tailwind's, which `pnpm lint:fix` and the pre-commit hook
  write. A new motion class, kept outside `@layer components` like the others, is listed in
  `unlayeredClasses` of `apps/landing/eslint.config.mjs`.
- **A section.** A component in `src/components/` that takes `locale` and reads its texts with
  `messages(locale)`, added to `Home.astro`. Give it a heading (an `h2` that names the section
  through `aria-labelledby`) and the `reveal` class on the parts that should arrive as it scrolls
  in.
- **A page.** One file per language, both rendering one shared component, as the home page does:
  `src/pages/pricing.astro` (`/pricing/`) and `src/pages/es/pricing.astro` (`/es/pricing/`). The
  component passes `path="/pricing/"` (its address in the default language) to `Base`
  (`src/layouts/Base.astro`), which writes its canonical and alternate links; the sitemap lists it.
  Link to it with `localePath(locale, '/pricing/')`.
- **A language.** Its code in `src/i18n/locales.ts`, its dictionary next to `en.ts` (registered in
  `src/i18n/index.ts`), its pages under `src/pages/<code>/`, its not-found page as
  `src/pages/<code>/404.astro`, and its line in the `$landing_not_found` map of
  `deploy/web-image/nginx/default.conf.template` (`scripts/web-server-routes.test.mjs` checks they
  agree). Routing, the sitemap and the alternate links follow `LOCALES`.
- **The app's links.** `/app/*` belongs to the product's apps (`APP_LINKS_PATH` in
  `src/lib/links.ts`): never put a landing page there.
- **A picture.** Vector images (SVG) work as they are. Raster images would need an optimizer
  (sharp), which `pnpm-workspace.yaml` keeps out because its binaries are LGPL: put a WebP or AVIF
  in `public/` with its `width`, `height` and `alt`. A picture of the app is drawn in HTML, in
  `src/components/fragments/`, with `data-ui`, `role="img"` and a label in each language (one per
  client: [below](#the-clients-on-the-landing)).
- **A script.** There is none: `apps/landing/performance-budget.json` holds JavaScript at 0 kB. A
  script that becomes necessary must reach the page as a file of this origin, never inline (the
  Content-Security-Policy refuses inline scripts; `pnpm perf:check` reads the built pages for
  them), and its budget is raised in the same reviewed pull request.
- **A font.** Self-hosted, in `public/` or imported by the stylesheet as a file: the policy refuses
  a font, or a font's stylesheet, from another site (Google Fonts' `@import` included), and a font
  inlined as a `data:` URL; `pnpm perf:check` reads the stylesheets for them.

Check: `pnpm --filter landing test`, `pnpm verify` (its `perf:check` reads the built pages),
`pnpm test:scripts` (the web server's routes for each language), and
`E2E_SUITES=landing pnpm test:e2e` (`e2e/landing/landing.e2e.ts` covers both
languages, the not-found page and the sitemap).

### The clients on the landing

The landing offers the product's clients and nothing else. The template, with both, shows both;
the profile a project chooses keeps its own. No setting decides it: the parts of one client are
[target markers](monorepo.md#target-markers) in the shared files and the registry's `OWNERSHIP`
for its own files (`tooling/prometeo/targets.mjs`), so `pnpm prometeo init` leaves each profile a
site with its clients only.

The main actions come from `src/lib/actions.ts`: one per client the project has. With no client (a
landing on its own), the hero's action writes to the project (`CONTACT_EMAIL` in
`src/lib/site.ts`) and its statement takes the whole width, the get-started section and the hero's
screens go (`GetStarted.astro` and `HeroScreens.astro`, kept with `web` or `mobile`), and so does
the account deletion page, which comes with the product API's accounts
(blocks marked `api`).
<!-- prometeo:end landing -->
<!-- prometeo:begin marketing -->

The presentation (blocks marked `marketing`): `Capabilities.astro`, `HowItWorks.astro` and
`CallToAction.astro` on the home page, their texts and their styles. A project that keeps the
landing without it (the mobile app alone: the `app` profile) has a home page with the first screen
and the way to start, the privacy policy and the account deletion page: what the stores require.
<!-- prometeo:end marketing -->
<!-- prometeo:begin web -->

The web app (blocks marked `web`):

- **The way in.** "Sign in" in the header and the footer, "Start in your browser" in the hero, the
  close (`src/lib/actions.ts`) and the get-started section (`GetStarted.astro`): all open `/app/`
  (`APP_LINKS_PATH`, the path the API's `APP_BASE_PATH` and the web image use).
- **Its picture.** `src/components/fragments/BrowserHome.astro`, a browser window in the hero
  (`HeroScreens.astro`, which goes with the last client).
- **Its texts.** What the browser sends and keeps, on the privacy page; "On the web", on the
  account deletion page.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The mobile app (blocks marked `mobile`):

- **The way in.** "Get the app" in the header, the footer, the hero and the close
  (`src/lib/actions.ts`; the second button when the web app's is there too), to the get-started
  section's store badges (`#get-started`, `StoreBadges.astro`, `src/lib/stores.ts`).
- **Its picture.** `src/components/fragments/HomeScreen.astro`, a phone in the hero (smaller, in
  front of the browser window, when the web app is there too).
- **Its texts and pages.** What the app sends and keeps and its usage analytics, on the privacy
  page; "From the app", on the account deletion page; the `open-in-app` page, for the app's links
  without a web app.

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

A text of one client is marked in `src/i18n/messages.ts`, `en.ts` and `es.ts` alike (the build
refuses a dictionary that misses a key or has one more). The rest of the site speaks of the product
as a whole, so the same words hold with one client or two: keep it so when you write a text
outside a block. A new part of one client follows the same rules: a block around its lines in a
shared file, its own file in `OWNERSHIP`, its tests in the same blocks of
`src/components/pages.spec.ts` and `e2e/landing/landing.e2e.ts`. `pnpm test:scripts` shapes a copy
of the template to every profile with the landing and checks that its landing imports nothing the
profile dropped and offers each of its clients (`tooling/prometeo/project.test.mjs`).

The landing and the product's apps:
<!-- prometeo:end landing -->
<!-- prometeo:begin mobile -->

**The mobile app:** the stores require a privacy policy and a way to delete an account from the
web: the landing's `privacy` and `delete-account` pages, in every language. Its `open-in-app` page
answers the app's links on a phone without the app, when the project has no web app.
`scripts/web-server-routes.test.mjs` checks that every language has them. The store badges come
from `apps/landing/src/lib/stores.ts` ([ADR 0008](adr/0008-public-site-and-app-links.md)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin web -->

**The web app:** the web image serves the web app under `/app/`, next to the landing, with a
Content-Security-Policy of its own (`deploy/web-image/nginx/spa-security-headers.conf`).

<!-- prometeo:end web -->
<!-- prometeo:begin audit -->

## Audit Hub

Audit Hub records what happens in your product's apps and watches it: its API (`apps/audit-api`),
its admin panel (`apps/audit-panel`), the event contract and the connectors (`packages/audit-*`).
Its API is a NestJS application on PostgreSQL, through Prisma, with Zod schemas as the single source
for validation and the contract. It follows the engineering docs:
[api-conventions.md](api-conventions.md), [authorization.md](authorization.md),
[database.md](database.md). Its own docs are in `docs/audit/`: start with
[operations.md](audit/operations.md).

### Run Audit Hub locally

The first time, from the repository root
([operations.md](audit/operations.md#run-it-locally)):

```sh
cp apps/audit-api/.env.example apps/audit-api/.env
openssl rand -hex 32                     # paste it as JWT_ACCESS_SECRET= in apps/audit-api/.env
pnpm services:up                         # PostgreSQL, Redis and Mailpit, on 127.0.0.1 only
pnpm db:migrate --app audit-api          # creates the database `audit` if missing, then migrates
pnpm db:seed --app audit-api             # development accounts (public passwords; local only)
```

Then `pnpm dev` starts the API on http://127.0.0.1:3071 and the panel on http://localhost:5171.
Sign in as `admin@example.com` / `admin-password`, with the code `pnpm dev:totp` prints. The admin
pages are empty until applications send their audit logs: `pnpm dev:demo`, with the API running,
registers three applications and sends three weeks of their activity.

### Change Audit Hub's API or panel

1. **The API** (`apps/audit-api/src/`): a module is a folder with its Zod schemas in `dto/`, its
   service (ownership and the other rules in its queries), a thin controller with `@Auth(...)` on
   every non-public route, its module, and specs next to them: `*.spec.ts` without a database,
   `*.int.spec.ts` with it. `invitations/` is a small one to copy. Audit Hub's roles are `member`,
   `viewer`, `auditor` and `admin` (`src/common/types/request-user.ts`). A schema change is
   `pnpm db:migrate --app audit-api --name <name>`. The audit tables are append-only and guarded
   by the database: read [security.md](audit/security.md#audit-log-integrity-retention-and-erasure)
   before a migration touches them.
2. **The contract:** `pnpm contract` writes `openapi/audit-api.json` and the panel's types
   (`apps/audit-panel/src/api/schema.d.ts`). Commit both with the code.
3. **A panel screen:** a page in `apps/audit-panel/src/pages/`, its route in
   `apps/audit-panel/src/router.tsx` under the guard of the roles that may open it, and its pattern
   in `WEB_VITALS_ROUTES` of `apps/audit-api/src/telemetry/web-vitals.schemas.ts`
   (`webVitalsReporter.spec.ts` fails until it is there). The API authorizes every request anyway.
4. **Check:** `pnpm verify`, `pnpm --filter audit-api test:integration` (services up), and the
   browser suite, `E2E_SUITES=audit pnpm test:e2e`.

### Add an Audit Hub setting

1. Declare it in `apps/audit-api/src/env/env.schema.ts` with its type, default and rules, and a
   comment saying what it is for. Numbers and booleans arrive as strings: use `z.coerce.number()`
   or the schema's `flag`, and wrap a value with a default in `emptyAsUnset(...)`, so an empty
   value means the default.
2. Read it through `env` (`apps/audit-api/src/env/env.ts`); reading `process.env` anywhere else is
   a lint error.
3. Document it in `apps/audit-api/.env.example` and in
   [operations.md](audit/operations.md#environment-variables), and add it to
   `deploy/audit-vps/api.env.example` when a deployment sets it.
4. Test its rules in `apps/audit-api/src/env/env.schema.spec.ts`.

The panel's runtime settings are in `deploy/audit-vps/panel.env.example`.

### Tune a detection rule

The rules live in `apps/audit-api/src/rules/`, their catalog in
`apps/audit-api/src/alerts/rule-catalog.ts`. An administrator turns a rule on or off, changes its
severity or its parameters, and silences it from the panel, without a deployment. Read
[security.md](audit/security.md#detection-rules) before changing a rule's code: its risk score,
its thresholds, and how floods fold into one alert.

### Connect a product to Audit Hub

A product's apps send their audit logs through a connector, copied into the product from a checkout
of Prometeo at a release tag: `pnpm connector add --target <the product's root>` (`--kind api`,
`spa` or `expo`). Then set its variables, record the product's flows, and keep it current with
`pnpm connector update`. Every step is in [connection-guide.md](audit/connection-guide.md).
`node scripts/connector-check.mjs` installs each connector in a throwaway copy of this repository
and runs that app's gates there.

### Record a new action

A product's own actions go in the `app-catalog.ts` the connector created in its API, next to the
base catalog, and are recorded with `AuditService` in the transaction of the change
([connection-guide.md](audit/connection-guide.md#your-own-actions),
[recording events](audit/connection-guide.md#recording-events)).

<!-- prometeo:end audit -->

<!-- prometeo:begin site -->

## The portfolio site

### Change the portfolio site

The portfolio site (`apps/site`) is static pages built by Astro and styled with Tailwind CSS, in
English at `/` and in Spanish at `/es/`. It is HTML and CSS only: no script in the browser, no
inline `style`, nothing loaded from another origin, and its Content-Security-Policy
(`script-src 'none'`) says so. Run it with `pnpm dev` (or `pnpm --filter site dev`) at
http://localhost:4371. [site.md](site.md) lists every file that carries the sample person.

- **A text.** Every text lives in `apps/site/src/i18n/en.ts` and `es.ts`, in the shape
  `messages.ts` declares. Change both languages in the same commit: the site does not compile until
  both dictionaries have a text, and `pnpm --filter site test` fails when a list has another length
  in one language.
- **The person.** The name, how it breaks on two lines, the monogram, the email address and the
  profiles elsewhere: `OWNER`, `EMAIL` and `ELSEWHERE` in `src/lib/site.ts`. The share picture is
  `public/og.png` (1200 × 630), the tab icon `public/favicon.svg`. Once nothing of the sample is
  left, `SAMPLE` goes to `false` in the same file: until then every page says `noindex`.
- **A project.** One Markdown file per language with the same name, its address:
  `src/content/work/en/<slug>.md` and `src/content/work/es/<slug>.md`, front matter as
  [site.md](site.md#projects) shows. `featured: true` puts it on the home page; `draft: true` in
  every language leaves it out everywhere. Its cover goes in `src/assets/work/`, already compressed
  (WebP or AVIF, about 2000 px wide, 50 to 150 kB): the build refuses one narrower than 1600 px.
- **The look.** The colours (each with its light and dark value), the type sizes, the spacing and
  the motion are the tokens at the top of `src/styles/global.css`; components use them through
  Tailwind classes. `pnpm lint` checks the classes against that stylesheet and their order. Keep
  body text in the full ink and contrast at 4.5:1 or more; motion stays CSS only, and still under
  `prefers-reduced-motion`.
- **A typeface.** Served by the site itself, from a `@fontsource-variable` package
  ([site.md](site.md#typefaces)): a font from another site is refused by the policy and by
  `pnpm perf:check`.
- **A language.** Its code in `src/i18n/locales.ts`, its dictionary, its pages under
  `src/pages/<code>/`, its projects, and its line in the image's not-found map
  (`apps/site/nginx/default.conf.template`; `scripts/site-image.test.mjs` checks they agree).
- **A script.** There is none, and the policy refuses one: the JavaScript budget
  (`apps/site/performance-budget.json`) is 0 kB.

Check: `pnpm --filter site test`, `pnpm verify` (its `perf:check` reads the built pages), and
`E2E_SUITES=site pnpm test:e2e`.

<!-- prometeo:end site -->

## Every project

### Add a dependency

Add it to the package that uses it, never to the root unless it is repository tooling
(`pnpm add -D -w <dependency>`):
<!-- prometeo:begin api -->

- **The product API:** `pnpm --filter api add <dependency>`.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- **The web app:** `pnpm --filter web add <dependency>`. Anything it imports reaches the bundle
  every visit downloads, within `apps/web/performance-budget.json`.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **The mobile app:** `pnpm --filter mobile exec expo install <package>`, always: it picks the
  version the Expo SDK expects. An Expo SDK module first, then a maintained library that supports
  the New Architecture; one with native code needs a new build
  ([Ask for a permission or add a native module](#ask-for-a-permission-or-add-a-native-module)).
  `pnpm expo:doctor` must pass.

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

- **The landing:** `pnpm --filter landing add -D <dependency>`: it builds static pages, so its
  dependencies are build tools.

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

- **Audit Hub:** `pnpm --filter audit-api add <dependency>` or
  `pnpm --filter audit-panel add <dependency>`.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **The portfolio site:** `pnpm --filter site add -D <dependency>`: it builds static pages, so its
  dependencies are build tools; a typeface whose files the pages serve is a dependency
  (`pnpm --filter site add <dependency>`), as its two are.

<!-- prometeo:end site -->

1. **Justify it** in the pull request: maintained, its license, its size (the budgets will tell),
   no simpler alternative. A dependency that two or more packages use is declared once, in the
   catalog of `pnpm-workspace.yaml`, and each `package.json` refers to it as `catalog:`
   ([monorepo.md](monorepo.md#rules-every-change-follows)).
2. **The policy:** `pnpm deps:check` fails on a license outside `scripts/dependency-policy.json`
   (production dependencies need a permissive one) and on a package from a git repository or a URL
   instead of the registry ([SECURITY.md](../SECURITY.md#dependency-policy)). A package that works
   only at the same version as another one, because both are published as one release (as Prisma's
   CLI and client), goes into a release set of the policy and a Dependabot group of its own, and
   `pnpm deps:check` then fails when they drift apart.
3. **Install scripts:** when the package runs one, pnpm reports it as ignored. Decide in
   `allowBuilds` of `pnpm-workspace.yaml`, with the reason; `true` also needs the reviewed exception
   in `scripts/dependency-policy.json`, or `pnpm deps:check` fails.
4. **Brand-new versions:** a version published less than seven days ago is refused
   (`ERR_PNPM_NO_MATURE_MATCHING_VERSION`). Wait or, for an urgent security fix only, exempt that
   exact version in `minimumReleaseAgeExclude`, with its expiry date and the advisory. A package
   whose own dependencies come from a git repository or a tarball URL is refused too
   (`blockExoticSubdeps`), and so is a version published with weaker evidence than its predecessors
   (`trustPolicy`): pick another version, and report it upstream if it looks like a takeover.
5. **Check:** `pnpm security` and `pnpm verify`. Commit `package.json`, `pnpm-lock.yaml` and, if it
   changed, `pnpm-workspace.yaml`.

### Add an environment variable

A setting is validated where it is read, documented next to its example value, and set in each
environment before the code that needs it ships. A required setting the server lacks stops the
service at boot: set it first, then deploy. Secrets never go in a committed file.
<!-- prometeo:begin api -->

**The product API:**

1. Declare it in `apps/api/src/env/env.schema.ts` with its type, default and rules, and a comment
   saying what it is for:

   ```ts
   // Notes one user may keep (protects the database from a single account).
   NOTES_MAX_PER_USER: emptyAsUnset(z.coerce.number().int().positive().default(1000)),
   ```

   Numbers and booleans arrive as strings: use `z.coerce.number()` or the schema's `flag`, and wrap
   a value with a default in `emptyAsUnset(...)`, so an empty `NOTES_MAX_PER_USER=` means the
   default, not the 0 `z.coerce.number()` makes of it. For a value required only in production,
   make it optional and add the check in `superRefine`, as `TRUST_PROXY` does.

2. Read it through the validated module: `import { env } from '../env/env.js'`, then
   `env.NOTES_MAX_PER_USER`. Reading `process.env` anywhere else is a lint error.
3. Add it to `apps/api/.env.example` (commented out when it has a default) with one line of
   explanation, to the table in [environment.md](environment.md#api-variables), and to
   `deploy/vps/api.env.example` when a deployment sets it.
4. Test its rules in `apps/api/src/env/env.schema.spec.ts`: the default and one invalid value. If
   the test suites need a fixed value, set it in `test.env` of `apps/api/vitest.config.ts` or
   `apps/api/vitest.config.int.ts`.
5. Set it in each server's `api.env` ([deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)).

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app:** it reads no build variable but `API_PROXY_TARGET`, in development. A deployment
setting is a runtime value the app fetches from `/app/app-config.json`, public like the bundle:
never a secret. Add it to the JSON that `deploy/web-image/nginx/routes/web.conf.template` returns
and to the one the dev and preview servers serve (`runtimeConfig` in `apps/web/vite.config.ts`),
parse it in `parseRuntimeConfig` (`apps/web/src/monitoring/runtimeConfig.ts`), and list it in
`apps/web/.env.example`, `deploy/vps/web.env.example` and
[environment.md](environment.md#web-variables).

<!-- prometeo:end web -->
<!-- prometeo:begin landing,web -->

**The public web image** (`deploy/web-image`): its default in the `Dockerfile`'s `ENV`, and its
check in `deploy/web-image/nginx/18-validate-runtime-config.sh`, tested by
`scripts/validate-runtime-config.test.mjs`: a missing or malformed value stops the container and
names the variable.

<!-- prometeo:end landing,web -->
<!-- prometeo:begin api -->

On the server, `scripts/deploy-vps.test.mjs` checks that the public web image's settings file names
only what the image reads.

<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

**The mobile app:** its schema in `apps/mobile/src/config/env.schema.ts`, its line in
`apps/mobile/src/config/env.ts`, `apps/mobile/.env.example`, and
[releases.md](releases.md#environment-variables); then the EAS environments
(`eas env:create --environment <name> ...`). An `EXPO_PUBLIC_*` value is compiled into the app and
readable by anyone who has it: never a secret.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub:** [Add an Audit Hub setting](#add-an-audit-hub-setting).

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

**The portfolio site** reads variables only while it builds, and everything it builds is public:
never a secret. A new one is read in `apps/site/astro.config.mjs` (validated there, failing the
build with its name), and listed with its example in `apps/site/.env.example`. The site's image
reads `SITE_ORIGIN` when it starts; a new runtime setting is checked in
`apps/site/nginx/18-validate-runtime-config.sh`.

<!-- prometeo:end site -->

<!-- prometeo:begin api,audit -->

### Run with or without Redis

The development Redis runs in Docker Compose, on 127.0.0.1:6470 with the password `app`. Without
Redis, every feature falls back to its in-process implementation: rate limits, cache, locks and
idempotency hold within one instance only.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product API** uses it by default. `pnpm services:up` (and `pnpm dev`) starts it with the
database, and `apps/api/.env.example` points the API at it with the shared rate limits, the shared
cache and a readiness that requires it, as on the reference server
(`REDIS_URL=redis://:app@localhost:6470`, `REDIS_REQUIRED=true`, `RATE_LIMIT_STORE=redis`,
`CACHE_STORE=redis`). To run without it, remove those four lines from `apps/api/.env`; the Redis
integration specs are then skipped locally (never in CI).

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub** leaves it off: `apps/audit-api/.env.example` names no Redis, and `pnpm services:up`
starts one only when the project has the product API too. To use it, start it with
`docker compose up -d --wait redis`, and set `REDIS_URL=redis://:app@127.0.0.1:6470` in
`apps/audit-api/.env`. Its keys stay apart, under the prefix `audit:` (`REDIS_KEY_PREFIX`).

<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

1. **Check:** the box `pnpm dev` prints shows Redis, the API logs `Redis connected (<host>)` and its
   boot line says `Redis on`, and readiness (`/api/health/ready`) shows `"redis": "ok"`.
   `docker compose stop redis` shows the degraded mode, and `docker compose start redis` the
   recovery.
2. **Another port or password:** `REDIS_PORT` and `REDIS_PASSWORD` in the root `.env`, and the same
   in `REDIS_URL`.
3. **Production:** a private Redis with TLS and an ACL user, `REDIS_URL=rediss://...` from the
   secret store, and `REDIS_KEY_PREFIX` per environment ([security.md](security.md#redis)).
   `REDIS_REQUIRED=true` only where the application must not run without it.

### Turn on error tracking

Errors reach Sentry when a DSN is set; without one they are only logged
([observability.md](observability.md#error-tracking)). Create one Sentry project per app, and set
`APP_ENVIRONMENT` everywhere. Deploy images built by CI (their release is the commit SHA). Then
check that the boot line says `error tracking on`, and set alert rules in Sentry for every
project ([alerting.md](alerting.md#alert-catalog)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product API** (a Node.js project): `SENTRY_DSN` in each server's `api.env`.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app** (a browser project): `WEB_SENTRY_DSN` in each server's `web.env`; the app reads it
at runtime from `/app/app-config.json`.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app** (a React Native project): `EXPO_PUBLIC_SENTRY_DSN` in each EAS environment, and
`SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` for the source maps
([releases.md](releases.md#environment-variables),
[ci-cd.md](ci-cd.md#secrets-and-variables)). Builds and updates made by the workflows tag every
event with their release, build and update id. Check with a test error from a preview build: it
appears with a readable stack trace.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub:** `SENTRY_DSN` in the server's `api.env` and `WEB_SENTRY_DSN` in its `panel.env`
(`deploy/audit-vps/`).

<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Turn on tracing and metrics

Every API exports traces and metrics over OTLP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set, and loads
no OpenTelemetry code when it is not ([observability.md](observability.md#opentelemetry)).

1. **Try it locally:** `docker compose --profile observability up -d`, then
   `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4378` in the API's `.env`, and restart `pnpm dev`.
   The boot line says `tracing and metrics on`. Grafana is at http://localhost:3072: Dashboards,
   Alerting, and Explore for Tempo and Prometheus.
2. **Deployed:** the `OTEL_EXPORTER_OTLP_ENDPOINT` of your collector or provider, its credentials
   in `OTEL_EXPORTER_OTLP_HEADERS` (in the server's `api.env`), a sampler
   (`OTEL_TRACES_SAMPLER=parentbased_traceidratio`, `OTEL_TRACES_SAMPLER_ARG=0.1`), and
   `APP_ENVIRONMENT`.
3. Import the dashboards and load the alert rules of `observability/` into your backend, and route
   the alerts by severity ([observability.md](observability.md#use-them-with-your-backend)).
4. **Kill switch:** `OTEL_SDK_DISABLED=true`.

What each app exports:

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product API:** `apps/api/.env`; the dashboards `api-service.json` and `api-slo.json`, the
rules `api-alerts.yaml` and `api-slo.yaml`.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app:** its Web Vitals reach the backend as metrics of the product API, sampled by
`WEB_VITALS_SAMPLE_RATE`; the dashboard `web-vitals.json`, the rules `web-vitals-alerts.yaml`.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app:** its push notifications and the installed apps refused as outdated reach the
backend as metrics of the product API; the dashboard `mobile-app.json`, the rules
`mobile-app-alerts.yaml`.

<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub:** `apps/audit-api/.env`; the dashboards and rules named `audit-*`, its panel's Web
Vitals included ([operations.md](audit/operations.md#web-vitals)).

<!-- prometeo:end audit -->

### Pull changes from the team

After `git pull`, or after switching branches:

- `pnpm-lock.yaml` changed: `pnpm install`.
  <!-- prometeo:begin api,audit -->
- An API's migrations changed: `pnpm db:migrate` (`--app api` or `--app audit-api` when the project
  has both). It applies them and regenerates the client.
- An `.env.example` changed: copy the new variables into your `.env` files.
- A file of `openapi/` changed: nothing, the generated types come in the same commit.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin mobile -->
- The mobile app's native configuration changed (`apps/mobile/app.config.ts`, a module with native
  code): `pnpm prebuild`, then `pnpm android` or `pnpm ios` for a new development build.
  <!-- prometeo:end mobile -->

`pnpm dev`, `pnpm lint`, `pnpm typecheck` and the test commands regenerate the generated files; if the editor still shows old types, run "TypeScript: Restart TS
Server".

### Raise coverage thresholds or a budget

- **Coverage:** when a pull request raises an app's coverage, raise its thresholds to the new
  values, rounded down, in the same pull request. When new code lowers coverage below the floor,
  the gate fails: add the missing tests, usually error paths and every service method. Lowering a
  threshold needs a reviewed reason ([testing.md](testing.md#coverage)).
- **Budgets:** before raising one, look for the heavy dependency, or the code that could load
  later. A budget of 0 kB is a decision, not a measurement
  ([testing.md](testing.md#performance-budget)).

Where each app keeps them:
<!-- prometeo:begin api -->

- **The product API:** the thresholds in `apps/api/vitest.config.ts`.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

- **The web app:** the thresholds in `apps/web/vite.config.ts`, the budget in
  `apps/web/performance-budget.json`.

<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

- **The mobile app:** the thresholds in `apps/mobile/jest.config.js`, the bundle budget in
  `apps/mobile/bundle-budget.json` ([performance.md](performance.md)).

<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

- **The landing:** the thresholds in `apps/landing/vitest.config.ts`, the budget in
  `apps/landing/performance-budget.json` (JavaScript at 0 kB).

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

- **Audit Hub:** the thresholds in `apps/audit-api/vitest.config.ts` and
  `apps/audit-panel/vite.config.ts`, the panel's budget in
  `apps/audit-panel/performance-budget.json`.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

- **The portfolio site:** the thresholds in `apps/site/vitest.config.ts` (100 %), the budget in
  `apps/site/performance-budget.json` (JavaScript at 0 kB).

<!-- prometeo:end site -->

### Add another app or a background worker

A new folder in `apps/` with its own `package.json` (unscoped: the workspace picks it up), a
tsconfig extending `tsconfig.base.json`, its own `eslint.config.mjs` composed from
`@prometeo/eslint-config`, and whichever of the shared tasks apply (`generate`, `build`,
`typecheck`, `lint`, `test`, `test:coverage`, `test:integration`, `perf:check`): the root commands
run them through Turborepo ([monorepo.md](monorepo.md#rules-every-change-follows)). Code two apps
share goes in `packages/`, under `@prometeo/*`. If it runs as a container, give it a Dockerfile; its
own CI jobs (an integration suite, an image) need it in `APPS` of `scripts/ci/plan.mjs`
([ci-cd.md](ci-cd.md)). Say which target owns it in `tooling/prometeo/targets.mjs`, so
`pnpm prometeo` keeps or drops it with that target ([monorepo.md](monorepo.md#the-registry)).
<!-- prometeo:begin api,audit -->

A background worker fed by a job queue follows the API's patterns
([architecture.md](architecture.md#job-queues)): a validated environment, structured logs, the
same shutdown sequence, idempotent jobs, and ids rather than personal data in its payloads.
<!-- prometeo:end api,audit -->
