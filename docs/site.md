# The portfolio site

`apps/site` is a static portfolio for a person or a small studio: their name, their selected work,
who they are, what they offer and how to write to them, in English and Spanish. It is built with
Astro into plain HTML and CSS. No page runs JavaScript, and the Content-Security-Policy says so
(`script-src 'none'`).

It is a project of its own, unrelated to the product and to Audit Hub. A project that wants only the
portfolio starts from the `site` profile ([monorepo.md](monorepo.md#profiles)):

```sh
pnpm prometeo init --profile site
```

## Run it

```sh
pnpm --filter site dev        # http://localhost:4371, reloads on every change
pnpm --filter site build      # checks the types and the content, writes apps/site/dist
pnpm --filter site preview    # serves the build on http://localhost:4371
pnpm --filter site test       # the specs (Vitest), 100 % coverage
E2E_SUITES=site pnpm test:e2e # the browser suite on the built pages (e2e/site)
```

`pnpm dev` at the root starts it with the other dev servers of the repository.

## Make it yours

The template ships a sample person, Ada Ferrer, and four sample projects, so the design can be seen
with real content. Replace all of it. Every file to change has a `REQUIERE CONFIGURACIÓN` comment.

| What                                               | Where                                                |
| -------------------------------------------------- | ---------------------------------------------------- |
| The name, how it breaks on two lines, the monogram | `src/lib/site.ts` (`OWNER`)                          |
| The email address and the profiles elsewhere       | `src/lib/site.ts` (`EMAIL`, `ELSEWHERE`)             |
| Every text, in each language                       | `src/i18n/en.ts` and `src/i18n/es.ts`, in one change |
| The projects                                       | `src/content/work/<language>/<slug>.md`              |
| Their pictures                                     | `src/assets/work/`                                   |
| The picture shown when a page is shared            | `public/og.png` (1200 × 630)                         |
| The tab icon                                       | `public/favicon.svg`                                 |
| Colours, typefaces, sizes, spacing                 | the tokens at the top of `src/styles/global.css`     |

Then set `SAMPLE` to `false` in `src/lib/site.ts`. While it is `true`, every page asks search
engines to leave it out (`noindex`) and `robots.txt` disallows everything, so a forgotten sample is
never what a search for the name finds.

### Texts

Both dictionaries have the same shape (`src/i18n/messages.ts`). The build refuses a text that is
missing in one language, and a spec checks that every list has the same length in both. A third
language needs its code in `src/i18n/locales.ts`, its dictionary, its pages (`src/pages/<code>/`),
its projects and a line in the image's not-found map (`nginx/default.conf.template`; a test checks
that the two agree).

### Projects

One Markdown file per project and language, with the same file name (the project's address) in
every language. The front matter is checked when the site builds
(`src/content.config.ts`): a missing or malformed field stops the build and names the file.

```md
---
title: Tidal # set very large: 28 characters at most
summary: One sentence: what it was for and what came out of it.
discipline: Identity
year: 2026
featured: true # on the home page; every project is on /work/
cover: ../../../assets/work/tidal.webp
coverAlt: What the picture shows, for people who cannot see it.
facts:
  - label: Client
    value: Línea Costera
links:
  - label: The timetables
    href: https://example.com/
---

## The brief

The text of the project page.
```

`draft: true` leaves a project out of every page. A published project must exist in every
language, or the build stops and names the file to write.

### Pictures

No image optimizer runs at build time (sharp is outside the license policy), so commit each cover
already compressed: WebP or AVIF, about 2000 px wide, 50 to 150 kB. The build refuses a cover
narrower than 1600 px or taller than about 16:10 (`coverProblem` in `src/lib/work.ts`).

On the home page each cover fills the screen's width, split at the middle into two halves that
drift apart and close again as the visitor scrolls. On a wide screen only its middle band shows,
about two thirds of its height: keep what matters away from the top and bottom edges.

The sample covers are drawings of invented work, made for the template. Replace them.

### Typefaces

The two typefaces are served by the site itself, from `@fontsource-variable` packages: Unbounded for
the name and the titles, Onest for the text. Both are under the SIL Open Font License, recorded as
reviewed exceptions in `scripts/dependency-policy.json`. To change them, install the new packages
(`pnpm --filter site add @fontsource-variable/<name>`), point the `@font-face` rules and
`--font-display` / `--font-sans` in `src/styles/global.css` at them, and record their license if it
is not in the allowed list. The footer fits the name to the page's width from a table of the
display face's letter widths (`displayWidth` in `src/lib/name.ts`): with another face, measure it
again for a closer fit.

## What the pages may load

The pages carry their Content-Security-Policy in a meta element (`src/layouts/Base.astro`), for
hosts that send no headers, and the site's image sends it as a header too. It allows this origin
only: no script, no inline style, no font or picture from elsewhere. `pnpm perf:check` reads every
built page for anything the policy refuses and holds the JavaScript budget at 0 kB
(`performance-budget.json`). The motion is CSS only: scroll-driven animations where the browser
has them, everything still and in place where it does not or where the visitor asked for reduced
motion.

## Publish it

### GitHub Pages

The workflow `.github/workflows/deploy-site.yml` builds the site for the address Pages gives the
repository and publishes it. Set it up once:

1. In the repository's settings, under **Pages**, set the source to **GitHub Actions**.
2. Optionally, require a reviewer on the `github-pages` environment.
3. Run **Deploy the site** from the Actions tab, with the ref to publish.

A project site lives in a folder of its host (`https://<owner>.github.io/<repository>/`). The
workflow passes that folder to the build (`PUBLIC_BASE_PATH`), and every link of the site goes
through it (`src/lib/paths.ts`). A custom domain set in the Pages settings is used as it is.

### The image

`apps/site/Dockerfile` builds an nginx image that serves the pages, for a server of your own:

```sh
docker build -f apps/site/Dockerfile -t site .
docker run --rm -p 8080:8080 -e SITE_ORIGIN=https://ada.example.com site
```

The pages are built once, for a placeholder origin, and the server writes `SITE_ORIGIN` into their
absolute links (canonical and alternate links, the share picture, the sitemap, `robots.txt`) as it
serves them. `SITE_ORIGIN` is required: a missing or malformed one stops the container, naming the
variable. The image answers `/healthz` and `/release.json`, sends each unknown address the
not-found page of its language, and caches the hashed files under `/_astro/` for a year. The TLS
proxy in front of it sends `Strict-Transport-Security`.

After a deployment, check it:

```sh
pnpm smoke --url https://ada.example.com --platform site --release <commit SHA>
```
