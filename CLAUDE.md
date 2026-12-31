# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — starts the Astro dev server on `localhost:4321`
- `npm run build` — builds the static site to `./dist/` (runs `prebuild` data validation first)
- `npm run preview` — serves the built site locally
- `npm run validate` — validates `public/data/books.json` (required fields, status, slug collisions, genre taxonomy, date/progress/rating coherence); also run automatically before every build
- `npm run refresh` — **the one command to run after adding/updating books**: chains `cache:refresh`, `series:refresh`, `covers:refresh`, `og:generate`, `validate`
- `npm run series:refresh` — refreshes `src/data/babelio-series.json` (Babelio titles that carry a volume number, 4 shelf requests). Without a Babelio session it keeps the existing file
- `npm run covers:refresh` — refreshes `src/data/covers.json` (best remote cover URL + dark colour derived from it; only new/changed books, `-- --force` for all). Tries Google Books, then Amazon/bookshops by ISBN, then `imageUrl`. If a cover is wrong or missing, set `isbn` on the book in `books.json` and rerun
- `npm run cache:refresh` — refreshes `src/data/google-books-cache.json` from Google Books / OpenLibrary / Babelio (only missing entries; `cache:refresh:force` refetches everything). Reads `GOOGLE_BOOKS_API_KEY` from `.env.local` or `.env` (both gitignored, `.env.local` wins) for a dedicated Google quota
- `npm run og:generate` — regenerates the OpenGraph images in `public/og/` (only missing/outdated ones, tracked by `public/og/manifest.json`; `-- --force` for all, `-- --only=<pattern>` to filter). Requires local Google Chrome; images are committed
- `npx astro check` — type/template check (runs in CI)

There is no test suite. CI (`.github/workflows/ci.yml`) runs validate + astro check + build on push/PR.

## Architecture

Static personal reading journal ("lectures.yoandev.co"), built with **Astro 5 + Tailwind**. Output is fully static; the build performs **no network calls**.

### Data flow

- Single source of truth: `public/data/books.json` (shape in `src/types/book.ts`; each book references a Google Books volume via `googleBooksId`, plus `babelioBookId`). Imported via the `@data/*` alias.
- Book metadata (publisher, ISBN, page count, description…) comes from `src/data/google-books-cache.json`, a **committed cache** read by `src/utils/googleBooks.ts` at build time. Never fetched during build — refresh it with `npm run cache:refresh` when adding books. Sources: Google Books, with OpenLibrary and Babelio (via `babeliocli`) as fallbacks (`scripts/refresh-cache.mjs`).
- Derived book data (sorting, read vs to-read, cover URL, excerpts) lives in `src/utils/books.ts`. **Nothing editorial is stored separately**: the headline shown for a review (home + book page) is the first sentence of its `comment`, computed at build by `splitVerdict()`. To change it, edit `comment`.
- Search: matching/ranking (accents, typos, genre synonyms from `src/utils/genres.ts`) is in `src/scripts/search.ts`, shared by the global dialog (`SearchDialog.astro`, ⌘K or `/`, index built at `/search.json`) and the in-page filters (`BookBrowser.astro`, state synced to `?q=…&filtre=…&genre=…&tri=…`). Plain TypeScript, no Alpine.

### Routes

- `src/pages/index.astro` — editorial home: the latest review at the top (`CoverGlow.astro`), next to the current reading when there is one (`CurrentReading.astro`, first on mobile; without it the review takes the full width with a large cover), then the six previous reviews (one uniform grid, latest first, series not grouped), one rotating favourite, and the last twelve months of reads (one row per month, latest first, empty months skipped). Logic in `src/utils/home.ts`. Old `/?filtre=…&q=…` links redirect to the pages below.
- `src/pages/bibliotheque.astro` — read/reading books with filters, current reading (compact) beside the title. `src/pages/a-lire.astro` — the to-read pile, kept separate everywhere (`BookSections.astro` on taxonomy pages, excluded from stats rankings).
- `src/pages/book/[slug].astro` — canonical per-book page (`slugify(title)`); rich JSON-LD (`Book` with isbn/publisher/pages + `Review`, `BreadcrumbList`), per-book OG image.
- `src/pages/book/[id].astro` — legacy redirect route (meta refresh + noindex, excluded from sitemap).
- `src/pages/{auteurs,genres,editeurs}.astro` + `src/pages/{auteur,genre,editeur}/[slug].astro` — taxonomy indexes and detail pages (`src/utils/taxonomies.ts`).
- `src/pages/series.astro` + `src/pages/serie/[slug].astro` — series with at least two volumes in the library, also shown on each book page. `src/utils/series.ts` finds the series in this order: optional `series: { name, volume }` in `books.json`, the site title (`, tome 2 :`, `(Tome 2) -`, `T2 :`…), the Babelio title in `src/data/babelio-series.json`. Only set `series` by hand when the other two say nothing.
- `src/pages/stats.astro` — reading stats (timeline, monthly heatmap, top authors/genres). Books without `endDate` are excluded from time-based stats.
- `src/pages/404.astro` — custom 404.
- `src/pages/rss.xml.ts` — RSS feed of finished books (latest first, review as description).
- `src/pages/lectures.md.ts` — `/lectures.md`, the whole journal (ratings, reviews, to-read pile) as one text file for AI assistants, served as `text/plain` through `public/_headers`. `src/pages/conseil.astro` — the prompt visitors copy into their own AI, with a link to that file or with its full content.
- `public/llms.txt` — site description for AI crawlers.

### SEO / assets

- `Layout.astro` handles SEO via `astro-seo` (accepts `image`/`imageWidth`/`imageHeight` props), skip link, `<main id="main">` landmark.
- OpenGraph images: `public/og.png` (home) and `public/og/` (per book/genre/index pages, generated by `scripts/generate-og.mjs`, wired through `src/utils/ogImage.ts` with graceful fallback to the remote cover).
- Sitemap (`astro.config.mjs`): excludes legacy `/book/<id>/` routes, sets per-book `lastmod` from `endDate`.
- Fonts are **self-hosted** via `@fontsource-variable/fraunces` (full axes: opsz/SOFT/WONK) and `@fontsource-variable/inter-tight`, imported in `Layout.astro`. No Google Fonts, no third-party requests except book covers (hotlinked from Google Books/Amazon/bookshops/OpenLibrary — intentional, do not self-host covers).

### Styling

- Custom "ink/amber" dark theme in `tailwind.config.mjs`: `ink` palette (warm dark), `amber` `#E0A168`, `terracotta`, `inkblue`; `font-display` = Fraunces Variable (with `.font-display` / `.font-display-wonk` variation-settings classes in `Layout.astro`), `font-sans` = Inter Tight Variable. No daisyUI.
- Paper grain + radial warmth overlays, view transitions via `<ClientRouter />`. `.verdict` = review headline, `.review` = review body, `CoverGlow.astro` = soft glow in the cover's colour. No status pills, tracked-out caps labels or scroll-reveal animations.

### Conventions

- UI copy and comments are in French — keep that.
- **Adding/updating books**: use the `lectures-sync` skill (Babelio → books.json) and `lectures-comment` (reviews/ratings). There is no admin UI. After adding a book: `npm run refresh`.
- Genres must belong to the existing taxonomy (see `GENRES` in `scripts/validate-books.mjs`); the validator fails the build otherwise.
- `progress` only exists on `reading` books; finished books should have an `endDate` (warning otherwise — they drop out of time-based stats).
