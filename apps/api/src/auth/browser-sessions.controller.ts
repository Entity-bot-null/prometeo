import { Body, Controller, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AccountService } from '../account/account.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RouteRateLimit } from '../common/guards/rate-limit.guard.js';
import type { ApiEnvelope } from '../common/interceptors/transform.interceptor.js';
import { ApiData, ApiErrors, ZodBody } from '../common/openapi/index.js';
import type { RequestUser } from '../common/types/request-user.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import {
  BROWSER_REFRESH_RATE_LIMIT,
  INVITATION_ACCEPT_RATE_LIMIT,
  PASSWORD_CHANGE_RATE_LIMIT,
  SIGN_IN_RATE_LIMIT,
  SIGN_UP_CONFIRM_RATE_LIMIT,
} from './auth.constants.js';
import { Auth } from './auth.decorator.js';
import { AuthService } from './auth.service.js';
import {
  type BrowserLogoutDto,
  BrowserLogoutSchema,
  type BrowserSession,
  BrowserSessionSchema,
  type ChangePasswordDto,
  ChangePasswordSchema,
  type InvitationAcceptDto,
  InvitationAcceptSchema,
  type SignInDto,
  SignInSchema,
  type SignUpConfirmDto,
  SignUpConfirmSchema,
} from './dto/auth.schemas.js';
import { SessionClientOnly } from './jwt-auth.guard.js';
import { RefreshRaceLostException } from './sessions.service.js';
import {
  clearSessionCookies,
  hasAmbiguousRefreshCookie,
  refreshTokenOf,
  refreshTokensOf,
  respondWithSession,
  setSessionHint,
} from './session-cookies.js';
import { SignUpService } from './sign-up.service.js';

// A browser's session (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md):
// the access token in the body, the refresh token as an httpOnly cookie
// (session-cookies.ts) that no response body ever carries and no route reads
// from a body. Every session this controller starts belongs to the browser
// client: its refresh token works here only, and its access tokens are
// refused by the mobile app's routes. Cross-site requests never reach these
// routes: the global Fetch Metadata guard refuses them first, only JSON
// bodies are accepted, and the cookie is SameSite.
@Controller()
export class BrowserSessionsController {
  constructor(
    private readonly auth: AuthService,
    private readonly signUp: SignUpService,
    private readonly invitations: InvitationsService,
    private readonly account: AccountService,
  ) {}

  @Post('auth/sign-in')
  @HttpCode(200)
  @RouteRateLimit(SIGN_IN_RATE_LIMIT)
  @ApiTags('auth')
  @ApiOperation({
    summary: 'Sign in with email and password (web app)',
    description:
      'Returns a short-lived access token and sets the refresh token as an httpOnly cookie: __Host-refresh_token on Path=/ in production (Secure), refresh_token scoped to /api/auth elsewhere. A session this browser already had is ended. 429: too many attempts for this address from this client.',
  })
  @ZodBody(SignInSchema)
  @ApiData(BrowserSessionSchema)
  @ApiErrors(400, 401, 403)
  async signIn(
    @Body() body: SignInDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiEnvelope<BrowserSession>> {
    const result = await this.auth.signIn(body.email, body.password, {
      client: 'browser',
      previousToken: refreshTokenOf(req),
    });
    return respondWithSession(res, result, 'Signed in');
  }

  // A good token is rotated (new cookie, new access token). When the server
  // says the session is gone (401) the cookies are cleared, so the client
  // stops retrying; three exceptions keep them: two refresh cookies (clearing
  // removes only ours, and the next refresh would then use the planted one),
  // losing a race against another refresh of the same token (the winner's
  // cookie is already in the jar), and any server failure (the session may be
  // fine: a database failover must not sign everyone out).
  @Post('auth/refresh')
  @HttpCode(200)
  @RouteRateLimit(BROWSER_REFRESH_RATE_LIMIT)
  @ApiTags('auth')
  @ApiOperation({
    summary: 'Rotate the refresh cookie and mint a new access token (web app)',
    description:
      'Reads the refresh cookie (__Host-refresh_token in production, refresh_token elsewhere), never a body. Each refresh token works once; presenting one that was rotated more than 30 seconds ago ends its whole session family, and so does presenting a token of the mobile app.',
  })
  @ApiData(BrowserSessionSchema)
  @ApiErrors(401, 403)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiEnvelope<BrowserSession>> {
    if (hasAmbiguousRefreshCookie(req)) {
      throw new UnauthorizedException('Ambiguous session cookies');
    }
    try {
      const token = refreshTokenOf(req);
      if (token === undefined) throw new UnauthorizedException('Missing refresh token');
      return respondWithSession(
        res,
        await this.auth.refresh(token, 'browser'),
        'Session refreshed',
      );
    } catch (error) {
      if (error instanceof UnauthorizedException && !(error instanceof RefreshRaceLostException)) {
        clearSessionCookies(res);
      }
      throw error;
    }
  }

  // Idempotent: the presented token's whole family is revoked if known, then
  // the cookies are cleared. When the database cannot be reached the cookies
  // stay: the family is still live, and the client's retry needs the cookie
  // to end it (a cleared one would make the retry a no-op that reads as done).
  // A logout that names its sessions touches the cookies only when it ended
  // one of them: the jar then holds a session started meanwhile, whose hint
  // the client may have dropped already (it drops it first), so a live one
  // gets it back.
  @Post('auth/logout')
  @HttpCode(204)
  @ApiTags('auth')
  @ApiOperation({
    summary: 'End the current session family and clear the cookies (web app)',
    description:
      "Without sessionIds, ends the refresh cookie's session, whichever it is. With them, ends it only when it is one of those sessions (BrowserSession.sessionId), and clears the cookies only then; a live session started meanwhile is left alone, with its session hint set again.",
  })
  @ZodBody(BrowserLogoutSchema, { required: false })
  @ApiResponse({ status: 204, description: 'Signed out' })
  @ApiErrors(400, 403)
  async logout(
    @Body() body: BrowserLogoutDto | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    // Ids compare in lower case, as the database writes them.
    const only = body?.sessionIds?.map((id) => id.toLowerCase());
    if (only === undefined) {
      const token = refreshTokenOf(req);
      if (token !== undefined) await this.auth.logout(token, 'browser');
      clearSessionCookies(res);
      return;
    }
    // Every refresh cookie the request carries, two included (one planted for
    // a parent domain next to ours): only the named sessions end, so trying
    // each is safe, and the other one's session is left alone.
    const tokens = refreshTokensOf(req);
    let retired = false;
    let liveUntil: Date | undefined;
    for (const token of tokens) {
      const outcome = await this.auth.logoutNamed(token, only);
      if (outcome.retired) retired = true;
      else if (outcome.liveUntil !== undefined) liveUntil = outcome.liveUntil;
    }
    if (retired) clearSessionCookies(res);
    // Its hint back to a live session left alone; not with two refresh
    // cookies (an empty one included), which a refresh refuses anyway.
    else if (liveUntil !== undefined && !hasAmbiguousRefreshCookie(req)) {
      setSessionHint(res, liveUntil);
    }
  }

  @Post('auth/sign-ups/confirm')
  @HttpCode(200)
  @RouteRateLimit(SIGN_UP_CONFIRM_RATE_LIMIT)
  @ApiTags('auth')
  @ApiOperation({
    summary: "Confirm a sign-up with its link's token and its password (web app)",
    description:
      'Creates the account and signs it in, like a sign-in (refresh cookie, access token). 401: not the password chosen at sign-up (a few wrong ones drop the sign-up). 403: sign-up is closed here. 404: the link is invalid, replaced, used or expired. 409: the address got an account meanwhile.',
  })
  @ZodBody(SignUpConfirmSchema)
  @ApiData(BrowserSessionSchema)
  @ApiErrors(400, 401, 403, 404, 409)
  async confirmSignUp(
    @Body() body: SignUpConfirmDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiEnvelope<BrowserSession>> {
    const result = await this.signUp.confirm(body.token, body.password, {
      client: 'browser',
      previousToken: refreshTokenOf(req),
    });
    return respondWithSession(res, result, 'Account created');
  }

  // The invitation's link, opened from the invited mailbox in a browser that
  // is not signed in (or is, as someone else): the token is the credential.
  // Under /api/auth, where the web app sends no access token.
  @Post('auth/invitations/accept')
  @HttpCode(200)
  @RouteRateLimit(INVITATION_ACCEPT_RATE_LIMIT)
  @ApiTags('auth')
  @ApiOperation({
    summary: "Accept an invitation with its link's token, choosing a name and a password (web app)",
    description:
      "Creates the account with the invitation's role and signs it in, like a sign-in (refresh cookie, access token). 400: the password is refused (too short, too common, too easy to guess, or containing the email or name); the link still works. 404: the invitation is invalid, replaced, revoked, used or expired. 409: the address got an account meanwhile.",
  })
  @ZodBody(InvitationAcceptSchema)
  @ApiData(BrowserSessionSchema)
  @ApiErrors(400, 403, 404, 409)
  async acceptInvitation(
    @Body() body: InvitationAcceptDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiEnvelope<BrowserSession>> {
    const result = await this.invitations.accept(body.token, body.name, body.password, {
      client: 'browser',
      previousToken: refreshTokenOf(req),
    });
    return respondWithSession(res, result, 'Invitation accepted');
  }

  // Under /api/account, not /api/auth: the web app sends the access token to
  // every route outside /api/auth/. A browser's access tokens only.
  @Post('account/password')
  @HttpCode(200)
  @Auth()
  @SessionClientOnly('browser')
  @RouteRateLimit(PASSWORD_CHANGE_RATE_LIMIT)
  @ApiTags('account')
  @ApiOperation({
    summary: 'Change the password, confirming the current one (web app)',
    description:
      "Every other session ends; this browser gets a new session (a new access token in the body and a new refresh cookie). 400: the new password is refused (too short, too common, too easy to guess, or containing the email or name). 403: the current password is wrong, or the access token is the mobile app's. 409: the password changed meanwhile.",
  })
  @ZodBody(ChangePasswordSchema)
  @ApiData(BrowserSessionSchema)
  @ApiErrors(400, 403, 409)
  async changePassword(
    @CurrentUser() user: RequestUser,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiEnvelope<BrowserSession>> {
    const result = await this.account.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
      'browser',
    );
    return respondWithSession(res, result, 'Password changed');
  }
}
