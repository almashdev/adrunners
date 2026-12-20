# Old features: kept or dropped (REQ-053)

Source: `docs/handoff/EXISTING.md`, the earlier build read file by file (the v0 site at commit `404e2368` and the side branch `claude/improve-design-animations-Te3ht`). Every page, route, form and integration it lists is below. Kept rows name the file that holds the feature today; Dropped rows give the reason from BUILD_PLAN.md or EXISTING.md "Keep, upgrade, replace". `npm run check:old-features` fails when a Kept path does not exist.

## Pages and routes

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Home landing page `/` | page | Kept | `src/app/(site)/page.tsx` |
| Navbar with mobile drawer | page part | Kept | `src/features/site/Navbar.tsx` |
| Hero with the 4 stats | page part | Kept | `src/features/site/Hero.tsx` |
| Value strip marquee | page part | Kept | `src/features/site/ValueStrip.tsx` |
| How it works (4 steps), anchor how-it-works | page part | Kept | `src/features/site/HowItWorks.tsx` |
| Why AdRunners (4 features and exclusivity card), anchor why-adrunners | page part | Kept | `src/features/site/WhyAdRunners.tsx` |
| Area cards | page part | Kept | `src/features/site/Areas.tsx` |
| Calculator (instant estimate), anchor calculator | page part | Kept | `src/features/site/Calculator.tsx`, `src/lib/pricing.ts` |
| Web support (landing-page add-on) | page part | Kept | `src/features/site/WebSupport.tsx` |
| Final call to action | page part | Kept | `src/features/site/FinalCTA.tsx` |
| Footer | page part | Kept | `src/features/site/Footer.tsx` |
| Area pages `/areas/<slug>` (5 areas, unknown slug 404) | page | Kept | `src/app/(site)/areas/[slug]/page.tsx`, `src/features/site/AreaHero.tsx` |
| Contact page `/contact` (extended form) | page | Kept | `src/app/(site)/contact/page.tsx` |
| Blog list `/blog` | page | Kept | `src/app/(site)/blog/page.tsx`, `src/lib/blog.ts` |
| Blog post `/blog/<slug>` (now sanitised) | page | Kept | `src/app/(site)/blog/[slug]/page.tsx`, `src/lib/sanitize-html.ts` |
| `/sitemap.xml` | route | Kept | `src/app/sitemap.xml` |
| `/robots.txt` | route | Kept | `src/app/robots.txt` |
| `POST /api/contact` (Resend mail, called by nothing) | route | Dropped | Dead code with unescaped HTML; EXISTING.md "Keep, upgrade, replace": replaced by the lead capture and the outbox (`src/app/api/lead/route.ts`) |
| `POST /api/send-estimate` (Resend mail, called by nothing) | route | Dropped | Dead code with unescaped HTML; replaced by the lead capture and the outbox |
| MDX example post, unused hooks, shadcn `components/ui`, `styles/globals.css`, placeholder images | files | Dropped | Unused by any page; EXISTING.md "Keep, upgrade, replace": replaced by Guides and the kit UI |
| Four large PNGs in `public/` with spaces in their names | files | Dropped | Not referenced by the code; EXISTING.md quality note 6 |

## Forms

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Contact form (name, business, email, phone, service, message; 5 services) | form | Kept | `src/features/site/ContactForm.tsx`, `src/app/api/lead/route.ts` |
| Estimate modal from the calculator | form | Kept | `src/features/site/EstimateModal.tsx` |
| Posting forms cross-origin to the hub contact endpoint | form target | Dropped | Upgraded: forms post to this app's own capture endpoint with Turnstile and consent, then the hub contract (EXISTING.md "Keep, upgrade, replace") |

## Data, content and integrations

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Pricing model (print sizes, colour, sides, paper, quantity breaks, distribution, bundle discount) | data | Kept | `db/migrations/0008_catalogue.sql`, `src/lib/pricing.ts` |
| Area list (5 areas, copy and meta) | data | Kept | `db/migrations/0008_catalogue.sql`, `src/app/(site)/areas/page.tsx` |
| Industry exclusivity rule (one advertiser per industry per run) | rule | Kept | `db/migrations/0009_bookings.sql` |
| Home and page copy (how it works, why us, value strip, hero, final call to action, add-on bullets) | content | Kept | `src/features/site/home-copy.ts`, `src/features/site/pages-copy.ts` |
| Logos and icons | brand | Kept | `public/logo.svg`, `public/logo-white.svg`, `public/adrunners.svg`, `public/adrunners white.svg` |
| Fonts Plus Jakarta Sans and Inter, colours and motion classes | brand | Kept | `src/app/layout.tsx`, `src/app/globals.css` |
| SEO title, description and LocalBusiness JSON-LD | SEO | Kept | `src/app/layout.tsx`, `src/features/site/JsonLd.tsx` |
| Hub blog feed (`almash.ca/api/blogs`) | integration | Kept | `src/lib/blog.ts` |
| `lucide-react` icons, `date-fns` blog dates | library | Kept | `package.json` |
| Resend (only in the dead routes) | integration | Dropped | Replaced by SES with the outbox (CLAUDE.md, Stack) |
| Vercel Analytics and Speed Insights | integration | Dropped | Hosting rule: first-party beacon only, no `@vercel/*` packages |
| `typescript.ignoreBuildErrors`, `images.unoptimized` | config | Dropped | Type errors turned on; image optimizer path closed (EXISTING.md "Keep, upgrade, replace") |

## Side branch `claude/improve-design-animations-Te3ht`

| Old item | Kind | Status | Current path (Kept) or reason (Dropped) |
|---|---|---|---|
| Client, campaign, quote, invoice and bundle tables | data | Kept | `db/migrations/0009_bookings.sql`, `db/migrations/0029_campaigns_terms_changes.sql` |
| Pricing rules and Admin pricing editor | admin page | Kept | `db/migrations/0008_catalogue.sql`, `src/lib/pricing.ts` |
| Zones and Admin zones page | admin page | Kept | `db/migrations/0008_catalogue.sql` |
| Zone maps (an image or PDF per zone) | feature | Kept | `db/migrations/0031_area_maps.sql`, `src/app/api/area-map/route.ts`, `src/features/site/AreaMap.tsx` |
| Slot inventory by format, side and size | feature | Dropped | Front or back, half or quarter sizes and postcards have no prices or print specs; kept as an open question for the owner (EXISTING.md side branch table) |
| Client portal: campaigns, artwork upload, quotes, invoices, order form | portal | Kept | `src/app/(site)/my-request/[token]/page.tsx`, `src/app/(site)/pay/[token]/page.tsx`, `src/app/api/artwork/route.ts` |
| Admin dashboard, clients, campaigns, invoices, quotes, bundles | portal | Kept | `src/app/staff` |
| Stripe Checkout routes and webhook | integration | Kept | `src/app/api/webhooks/stripe/route.ts` |
| Admin login by shared password cookie | auth | Dropped | Replaced by hub SSO with two-step sign-in (CLAUDE.md, Security) |
| Branch `.env.example` names | config | Dropped | No secrets on the branch; the rebuild has its own env names |
