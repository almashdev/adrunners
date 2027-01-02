# AdRunners knowledge base

Seed for every new session. Update it at the end of each release.

## The business

AdRunners sells door hanger and flyer ad slots to local businesses in the Greater Toronto Area: printing, door to door distribution, or both as a bundle. Its main selling point is industry exclusivity: one business per industry on each shared run in an area. Domain: adrunners.ca.

## Stack

- Next.js 16 App Router, TypeScript strict, Tailwind 4. `output: 'standalone'`, one Node server in the `adrunners` container on the Almash server behind Caddy. Owner rule (November 13, 2026): no Vercel, no Cloudflare Workers. Cloudflare is DNS, proxy and Turnstile only.
- Postgres, database `adrunners`. Every database change is a numbered migration in `db/migrations`. Schema marker: `src/lib/schema-marker.ts`, `/api/health`, header `x-almash-schema`.
- The web server calls database functions only (`src/server/db.ts`, `rpc`). It reads and writes no table itself. The list of functions it may call is pinned in `db/tests/02_security.sql`, and `src/lib/db/types.ts` is generated from the database (`npm run db:types`; the database suite fails when it is stale). `rpc` refuses a function or argument name that is not in that file.
- Outside services each have an adapter with a fake in `src/integrations/<service>`: `auth` (advertiser sign-in), `storage` (files on the server's disk), `hub-comms` (the shared phone line through the hub), `search` (Search Console, IndexNow). Fakes load by dynamic import and never in production.
- `@almash/kit` 0.1.3 is vendored in `packages/kit` (see `packages/kit/VENDORED_FROM`). When GitHub is connected it becomes the git dependency the pack describes.

## Roles

| Role | Sees | Can change |
|---|---|---|
| Admin | Everything, Settings | Everything |
| Sales | Overview, slot requests, leads, To do, runs, visitors, alerts, guide | Slot bookings, leads, To-dos |
| Operations | Same pages as Sales, without Visitors | Also moves runs and sets run capacity |
| Finance | Same pages as Sales, without Visitors | Reads only (closes To-dos and alerts) |

Staff sign in at the Almash hub with two steps (`/sso/start`, `/sso/callback`, `/sso/logout`). Hub role `operations` maps to `ops` here. Switching a person off in Settings ends access on the next request.

Advertisers sign in at `/sign-in` (password, emailed link, Google once switched on) through the business's own auth service; this app keeps a 30 day signed cookie with the account id only and reads the account from the database on every request. An account sees only its own slot bookings. The long link in the confirmation email (`/my-request/<token>`) still works without an account.

## Where things live

| Thing | Place |
|---|---|
| Public site (imported, kept) | `src/app/(site)`, `src/features/site` |
| Domain switch | `src/lib/domain.ts` (`DEFAULT_DOMAIN`, env `SITE_DOMAIN`), `apps/adrunners-native/brand.json`, `scripts/set-domain.mjs`, `docs/hosting/domain-switch.md`, the box in Settings |
| Discount games | `src/features/games` (kit games, our look in `games.css`, sounds in `cues.ts`), `POST /api/game` |
| Slot request form | `src/features/request`, `/request`, `POST /api/lead`, `src/server/capture.ts`, `app.capture` |
| Rate card and the estimate maths | `app.rate`, `app.area.dist_mult`, `app.setting`, `src/lib/pricing.ts` (one implementation, browser and server) |
| Runs, capacity, exclusivity, status flows | `db/migrations/0008`, `0009`; `app.run_check`, `app.slot_booking_guard`, `app.status_flow` |
| To-dos that open and close themselves | `app.slot_booking_todos`, `app.lead_todos`, `app.job_run_due`, `app.run_todos` |
| Staff portal | `src/app/staff`, `src/features/staff`, one action `src/server/actions/staff.ts`, the door `app.door` (`0012`) |
| Emails (AdRunners theme) | `src/emails/theme.ts`, `src/emails/catalogue.ts`; queued by `app.email_queue`, sent by the tick (`src/server/outbox.ts`) |
| Minute tick | `POST /api/tick` (`src/server/tick.ts`), `infra/systemd/adrunners-tick.timer` |
| First-party beacon | `src/features/site/Beacon.tsx`, `POST /api/t`, `app.visitor_signal` |
| SEO | `src/lib/seo.ts`, `src/lib/page-meta.ts`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/og` |
| Programmatic pages (family AR1) | `/distribution/<service>/<area>`, `app.seo_page`, `app.seo_term`; gate settings in section Search |
| Blog | `/blog` reads the hub article feed; `src/lib/sanitize-html.ts` cleans every article body |
| Careers | `/careers` reads the hub roles feed (`src/server/careers.ts`); Apply opens the central application |
| Hub internal API v1 | `/internal/v1/*`, `src/server/internal.ts`, views in schema `internal_api` |
| Consent and unsubscribe | `app.contact_consent` (brand `adrunners` only), `app.may_market`, `/unsubscribe`, `POST /api/unsubscribe` |
| Advertiser accounts | `src/integrations/auth`, `src/server/account.ts`, `src/server/actions/account.ts`, `src/features/account`, pages `/sign-in`, `/sign-up`, `/reset-password`, `/auth/confirm`, `/account`; `app.advertiser_link`, `app.account_data` (`0015`) |
| Artwork files | `src/server/artwork.ts`, `POST /api/artwork`, `GET /api/artwork/<id>`, `src/integrations/storage`; `app.artwork_file`, `app.artwork_add` (`0015`) |
| Shared phone line | `src/integrations/hub-comms`, `src/features/staff/Phone.tsx`, `/staff/phone`, `/api/staff/calls`, `POST /internal/v1/comms/events`; `app.phone_event`, `app.text_outbox`, `app.hub_line_set` (`0016`) |
| Search Console, IndexNow, SEO page | `src/integrations/search`, `/staff/seo`, `/indexnow.txt`; `app.gsc_sync_begin`, `app.indexnow_due` (`0017`) |
| Places | `@almash/kit/places`, `app.place`, `app.place_area`, `app.seo_page` (`0020`), `/staff/places` |
| Logs, problem reports, browser errors | `/staff/logs`, `src/features/staff/Bug.tsx`, `src/app/error.tsx`, `POST /api/client-error` (`0018`) |
| Ledger (the books) | `packages/ledger`, `0032_ledger.sql`, `scripts/ledger-params.mjs` (Toronto dates), `scripts/ledger-pkg.test.mjs`, `/staff/accounting` and its export, `src/server/ledger.ts` (the minute job and the statement email), `app.ledger_parts` (printing 4010, distribution 4000, HST 2100) |
| Native app and its API | `apps/adrunners-native` (Expo, `ca.adrunners.app`), `/api/m/v1` (`src/features/mobile/contract.ts`, `src/server/mobile.ts`), `app.mobile_session`, `app.push_device` (`0033`) |
| Email choices, updated terms, data checks | `0035`: `app.notify_*`, `app.notice_gate`, `app.notify_digest_take`, `app.terms_*`, `app.advertiser_checks`; `src/features/choices`, `src/server/choices.ts`, `src/server/actions/choices.ts`; pages `/account/notifications`, `/notifications/<token>`, `/staff/notifications`, `/staff/terms`, `/staff/data-checks` |
| Fee evidence, dispute kit | `app.booking_fee`, `app.fee_evidence`, `app.dispute_kit`, `app.disputes_tick`; `src/server/pdf.ts`; `/staff/evidence`, `/staff/disputes` and its kit PDF |
| Agents of the staff roles (REQ-050) | `docs/agents` (tools, rules, briefs), `0084`, stricter rules `0106`: `app._agent_work`, `app._agent_own`, `app.agent_op`; `POST /api/agent`, `src/server/agents.ts`, `/staff/agents`; `npm run check:agents` |
| Content calendar | `app.social_post`, `app.social_plan_make`, `app.social_job`; `/staff/social` (setting `social`) |
| Birthday credit, view as, merge, exports, receipts | `app.rewards_job`, `app.advertiser_rewards`, `app.staff_advertiser`, `app.advertiser_merge`, `app.export_rows`, `app.receipt_for`; `/staff/advertisers`, `/staff/export/<kind>`, `/api/receipt`, `/api/account/export` |
| Public keys at run time | `src/lib/public-env.ts`, `GET /api/public-config`; never `process.env.NEXT_PUBLIC_` in source (a unit test and a CI build marker check) |
| Design kit and its check | motion tokens, press, skeleton and scroll reveals in `src/app/globals.css`, `src/features/site/Skeleton.tsx`, `Motion.tsx` (scroll reveals and counts), `MotionToggle.tsx`, `scripts/check-design.mjs` |
| Counted QR codes, campaign pages, results | `0089` to `0091`: `app.scan_link`, `app.result_day`, `app.landing_page`, `app.landing_enquiry`; `src/server/results.ts`, `src/features/results`, `src/features/landing`; `/q/<code>`, `/c/<slug>`, `/staff/results`, the results section of `/my-request/<token>` |
| Hanger designer | `src/features/design/engine.ts` (one layout for the preview, the app and the print PDF), `model.ts` (start designs, the reader), `src/server/design.ts`, `/design`; letter shapes made by `scripts/hanger-glyphs.py` |
| Who gets a new lead, and when | `0205`: `app.lead_tell` (own salesperson, then Sales), `app.leads_waiting` (then Admins), `app.lead_waves` (every minute: next turn, a claim nobody used, a rush), `app.missed_caller`; times in Settings > Leads |
| One answer to several people | `0204`: `app.answer_batch` (the dry run), `src/server/staff-email.ts` (sends), `src/features/unanswered/BatchAnswer.tsx` |
| Tests of our own | `0207`: `is_test` on `app.lead` and `app.slot_booking`, `app.test_mark`. A new count of leads or requests leaves them out (`not is_test`) |
| Waitlist | `0092`: `app.waitlist`, `app.waitlist_tick`; `src/server/waitlist.ts`, `src/features/waitlist`, `/waitlist/<token>` |
| Sign in with Almash (advertisers) | kit `customer-login`; `src/server/almash-login.ts`, `/account/almash/start` and `/callback`, `/app/account-callback` and `POST /api/m/v1/auth/almash` for the app. It opens the session the way the emailed link does; an address first proven by a sign-in gets a random password and its other sessions end (`firstProof` in `src/integrations/auth`) |
| Holiday greetings | `0138`: `app.greeting_*` (kit), `app.greeting_people`, `greeting_code`, `greeting_room`; `src/server/greetings.ts` (tick job `greetings`), `/staff/promos?tab=greetings` |
| Distributor links and phones | `0101`: `app.push_device.link_hash`; a replaced, revoked or closed private link takes its phones off the alerts |
| Staff pages and plans | `0088`: `app.personal_page`, `app.plan_*`, `app.page_credit`, `app.page_route`; `src/server/staff-pages.ts`, `src/server/page-host.ts`, `src/features/staff-pages`; `/p/<handle>`, `/staff/my-page`, `/staff/staff-pages`, own domains through `src/proxy.ts` to `/own-page/<handle>` and `/internal/tls-allowed`; app: `src/server/mobile/pages.ts`, `apps/adrunners-native/src/screens/pages` |
| Staff changes pushed by the hub | `POST /internal/v1/staff/sync` and `/staff/revoke` (`src/server/internal.ts`, `app.staff_sync`, `app.staff_revoke`, `0099`) |
| Checks | `scripts/check-text.sh`, `scripts/check-migrations.mjs`, `scripts/test-db.sh`, `tests/unit`, `scripts/smoke.ts`, `tests/e2e` (Playwright, run by `scripts/e2e.ts`; both start the stack in `scripts/stack.ts`) |

## Settings (Admin > Settings; all rows of `app.setting`)

Brand (name, origin, support email, reply promise; the phone number is set by the hub), email (sender, staff alert address, daily cap), runs (capacity, day of month, months ahead, run-due days), pricing (per-door price, bundle discount, calculator range, estimate note), leads, search (quality gate, minimum facts, scope, Search Console and IndexNow switches), signin (which sign-in methods are on), phone (texts on, missed-call To-do, urgent texts to advertisers), payments (HST rate, quote days, reminder days, Finance refund limit, terms version), artwork (due days, smallest print image), runs (also the artwork size and count caps). The rate card and the area figures are on the same page.

## Tables, buckets, jobs (for the cutover plan)

- The old site had no database, no buckets and no scheduled jobs. It used Vercel hosting, Vercel Analytics and Speed Insights (removed), the hub contact endpoint (replaced by this app's own capture) and the hub blog feed (kept, now sanitised).
- Now: schema `app` (platform, leads, alerts, phone, search console, settings, areas, runs, advertisers, slot bookings, notes, search terms), schema `internal_api` (views). Jobs on the tick: notices, outbox and texts every minute; notify_digests every 10 minutes; rewards 08:10, disputes 08:15, social_plan 10:00 daily; booking_followups daily at 9:30; page_plans (renewals, plans that end, their emails) and page_domains (DNS of own domains) every 5 minutes; hub_line every 15 minutes; gsc every 30; indexnow every hour; runs_plan, run_due, purges and the waiting-requests email once a day. One job by hand: `POST /api/tick?job=<name>`.
- Buckets: none. Artwork files are in the folder `STORAGE_DIR` on the server (keys `artwork/<yyyy>/<mm>/<uuid>.<ext>`), listed in `app.artwork_file`.
- Cutover A (domain to the Almash server): DNS only. Cutover B (data): nothing to copy, the old site kept no data.

## Release log

| Release | What | Notes |
|---|---|---|
| R1 | Slot-request MVP on the new platform (two sessions: the core, then accounts, artwork, phone, search tools, places) | `docs/releases/r1.md` |
| R2 part 1 | Quotes paid online (kit payments, Stripe), proofs, refunds with Admin approval, notices by email with urgent texts and in-page updates | `docs/releases/r2.md` |
| R48 port | In-house ledger and Accounting, native app and its API, run-time public keys, design kit and check, skeleton screens, sign-in hardening, BIMI logo | `docs/releases/r48-port.md`; schema 0034; next: `docs/handoff/NEXT.md` |
| R48b | Email choices, updated terms, data checks, fee evidence and dispute kit, content calendar, birthday credit, view as, merge, exports, receipts | `docs/releases/r48b.md`; schema 0036; not built: tips and staff perks (R3), web push |
| Dec 25 | Routes, QR codes, campaign pages, designer, waitlist, run calendar, print partner, staff desk, tips, staff pages and plans, Almash login, live map, agents | `docs/releases/r49-complete.md`; migrations 0084 to 0103 |
| R2 part 2 | Campaigns and bundles, late booking, promo codes, e-signed terms and the document store, saved cards, payments by hand with a balance chase, change requests, extra runs and cancellations by tier, delete my account, discount game, staff digests, `/bundles` | `docs/releases/r2.md`; schema 0030; next: the rest of R2 (view-as, account merge, exports, PDF invoices, web push), then R2a apps |
