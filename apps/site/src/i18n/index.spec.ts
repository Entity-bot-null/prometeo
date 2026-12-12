import { describe, expect, it } from 'vitest';
import {
  alternates,
  DEFAULT_LOCALE,
  isLocale,
  localePath,
  LOCALES,
  messages,
  otherLocales,
} from '.';

describe('localePath', () => {
  it('keeps the default language at the root and the others under their code', () => {
    expect(localePath('en')).toBe('/');
    expect(localePath('en', '/work/')).toBe('/work/');
    expect(localePath('es')).toBe('/es/');
    expect(localePath('es', '/work/tidal/')).toBe('/es/work/tidal/');
  });

  it('keeps a fragment after the page', () => {
    expect(localePath('en', '/#contact')).toBe('/#contact');
    expect(localePath('es', '/#work')).toBe('/es/#work');
  });

  it('refuses a page path that does not start and end with one slash', () => {
    expect(() => localePath('en', 'work/')).toThrow(/page path/);
    expect(() => localePath('en', '/work')).toThrow(/page path/);
    expect(() => localePath('en', '//evil.example/')).toThrow(/page path/);
  });
});

describe('alternates', () => {
  it('lists the page in every language and the default for everyone else', () => {
    expect(alternates('/work/', new URL('https://example.com'))).toEqual([
      { hreflang: 'en', href: 'https://example.com/work/' },
      { hreflang: 'es', href: 'https://example.com/es/work/' },
      { hreflang: 'x-default', href: 'https://example.com/work/' },
    ]);
  });
});

describe('the languages', () => {
  it('know their own codes, with the default among them', () => {
    expect(LOCALES).toContain(DEFAULT_LOCALE);
    expect(isLocale('es')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale(1)).toBe(false);
    expect(otherLocales('en')).toEqual(['es']);
    expect(otherLocales('es')).toEqual(['en']);
  });
});

/** The shape of a dictionary: every key, and the length of every list. */
function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, inner]) => [key, shape(inner)]),
    );
  }
  return typeof value;
}

/** Every text of a dictionary, flattened. */
function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(texts);
  return [];
}

describe('the dictionaries', () => {
  it('say the same things in every language, list for list', () => {
    const reference = shape(messages(DEFAULT_LOCALE));
    for (const locale of LOCALES) expect(shape(messages(locale))).toEqual(reference);
  });

  it('leave no text empty', () => {
    for (const locale of LOCALES) {
      for (const text of texts(messages(locale))) expect(text.trim()).not.toBe('');
    }
  });

  it('name each language in itself', () => {
    expect(messages('en').languageName).toBe('English');
    expect(messages('es').languageName).toBe('Español');
  });
});
