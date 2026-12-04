# 0045: site errors, self-healing and the Admin's quiet inbox

Ported from the reference platform release 50 (`4701_r50_site_errors`, `4800_r50_self_heal`, `4801_r50_self_heal_guides`, `5051_r50_admin_email_quiet`, `5052_r50_crash_todo_groups`, `5063_r50_admin_now_cap`) through the kit 0.2.0 templates `sql/site-errors.sql.tmpl`, `sql/self-heal.sql.tmpl` and `sql/admin-email-quiet.sql.tmpl` (vendored, `packages/kit/VENDORED_FROM`), as the reference brand (CleanGuys round 5) ported them. Owner rule (Nov 25): the site fixes its own problems from a database of fixes; the Admin's inbox is not spammed.

## What it does

- **Site errors**: the server's own request errors (`src/instrumentation.ts`, kit `serverErrorRow`; not-found and redirect signals left out) and real browser crashes (the existing `/api/client-error` now also passes kit `clientErrorKind` = crash to `app.site_error_log`) are kept 30 days in `app.site_error`. The browser error list on Logs is unchanged. Each error signature has one open To do at priority 2 (never emails). It closes after 24 hours with no new report (tick job `crash_sweep`, hourly).
- **Self-healing**: every minute the tick reports each job's result (`app.heal_tick_report`), runs again once a job a fix asked for, then runs the engine (`app.job_heal`): failing jobs, email failing, error spikes, errors after a deploy, Google 5xx pages and the server's heal agent. 16 seeded fixes, a breaker after 4 failures in a row, one escalation (alert, top To do, bug report) for what nothing fixes. Money is never fixed automatically. **Self-healing** (`/staff/self-healing`, Admin menu) shows it. Admins only.
- **The Admin's quiet inbox**: a staff email to an Admin goes at once only for the kinds set to at once (`staff_payment_failed`, `staff_approval_needed`, `staff_site_alert`, and the existing morning and end of day summaries), at most 3 an hour; the rest is one line in a daily email at 07:00 Toronto (`admin_digest`, AdRunners layout). Security, legal, pay and receipts always go at once. Each Admin chooses per kind under Settings, **Emails to you**.

## Changed for AdRunners

- `app.email_queue` now stores the email's code as its template too, so the gate sees which staff email it is.
- The engine's helpers are closed to the server role; the server role may call only what the site uses (`db/tests/02_security.sql` pins the list). The copied kit test runs the breaker as the owner for that reason.
- The daily summary is rendered by the site (`src/emails/catalogue.ts` `admin_digest`) and queued through `app.email_queue`, then `app.admin_digest_sent` marks the lines.

## Not ported, and why

- The site_errors, site_health and search_console_issues connector tools: no Admin connector in this build.
- The reference platform's Search Console 404 redirects to the closest car page and its calendar feed resync: no such pages or feeds here.

## Security

New tables in `app` with row-level security (the kit's select grant to the server role reads nothing: no policy, no BYPASSRLS); every function `security definer` with a fixed `search_path` ending in `pg_temp`; the heal agent role may call two functions and nothing else; every change in `app.audit_log`. `/api/client-error` keeps no query string and no email address, refuses cross-site posts and is rate limited (10 an hour).

## Tests

`db/tests/30_site_errors.sql`, `31_self_heal.sql`, `32_admin_email_quiet.sql` (the kit's tests) and `33_self_heal_wiring.sql` (the AdRunners wiring); the kit's `heal/heal.test.ts`, `client-error/server.test.ts`, `email/admin-digest.test.ts`.

## Guides

Admin guide: **Emails to you** and **Self-healing** (`docs/guides/src/admin.md`, content migration 0046).
