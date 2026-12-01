import { Module } from '@nestjs/common';
import { AccountModule } from '../account/account.module.js';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { AuthModule } from './auth.module.js';
// prometeo:begin web
import { BrowserSessionsController } from './browser-sessions.controller.js';
// prometeo:end web
// prometeo:begin mobile
import { MobileSessionsController } from './mobile-sessions.controller.js';
// prometeo:end mobile

// The routes that start, renew and end sessions, one controller per client
// (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md): the web app's,
// with the refresh token in an httpOnly cookie, and the mobile app's, under
// /api/mobile, with the refresh token in the body. Both start sessions
// through the same services (sign-in, a sign-up's confirmation, an accepted
// invitation, a password change), so this module sits above the modules
// that own them.
@Module({
  imports: [AuthModule, AccountModule, InvitationsModule],
  controllers: [
    // prometeo:begin web
    BrowserSessionsController,
    // prometeo:end web
    // prometeo:begin mobile
    MobileSessionsController,
    // prometeo:end mobile
  ],
})
export class ClientSessionsModule {}
