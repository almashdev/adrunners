# Change records: R1 migrations

One section per migration. A migration on `main` is never edited; a fix is a new migration.

| Migration | What it does | Source | Tests |
|---|---|---|---|
| `0001_platform` | Schema marker, staff, revoked sessions, used sign-in tokens, break-glass admin, audit log, email outbox and suppression, rate limits, live topics | kit `platform.sql.tmpl` | `01_rls`, `02_security`, `12_door` |
| `0002_door` | `app.door`, the one entry for staff | kit `door.sql.tmpl` | `12_door` |
| `0003_signals` | Visitor signals and leads | kit `signals.sql.tmpl` | `10_capture` |
| `0004_alerts` | Alerts, alert rules, To-dos, activity | kit `alerts.sql.tmpl` | `10_capture`, `11_runs` |
| `0005_telephony` | The shared phone line tables and consent per business; brand row `adrunners` | kit `telephony.sql.tmpl` | `10_capture` |
| `0006_search_console` | Search Console tables and vault helpers | kit `gsc.sql.tmpl` | `01_rls` |
| `0007_settings_flows` | Settings table with seeds, status flows and history, To-do helpers, alert rules, staff upsert at sign-in. New here: nothing; the pattern is the platform's | CarmaCars pattern (foundation, status flows) | `12_door`, `11_runs` |
| `0008_catalogue` | Areas (the five of the old site with their copy and multipliers), slot types, industries, the rate card (every number of the old `lib/pricing.ts`), runs and the nightly run planner | Existing site data | `11_runs`, unit `pricing.test.ts` |
| `0009_bookings` | Advertisers, slot bookings, the rules (full run, industry exclusivity, status flow, artwork), To-dos that close themselves, `app.capture` for every form, unsubscribe, email queue with dedupe | CarmaCars pattern (contact capture, tasks close themselves) | `10_capture`, `11_runs` |
| `0010_public_reads_seo` | `app.site_data`, `app.my_request`, search terms, `app.seo_page` with the quality gate, the beacon insert | CarmaCars pattern (place hub) | `13_seo` |
| `0011_internal_api` | Views for the hub (todos, alerts, activity, leads, orders, staff, customers), notes, hub actions | Hub spec 7 | `03_internal_api` |
| `0012_door_r1` | Staff reads and writes behind the door, role rules (Finance reads only), grants for the web role | kit door, adapted roles | `12_door`, `02_security` |
| `0013_server_calls` | Health, sessions, outbox due and results, suppression, marketing check, hub lists, indexes for the kit's foreign keys | New (function-only access) | `02_security`, `04_fk_indexes`, `10_capture` |
| `0014_kit_upgrade_grants` | Kit 0.1.1: grants for the server role on purpose, fixed search paths, the audit log refuses truncate, foreign key indexes | kit `upgrade-grants.sql.tmpl` | `01_rls`, `02_security`, `04_fk_indexes` |
| `0015_advertiser_accounts_artwork` | Advertiser accounts linked to the auth user, the account page read, artwork files (who may add and open them, ten a booking, size cap), sign-in settings | CarmaCars pattern (identity, uploads) | `14_accounts_artwork` |
| `0016_phone_texts` | Shared phone line: events from the hub, caller card, threads, text outbox through the hub, call back To-do, call scripts, the shared number from the hub | CarmaCars pattern (phone, caller pop-up, call helper), changed for the shared line | `15_phone` |
| `0017_seo_admin` | Search Console sync begin and finish, IndexNow due and done, the SEO page read; direct grants on the Search Console tables taken back | CarmaCars pattern (search console, IndexNow) | `16_seo_admin` |
| `0018_staff_tools` | Problem reports, browser errors, the Logs read | CarmaCars pattern (client errors, bug reports) | `17_tools_email` |
| `0019_email_routing` | Kit 0.1.2: email routed by category, marketing needs an unsubscribe link, unsubscribed apart from bounced | kit `upgrade-email-routing.sql.tmpl` | `17_tools_email` |
| `0020_places` | Kit 0.1.3: 444 Ontario municipalities, place to delivery area links, search pages addressed by place, the gate needs sourced place facts, the Places read | kit `places.sql.tmpl` plus new | `13_seo` |

Genuinely new (not in the CarmaCars inventory): industry exclusivity as a unique index, the rate card tables, the function-only access rule for the web role, the HTML sanitiser for the blog feed, the text outbox that sends through the hub's gateway (CarmaCars holds its own phone key), the rule that a place figure needs a named source, the page for a municipality without a run.
