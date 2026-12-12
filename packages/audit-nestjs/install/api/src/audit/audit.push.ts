import type { Provider } from '@nestjs/common';
import { PushOutboxService } from '../infrastructure/push/push-outbox.service.js';
import type { PushTemplate } from '../infrastructure/push/push.templates.js';
import { AUDIT_PUSH, PROMPT_TTL_MS } from './audit.constants.js';
import type { AuditPromptPush } from './audit.ports.js';
import { securityPromptPath } from './contract/index.js';

// "Was it you?" on the user's phones (docs/audit/adr/0013), through this
// project's devices and push outbox (src/infrastructure/push): the prompt's
// push is queued in the transaction that stores the prompt, as the push kind
// `security_prompt`, whose template below `pnpm connector add` registered in
// src/infrastructure/push/push.templates.ts. The push carries only the screen
// it opens (the prompt's, src/lib/links.ts in the app), never an action: the
// person answers there. Created once by `pnpm connector add`; the project's
// own code from then on: its words are yours to change.

/** A prompt's id, as the connector stores it. */
const PROMPT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const securityPromptPush: PushTemplate = {
  // Worth sending while the prompt can be answered.
  ttlMs: PROMPT_TTL_MS,
  render: (message) => {
    const payload = message.payload as { promptId?: unknown } | null;
    const promptId = payload?.promptId;
    if (typeof promptId !== 'string' || !PROMPT_ID.test(promptId)) return null;
    return {
      title: 'Was it you?',
      body: 'Someone signed in to your account. Open the app to answer.',
      data: { url: securityPromptPath(promptId) },
    };
  },
};

/** The prompts' pushes through the push outbox; none while the project's push is off. */
export function promptPushOf(outbox: PushOutboxService): AuditPromptPush | null {
  if (!outbox.enabled) return null;
  return {
    enqueue: (tx, prompt) =>
      outbox.enqueue(tx, {
        kind: 'security_prompt',
        userId: prompt.userId,
        payload: { promptId: prompt.id },
      }),
  };
}

/** The connector's AUDIT_PUSH (audit.wiring.ts). */
export const auditPush: Provider = {
  provide: AUDIT_PUSH,
  useFactory: promptPushOf,
  inject: [PushOutboxService],
};
