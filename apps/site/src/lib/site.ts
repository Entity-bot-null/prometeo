// The site owner's facts that are the same in every language: the one place
// to make the template someone's site. The texts in each language are in
// src/i18n/<code>.ts; the projects in src/content/work/.
// REQUIERE CONFIGURACIÓN: everything below describes a sample person.

/**
 * Whether the site still shows the template's sample person and projects.
 * Set it to false once the name, the email, the links, the texts and the
 * projects are the owner's: until then every page asks search engines to
 * leave it out (src/layouts/Base.astro, robots.txt), so a forgotten sample
 * is never what a search for the name finds.
 */
export const SAMPLE = true;

/**
 * The owner's name: the site's title and, set as large as the screen allows,
 * the first thing every visitor sees. `lines` is how it breaks on the home
 * page (two lines read best; one long line is split at its last space).
 */
export const OWNER = {
  name: 'Ada Ferrer',
  lines: ['Ada', 'Ferrer'],
  /** Two letters for the corner of every page and the icon (public/favicon.svg). */
  monogram: 'AF',
} as const;

/** Where people write: an address someone reads. */
export const EMAIL = 'hello@example.com';

/** Profiles elsewhere, in the order the footer lists them. */
export const ELSEWHERE: readonly { readonly label: string; readonly href: string }[] = [
  { label: 'GitHub', href: 'https://github.com/' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/' },
  { label: 'Instagram', href: 'https://www.instagram.com/' },
];

/**
 * The picture shown when a page of the site is shared (Open Graph): a PNG in
 * public/, 1200 × 630 as social networks expect. Its text is the name only,
 * so one picture serves every language. Replace it with your own at the same
 * size (a spec checks it).
 */
export const SHARE_IMAGE = { path: '/og.png', width: 1200, height: 630 } as const;

/** A mailto: link to EMAIL with its subject already written. */
export function mailto(subject: string): string {
  return `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;
}
