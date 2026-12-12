import { describe, expect, it } from 'vitest';
import type {
  PushEnqueueInput,
  PushOutboxService,
} from '../infrastructure/push/push-outbox.service.js';
import type { ClaimedPush } from '../infrastructure/push/push.types.js';
import type { Prisma } from '../prisma/generated/client.js';
import { promptPushOf, securityPromptPush } from './audit.push.js';
import type { SecurityPrompt } from './audit.ports.js';

// "Was it you?" through the project's push outbox (audit.push.ts): what is
// queued with a prompt, and what its push shows, nothing for a payload it
// cannot trust. Created once by `pnpm connector
// add`; the project's own code from then on.

const PROMPT_ID = '0199f0c4-0000-7000-8000-00000000a001';

const claimed = (payload: unknown): ClaimedPush => ({
  id: '0199f0c4-0000-7000-8000-00000000b001',
  kind: 'security_prompt',
  userId: '0199f0c4-0000-7000-8000-00000000c001',
  deviceId: '0199f0c4-0000-7000-8000-00000000d001',
  pushToken: 'ExponentPushToken[phone]',
  payload,
  attempts: 1,
  expiresAt: new Date('2026-12-08T00:00:00Z'),
  createdAt: new Date('2026-12-01T00:00:00Z'),
  requestId: null,
});

describe('securityPromptPush', () => {
  it("opens the prompt's screen, and says nothing else", () => {
    expect(securityPromptPush.render(claimed({ promptId: PROMPT_ID }))).toEqual({
      title: 'Was it you?',
      body: 'Someone signed in to your account. Open the app to answer.',
      data: { url: `/security/prompts/${PROMPT_ID}` },
    });
  });

  it('drops a push whose prompt id is missing or not one', () => {
    for (const payload of [null, {}, { promptId: 42 }, { promptId: '../settings' }]) {
      expect(securityPromptPush.render(claimed(payload))).toBeNull();
    }
  });

  it('is worth sending while the prompt can be answered', () => {
    expect(securityPromptPush.ttlMs).toBe(7 * 24 * 60 * 60_000);
  });
});

describe('promptPushOf', () => {
  const prompt: SecurityPrompt = {
    id: PROMPT_ID,
    userId: '0199f0c4-0000-7000-8000-00000000c001',
    hubEventId: '0199f0c4-0000-7000-8000-00000000e001',
    signals: ['new_device'],
    context: {},
    expiresAt: new Date('2026-12-08T00:00:00Z'),
    answer: null,
    answeredAt: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
  };
  const tx = {} as Prisma.TransactionClient;

  /** The push outbox as the connector uses it: on or off, and what it was asked to queue. */
  function outbox(enabled: boolean) {
    const queued: { tx: unknown; input: PushEnqueueInput }[] = [];
    const service = {
      enabled,
      enqueue: (into: unknown, input: PushEnqueueInput) => {
        queued.push({ tx: into, input });
        return Promise.resolve(2);
      },
    } as unknown as PushOutboxService;
    return { service, queued };
  }

  it("queues the prompt's push for its user's devices, in the prompt's transaction", async () => {
    const { service, queued } = outbox(true);
    await expect(promptPushOf(service)?.enqueue(tx, prompt)).resolves.toBe(2);
    expect(queued).toEqual([
      {
        tx,
        input: { kind: 'security_prompt', userId: prompt.userId, payload: { promptId: PROMPT_ID } },
      },
    ]);
  });

  it("queues nothing while the project's push is off", () => {
    expect(promptPushOf(outbox(false).service)).toBeNull();
  });
});
