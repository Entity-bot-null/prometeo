import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { errorResponse } from '../common/openapi/api.decorators.js';
import { SessionClientOnly } from './jwt-auth.guard.js';
import { carriesRefreshCookie } from './session-cookies.js';

/** The answer to a browser on the app's routes. */
export const BROWSER_REFUSED = 'This route is for the mobile app, not for browsers';

// Headers only a browser sends, and sends by itself: no script can set or
// remove them (forbidden header names). Every browser sends Origin on a
// request that is not a GET or a HEAD, and current ones label every request
// with Fetch Metadata. The app's native networking sends none of them.
const BROWSER_HEADERS = ['Origin', 'Sec-Fetch-Site', 'Sec-Fetch-Mode', 'Sec-Fetch-Dest'] as const;

// The app's routes (/api/mobile: its session in the body, its push devices)
// refuse anything a browser sent, and anything carrying a browser's refresh
// cookie: no page, a script injected into the web app included, can make a
// browser obtain a refresh token in a body or register a device, and a
// cookie never authenticates the app's flows
// (docs/adr/0014-one-api-for-browser-and-mobile-sessions.md). Runs before
// the route's body is read.
@Injectable()
export class MobileClientGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (BROWSER_HEADERS.some((name) => req.get(name) !== undefined) || carriesRefreshCookie(req)) {
      throw new ForbiddenException(BROWSER_REFUSED);
    }
    return true;
  }
}

/**
 * The mobile app's routes only: browsers are refused (MobileClientGuard), and
 * behind @Auth() only the app's access tokens pass (SessionClientOnly).
 */
export function MobileOnly() {
  return applyDecorators(
    UseGuards(MobileClientGuard),
    SessionClientOnly('mobile'),
    ApiResponse(errorResponse(403)),
  );
}
