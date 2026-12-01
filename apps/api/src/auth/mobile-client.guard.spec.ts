import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { BROWSER_REFUSED, MobileClientGuard } from './mobile-client.guard.js';

const guard = new MobileClientGuard();

function contextWith(headers: Record<string, string>): ExecutionContext {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
  );
  const req = { get: (name: string) => lower[name.toLowerCase()] } as unknown as Request;
  return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
}

describe('MobileClientGuard', () => {
  it("lets the app's requests through: native code sends no browser header", () => {
    expect(
      guard.canActivate(
        contextWith({
          'X-App-Platform': 'android',
          'X-App-Version': '1.4.0',
          Authorization: 'Bearer x',
          // A load balancer's cookie in the platform's jar is no browser session.
          Cookie: 'AWSALB=abc',
        }),
      ),
    ).toBe(true);
  });

  it.each([
    ['an Origin', { Origin: 'https://app.example.com' }],
    ['an opaque Origin', { Origin: 'null' }],
    ['Sec-Fetch-Site', { 'Sec-Fetch-Site': 'same-origin' }],
    ['Sec-Fetch-Mode', { 'Sec-Fetch-Mode': 'cors' }],
    ['Sec-Fetch-Dest', { 'Sec-Fetch-Dest': 'empty' }],
    ['a refresh cookie', { Cookie: 'refresh_token=abc' }],
    ["production's refresh cookie", { Cookie: 'a=1; __Host-refresh_token=abc' }],
  ])('refuses a request with %s: a browser sent it', (_what, headers) => {
    expect(() => guard.canActivate(contextWith(headers))).toThrow(
      new ForbiddenException(BROWSER_REFUSED),
    );
  });
});
