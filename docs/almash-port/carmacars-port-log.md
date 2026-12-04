# CarmaCars port log

Each time CarmaCars ships, the fixes that belong to the shared platform are ported here and this log says through which CarmaCars commit. Read it first the next time: port only what CarmaCars changed after the commit below.

**Read through CarmaCars `carmacars/carmacars` r50-hotfix2 `39201742` (2026-12-04): rounds 5 and 6 below, with the kit items listed there still to come.** Before that: origin/r50-int `f363f2ab` and origin/r51-booking `a3aa34c9` (2026-11-24): release 50 (hotfix 3650, 3700 to 3820) and release 51 booking (3900). Not yet: origin/r51-guide (`eb44daf1`, Guide me, 3950).** Before this: `ac859ff3` (hotfix 3420, 3430, release 49), then release 48 (`docs/changes/*r48*`, `docs/almash-port/progress.md`).

## 2026-12-04 port, rounds 5 and 6 (kit 0.2.0, self-healing, CarmaCars r50-hotfix2 to Dec 4)

**Rounds 5 and 6 read CarmaCars `r50-hotfix2` through `39201742` (2026-12-04), using the reference brand's round 5 (`ee0a62f9`).** Kit 0.2.0 vendored from almashdev/almash main `bcce2479` (`packages/kit/VENDORED_FROM`), replacing 0.1.7 and its local patches (all of them are in 0.2.0).

| Item | Here |
|---|---|
| Site errors: server errors and real browser crashes, one crash To do per error, closed after 24 quiet hours (4701, 5052) | done: migration `0045_r50_self_heal.sql`, `src/instrumentation.ts`, `/api/client-error` passes real crashes on (the Logs list of browser errors is unchanged) |
| Self-healing: fix library, engine every minute, escalation once, breaker, money never (4800, 4801) | done: same migration, the tick through kit `tickWithHeal`, `/staff/self-healing` in the Admin menu; the server side is `almash heal` |
| The Admin's quiet inbox: 3 an hour at once, the rest in one 07:00 email (5051, 5063) | done: same migration; `app.email_queue` stores the code as the template; the existing morning and end of day summaries stay at once; `admin_digest` email; Settings, Emails to you |
| Connector tools site_errors, site_health, search_console_issues, heal_status | n/a: no Admin connector in this build |
| REQ-180 no mail to test or suppressed addresses | not needed: the kit 0.1.2 outbox guard suppresses on insert |
| REQ-181, REQ-182 owner names never public (build check) | waits for kit 0.2.1 (almash PR 22) |
| REQ-178 one-tap new terms at sign-in, every account type | done before: `TermsPopup` (one button, I agree) for staff and advertisers (`src/features/choices/Popups.tsx`); the owner exit terms are car rental only |
| REQ-166 one Not opened alert and one Passed to you per request | n/a: this build sends no Not opened or Passed to you alerts |
| REQ-148, REQ-167 sitemaps read stored rows, list live pages only, name the failing file | done before: programmatic pages only when they pass the gate (`seoIndexable`), hubs only with a gated page, `guarded()` keeps the last good copy and names `/sitemap.xml` |
| REQ-151, REQ-152 design kit guard; REQ-541 Admin alerts at deploy; REQ-154 narrated videos; REQ-707 late Quo delivery | kit items, kept by the almash kit thread; they arrive with the next re-vendor |
| REQ-542 Visitors read failures in site errors | done: a failed read throws to the error page and `onRequestError` keeps it; the area map is an upload, not a live map |
| REQ-165 refused Google sign-ins in site errors | done: `/auth/callback` keeps Google's or the auth server's reason (no address, no token: `src/lib/client-error/refusal.ts`, `tests/unit/refusal.test.ts`) |
| REQ-667, REQ-612, REQ-680 crawlers never get the Busy 503; off-market pages 410 | n/a: no Busy 503 gate in this build (public reads serve a last good copy); no off-market pages |
| REQ-186, REQ-118, REQ-671 drawn e-signatures, signed PDFs | n/a: the status file assigns it to the brands with rental or job agreements |
| Insurer rentals, car photos, deposits, e-Transfer matching, exit terms, fleet, tolls, dispute pack, staff extensions, VPS pool split | n/a: car rental only |
| Checks | DB suite 1286 assertions, 0 failed, types current; unit 147 passed; tsc, eslint, text, design, learn and migration checks passed |

## 2026-11-25 port, round 4 (academy visuals and jokes, calendar invites, calls, townhall slides)

**Round 4 ported CarmaCars origin/r50-int `adb3c5c2` (4000 to 4002, 4201, 4510 to 4513, 4600, 4620, 5000, 5010, 5011) and the owner's joke rule of 2026-11-24, 2026-11-25.** The kit (vendored from the almash repo, kit 0.1.8, `packages/kit/VENDORED_FROM`) now has the academy visuals (`learn/visuals.tsx`, `learn/icons.ts`, the See it check, pictures of 150 KB or less) and the joke rule in `learn/content.ts` (optional, written for its own question, never shared, under 90 characters).

| Item | Here |
|---|---|
| Academy: a See it visual in every section (4201) | done: every section (9) ends with a See it lesson: a simple SVG flow, Do and Do not pairs and an icon list, each with alt text, in this brand's colours through the portal tokens; content migration `0044_learn_content.sql`. No annotated screen yet: those need webp captures of the running build (150 KB or less, checked by `learn check`), added when the build runs. |
| Academy jokes per question (owner rule 2026-11-24) | done: the shared pool is gone; 13 of 46 questions have a wrong, light answer written for that question (about one in three, none on safety, legal, money, ID or damage). |
| Calendar invites by email (5000) | n/a here: the weekly staff meeting runs in the hub for all Almash staff and the hub emails each of this build's staff the invite (.ics, updates, cancels); interview invites come from hub Hiring. |
| In-site calls (5010, 5011) | n/a here: the meeting and interview calls run in the hub, behind the kit's provider seam, off until the shared Almash LiveKit is configured (almash `infra/livekit/`). |
| Townhall deck slides (4600, 4620) | n/a here: this build had no townhall; the hub's weekly meeting deck covers every business (visitors from this build's `visitors*` counts, alerts, disputes, bug fixes). |
| Owner/supplier step pipeline (4510 to 4513) | n/a: no owners or listers. |
| Monthly check-in visits (4000 to 4002) | n/a: no long rentals. |
| Admin connector read tools | n/a: no connector in this build. |
| Checks | `learn check` passed; vendored learn unit tests 9 passed; `tsc` clean. |

## 2026-11-24 port, round 3 (Guide me)

| Item | Here |
|---|---|
| Guide me (engine, button, preference, runs, step files) | done: `0042_guide_me.sql` (kit `sql/guide-me.sql.tmpl`), `/api/guide-me` (staff, or `?as=advertiser`), the coach in the staff header for every role and on the advertiser's account page, four step files with their `data-guide` anchors (`Act` takes a `guide` name for its button), checked by `tests/unit/guide-me-flows.test.ts`; `docs/guide-me-coverage.md`. |
| DB suite | fresh database: 1169 of 1170 assertions pass. `scripts/test-db.sh` now grants the test helpers to the browser and server roles (the investor portal's `28_investor_portal.sql` switches roles and stopped the run). The one failure, `25_security_audit` (a Cyrillic look-alike folded by `lower()`), depends on the test server's locale (C here) and does not touch this change; CI's Postgres decides it. |

## 2026-11-25 port, round 3 (investor portal, academy, sweeps)

**Round 3 ported CarmaCars origin/r50-investor-docs `609d10db` (4300, 4301), origin/main `424b8e28` (300 ms), `243ac107` (disabled hints) and `a810549a` (4200: academy jokes), 2026-11-25.** The kit (vendored, `packages/kit/VENDORED_FROM`) now has `investor/` with `sql/investor-portal.sql.tmpl` and its SQL test, the academy joke check in `learn/content.ts`, and `disabledHint` on the `ui/Act.tsx` button.

| Item | Here |
|---|---|
| Investor portal: Documents library and What's new for investors (4300, 4301) | done: migration `0041_investor_portal.sql` (kit `sql/investor-portal.sql.tmpl`), `/investor` (sign-in by a one-time emailed link, dashboard, **Documents**, **Updates**), Staff > **Investors** for Admins (documents and people), emails in AdRunners branding (sign-in link, invitation, New document / New version once per version to every active investor), portal notices, PDFs (under 20 MB, read from their bytes) through 5-minute signed links, decks as https links, versions kept, hide and show. What's new for investors from `src/content/deck-updates.json` with the deny list (no sister business, vendor, cost or build talk). The ready documents (`investor-docs/AdRunners/`) are not committed (the repo is public and there is no safe local seed path): an Admin uploads them in the Documents section after deploy. |
| Monthly check-in visits for long rentals (4000 to 4002) | n/a: only Ajar (EJAR) and Boook have long rentals. |
| Academy: one joke option per question (4200) | done: every quiz question has one funny wrong option (`joke`, its index; `learn check` refuses a question without one), content migration `0043_learn_content.sql`. |
| Academy: a visual (See it lesson) in every section (4201) | pending: needs screenshots of the live screens (a running build); the scenes already take an image. |
| Admin connector read tools (3870, 3871) | n/a: no Admin connector in this build. |
| Every disabled button has a hint (site-wide) | done: every disabled button in `src` says why (one moment while it works, or what to do first); the kit `Act` button takes `disabledHint`. Left to the helper doing them: the card pages, Report a bug and Guide me. The prize games keep their own state. |
| Every animation at or under 300 ms (site-wide) | done: every UI transition and animation at or under 300 ms, line draws included; ambient loops (spinners, skeleton shimmer, marquees) and the prize games keep their own timing. |
| EJAR photo pipeline (renders, gate, retries) | unchanged (see round 2). |

## 2026-11-24 port, round 2 (the rest of release 50)

**Round 2 ported through CarmaCars origin/main `376600b3` (`424b8e28`: the production card provider is Helcim) and origin/r50-investor-docs `609d10db` (read, not ported yet), 2026-11-24.**

The kit (vendored, `packages/kit/VENDORED_FROM`) now has: Helcim as the only card processor (`cardProvider` never returns Stripe; production unset means helcim, off until its keys exist; no Stripe origin in the CSP or the payment permission), `queueManualPayouts` with `sql/manual-payout.sql.tmpl` (a payout due becomes an Admin To do; marking it done records it sent by hand), `bug-report/` with `sql/bug-report.sql.tmpl` (button, form, page capture, redacted logs, server checks, the Admin inbox, the hub inbox kind `bug_report`, the copy above every pop-up and the left-edge tab under 48rem), `guide-me/` with `sql/guide-me.sql.tmpl` (engine, coach, link, step file check, preference and run tracking for staff and every portal's people), and `photos/` with `sql/photo-render.sql.tmpl` (render chain, gate, three tries, timeouts counted, spend cap, flags; the real photo stays until a render passes).

| Item | Here |
|---|---|
| Helcim everywhere, nothing on Stripe | done: `features/pay/HelcimCard.tsx` replaces the Stripe card, no Stripe keys or publishable key, no Stripe in the CSP. |
| Connect payouts become manual e-Transfer Admin To dos | n/a: no payouts. |
| Report a bug (base feature, above pop-ups, left-edge tab) | n/a this round. |
| Guide me (engine, button, preference, runs, step files) | pending: step files and anchors. |
| Photo processing pipeline (renders, gate, retries, flags) | n/a |
| EJAR lister agreement | n/a |
| Monthly check-in visits (r50 4000) | pending: next pass, adapted where this build has the feature. |
| Academy: one joke answer per question, a visual in every section (4201) | pending: next pass, adapted where this build has the feature. |
| Admin connector read tools (comms, recordings, ID checks, invoices with HST, signed photo links, payer matching) | pending: next pass, adapted where this build has the feature. |
| Investor portal: Documents library and What's new for investors (r50-investor-docs 4300, 4301) | pending: the branch was pushed during this round; it needs its own pass (an investor portal where none exists). |
| Gallery counts renders toward the phone gate | pending: next pass, adapted where this build has the feature. |
| Every disabled button has a hint; animations at or under 300 ms (site-wide sweep) | pending: the site-wide sweep (every page) is the next pass; the screens changed here have their hints. |

## 2026-11-24 port (release 50, release 51 booking)

The kit (platform repo `almash-rebuild`, vendored here, patch note in `packages/kit/VENDORED_FROM`) carries the shared parts: `payments/provider.ts` (`cardProvider`, `cardSetupFromEnv`, `offPayments`, `CardsOffError`), `payments/helcim*.ts` (the Helcim adapter, API client, fake, confirm and webhook handlers, HelcimPay.js browser helper; unit tests in `helcim.test.ts`), `payments/etransfer.ts` (the e-Transfer steps), `sql/helcim.sql.tmpl` (the Helcim store, SQL test `08_helcim.sql`), Helcim in `security/csp.ts`, `runPayouts` leaving payouts queued when the processor has no Connect, `ui/BugOverPopup.tsx` with `ui/bug-overlay.ts`, and the approval kinds `reimbursement` (money, decided in the portal) and `booking_request` in `internal/bridge.ts`. The hub's Admin inbox and its morning and end-of-day digests take any approval kind a business sends (`hub.approval.kind`, digests group by kind), and the inbox labels the two new ones.

| Item | Here |
|---|---|
| Card processor seam (Helcim, Stripe, off, fake; e-Transfer when off) | done: `integrations/payments` on `cardSetupFromEnv` with Helcim wired (migration `0040_card_processor.sql`: the Helcim store, `etransfer_email`), confirm and webhook routes, the card window, the e-Transfer steps on the pay page, the Stripe webhook guard, CSP in `src/proxy.ts`. |
| Field and staff expenses: whose money paid | n/a: no expense uploads. |
| Photos: one studio look, processed renders on hero and home, no heavy decoding in a request | n/a: no product, listing or vehicle photos. |
| Sign before transfer, owner documents prefilled | n/a: no owners or listers. |
| Book instantly or Request to book | n/a: slots are quoted, then paid; no instant booking. |
| Report a bug clickable above every pop-up | done: `features/staff/Bug.tsx` mounts the kit `BugOverPopup`; pressed above a pop-up it opens the report form with the pop-up named. |
| Guide me (r51-guide) | skipped: r51-guide was not ported in this pass. It needs its own release: the coach engine and component go into the kit first, then each business writes step files for its own key workflows and puts the step anchors on its live screens. |

## 2026-11-24 port (hotfix 3420, 3430, R49)

- CSP and Stripe domains: Stripe.js frames on `*.js.stripe.com`, Link on `link.com`, and the Permissions-Policy payment grant, in `src/proxy.ts` (its own CSP constants) and the vendored kit `security/csp.ts`. A kit patch note is in `packages/kit/VENDORED_FROM`; the same change goes upstream in the platform repo.
- Squish and wrap: Staff home tiles stack under 360px (`src/app/staff/page.tsx`).
- Portal gates before streaming (a `loading.tsx` must not turn a redirect or a 404 into a 200): checked, already in place from the November HTTP status rule (portal layouts gate sign-in above the boundary; no `loading.tsx` above a public page that can 404 or redirect). The investor gate (R49) has no counterpart here.
- Security definer `search_path` ending in `pg_temp`: migration `db/migrations/0038_definer_search_path.sql` and its DB test (`docs/changes/0038_definer_search_path.md`).
- Types: `src/lib/db/types.ts` regenerated from the migrated schema after the new migration (the schema marker is in it); regenerate it with every migration.
- Date fields are native `type=date` inputs (no custom calendar popover), so the portalled-date-picker and typed-day fixes do not apply.
- Skipped, CarmaCars-only: offers and their hold and pay rules, deposits on cars, fleet and tolls, field jobs, gift cards (3600), the renter e-Transfer wording, RBC specifics, the Cloudflare Worker upload path (BR-3), the connector tools (`stripe_find_payments`, `etransfer_check`) and the CarmaCars notification map (`scripts/notification-map.json`).
- Not ported yet, needs its own release (per-business design: the roles that report and decide, the payable it settles, the screens, emails and notices, the guides): the **Renter sent an e-Transfer / Check e-Transfer** report flow (3610) and the **Finance dashboard with bank import and matching** (3480). The kit's `app.manual_payment_record` (finance and admin limits) and `payment_unlinked_resolve` (linking a processor payment that no reference knows) already exist in every build that has the kit payments template.
