import { describe, expect, it } from 'vitest';
import type { ClaimedPush } from '../infrastructure/push/push.types.js';
import { securityPromptPush } from './audit.push.js';

// The push template of "Was it you?" (audit.push.ts): what it shows, and
// nothing for a payload it cannot trust. Created once by `pnpm connector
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
