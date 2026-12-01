import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RouteRateLimit } from '../common/guards/rate-limit.guard.js';
import { ApiData, ApiErrors, ZodBody } from '../common/openapi/index.js';
import {
  PASSWORD_RESET_CONFIRM_RATE_LIMIT,
  PASSWORD_RESET_REQUEST_RATE_LIMIT,
  SIGN_UP_RATE_LIMIT,
} from './auth.constants.js';
import {
  type AuthCapabilities,
  AuthCapabilitiesSchema,
  type PasswordResetConfirmDto,
  PasswordResetConfirmSchema,
  type PasswordResetRequestDto,
  PasswordResetRequestSchema,
  type SignUpDto,
  SignUpSchema,
} from './dto/auth.schemas.js';
import { PasswordResetService } from './password-reset.service.js';
import { SignUpService } from './sign-up.service.js';

// The public account routes every client uses, the web app and the mobile
// app alike. The routes that start or end a session are each client's own:
// browser-sessions.controller.ts (the refresh token in an httpOnly cookie)
// and mobile-sessions.controller.ts (in the body, under /api/mobile):
// docs/adr/0014-one-api-for-browser-and-mobile-sessions.md. Browsers'
// cross-site requests never reach these routes: the global Fetch Metadata
// guard refuses them first, and only JSON bodies are accepted.
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly passwordReset: PasswordResetService,
    private readonly signUp: SignUpService,
  ) {}

  // Public and the same for everyone: each client shows only what works here.
  @Get('capabilities')
  @ApiOperation({
    summary:
      'What this deployment offers: password recovery, public sign-up, change of email, invitations',
  })
  @ApiData(AuthCapabilitiesSchema)
  capabilities(): AuthCapabilities {
    return {
      passwordReset: this.passwordReset.available,
      signUp: this.signUp.available,
      // These need email only: the same answer as passwordReset.
      emailChange: this.passwordReset.available,
      invitations: this.passwordReset.available,
    };
  }

  // Public sign-up (docs/security.md#sign-up), when SIGN_UP_ENABLED. The same
  // answer, at the same speed, whether the address has an account or not.
  @Post('sign-ups')
  @HttpCode(202)
  @RouteRateLimit(SIGN_UP_RATE_LIMIT)
  @ApiOperation({
    summary: 'Sign up: ask for a confirmation link',
    description:
      'Answers 202 for any well-formed request whose password follows the policy. A new address gets a one-time link (valid 24 hours) to confirm it; one that already has an account gets a notice to its owner instead. No account exists until the link is confirmed. 400: the password is refused (too short, too common, too easy to guess, or containing the email or name). 403: sign-up is closed here.',
  })
  @ZodBody(SignUpSchema)
  @ApiResponse({ status: 202, description: 'Accepted' })
  @ApiErrors(400, 403)
  requestSignUp(@Body() body: SignUpDto): void {
    this.signUp.request(body);
  }

  // The same answer, at the same speed, for every address: whether it has an
  // account is never told (docs/security.md#password-recovery). Each address
  // gets at most one message a minute and a few a day (the outbox).
  @Post('password-resets')
  @HttpCode(204)
  @RouteRateLimit(PASSWORD_RESET_REQUEST_RATE_LIMIT)
  @ApiOperation({
    summary: 'Ask for a password reset link',
    description:
      'Answers 204 for any well-formed address. If it has an account, a message with a one-time link (valid 30 minutes) is on its way. 503 when this deployment sends no email.',
  })
  @ZodBody(PasswordResetRequestSchema)
  @ApiResponse({ status: 204, description: 'Accepted' })
  @ApiErrors(400, 403, 503)
  requestPasswordReset(@Body() body: PasswordResetRequestDto): void {
    this.passwordReset.request(body.email);
  }

  @Post('password-resets/confirm')
  @HttpCode(204)
  @RouteRateLimit(PASSWORD_RESET_CONFIRM_RATE_LIMIT)
  @ApiOperation({
    summary: "Choose a new password with a reset link's token",
    description:
      'The token works once. Every session of the account ends; nobody is signed in. 400: the new password is refused (too short, too common, too easy to guess, or containing the email or name), the link still works. 404: the link is invalid, used or expired.',
  })
  @ZodBody(PasswordResetConfirmSchema)
  @ApiResponse({ status: 204, description: 'Password changed' })
  @ApiErrors(400, 403, 404)
  async confirmPasswordReset(@Body() body: PasswordResetConfirmDto): Promise<void> {
    await this.passwordReset.confirm(body.token, body.password);
  }
}
