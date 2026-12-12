import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AccountService } from '../account/account.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RouteRateLimit } from '../common/guards/rate-limit.guard.js';
import type { ApiEnvelope } from '../common/interceptors/transform.interceptor.js';
import { ApiData, ApiErrors, ZodBody } from '../common/openapi/index.js';
import type { RequestUser } from '../common/types/request-user.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import {
  INVITATION_ACCEPT_RATE_LIMIT,
  PASSWORD_CHANGE_RATE_LIMIT,
  REFRESH_RATE_LIMIT,
  SIGN_IN_RATE_LIMIT,
  SIGN_UP_CONFIRM_RATE_LIMIT,
} from './auth.constants.js';
import { Auth } from './auth.decorator.js';
import { AuthService, type SignInResult } from './auth.service.js';
import {
  type ChangePasswordDto,
  ChangePasswordSchema,
  type InvitationAcceptDto,
  InvitationAcceptSchema,
  type LogoutDto,
  LogoutSchema,
  type MobileSession,
  MobileSessionSchema,
  type RefreshDto,
  RefreshSchema,
  type SignInDto,
  SignInSchema,
  type SignUpConfirmDto,
  SignUpConfirmSchema,
} from './dto/auth.schemas.js';
import { MobileOnly } from './mobile-client.guard.js';
import { SignUpService } from './sign-up.service.js';

/** The app's session body: the refresh token travels in it (and only here). */
function mobileSession({ session, refresh }: SignInResult): MobileSession {
  const { accessToken, expiresIn, user } = session;
  return { accessToken, refreshToken: refresh.token, expiresIn, user };
}

// The mobile app's session: the access token and the refresh token travel in
// the bodies, the app keeps the refresh token in the device's secure storage
// and sends the access token as a bearer, no cookie set or read
// (docs/adr/0007-mobile-sessions-with-refresh-tokens-in-the-body.md). These
// routes are the app's alone (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md):
// a request a browser sent is refused before anything else (MobileClientGuard),
// so no page can obtain a refresh token in a body; every session started here
// belongs to the mobile client, its refresh token works here only, and only
// its access tokens pass the authenticated route below.
@Controller('mobile')
@MobileOnly()
export class MobileSessionsController {
  constructor(
    private readonly auth: AuthService,
    private readonly signUp: SignUpService,
    private readonly invitations: InvitationsService,
    private readonly account: AccountService,
  ) {}

  @Post('auth/sign-in')
  @HttpCode(200)
  @RouteRateLimit(SIGN_IN_RATE_LIMIT)
  @ApiTags('mobile')
  @ApiOperation({
    summary: 'Sign in with email and password (mobile app)',
    description:
      'Returns a short-lived access token, a single-use refresh token and the user. The app keeps the refresh token in the secure storage of the device. Every sign-in starts a session of its own. 403: sent by a browser. 429: too many attempts for this address from this client.',
  })
  @ZodBody(SignInSchema)
  @ApiData(MobileSessionSchema)
  @ApiErrors(400, 401, 403)
  async signIn(@Body() body: SignInDto): Promise<ApiEnvelope<MobileSession>> {
    const result = await this.auth.signIn(body.email, body.password, { client: 'mobile' });
    return { data: mobileSession(result), message: 'Signed in' };
  }

  @Post('auth/refresh')
  @HttpCode(200)
  @RouteRateLimit(REFRESH_RATE_LIMIT)
  @ApiTags('mobile')
  @ApiOperation({
    summary: 'Renew the session: a new access token and a new refresh token (mobile app)',
    description:
      "Each refresh token works once and is replaced by the one returned. The same token presented again within 30 seconds of its renewal, while the token that renewal returned is still unused, is a retry after a lost answer: it gets a new pair, and the unused one stops working. Presented again in any other way, the token ends its whole session family (theft response); so does a web app's token. 401: invalid, expired, revoked or reused. 403: sent by a browser.",
  })
  @ZodBody(RefreshSchema)
  @ApiData(MobileSessionSchema)
  @ApiErrors(400, 401, 403)
  async refresh(@Body() body: RefreshDto): Promise<ApiEnvelope<MobileSession>> {
    const result = await this.auth.refresh(body.refreshToken, 'mobile');
    return { data: mobileSession(result), message: 'Session refreshed' };
  }

  // Idempotent: the presented token's whole family is revoked if known; an
  // unknown, expired or already revoked token answers the same.
  @Post('auth/logout')
  @HttpCode(204)
  @ApiTags('mobile')
  @ApiOperation({
    summary: 'End the session family of a refresh token (mobile app)',
    description:
      'Idempotent: 204 whether the token was live, already ended or unknown. 403: sent by a browser.',
  })
  @ZodBody(LogoutSchema)
  @ApiResponse({ status: 204, description: 'Signed out' })
  @ApiErrors(400, 403)
  async logout(@Body() body: LogoutDto): Promise<void> {
    await this.auth.logout(body.refreshToken, 'mobile');
  }

  @Post('auth/sign-ups/confirm')
  @HttpCode(200)
  @RouteRateLimit(SIGN_UP_CONFIRM_RATE_LIMIT)
  @ApiTags('mobile')
  @ApiOperation({
    summary: "Confirm a sign-up with its link's token and its password (mobile app)",
    description:
      'Creates the account and signs it in, like a sign-in (access token, refresh token, user). 401: not the password chosen at sign-up (a few wrong ones drop the sign-up). 403: sign-up is closed here, or sent by a browser. 404: the link is invalid, replaced, used or expired. 409: the address got an account meanwhile.',
  })
  @ZodBody(SignUpConfirmSchema)
  @ApiData(MobileSessionSchema)
  @ApiErrors(400, 401, 403, 404, 409)
  async confirmSignUp(@Body() body: SignUpConfirmDto): Promise<ApiEnvelope<MobileSession>> {
    const result = await this.signUp.confirm(body.token, body.password, { client: 'mobile' });
    return { data: mobileSession(result), message: 'Account created' };
  }

  // The invitation's link, opened from the invited mailbox in the app (a
  // universal link or App Link), signed in or not, or as someone else: the
  // token is the credential. The app sends no access token here.
  @Post('auth/invitations/accept')
  @HttpCode(200)
  @RouteRateLimit(INVITATION_ACCEPT_RATE_LIMIT)
  @ApiTags('mobile')
  @ApiOperation({
    summary:
      "Accept an invitation with its link's token, choosing a name and a password (mobile app)",
    description:
      "Creates the account with the invitation's role and signs it in, like a sign-in (access token, refresh token, user). 400: the password is refused (too short, too common, too easy to guess, or containing the email or name); the link still works. 403: sent by a browser. 404: the invitation is invalid, replaced, revoked, used or expired. 409: the address got an account meanwhile.",
  })
  @ZodBody(InvitationAcceptSchema)
  @ApiData(MobileSessionSchema)
  @ApiErrors(400, 403, 404, 409)
  async acceptInvitation(@Body() body: InvitationAcceptDto): Promise<ApiEnvelope<MobileSession>> {
    const result = await this.invitations.accept(body.token, body.name, body.password, {
      client: 'mobile',
    });
    return { data: mobileSession(result), message: 'Invitation accepted' };
  }

  // The app's access tokens only (@MobileOnly on the controller).
  @Post('account/password')
  @HttpCode(200)
  @Auth()
  @RouteRateLimit(PASSWORD_CHANGE_RATE_LIMIT)
  @ApiTags('mobile')
  @ApiOperation({
    summary: 'Change the password, confirming the current one (mobile app)',
    description:
      "Every session ends, this one included; this device carries on with the new session returned (access token, refresh token, user), which the app adopts. 400: the new password is refused (too short, too common, too easy to guess, or containing the email or name). 403: the current password is wrong, the access token is a web app's, or sent by a browser. 409: the password changed meanwhile.",
  })
  @ZodBody(ChangePasswordSchema)
  @ApiData(MobileSessionSchema)
  @ApiErrors(400, 403, 409)
  async changePassword(
    @CurrentUser() user: RequestUser,
    @Body() body: ChangePasswordDto,
  ): Promise<ApiEnvelope<MobileSession>> {
    const result = await this.account.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
      'mobile',
    );
    return { data: mobileSession(result), message: 'Password changed' };
  }
}
