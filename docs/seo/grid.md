---
name: SEO grid
description: How the AdRunners SEO grid is built, counted, gated and sent to search engines (REQ-024)
---
# SEO grid (REQ-024, platform REQ-071)

Code: `src/lib/seo-grid` (`engine.ts` is the same file in every Almash brand, `defs.ts` holds this brand's dimensions, `places.ts` reads the shared world place set).

- Address grammar: `/<family>/<product>/<size>/<paper>/<quantity>[/for/<use case>][/in/<place>]`, `/schedule/<product>/<schedule>`, `/compare/<group>/<a>-vs-<b>`, `/compare/areas/<place>/vs/<place>`, `/for/<use case>[/in/<place>]`, `/in/<place>`. An item may be written as one of its synonyms (noindex, canonical on the plain name).
- Places: `@almash/kit/world-places` (GeoNames CC BY 4.0, OpenStreetMap ODbL for Canadian neighbourhoods), data files in `packages/kit/data/world-places`, read at run time (traced into the standalone build by `next.config.ts`). 265,613 places today (kit 0.4.8; 1,475 Canadian neighbourhoods have a population and are in the sitemaps, the rest are noindex);
- Nothing is stored and no database is read in the render path, so a crawler never gets a 503 from a slow query.
- Real data only: item text is plain description, place text is the place's own position, population and neighbours. Prices are never written (staff change them): the estimate on /request is the one price. A place outside the Greater Toronto Area says coming soon.
- Long-tail gate: indexable and in the sitemap = a base page, or a base page in Canada, a province or territory, or a Canadian city or neighbourhood that has a position and a population (`hasFacts`). Every other address is served at once with `noindex, follow` and linked from its neighbours.
- Sitemaps: `/sitemap-grid.xml` is an index of `/sitemaps/hubs.xml` and `/sitemaps/core-N.xml` (50,000 addresses each, place-major). Listed in robots.txt.
- IndexNow: once a day (04:10) a window of 2,000 core addresses, moving with the date, goes to IndexNow; the older queue still sends new and changed pages.
- Campaign family (REQ-025): `src/lib/seo-grid/campaign.ts`, `/campaign/<industry>/<format>/<service>/<scope>/<layout>`. 37 industries with about 190 synonyms, 4 formats (door hanger, door jamb, flyer, direct mail), 3 services (print only, distribution only, print + delivery), 2 scopes (part or full campaign), 3 layouts (half page one side, half page both sides, full sheet both sides). `sitemapDepth: 3`: industry, format and service pages are indexed and in the sitemaps; scope and layout pages are served at once with `noindex, follow`. Titles are cut at 52 characters, so in a place with a long name (over about 12 characters) two services can share a title; the pages differ in text.
- Owner cut (Dec 6): /campaign has no `/for/<use case>` variants (`noUseCases`; the industry is the use case) and its scope and layout pages exist only for Canadian places and no place (`deepCanadaOnly`), other places answer 404 there.
- Count (Dec 6, after REQ-025 and the cut): about 44.7 billion addressable addresses, 4,704 base pages, 4,156,416 in the sitemap core, 84 files. The older figure below is from before it.
- Count: `addressable()` is arithmetic over the tables (bases x synonyms x use cases x places). Today: 7,919,547,015 addresses, 523 base pages, 1,886,984 in the sitemap core, 38 files.
- Text: templates over the tables, no AI call per page. Where model-written depth is wanted later, it runs on the server's own model through the queue, never in the render path.
- To add a dimension item: one line in `defs.ts`. Tests: `npx vitest run tests/unit/seo-grid.test.ts`.
