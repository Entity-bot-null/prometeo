import type { PushTemplate } from '../infrastructure/push/push.templates.js';
import { PROMPT_TTL_MS } from './audit.constants.js';
import { securityPromptPath } from './contract/index.js';

// "Was it you?" on the user's phones (docs/audit/adr/0013): the project's
// push template for the prompts Audit Hub asks about, registered in
// src/infrastructure/push/push.templates.ts as `security_prompt` by
// `pnpm connector add`. The push carries only the screen it opens (the
// prompt's, src/lib/links.ts in the app), never an action: the person
// answers there. Created once by `pnpm connector add`; the project's own
// code from then on: its words are yours to change.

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
