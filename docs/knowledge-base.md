# AdRunners knowledge base

Seed for every new session. Update it at the end of each release.

## The business

AdRunners sells door hanger and flyer ad slots to local businesses in the Greater Toronto Area: printing, door to door distribution, or both as a bundle. Its main selling point is industry exclusivity: one business per industry on each shared run in an area. Domain: adrunners.ca.

## Stack

- Next.js 16 App Router, TypeScript strict, Tailwind 4. `output: 'standalone'`, one Node server in the `adrunners` container on the Almash server behind Caddy. Owner rule (November 13, 2026): no Vercel, no Cloudflare Workers. Cloudflare is DNS, proxy and Turnstile only.
- Postgres, database `adrunners`. Every database change is a numbered migration in `db/migrations`. Schema marker: `src/lib/schema-marker.ts`, `/api/health`, header `x-almash-schema`.
- The web server calls database functions only (`src/server/db.ts`, `rpc`). It reads and writes no table itself. The list of functions it may call is pinned in `db/tests/02_security.sql`.
- `@almash/kit` 0.1.1 is vendored in `packages/kit` (see `packages/kit/VENDORED_FROM`). When GitHub is connected it becomes the git dependency the pack describes.

## Roles

| Role | Sees | Can change |
|---|---|---|
| Admin | Everything, Settings | Everything |
| Sales | Overview, slot requests, leads, To do, runs, visitors, alerts, guide | Slot bookings, leads, To-dos |
| Operations | Same pages as Sales | Also moves runs and sets run capacity |
| Finance | Same pages as Sales | Reads only (closes To-dos and alerts) |

Staff sign in at the Almash hub with two steps (`/sso/start`, `/sso/callback`, `/sso/logout`). Hub role `operations` maps to `ops` here. Switching a person off in Settings ends access on the next request. Advertisers have no accounts yet (R2); they follow a request by the long link in the confirmation email (`/my-request/<token>`).

## Where things live

| Thing | Place |
|---|---|
| Public site (imported, kept) | `src/app/(site)`, `src/features/site` |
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
| Checks | `scripts/check-text.sh`, `scripts/check-migrations.mjs`, `scripts/test-db.sh`, `tests/unit`, `scripts/smoke.ts` |

## Settings (Admin > Settings; all rows of `app.setting`)

Brand (name, origin, support email, phone, reply promise), email (sender, staff alert address, daily cap), runs (capacity, day of month, months ahead, run-due days), pricing (per-door price, bundle discount, calculator range, estimate note), leads, search (quality gate, minimum facts, scope). The rate card and the area figures are on the same page.

## Tables, buckets, jobs (for the cutover plan)

- The old site had no database, no buckets and no scheduled jobs. It used Vercel hosting, Vercel Analytics and Speed Insights (removed), the hub contact endpoint (replaced by this app's own capture) and the hub blog feed (kept, now sanitised).
- Now: schema `app` (platform, leads, alerts, phone, search console, settings, areas, runs, advertisers, slot bookings, notes, search terms), schema `internal_api` (views). Jobs on the tick: outbox every minute; runs_plan, run_due, purges and the waiting-requests email once a day.
- Cutover A (domain to the Almash server): DNS only. Cutover B (data): nothing to copy, the old site kept no data.

## Release log

| Release | What | Notes |
|---|---|---|
| R1 | Slot-request MVP on the new platform | `docs/releases/r1.md` |
