import { describe, expect, it } from 'vitest';
import { joinBase, withBase } from './paths';

describe('joinBase', () => {
  it('puts a path inside the site folder', () => {
    expect(joinBase('/', '/')).toBe('/');
    expect(joinBase('/', '/work/')).toBe('/work/');
    expect(joinBase('/portfolio/', '/')).toBe('/portfolio/');
    expect(joinBase('/portfolio/', '/es/work/')).toBe('/portfolio/es/work/');
  });

  it('refuses a folder that does not start and end with a slash', () => {
    expect(() => joinBase('portfolio/', '/')).toThrow(/base folder/);
    expect(() => joinBase('/portfolio', '/')).toThrow(/base folder/);
  });

  it('refuses a path that is not from the root of the site', () => {
    expect(() => joinBase('/', 'work/')).toThrow(/site path/);
    expect(() => joinBase('/', '//evil.example/')).toThrow(/site path/);
  });
});

describe('withBase', () => {
  it('uses the folder of this build (the root in the specs)', () => {
    expect(withBase('/work/')).toBe('/work/');
  });
});
