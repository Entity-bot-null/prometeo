// Where the browser suite reaches the public web image
// (deploy/web-image/Dockerfile), which e2e/playwright.config.ts builds and
// starts through scripts/e2e-web-image.mjs, the release it is built for, the
// apps it is built with, and the mobile app identity it runs with, made up
// for the tests (docs/environment.md#web-variables): its link files exist.
// E2E_WEB_IMAGE_PORT moves it when 8092 is taken.
export const WEB_IMAGE_PORT = Number(process.env.E2E_WEB_IMAGE_PORT ?? 8092);
export const WEB_IMAGE_URL = `http://localhost:${String(WEB_IMAGE_PORT)}`;
export const WEB_IMAGE_RELEASE = 'e2e';
// The image a project without a web app gets (WEB_IMAGE_APPS, stage.sh): the
// landing, the open-in-app page at the mobile app's links, their files.
export const WEB_IMAGE_APPS = 'landing mobile';

export const TEST_APP_IDENTITY = {
  APPLE_TEAM_ID: 'ABCDE12345',
  IOS_BUNDLE_ID: 'com.example.templateapp',
  ANDROID_PACKAGE: 'com.example.templateapp',
  ANDROID_SHA256_CERT_FINGERPRINTS: Array.from({ length: 32 }, (_, index) =>
    index.toString(16).toUpperCase().padStart(2, '0'),
  ).join(':'),
} as const;
