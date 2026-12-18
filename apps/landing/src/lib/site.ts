// The product's name on the public site: the one place to rename it.
// REQUIERE CONFIGURACIÓN.
// prometeo:begin mobile
// The same as the app's (apps/mobile/app.config.ts, APP.name).
// prometeo:end mobile
export const SITE_NAME = 'Template App';

// Where people write about their data: deletion requests from the web
// (pages/delete-account.astro) and privacy questions (pages/privacy.astro).
// An address of the project that someone reads. REQUIERE CONFIGURACIÓN.
export const PRIVACY_EMAIL = 'privacy@example.com';

// Where people write to the project: the main action of a landing with no
// client to open (lib/actions.ts). An address of the project that someone
// reads. REQUIERE CONFIGURACIÓN.
export const CONTACT_EMAIL = 'hello@example.com';

// The picture shown when a page of the site is shared (Open Graph): a PNG in
// public/, 1200 × 630 as social networks expect. Its texts are the name and
// the language codes, so one picture serves every language, beside a sketch
// of a screen that is no device in particular, so it serves every client too.
// Replace it with the product's own, at the same size (a spec checks it).
export const SHARE_IMAGE = { path: '/og.png', width: 1200, height: 630 } as const;
