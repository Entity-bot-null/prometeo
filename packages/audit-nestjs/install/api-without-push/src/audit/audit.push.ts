import type { Provider } from '@nestjs/common';
import { AUDIT_PUSH } from './audit.constants.js';

// "Was it you?" on the user's phones (docs/audit/adr/0013) goes through the
// project's push outbox, and this API has none (no src/infrastructure/push:
// a project without the mobile app): the prompts wait on the account's
// security screens instead. Created once by `pnpm connector add`; the
// project's own code from then on: with push notifications added later,
// provide its outbox here (docs/audit/connection-guide.md#push-notifications).

/** The connector's AUDIT_PUSH (audit.wiring.ts): off. */
export const auditPush: Provider = { provide: AUDIT_PUSH, useValue: null };
