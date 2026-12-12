// The site's content: its projects, one Markdown file per project and
// language (src/content/work/<language>/<slug>.md), the same slug in every
// language. The front matter is checked here when the site builds: a missing
// or malformed field stops the build with the file and the field.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const work = defineCollection({
  loader: glob({ pattern: '*/*.md', base: './src/content/work' }),
  schema: ({ image }) =>
    z.object({
      /** The project's name: set very large, so two short lines at most. */
      title: z.string().min(1).max(28),
      /** One sentence: what it was for and what came out of it. */
      summary: z.string().min(1).max(220),
      /** What kind of work it was: Identity, Website, Product design... */
      discipline: z.string().min(1).max(40),
      year: z.number().int().min(1900).max(2100),
      /** Shown on the home page; every project is on the work index. */
      featured: z.boolean().default(false),
      /** Left out of every page while true. */
      draft: z.boolean().default(false),
      /**
       * The project's picture, next to this file or in src/assets/: wide (the
       * home page splits it in two at the middle), 1600 px or more across,
       * committed as WebP or AVIF (no optimizer runs at build time). Its size
       * is checked when the pages are built (toView in src/lib/work.ts): the
       * schema only sees its path.
       */
      cover: image(),
      /** What the picture shows, for people who cannot see it. */
      coverAlt: z.string().min(1).max(200),
      /** A few facts beside the text: client, role, team, length. */
      facts: z
        .array(z.object({ label: z.string().min(1).max(24), value: z.string().min(1).max(60) }))
        .max(6)
        .default([]),
      /** Where the work lives: the site, the case study, the code. */
      links: z
        .array(z.object({ label: z.string().min(1).max(40), href: z.url() }))
        .max(4)
        .default([]),
    }),
});

export const collections = { work };
