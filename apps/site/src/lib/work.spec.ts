import { describe, expect, it } from 'vitest';
import {
  COVER_MIN_RATIO,
  COVER_MIN_WIDTH,
  coverProblem,
  featured,
  type FullProjectData,
  missingTranslations,
  nextOf,
  parseId,
  projectsIn,
  publishedIn,
  slugOf,
  toView,
} from './work';

/** A project as the collection gives it, with what each case needs. */
function entry(id: string, data: Partial<FullProjectData> = {}) {
  return {
    id,
    data: {
      title: id.split('/')[1] ?? id,
      summary: 'A sentence.',
      discipline: 'Identity',
      year: 2025,
      featured: false,
      draft: false,
      cover: { src: '/_astro/cover.webp', width: 2000, height: 1250 },
      coverAlt: 'A cover.',
      facts: [],
      links: [],
      ...data,
    },
  };
}

describe('parseId', () => {
  it('reads the language and the slug of a project', () => {
    expect(parseId('es/night-lines')).toEqual({ locale: 'es', slug: 'night-lines' });
    expect(slugOf(entry('en/tidal'))).toBe('tidal');
  });

  it('refuses a file outside a language folder or with an unsafe name', () => {
    for (const id of [
      'fr/tidal',
      'tidal',
      'en/',
      'en/Tidal',
      'en/a/b',
      'en/-tidal',
      'en/ti--dal',
    ]) {
      expect(() => parseId(id)).toThrow(/src\/content\/work\/<language>\/<slug>\.md/);
    }
  });
});

describe('projectsIn', () => {
  it('lists one language, newest first, then by title, without drafts', () => {
    const entries = [
      entry('en/older', { year: 2023 }),
      entry('en/beta', { year: 2025 }),
      entry('en/alpha', { year: 2025 }),
      entry('en/hidden', { year: 2026, draft: true }),
      entry('es/alpha', { year: 2025 }),
    ];
    expect(projectsIn(entries, 'en').map((project) => project.id)).toEqual([
      'en/alpha',
      'en/beta',
      'en/older',
    ]);
  });
});

describe('featured', () => {
  it('keeps the projects marked for the home page, in order', () => {
    const projects = [
      entry('en/a', { featured: true }),
      entry('en/b'),
      entry('en/c', { featured: true }),
    ];
    expect(featured(projects).map((project) => project.id)).toEqual(['en/a', 'en/c']);
  });
});

describe('missingTranslations', () => {
  it('names the file a language lacks', () => {
    expect(missingTranslations([entry('en/tidal'), entry('es/tidal'), entry('en/ledger')])).toEqual(
      ['es/ledger'],
    );
  });

  it('lets a project that is a draft everywhere wait for its translation', () => {
    expect(missingTranslations([entry('en/tidal', { draft: true })])).toEqual([]);
  });
});

describe('publishedIn', () => {
  it('lists the projects of a language when every language has them', () => {
    const entries = [entry('en/tidal'), entry('es/tidal')];
    expect(publishedIn(entries, 'es').map((project) => project.id)).toEqual(['es/tidal']);
  });

  it('stops the build with the files to write', () => {
    expect(() => publishedIn([entry('en/tidal'), entry('en/ledger')], 'en')).toThrow(
      'write src/content/work/es/ledger.md, src/content/work/es/tidal.md (or mark',
    );
  });
});

describe('nextOf', () => {
  const projects = [entry('en/a'), entry('en/b'), entry('en/c')];

  it('leads to the next project, and from the last back to the first', () => {
    expect(nextOf(projects, 'a')?.id).toBe('en/b');
    expect(nextOf(projects, 'c')?.id).toBe('en/a');
  });

  it('leads nowhere with one project, or from one it does not list', () => {
    expect(nextOf([entry('en/a')], 'a')).toBeUndefined();
    expect(nextOf(projects, 'z')).toBeUndefined();
  });
});

describe('the cover', () => {
  it('is accepted wide and large', () => {
    expect(coverProblem({ src: '', width: COVER_MIN_WIDTH, height: 1000 })).toBeUndefined();
  });

  it('is refused narrow, or tall', () => {
    expect(coverProblem({ src: '', width: 1200, height: 750 })).toMatch(/1200 px wide: 1600/);
    expect(coverProblem({ src: '', width: 2000, height: 2000 / (COVER_MIN_RATIO - 0.1) })).toMatch(
      /a landscape picture/,
    );
  });
});

describe('toView', () => {
  it('gives the components the project and its slug', () => {
    const view = toView(entry('en/night-lines'));
    expect(view.slug).toBe('night-lines');
    expect(view.coverAlt).toBe('A cover.');
  });

  it('stops the build on a cover that does not fit, naming the file', () => {
    const small = entry('en/tidal', { cover: { src: '', width: 800, height: 500 } });
    expect(() => toView(small)).toThrow('The cover of src/content/work/en/tidal.md does not fit');
  });
});
