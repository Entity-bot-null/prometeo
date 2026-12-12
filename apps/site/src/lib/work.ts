// The projects (src/content/work/<language>/<slug>.md, read by the
// collection of src/content.config.ts): which ones each language shows, in
// what order, and that every language has every project.
import { isLocale, LOCALES, type Locale } from '../i18n';

/** What every project's front matter holds (src/content.config.ts checks it). */
export interface ProjectData {
  readonly title: string;
  readonly summary: string;
  readonly discipline: string;
  readonly year: number;
  readonly featured: boolean;
  readonly draft: boolean;
}

/** A project as the collection gives it: its id is `<language>/<slug>`. */
export interface Entry<D extends ProjectData = ProjectData> {
  readonly id: string;
  readonly data: D;
}

/** A picture as Astro gives it once built: its address and its size. */
export interface Picture {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

/** A label and its value: a fact about a project. */
export interface ProjectFact {
  readonly label: string;
  readonly value: string;
}

/** A place the work lives: the site, the case study, the code. */
export interface ProjectLink {
  readonly label: string;
  readonly href: string;
}

/** Everything a project's front matter holds. */
export interface FullProjectData extends ProjectData {
  readonly cover: Picture;
  readonly coverAlt: string;
  readonly facts: readonly ProjectFact[];
  readonly links: readonly ProjectLink[];
}

/** A project as the components show it. */
export interface ProjectView extends FullProjectData {
  readonly slug: string;
}

/** The narrowest cover the pages accept, in pixels. */
export const COVER_MIN_WIDTH = 1600;
/** The tallest cover the pages accept, as width over height (16:10 is 1.6). */
export const COVER_MIN_RATIO = 1.3;

/**
 * Why a cover cannot be shown, or undefined: the home page splits it in two
 * at the middle and sets it across the whole screen, so it is wide and large.
 */
export function coverProblem(cover: Picture): string | undefined {
  if (cover.width < COVER_MIN_WIDTH) {
    return `it is ${cover.width} px wide: ${COVER_MIN_WIDTH} px or more`;
  }
  if (cover.width / cover.height < COVER_MIN_RATIO) {
    return `it is ${cover.width}×${cover.height}: a landscape picture, about 16:10`;
  }
  return undefined;
}

/** The view of a project, for the components, after checking its cover. */
export function toView(entry: Entry<FullProjectData>): ProjectView {
  const problem = coverProblem(entry.data.cover);
  if (problem) {
    throw new Error(`The cover of src/content/work/${entry.id}.md does not fit: ${problem}.`);
  }
  return { ...entry.data, slug: slugOf(entry) };
}

/** The language and the address segment of a project, from its id. */
export function parseId(id: string): { locale: Locale; slug: string } {
  const [locale, ...rest] = id.split('/');
  const slug = rest.join('/');
  if (!isLocale(locale) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(
      `A project lives in src/content/work/<language>/<slug>.md, with a language of ${LOCALES.join(', ')} and a slug of lowercase letters, digits and hyphens: "${id}"`,
    );
  }
  return { locale, slug };
}

/** The address segment of a project (its file name). */
export function slugOf(entry: Entry): string {
  return parseId(entry.id).slug;
}

/**
 * The projects one language shows, newest first (then by title): drafts are
 * left out.
 */
export function projectsIn<E extends Entry>(entries: readonly E[], locale: Locale): E[] {
  return entries
    .filter((entry) => !entry.data.draft && parseId(entry.id).locale === locale)
    .sort((a, b) => b.data.year - a.data.year || a.data.title.localeCompare(b.data.title, locale));
}

/** The projects the home page shows. */
export function featured<E extends Entry>(projects: readonly E[]): E[] {
  return projects.filter((project) => project.data.featured);
}

/**
 * The projects some language lacks, as `<language>/<slug>`: every published
 * project exists in every language, or the language links would lead nowhere.
 */
export function missingTranslations(entries: readonly Entry[]): string[] {
  const published = entries.filter((entry) => !entry.data.draft).map((entry) => entry.id);
  const slugs = new Set(published.map((id) => parseId(id).slug));
  return [...slugs]
    .flatMap((slug) => LOCALES.map((locale) => `${locale}/${slug}`))
    .filter((id) => !published.includes(id))
    .sort();
}

/**
 * Every project of a language, after checking that no language lacks one:
 * what the work pages are built from.
 */
export function publishedIn<E extends Entry>(entries: readonly E[], locale: Locale): E[] {
  const missing = missingTranslations(entries);
  if (missing.length > 0) {
    throw new Error(
      `Every project needs a file in every language: write src/content/work/${missing.join('.md, src/content/work/')}.md (or mark the project draft: true in every language).`,
    );
  }
  return projectsIn(entries, locale);
}

/** The project after this one, back to the first after the last. */
export function nextOf<E extends Entry>(projects: readonly E[], slug: string): E | undefined {
  if (projects.length < 2) return undefined;
  const index = projects.findIndex((project) => slugOf(project) === slug);
  if (index === -1) return undefined;
  return projects[(index + 1) % projects.length];
}
