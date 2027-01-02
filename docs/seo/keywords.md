---
name: Keyword report and offer check
description: Target queries, who ranks, gaps and which page families show every offer (almash REQ-012)
---
# Keyword report: AdRunners (25 Dec 2026, gaps checked 2 Jan 2027)

Read from the code on `main` (the site is not live). Door jamb and direct mail are not sold: their campaign pages were removed and redirect to door hangers and flyers (`docs/changes/0104-offers-everywhere.md`); direct mail appears only as something we are compared with. Web search: a US-based search tool, so "who ranks now" lists pages it returned, not a measured Canadian rank.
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
| Canada Post Neighbourhood Mail cost, or alternative | compare, price | `/compare/post-or-door/door-hanger-delivery-vs-neighbourhood-mail` | weak: compares how each works, no prices | [Canada Post](https://www.canadapost-postescanada.ca/cpc/en/commercial/direct-mail/neighbourhood-mail.page), [cost article](https://yotru.com/blog/neighbourhood-mail-cost) |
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

## Gaps, ranked (checked against the code 2 Jan 2027)

1. **Toronto delivery page: built.** `/distribution/<service>/toronto` answers with the Etobicoke runs and says so (`db/migrations/0104_offers_everywhere.sql`).
2. **"Coming soon" inside our area: built** (`src/lib/seo-grid/defs.ts`, `serve`).
3. **"Flyer" on the main pages: built** (`home-copy.ts`, `src/lib/seo.ts`, `menu.ts`, area texts in 0104).
4. **Every offer on every page: built** (`src/features/site/Footer.tsx`, `OFFERS`; test `tests/unit/search-offers.test.ts`).
5. **Hubs linked from the footer: built** (`home-copy.ts`, `FOOTER_GROUPS` and `OFFERS`).
6. **Cost page naming distribution and Toronto: built** (`src/app/(site)/pricing/page.tsx`).
7. **Delivery proof and no flyers signs: built** (`src/lib/faq.ts`). **By-laws: built as links** to each city's own page (`src/lib/seo-grid/board.ts`, `area-links.ts`). No page says whether delivery is legal.
8. **Delivery areas and search grid linked both ways: built** (`src/lib/seo-grid/area-links.ts`).

Still open: response rates (our own measured data only), review pages (real reviews), French (owner decision), search volumes (Search Console).

## Offer check (2 Jan 2027)

Offers: door hanger delivery, flyer delivery, printing only, delivery only, printing and delivery, multi-month bundles, repeat schedules, campaign web pages. All eight stand, linked, in the "What we do" bar above the footer of every page (`src/features/site/Footer.tsx`), on the website and in the app.
