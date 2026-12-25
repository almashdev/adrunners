---
name: Keyword report and offer check
description: Target queries, who ranks, gaps and which page families show every offer (almash REQ-012)
---
# Keyword report: AdRunners (25 Dec 2026)

Read from the code on `main` (the site is not live). Web search: a US-based search tool, so "who ranks now" lists pages it returned, not a measured Canadian rank.
Search volumes are not included. They come once Search Console is connected.

## Keywords by intent

State: **has** = a page targets it, **weak** = a page exists but does not target it well or may not be indexed, **missing**.

| Keyword | Intent | Our page | State | Who ranks now |
|---|---|---|---|---|
| flyer distribution Toronto | hire | `/distribution/flyer-distribution`, `/distribution/flyer-distribution/[place]` | weak: no Toronto area, so Toronto is never indexed | [Oppizi](https://oppizi.com/flyering-canada/toronto-flyer-distribution), [Good Foot](https://www.goodfootdelivery.com/flyer-distribution/) |
| door hanger distribution GTA | hire | `/distribution/door-hangers` | has | [US vendor](https://doorhangerswork.com/), [Niagara printer](https://niagarastandsout.ca/blogs/news/door-hanger-printing-ontario) |
| flyer / door hanger distribution [city] | hire, local | `/distribution/[service]/[place]`, `/areas/[slug]` | weak: five areas; area pages say door hangers only | [Kijiji](https://www.kijiji.ca/b-services/ontario/flyer-delivery/k0c72l9004) |
| flyer printing and distribution near me | hire, local | `/`, `/distribution/print-and-deliver/[place]` | weak | directories ([BBB](https://bbb.org/ca/on/brampton/category/printing-services/accredited), [YellowPages](https://www.yellowpages.ca/bus/Ontario/Mississauga/Multi-Graphics-Print-Litho/2422511.html)), print shops |
| flyer distribution cost Toronto, cost per 1000 | price | `/pricing` | weak: title has no "cost", "distribution" or "Toronto" | [Oppizi cost guide](https://oppizi.com/ca/en/?p=5172), [price guide](https://www.thepricer.org/cost-to-distribute-leaflets/) |
| door hanger / flyer printing Toronto | print only | `/campaign/[industry]/[format]/print-only` | weak: no plain print page | [Allegra](https://www.allegramarketingprint.com/locations/toronto-downtown/services/print/flyers) |
| door hangers vs flyers | compare | `/compare/ad-channels/door-hangers-vs-flyers` (slug order set by the hub) | has | [Oppizi](https://oppizi.com/ca/en/?p=15593), [US vendor](https://www.doorhangerswork.com/?p=628) |
| flyers vs direct mail | compare | `/compare/ad-channels/[a]-vs-[b]` | weak: a table of generic facts | [Oppizi](https://oppizi.com/ca/en/?p=17228) |
| Canada Post Neighbourhood Mail cost, or alternative | compare, price | none | missing | [Canada Post](https://www.canadapost-postescanada.ca/cpc/en/commercial/direct-mail/neighbourhood-mail.page), [cost article](https://yotru.com/blog/neighbourhood-mail-cost) |
| shared flyer, one business per industry | exclusivity | `/how-it-works`, `/faq` | weak: no page of its own | none seen for this phrase |
| door hanger advertising for [industry] | industry | `/campaign/[industry]`, `/for/[use case]` | has | not searched |
| is flyer distribution legal in Toronto, no flyers sign | trust | none | missing | [City of Toronto](https://www.toronto.ca/legdocs/mmis/2024/ec/bgrd/backgroundfile-244999.pdf) |
| flyer distribution response rate, proof of delivery, GPS | trust | none (the FAQ covers print proofs, not delivery proof) | missing | [DMA](https://dma.org.uk/article/what-is-the-response-rate-from-leaflet-distribution-revised-edition), [Oppizi](https://oppizi.com/uk/en/resources/blog/flyer/6-reasons-why-our-flyer-distribution-operations-are-truly-effective/) |
| flyer distributor jobs Toronto | supply side | `/careers` | weak: depends on the open roles feed | [Job Bank](https://www.jobbank.gc.ca/marketreport/occupation/2433/22437) |

## Questions people ask

| Question | Where we answer |
|---|---|
| How much does it cost, per door or per 1,000? | `/pricing`, `/distribution/[service]/[place]` FAQ |
| Is there a minimum order? | rate card starts at 500 (`/campaign`, `/advertise`); not in `/faq` |
| Printing included, or can I bring my own pieces? | `/campaign/.../distribution-only`; not stated on `/faq` or `/pricing` |
| How do I know they were delivered? | not answered for advertisers |
| What happens at a "no flyers" sign or a lobby? | not answered |
| What response should I expect? | not answered. Only answer with our own measured data |
| How long does a campaign take? | run dates on `/areas`; no lead time answer |
| Which areas, which sizes, can you design it? | `/areas`, `/pricing`, `/faq` |

## Gaps, ranked

1. **The grid sells formats that are not on the rate card.** Direct mail and door jamb pages say AdRunners prints and delivers them (`src/lib/seo-grid/campaign.ts:54-61`, compare text in `src/lib/seo-grid/defs.ts`). The FAQ and calculator offer door hangers and flyers only, and direct mail is described as going by post. Owner to confirm, or remove the two formats.
2. **Toronto has no indexed delivery page.** Seeded areas are Mississauga, Oakville, Etobicoke, Brampton, Burlington (`db/migrations/0008_catalogue.sql:29`). A place with no run is served noindex (`db/migrations/0020_places.sql`, `app.seo_page`). Add Toronto areas only where runs exist.
3. **Grid pages say "coming soon" inside our own area.** `served` needs a GeoNames city in a fixed list (`src/lib/seo-grid/defs.ts:75-77`): Toronto neighbourhoods fail the `feature === 'city'` test and Etobicoke is not in the list (not checked against the built place data). Drive it from the delivery areas.
4. **"Flyer" is missing from the main pages.** Home H1 (`src/features/site/home-copy.ts:10`), home title (`src/lib/seo.ts:6`), menu label (`src/features/site/menu.ts:6`), area pages (`src/app/(site)/areas/[slug]/page.tsx:36`, titles from `db/migrations/0008_catalogue.sql:29`).
5. **No full offer bar on any page** (table below). Fix once in `src/features/site/Page.tsx` and `Footer.tsx`, links from one list (`home-copy.ts:84`).
6. **`/schedule`, `/for` and `/in` hubs have no link from the menu or footer** (`src/features/site/menu.ts`, `home-copy.ts:84`; grid pages link only within their own family and use case).
7. **No cost page that names distribution and Toronto** (`src/app/(site)/pricing/page.tsx:10`).
8. **No Neighbourhood Mail comparison, delivery proof answer or bylaw answer.** Add to `src/lib/faq.ts` or a guide, with cited sources only.

## Offer check

Offers in code: A door hanger delivery, B flyer delivery (`db/migrations/0010_public_reads_seo.sql:44`), C print only, D distribution only (`src/features/site/Calculator.tsx:37`), E print and delivery bundle, F multi-month or multi-area bundle savings (`/bundles`), G repeat schedules: monthly, bi-weekly (`0008_catalogue.sql:79`), H campaign landing pages (`home-copy.ts`, `WEB_SUPPORT`). Also a referral program (`/partners`, not sold).

No family shows all of A to H. The menu (`menu.ts:5-8`) gives: Door hanger distribution, Campaigns, Pricing, Bundles, Request. The footer (`home-copy.ts:84`) gives Bundles and Request. Neither names B, C, D, G or H.

| Page family (file) | Shows | Missing |
|---|---|---|
| `/` (`app/(site)/page.tsx`) | A, C, D, E in the calculator, H | B by name in the H1, F and G as links |
| `/how-it-works` | C, D, E in words, H | B, F, G links |
| `/distribution` (`distribution/page.tsx`) | A, B, E | C, D, F, G, H |
| `/distribution/[service]`, `/[place]` | own service; place pages link sibling services that pass the gate | C, D, F, G, H |
| `/areas`, `/areas/[slug]` | A; area pages link `/pricing` | B, C, D, F, G |
| `/pricing` | prices for C, D, E | A vs B by name, F link, H |
| `/bundles` | E, F, both formats in words | C, D, G, H |
| `/faq`, `/about`, `/request`, `/guide`, `/blog` | parts, in text | most links |
| `/advertise/...` grid | A, B, E | C, D, F, G, H |
| `/campaign/...` grid | A, B, C, D, E (plus the two formats in gap 1) | F, G (text only), H |
| `/schedule/...` grid | A, B, G | C, D, E, F, H |
| `/compare/...`, `/for/...`, `/in/...` | links into the grid families | C, D, F, H as named links |

Paths in the table are under `src/`.
